import os from "os";
import { fetch, FormData, Agent, request as undiciRequest, Response as UndiciResponse, Headers as UndiciHeaders } from "undici";
import { globalConfig } from "./config.js";

// undici's fetch reports resource timing through
// performance.markResourceTiming, which Bun < 1.1 does not implement.
const perf = globalThis.performance as unknown as Record<string, unknown>;
if (typeof perf.markResourceTiming !== "function") {
  perf.markResourceTiming = () => {};
}
import { JSONBig } from "./json.js";
import { startRequestSpinner } from "./spinner.js";
import { redactSecrets } from "./redact.js";
import chalk from "chalk";
import type {
  Headers,
  RequestParams,
  ResponseType,
  FileUpload,
} from "./types.js";
import {
  DEFAULT_ENDPOINT,
  SDK_NAME,
  SDK_PLATFORM,
  SDK_LANGUAGE,
  SDK_VERSION,
  SDK_TITLE,
  EXECUTABLE_NAME,
} from "./constants.js";

// --- Transport resilience defaults (DX-103) --------------------------------

/** Overall per-request timeout (ms) before the request is aborted. */
const DEFAULT_TIMEOUT_MS = 30_000;
/** How long to wait for a TCP/TLS connection before giving up (ms). */
const CONNECT_TIMEOUT_MS = 10_000;
/** Maximum number of *retries* (so up to N+1 total attempts) for a request. */
const DEFAULT_MAX_RETRIES = 3;
/** Base delay for exponential backoff (ms). */
const RETRY_BASE_DELAY_MS = 300;
/** Ceiling for a single backoff wait (ms). */
const RETRY_MAX_DELAY_MS = 5_000;
/** Ceiling for an honored `Retry-After` wait (ms) — never block indefinitely. */
const RETRY_AFTER_MAX_MS = 60_000;

/**
 * Methods safe to retry automatically: they have no side effects (GET/HEAD) or
 * are idempotent by spec (PUT/DELETE). POST/PATCH are intentionally excluded so
 * a retry never risks duplicating a create/mutation the gateway already applied.
 */
/** A value as one form field: strings as they are, everything else as JSON. */
export function formValue(value: unknown): string {
  if (typeof value === "string") return value;
  if (
    typeof value === "number" ||
    typeof value === "boolean" ||
    typeof value === "bigint"
  ) {
    return String(value);
  }
  return JSONBig.stringify(value);
}

/**
 * Adds a query parameter as the OpenAPI document serializes it (`style`,
 * `explode`): `form` (the default) repeats an exploded array (`a=1&a=2`) and
 * spreads an exploded object (`x=1&y=2`), unexploded they become one
 * comma-separated value; `spaceDelimited` and `pipeDelimited` join arrays;
 * `deepObject` writes `a[x]=1`. `json` sends the value as JSON.
 */
/**
 * A path parameter as the OpenAPI document serializes it: `simple` (`a,b`),
 * `label` (`.a,b`, exploded `.a.b`) or `matrix` (`;id=a,b`, exploded
 * `;id=a;id=b`). Values are percent-encoded, delimiters are not.
 */
export function pathValue(
  value: unknown,
  style: string = "simple",
  explode: boolean = false,
  name: string = "",
): string {
  const enc = (v: unknown): string =>
    encodeURIComponent(
      v === null ? "" : typeof v === "object" ? JSONBig.stringify(v) : String(v),
    );
  const prefix = style === "matrix" ? ";" : style === "label" ? "." : "";
  const joiner = explode && style === "label" ? "." : ",";
  if (Array.isArray(value)) {
    if (style === "matrix") {
      return explode
        ? value.map((v) => `;${name}=${enc(v)}`).join("")
        : `;${name}=${value.map(enc).join(",")}`;
    }
    return prefix + value.map(enc).join(joiner);
  }
  if (value !== null && typeof value === "object") {
    const entries = Object.entries(value).filter(([, v]) => v !== undefined);
    if (style === "matrix") {
      return explode
        ? entries.map(([k, v]) => `;${enc(k)}=${enc(v)}`).join("")
        : `;${name}=${entries.map(([k, v]) => `${enc(k)},${enc(v)}`).join(",")}`;
    }
    return (
      prefix +
      (explode
        ? entries.map(([k, v]) => `${enc(k)}=${enc(v)}`).join(joiner)
        : entries.map(([k, v]) => `${enc(k)},${enc(v)}`).join(","))
    );
  }
  return style === "matrix" ? `;${name}=${enc(value)}` : prefix + enc(value);
}

/** The base URL of an operation with its own `servers`. */
export function serverBase(endpoint: string, server: string): string {
  return new URL(server, endpoint.endsWith("/") ? endpoint : endpoint + "/")
    .toString()
    .replace(/\/$/, "");
}

/** One node of an XML body's shape (from the schema's `xml` objects). */
export type XmlNode = {
  /** The type: object, array, string, integer, number, boolean or any. */
  t?: string;
  /** The element or attribute name (`xml.name`). */
  n?: string;
  /** The namespace (`xml.namespace`). */
  ns?: string;
  /** The prefix (`xml.prefix`). */
  p?: string;
  /** The node kind (`xml.nodeType`, `xml.attribute`): element, attribute, text, cdata or none. */
  k?: string;
  /** Whether a list is wrapped in an element of its own (`xml.wrapped`). */
  w?: boolean;
  /** A component in `defs`. */
  ref?: string;
  props?: { [key: string]: XmlNode };
  items?: XmlNode;
  /** Whether an object takes keys beyond its properties. */
  ap?: boolean;
};

/** How an XML body maps onto its schema. */
export type XmlShape = { root: XmlNode; defs?: { [name: string]: XmlNode } };

/** One element of a parsed XML document. */
export type XmlElement = { name: string; attrs: { [name: string]: string }; children: XmlElement[]; text: string };

/**
* A value as an XML document, shaped by its schema's `xml` object:
* element and attribute names, wrapped lists, namespaces and prefixes,
* text and CDATA nodes (3.2 `nodeType`).
*/
export function toXml(value: unknown, shape: XmlShape): string {
  const defs = shape.defs ?? {};
  const resolve = (node: XmlNode): XmlNode => (node.ref ? { ...defs[node.ref], ...node, ref: undefined } : node);
  // Entities are spelled out at run time: a literal one in generated source reads as a templating bug.
  const entity = (name: string): string => '&' + name + ';';
  const esc = (text: string): string => text.replace(/&/g, entity('amp')).replace(/</g, entity('lt')).replace(/>/g, entity('gt')).replace(/"/g, entity('quot'));
  const scalar = (v: unknown): string => (v === null || typeof v === 'undefined' ? '' : typeof v === 'object' ? JSONBig.stringify(v) : String(v));
  const qname = (node: XmlNode, name: string): string => (node.p ? `${node.p}:` : '') + (node.n ?? name);
  const xmlns = (node: XmlNode): string => (node.ns ? ` xmlns${node.p ? `:${node.p}` : ''}="${esc(node.ns)}"` : '');
  const cdata = (text: string): string => `<![CDATA[${text.split(']]>').join(']]]]><![CDATA[>')}]]>`;
  // An object's attributes and content; a `none` property adds its own here.
  const inner = (v: Record<string, unknown>, node: XmlNode, declared: { [prefix: string]: string } = {}): [string, string] => {
    let attrs = '';
    let body = '';
    const props = node.props ?? {};
    for (const [key, raw] of Object.entries(props)) {
      const pv = v[key];
      if (typeof pv === 'undefined' || pv === null) {
        continue;
      }
      const prop = resolve(raw);
      if (prop.k === 'attribute') {
        // A namespaced attribute needs a prefix bound on its element.
        let name = qname(prop, key);
        if (prop.ns) {
          let prefix = prop.p ?? 'ns';
          while ((declared[prefix] ?? (node.p === prefix ? node.ns : undefined) ?? prop.ns) !== prop.ns) {
            prefix += '1';
          }
          if (declared[prefix] === undefined && !(node.p === prefix && node.ns === prop.ns)) {
            attrs += ` xmlns:${prefix}="${esc(prop.ns)}"`;
          }
          declared[prefix] = prop.ns;
          name = `${prefix}:${prop.n ?? key}`;
        }
        attrs += ` ${name}="${esc(Array.isArray(pv) ? pv.map(scalar).join(' ') : scalar(pv))}"`;
      } else if (prop.k === 'text') {
        body += esc(scalar(pv));
      } else if (prop.k === 'cdata') {
        body += cdata(scalar(pv));
      } else if (prop.k === 'none' && prop.t !== 'array' && typeof pv === 'object') {
        const [a, b] = inner(pv as Record<string, unknown>, prop, declared);
        attrs += a;
        body += b;
      } else {
        body += write(pv, raw, key);
      }
    }
    if (!node.props || node.ap) {
      for (const [key, pv] of Object.entries(v)) {
        if (!Object.prototype.hasOwnProperty.call(props, key)) {
          body += write(pv, { t: 'any' }, key);
        }
      }
    }
    return [attrs, body];
  };
  const write = (v: unknown, raw: XmlNode, name: string, top = false): string => {
    const node = resolve(raw);
    if (typeof v === 'undefined') {
      return '';
    }
    if (node.t === 'array' || Array.isArray(v)) {
      const list = Array.isArray(v) ? v : [v];
      const item = node.items ?? { t: 'any' };
      // A list is a run of item elements; wrapped, inside one element
      // named like the list (a document always has one root).
      if (node.w || node.k === 'element' || top) {
        const own = node.n ?? name;
        const tag = qname(node, own);
        return `<${tag}${xmlns(node)}>${list.map((x) => write(x, item, own)).join('')}</${tag}>`;
      }
      return list.map((x) => write(x, item, name)).join('');
    }
    const tag = qname(node, name);
    if (v !== null && typeof v === 'object' && (node.t === 'object' || node.t === 'any')) {
      const [attrs, body] = inner(v as Record<string, unknown>, node);
      return `<${tag}${xmlns(node)}${attrs}>${body}</${tag}>`;
    }
    return `<${tag}${xmlns(node)}>${node.k === 'cdata' ? cdata(scalar(v)) : esc(scalar(v))}</${tag}>`;
  };
  return '<?xml version="1.0" encoding="UTF-8"?>' + write(value, shape.root, shape.root.n ?? 'root', true);
}

/**
* An XML document read into its schema's shape (the reverse of toXml):
* typed values, lists from repeated or wrapped elements, attributes and
* text nodes. Elements match by local name, whatever their prefix.
*/
export function fromXml(text: string, shape: XmlShape): unknown {
  const defs = shape.defs ?? {};
  const resolve = (node: XmlNode): XmlNode => (node.ref ? { ...defs[node.ref], ...node, ref: undefined } : node);
  const local = (name: string): string => name.slice(name.indexOf(':') + 1);
  const named = (el: XmlElement, name: string): XmlElement[] => el.children.filter((c) => local(c.name) === local(name));
  const coerce = (s: string, node: XmlNode): unknown => {
    if (node.t === 'integer' || node.t === 'number') {
      return s.trim() === '' ? null : Number(s);
    }
    if (node.t === 'boolean') {
      return s.trim() === 'true' || s.trim() === '1';
    }
    return s;
  };
  const generic = (el: XmlElement): unknown => {
    const attrs = Object.entries(el.attrs).filter(([k]) => k !== 'xmlns' && !k.startsWith('xmlns:'));
    if (el.children.length === 0 && attrs.length === 0) {
      return el.text;
    }
    const out: Record<string, unknown> = {};
    for (const [k, v] of attrs) {
      out[local(k)] = v;
    }
    // Attributes and text: the text is kept under `#text`.
    if (el.children.length === 0 && el.text.trim() !== '') {
      out['#text'] = el.text;
    }
    for (const c of el.children) {
      const k = local(c.name);
      const v = generic(c);
      out[k] = Object.prototype.hasOwnProperty.call(out, k) ? ([] as unknown[]).concat(out[k], v) : v;
    }
    return out;
  };
  const fill = (el: XmlElement, node: XmlNode, out: Record<string, unknown>): void => {
    for (const [key, raw] of Object.entries(node.props ?? {})) {
      const prop = resolve(raw);
      const name = prop.n ?? key;
      if (prop.k === 'attribute') {
        const attr = Object.keys(el.attrs).find((k) => local(k) === local(name));
        if (attr !== undefined) {
          const item = resolve(prop.items ?? { t: 'string' });
          out[key] = prop.t === 'array' ? el.attrs[attr].split(/\s+/).filter(Boolean).map((x) => coerce(x, item)) : coerce(el.attrs[attr], prop);
        }
      } else if (prop.k === 'text' || prop.k === 'cdata') {
        out[key] = coerce(el.text, prop);
      } else if (prop.t === 'array') {
        const item = prop.items ?? { t: 'any' };
        const wrapped = prop.w || prop.k === 'element';
        const holder = wrapped ? named(el, name)[0] : el;
        const items = holder ? named(holder, resolve(item).n ?? (wrapped ? name : key)) : [];
        if (wrapped ? holder : items.length > 0) {
          out[key] = items.map((c) => read(c, item));
        }
      } else if (prop.k === 'none' && prop.t === 'object') {
        const nested: Record<string, unknown> = {};
        fill(el, prop, nested);
        out[key] = nested;
      } else {
        const child = named(el, name)[0];
        if (child) {
          out[key] = read(child, raw);
        }
      }
    }
  };
  const read = (el: XmlElement, raw: XmlNode): unknown => {
    const node = resolve(raw);
    if (node.t === 'array') {
      const item = node.items ?? { t: 'any' };
      const itemName = resolve(item).n;
      return (itemName ? named(el, itemName) : el.children).map((c) => read(c, item));
    }
    if (node.t === 'object' && node.props) {
      const out: Record<string, unknown> = {};
      fill(el, node, out);
      if (node.ap) {
        for (const c of el.children) {
          const k = local(c.name);
          if (!Object.prototype.hasOwnProperty.call(node.props ?? {}, k) && !Object.prototype.hasOwnProperty.call(out, k)) {
            out[k] = generic(c);
          }
        }
      }
      return out;
    }
    if (node.t === 'object' || node.t === 'any') {
      return generic(el);
    }
    return coerce(el.text, node);
  };
  return read(parseXml(text), shape.root);
}

/**
* A small, non-validating XML parser: elements, attributes, text, CDATA
* and character references; the declaration, comments, processing
* instructions and a DOCTYPE are skipped. Returns the document element.
*/
export function parseXml(text: string): XmlElement {
  const entities: { [name: string]: string } = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
  const decode = (s: string): string => s.replace(/&(#x[0-9a-fA-F]+|#[0-9]+|[A-Za-z]+);/g, (m, e: string) => (e[0] === '#' ? String.fromCodePoint(e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10)) : entities[e] ?? m));
  const doc: XmlElement = { name: '', attrs: {}, children: [], text: '' };
  const stack: XmlElement[] = [doc];
  let i = 0;
  while (i < text.length) {
    const top = stack[stack.length - 1];
    const lt = text.indexOf('<', i);
    if (lt < 0) {
      top.text += decode(text.slice(i));
      break;
    }
    top.text += decode(text.slice(i, lt));
    const skip = (open: string, close: string): boolean => {
      if (!text.startsWith(open, lt)) {
        return false;
      }
      const end = text.indexOf(close, lt + open.length);
      if (open === '<![CDATA[') {
        top.text += text.slice(lt + open.length, end < 0 ? text.length : end);
      }
      i = end < 0 ? text.length : end + close.length;
      return true;
    };
    if (skip('<!--', '-->') || skip('<![CDATA[', ']]>') || skip('<?', '?>')) {
      continue;
    }
    if (text.startsWith('<!', lt)) {
      // A DOCTYPE, with an internal subset in brackets when it has one.
      const bracket = text.indexOf('[', lt);
      const close = text.indexOf('>', lt);
      i = bracket >= 0 && bracket < close ? text.indexOf(']>', bracket) + 2 : close + 1;
      if (i <= lt) {
        break;
      }
      continue;
    }
    let end = lt + 1;
    let quote = '';
    while (end < text.length && (quote !== '' || text[end] !== '>')) {
      if (quote === '' && (text[end] === '"' || text[end] === "'")) {
        quote = text[end];
      } else if (text[end] === quote) {
        quote = '';
      }
      end++;
    }
    const tag = text.slice(lt + 1, end);
    i = end + 1;
    if (tag.startsWith('/')) {
      if (stack.length > 1) {
        stack.pop();
      }
      continue;
    }
    const closed = tag.endsWith('/');
    const body = closed ? tag.slice(0, -1) : tag;
    const name = /^[^\s/>]+/.exec(body)?.[0] ?? '';
    const el: XmlElement = { name, attrs: {}, children: [], text: '' };
    const attribute = /([^\s=]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;
    const rest = body.slice(name.length);
    for (let m = attribute.exec(rest); m !== null; m = attribute.exec(rest)) {
      el.attrs[m[1]] = decode(m[2] ?? m[3] ?? '');
    }
    top.children.push(el);
    if (!closed) {
      stack.push(el);
    }
  }
  return doc.children[0] ?? doc;
}

/**
 * Reads a streamed body item by item: Server-Sent Events (`sse`: `data`,
 * and `event`, `id`, `retry` when sent) or one JSON value per line (`jsonl`,
 * also NDJSON and JSON text sequences).
 */
export async function readStream(
  body: AsyncIterable<Uint8Array>,
  format: "sse" | "jsonl",
  onItem: (item: unknown) => void,
): Promise<void> {
  const decoder = new TextDecoder();
  let buffer = "";
  let event: Record<string, string | number> = {};
  let data: string[] = [];
  let pending = false;
  const line = (text: string): void => {
    if (format === "jsonl") {
      const item = text.split("\u001e").join("").trim();
      if (item !== "") onItem(JSONBig.parse(item));
      return;
    }
    if (text === "") {
      if (pending) onItem({ ...event, data: data.join("\n") });
      event = {};
      data = [];
      pending = false;
      return;
    }
    if (text.startsWith(":")) return;
    const colon = text.indexOf(":");
    const field = colon < 0 ? text : text.slice(0, colon);
    const value = colon < 0 ? "" : text.slice(colon + 1).replace(/^ /, "");
    if (field === "data") {
      data.push(value);
      pending = true;
    } else if (field === "event" || field === "id") {
      event[field] = value;
      pending = true;
    } else if (field === "retry" && /^\d+$/.test(value)) {
      event.retry = Number(value);
    }
  };
  const drain = (done: boolean): void => {
    for (;;) {
      const match = /\r\n|\r|\n/.exec(buffer);
      // A trailing CR may be the first half of a CRLF.
      if (!match || (!done && match[0] === "\r" && match.index === buffer.length - 1)) {
        return;
      }
      const text = buffer.slice(0, match.index);
      buffer = buffer.slice(match.index + match[0].length);
      line(text);
    }
  };
  for await (const chunk of body) {
    buffer += decoder.decode(chunk, { stream: true });
    drain(false);
  }
  buffer += decoder.decode();
  drain(true);
  if (buffer !== "") line(buffer);
  line("");
}

/** fetch() refuses TRACE (a forbidden method); undici's request() sends it. */
async function traceRequest(
  url: string,
  headers: Headers,
  dispatcher: Agent,
): Promise<UndiciResponse> {
  const res = await undiciRequest(url, { method: "TRACE", headers, dispatcher });
  const out = new UndiciHeaders();
  for (const [name, value] of Object.entries(res.headers)) {
    for (const one of Array.isArray(value) ? value : [value]) {
      if (one !== undefined) out.append(name, String(one));
    }
  }
  const body = await res.body.arrayBuffer();
  return new UndiciResponse(
    [204, 205, 304].includes(res.statusCode) ? null : body,
    { status: res.statusCode, headers: out },
  );
}

/** A query pair; a third `true` keeps reserved characters (`allowReserved`). */
export type QueryPair = [string, string] | [string, string, boolean];

/** The URL as sent: `reserved` parameters keep RFC 3986 reserved characters. */
export function serializeUrl(url: URL, reserved: Set<string>): string {
  if (reserved.size === 0) return url.toString();
  const pairs: string[] = [];
  url.searchParams.forEach((value, key) => {
    pairs.push(
      reserved.has(key)
        ? `${encodeURIComponent(key)}=${encodeURI(value).replace(/%5B/g, "[").replace(/%5D/g, "]")}`
        : new URLSearchParams([[key, value]]).toString(),
    );
  });
  return `${url.origin}${url.pathname}${pairs.length ? "?" + pairs.join("&") : ""}${url.hash}`;
}

/**
 * A multipart part with its own `encoding.contentType`: the value as a blob
 * of that type (JSON for a JSON type, text otherwise). A file keeps its type.
 */
export function part(value: unknown, type: string): unknown {
  if (value === undefined || value === null) return value;
  if (value instanceof Blob) return { [PART]: true, content: value, type };
  if (typeof value === "object" && (value as FileUpload).type === "file") {
    const upload = value as FileUpload;
    return { [PART]: true, content: upload.file, filename: upload.filename, type };
  }
  const json = /[/+]json\b/.test(type);
  const text = typeof value === "string" && !json ? value : json ? JSONBig.stringify(value) : String(value);
  return { [PART]: true, content: text, type };
}

/** Marks a value wrapped by part(). */
export const PART = Symbol("part");

/** Marks a value wrapped by formField(). */
export const FORM_FIELD = Symbol("formField");

/** A url-encoded field with its own `encoding.style` / `explode`. */
export function formField(value: unknown, style: string, explode: boolean): unknown {
  return value === undefined ? value : { [FORM_FIELD]: true, value, style, explode };
}

/**
 * A multipart body built part by part, for what FormData cannot say: a
 * part's own Content-Type without a file name (a JSON object, a part with
 * `encoding.contentType`).
 */
function multipartBody(params: Record<string, unknown>): { body: Blob; type: string } {
  const boundary =
    "----revenexx" +
    Array.from({ length: 24 }, () => Math.floor(Math.random() * 16).toString(16)).join("");
  const chunks: (string | Blob)[] = [];
  const quote = (v: string): string =>
    v.replace(/"/g, "%22").replace(/\r/g, "%0D").replace(/\n/g, "%0A");
  const add = (name: string, content: string | Blob, type?: string, filename?: string): void => {
    chunks.push(
      `--${boundary}\r\nContent-Disposition: form-data; name="${quote(name)}"${filename !== undefined ? `; filename="${quote(filename)}"` : ""}\r\n${type ? `Content-Type: ${type}\r\n` : ""}\r\n`,
      content,
      "\r\n",
    );
  };
  const one = (name: string, value: unknown): void => {
    const marked = value as { [PART]?: boolean; content: string | Blob; type: string; filename?: string };
    if (value && typeof value === "object" && marked[PART]) {
      add(name, marked.content, marked.type, marked.content instanceof Blob ? (marked.filename ?? (marked.content as File).name ?? name) : undefined);
    } else if (value instanceof Blob) {
      add(name, value, value.type || "application/octet-stream", (value as File).name ?? name);
    } else if (value && typeof value === "object" && (value as FileUpload).type === "file") {
      const upload = value as FileUpload;
      add(name, upload.file as Blob, (upload.file as Blob).type || "application/octet-stream", upload.filename);
    } else if (value !== null && typeof value === "object") {
      // A complex value is sent as JSON, typed so (the spec's default).
      add(name, JSONBig.stringify(value), "application/json");
    } else {
      add(name, formValue(value));
    }
  };
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined) continue;
    if (Array.isArray(value)) value.forEach((item) => one(`${key}[]`, item));
    else one(key, value);
  }
  chunks.push(`--${boundary}--\r\n`);
  return { body: new Blob(chunks), type: `multipart/form-data; boundary=${boundary}` };
}

export function appendQuery(
  pairs: QueryPair[],
  name: string,
  value: unknown,
  style: string = "form",
  explode: boolean = true,
  json: boolean = false,
  allowReserved: boolean = false,
): void {
  if (value === undefined) return;
  if (allowReserved) {
    const own: QueryPair[] = [];
    appendQuery(own, name, value, style, explode, json);
    for (const [key, v] of own) pairs.push([key, v, true]);
    return;
  }
  if (json) {
    pairs.push([name, JSONBig.stringify(value)]);
    return;
  }
  const scalar = (v: unknown): string =>
    v === null ? "" : typeof v === "object" ? JSONBig.stringify(v) : String(v);
  if (Array.isArray(value)) {
    if (style === "form" && explode) {
      for (const item of value) pairs.push([name, scalar(item)]);
      return;
    }
    const separator =
      style === "spaceDelimited"
        ? " "
        : style === "pipeDelimited"
          ? "|"
          : style === "tabDelimited"
            ? "\t"
            : ",";
    pairs.push([name, value.map(scalar).join(separator)]);
    return;
  }
  if (value !== null && typeof value === "object") {
    const entries = Object.entries(value).filter(([, v]) => v !== undefined);
    if (style === "deepObject") {
      for (const [key, v] of entries) pairs.push([`${name}[${key}]`, scalar(v)]);
      return;
    }
    if (explode) {
      for (const [key, v] of entries) pairs.push([key, scalar(v)]);
      return;
    }
    pairs.push([name, entries.map(([key, v]) => `${key},${scalar(v)}`).join(",")]);
    return;
  }
  pairs.push([name, scalar(value)]);
}

/** A path or header parameter in the `simple` style: arrays and objects comma-separated. */
export function simpleValue(
  value: unknown,
  explode: boolean = false,
  json: boolean = false,
): string {
  if (json) return JSONBig.stringify(value);
  if (Array.isArray(value)) return value.map((v) => String(v)).join(",");
  if (value !== null && typeof value === "object") {
    return Object.entries(value)
      .map(([k, v]) => (explode ? `${k}=${v}` : `${k},${v}`))
      .join(",");
  }
  return String(value);
}

const IDEMPOTENT_METHODS = new Set(["GET", "HEAD", "PUT", "DELETE", "OPTIONS"]);

/** Transient status codes worth retrying (on top of network errors). */
const RETRYABLE_STATUS = new Set([429, 502, 503, 504]);

const sleep = (ms: number): Promise<void> =>
  new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Parse a `Retry-After` header, which is either an integer number of seconds
 * or an HTTP-date. Returns the delay in ms (clamped), or null when absent /
 * unparseable so the caller falls back to exponential backoff.
 */
const parseRetryAfter = (value: string | null): number | null => {
  if (!value) return null;
  const seconds = Number(value);
  if (Number.isFinite(seconds)) {
    return Math.min(Math.max(seconds, 0) * 1000, RETRY_AFTER_MAX_MS);
  }
  const date = Date.parse(value);
  if (!Number.isNaN(date)) {
    return Math.min(Math.max(date - Date.now(), 0), RETRY_AFTER_MAX_MS);
  }
  return null;
};

/** Full-jitter exponential backoff: random in [0, min(cap, base·2^attempt)]. */
const backoffDelay = (attempt: number): number => {
  const ceiling = Math.min(
    RETRY_MAX_DELAY_MS,
    RETRY_BASE_DELAY_MS * 2 ** attempt,
  );
  return Math.floor(Math.random() * ceiling);
};

// --- Shared connection pool ------------------------------------------------

// A single module-level dispatcher keeps connections alive and pooled across
// every request instead of building (and discarding) an Agent per call. It's
// rebuilt only when the TLS verification mode (`selfSigned`) changes.
let sharedAgent: Agent | undefined;
let sharedAgentSelfSigned: boolean | undefined;

const getDispatcher = (selfSigned: boolean): Agent => {
  if (sharedAgent === undefined || sharedAgentSelfSigned !== selfSigned) {
    // Close the stale pool in the background; a rejection here is harmless.
    void sharedAgent?.close().catch(() => {});
    sharedAgent = new Agent({
      connect: {
        rejectUnauthorized: !selfSigned,
        timeout: CONNECT_TIMEOUT_MS,
      },
    });
    sharedAgentSelfSigned = selfSigned;
  }
  return sharedAgent;
};

/**
 * Error thrown for any failed gateway request.
 */
export class RevenexxException extends Error {
  code?: number | string;
  type: string;
  response: string;
  /** Gateway correlation id (`x-request-id`), when the response carried one. */
  requestId?: string;

  constructor(
    message: string,
    code?: number | string,
    type: string = "",
    response: string = "",
    requestId?: string,
  ) {
    super(message);
    this.name = "RevenexxException";
    this.code = code;
    this.type = type;
    this.response = response;
    this.requestId = requestId;
  }
}

/**
 * Map a failed request to a meaningful process exit code so scripts and CI can
 * branch on *why* a command failed instead of a blanket `1`. Keyed off the
 * numeric status carried on {@link RevenexxException.code}; falls back to `1`
 * for locally-raised or non-HTTP errors.
 *
 *   2  usage error (bad flags/args — raised by the arg parser, not here)
 *   4  authentication/authorization failure (401/403)
 *   5  not found (404)
 *   8  rate limited (429)
 *   1  generic failure (network, timeout, 5xx, everything else)
 */
export const exitCodeForError = (err: unknown): number => {
  const raw = (err as { code?: number | string })?.code;
  const status = typeof raw === "number" ? raw : Number(raw);
  if (!Number.isFinite(status)) return 1;
  if (status === 401 || status === 403) return 4;
  if (status === 404) return 5;
  if (status === 429) return 8;
  return 1;
};

class Client {
  private endpoint: string;
  headers: Headers;
  private selfSigned: boolean;
  private timeout: number;
  private retry: boolean;
  private debug: boolean;

  constructor() {
    this.endpoint = DEFAULT_ENDPOINT;
    this.selfSigned = false;
    this.timeout = DEFAULT_TIMEOUT_MS;
    this.retry = true;
    this.debug = false;
    this.headers = {
      "content-type": "",
      "x-sdk-name": SDK_NAME,
      "x-sdk-platform": SDK_PLATFORM,
      "x-sdk-language": SDK_LANGUAGE,
      "x-sdk-version": SDK_VERSION,
      "user-agent": `${SDK_TITLE}CLI/${SDK_VERSION} (${os.type()} ${os.version()}; ${os.arch()})`,
    };
  }



  /**
   * Set Tenant
   *
   * The tenant slug the request is scoped to. The API gateway requires this
   * header on every request.
   *
   * @param {string} tenant
   *
   * @return self
   */
  setTenant(tenant: string): this {
    this.addHeader("X-Revenexx-Tenant", tenant);
    return this;
  }

  /**
   * Set Market
   *
   * The active market slug to scope requests to, sent as the X-Revenexx-Market
   * header. Optional — omit it to see only global rows.
   *
   * @param {string} market
   *
   * @return self
   */
  setMarket(market: string): this {
    this.addHeader("X-Revenexx-Market", market);
    return this;
  }

  /**
   * Set Key
   *
   * Your secret API key
   *
   * @param {string} key
   *
   * @return self
   */
  setKey(key: string): this {
    this.addHeader("X-Revenexx-Api-Key", key);
    return this;
  }


  /**
   * Set Bearer token
   *
   * An OAuth2 / OIDC access token (e.g. from SSO sign-in), sent in the standard
   * `Authorization: Bearer` header — the header the gateway validates for JWT
   * auth (see sdk-generator PR #9). Adds the `Bearer ` prefix unless the caller
   * already supplied one.
   *
   * @param {string} token
   *
   * @return self
   */
  /**
   * A copy without credentials, for an operation that takes none
   * (`security: []`).
   */
  anonymous(): this {
    const copy = Object.assign(Object.create(Object.getPrototypeOf(this)), this);
    copy.headers = Object.fromEntries(
      Object.entries(this.headers).filter(
        ([key]) => !["x-revenexx-api-key", "authorization"].includes(key.toLowerCase()),
      ),
    );
    return copy;
  }

  setBearer(token: string): this {
    const value = token.toLowerCase().startsWith("bearer ")
      ? token
      : `Bearer ${token}`;
    this.addHeader("Authorization", value);
    return this;
  }



  /**
   * Set self signed.
   *
   * @param {bool} status
   *
   * @return this
   */
  setSelfSigned(status: boolean): this {
    this.selfSigned = status;
    return this;
  }

  /**
   * True for hosts where cleartext `http://` is acceptable during local
   * development (loopback interfaces never leave the machine).
   */
  static isLoopbackHost(hostname: string): boolean {
    const host = hostname.replace(/^\[|\]$/g, "").toLowerCase();
return (
  host === "localhost" ||
  host === "::1" ||
  /^127(?:\.\d{1,3}){3}$/.test(host)
);
  }

  /**
   * Set endpoint.
   *
   * @param {string} endpoint
   *
   * @return this
   */
  getEndpoint(): string {
    return this.endpoint;
  }

  setEndpoint(endpoint: string): this {
    let url: URL;
    try {
      url = new URL(endpoint);
    } catch {
      throw new RevenexxException("Invalid endpoint URL: " + endpoint);
    }

    if (url.protocol !== "http:" && url.protocol !== "https:") {
      throw new RevenexxException("Invalid endpoint URL: " + endpoint);
    }

    // Refuse cleartext `http://` to a remote host: the API key and
    // `Authorization: Bearer` JWT would travel unencrypted. Loopback hosts are
    // allowed for local development; self-hosted deployments should use
    // `https://` (pair with `--self-signed` for a self-signed certificate).
    // `REVENEXX_ALLOW_CLEARTEXT=1` is an explicit opt-out for trusted private
    // networks (and the test harness) that reach the API over plain http://.
    const allowCleartext = process.env.REVENEXX_ALLOW_CLEARTEXT === "1";
    if (
      url.protocol === "http:" &&
      !Client.isLoopbackHost(url.hostname) &&
      !allowCleartext
    ) {
      throw new RevenexxException(
        `Refusing to use insecure endpoint '${endpoint}': credentials would be sent in cleartext over http://. Use https:// (self-hosted setups can pair it with --self-signed), or a loopback host such as http://localhost for local development. Set REVENEXX_ALLOW_CLEARTEXT=1 to override on a trusted private network.`,
      );
    }

    this.endpoint = endpoint;
    return this;
  }

  /**
   * Set the per-request timeout in milliseconds. A request that exceeds this is
   * aborted with a clear "timed out" error rather than hanging indefinitely.
   *
   * @param {number} ms
   *
   * @return this
   */
  setTimeout(ms: number): this {
    if (Number.isFinite(ms) && ms > 0) {
      this.timeout = ms;
    }
    return this;
  }

  /**
   * Enable or disable automatic retries (bounded exponential backoff with
   * jitter for idempotent requests, honoring `Retry-After`). On by default.
   *
   * @param {boolean} enabled
   *
   * @return this
   */
  setRetry(enabled: boolean): this {
    this.retry = enabled;
    return this;
  }

  /**
   * Enable redacted HTTP debug logging (request line, status, duration,
   * request id) to stderr. Off by default.
   *
   * @param {boolean} enabled
   *
   * @return this
   */
  setDebug(enabled: boolean): this {
    this.debug = enabled;
    return this;
  }

  /**
   * @param {string} key
   * @param {string} value
   */
  addHeader(key: string, value: string): this {
    this.headers[key.toLowerCase()] = value;
    return this;
  }

  async call<T = unknown>(
    method: string,
    path: string = "",
    headers: Headers = {},
    // undefined: no body given (an omitted optional body sends nothing but JSON's {}).
    params?: unknown,
    responseType: ResponseType = "json",
    query: QueryPair[] = [],
  ): Promise<T> {
    const mergedHeaders: Headers = { ...this.headers, ...headers };
    // An operation with its own server passes an absolute URL.
    const url = new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(path) ? path : this.endpoint + path);
    const reserved = new Set<string>();
    for (const [name, value, allowReserved] of query) {
      url.searchParams.append(name, value);
      if (allowReserved) reserved.add(name);
    }

    let body: FormData | string | Uint8Array | undefined = undefined;
    const contentType = String(mergedHeaders["content-type"] ?? "")
      .split(";")[0]
      .trim()
      .toLowerCase();
    const upper = method.toUpperCase();

    if (upper === "GET" || upper === "HEAD") {
      if (params && typeof params === "object" && !Array.isArray(params)) {
        for (const [key, value] of Object.entries(
          Client.flatten(params as RequestParams),
        )) {
          url.searchParams.append(key, String(value));
        }
      }
    } else if (
      contentType === "multipart/form-data" &&
      Object.values((params ?? {}) as Record<string, unknown>).some((v) =>
        (Array.isArray(v) ? v : [v]).some(
          (i) =>
            i !== null &&
            typeof i === "object" &&
            !(i instanceof Blob) &&
            (i as FileUpload).type !== "file",
        ),
      )
    ) {
      const built = multipartBody((params ?? {}) as Record<string, unknown>);
      body = new Uint8Array(await built.body.arrayBuffer());
      mergedHeaders["content-type"] = built.type;
    } else if (contentType === "multipart/form-data") {
      delete mergedHeaders["content-type"];
      const formData = new FormData();
      const isFile = (v: unknown): boolean =>
        v instanceof Blob ||
        (!!v && typeof v === "object" && (v as FileUpload).type === "file");
      const appendFile = (key: string, v: unknown): void => {
        if (v instanceof Blob) {
          formData.append(key, v, (v as File).name ?? key);
        } else {
          const upload = v as FileUpload;
          formData.append(key, upload.file as Blob, upload.filename);
        }
      };

      for (const [key, value] of Object.entries(
        (params ?? {}) as RequestParams,
      )) {
        if (value === undefined) {
          continue;
        }
        if (isFile(value)) {
          appendFile(key, value);
        } else if (Array.isArray(value)) {
          // name[] per value, as multipartBody() sends it: a PHP service
          // keeps only the last of several parts that share a plain name.
          for (const item of value) {
            if (isFile(item)) {
              appendFile(`${key}[]`, item);
            } else {
              formData.append(`${key}[]`, formValue(item));
            }
          }
        } else {
          formData.append(key, formValue(value));
        }
      }

      // Encoded once, with the boundary its content-type names. Handed to
      // fetch as FormData, undici 5 encodes it again for a 307/308 redirect
      // under a new boundary but keeps the first content-type, so the server
      // could not read the upload it was sent again.
      const encoded = new UndiciResponse(formData);
      mergedHeaders["content-type"] = encoded.headers.get("content-type") ?? "multipart/form-data";
      body = new Uint8Array(await encoded.arrayBuffer());
    } else if (contentType === "application/x-www-form-urlencoded") {
      const pairs: [string, string][] = [];
      for (const [key, value] of Object.entries(
        (params ?? {}) as RequestParams,
      )) {
        const field = value as { [FORM_FIELD]?: boolean; value: unknown; style: string; explode: boolean };
        if (value && typeof value === "object" && field[FORM_FIELD]) {
          appendQuery(pairs, key, field.value, field.style, field.explode);
        } else {
          appendQuery(pairs, key, value);
        }
      }
      body = new URLSearchParams(pairs).toString();
    } else if (params !== undefined && /^application\/(jsonl|x-ndjson|x-jsonlines|jsonlines|json-seq)$|\+(jsonl|json-seq)$/.test(contentType)) {
      // One JSON value per line (a JSON text sequence starts each with RS).
      const prefix = contentType.endsWith("json-seq") ? "\u001e" : "";
      body =
        (Array.isArray(params) ? params : [params])
          .map((item) => prefix + JSONBig.stringify(item))
          .join("\n") + "\n";
    } else if (
      contentType === "application/json" ||
      contentType.endsWith("+json") ||
      contentType.endsWith("/json")
    ) {
      body = JSONBig.stringify(params ?? {});
    } else if (
      contentType.startsWith("text/") ||
      contentType.endsWith("+xml") ||
      contentType === "application/xml"
    ) {
      if (params !== undefined) {
        body = String(params);
      }
    } else if (contentType !== "" && params !== undefined) {
      // Raw bytes: a file (its own type, when it has one, is the
      // Content-Type), bytes or a string.
      if (params instanceof Blob) {
        if (params.type) {
          mergedHeaders["content-type"] = params.type;
        }
        body = new Uint8Array(await params.arrayBuffer());
      } else if (params instanceof Uint8Array || typeof params === "string") {
        body = params;
      } else {
        body = String(params);
      }
    }

    const upperMethod = method.toUpperCase();
    // Only auto-retry requests that are safe to replay: idempotent methods
    // whose body can be re-sent (a consumed FormData stream cannot). POST/PATCH
    // are excluded so a retry never risks duplicating an applied mutation.
    const bodyReplayable = !(body instanceof FormData);
    const maxRetries =
      this.retry && IDEMPOTENT_METHODS.has(upperMethod) && bodyReplayable
        ? DEFAULT_MAX_RETRIES
        : 0;

    let response: Awaited<ReturnType<typeof fetch>> | undefined = undefined;
    // Spinner is a no-op unless the CLI entry point enabled it (library
    // consumers and piped/non-TTY runs never see it). Kept up across retries.
    const stopSpinner = startRequestSpinner(`${upperMethod} ${path}`);
    try {
      for (let attempt = 0; ; attempt++) {
        const startedAt = Date.now();
        // The timeout bounds the whole request, except that a streamed reply
        // (SSE, JSON Lines) is bounded only until its headers arrive.
        const streamed = responseType === "sse" || responseType === "jsonl";
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(new DOMException(`timed out after ${this.timeout}ms`, "TimeoutError")), this.timeout);
        try {
          response = upperMethod === "TRACE"
            ? await traceRequest(serializeUrl(url, reserved), mergedHeaders, getDispatcher(this.selfSigned))
            : await fetch(serializeUrl(url, reserved), {
            method: upperMethod,
            headers: mergedHeaders,
            body,
            // Bound every request so a slow/black-holed gateway can't hang
            // the CLI forever; aborts with a TimeoutError we translate below.
            signal: controller.signal,
            // One pooled dispatcher, reused across requests (see getDispatcher).
            dispatcher: getDispatcher(this.selfSigned),
          });
        } catch (error) {
          clearTimeout(timer);
          const err = error as Error;
          const timedOut =
            err.name === "TimeoutError" || err.name === "AbortError";
          this.logDebug(
            upperMethod,
            path,
            timedOut ? "timeout" : "network-error",
            Date.now() - startedAt,
          );
          // Retry transient network failures for replayable idempotent requests
          // (a timeout is deliberate, not transient — surface it immediately).
          if (!timedOut && attempt < maxRetries) {
            await sleep(backoffDelay(attempt));
            continue;
          }
          if (timedOut) {
            throw new RevenexxException(
              `Request timed out after ${this.timeout}ms (${upperMethod} ${path}). Increase the limit with --request-timeout, or check your connection and the endpoint.`,
            );
          }
          throw new RevenexxException(err.message);
        }

        if (streamed) {
          clearTimeout(timer);
        } else {
          // Reading the body stays bounded; the timer is dropped once it is read.
          timer.unref?.();
        }
        const requestId = response.headers.get("x-request-id") ?? undefined;
        this.logDebug(
          upperMethod,
          path,
          String(response.status),
          Date.now() - startedAt,
          requestId,
        );

        // Retry transient statuses; honor Retry-After on 429/503, else back off.
        if (attempt < maxRetries && RETRYABLE_STATUS.has(response.status)) {
          const retryAfter = parseRetryAfter(
            response.headers.get("retry-after"),
          );
          const delay = retryAfter ?? backoffDelay(attempt);
          // Drain the body so the pooled connection is freed for reuse.
          await response.arrayBuffer().catch(() => {});
          await sleep(delay);
          continue;
        }
        break;
      }
    } finally {
      stopSpinner();
    }

    // The loop either assigns `response` and breaks, or throws — so it is set.
    const res = response as Awaited<ReturnType<typeof fetch>>;
    const requestId = res.headers.get("x-request-id") ?? undefined;

    if (res.status >= 400) {
      const text = await res.text();
      let json: { message?: string; code?: number; type?: string } | undefined =
        undefined;
      try {
        json = JSON.parse(text);
      } catch (_error) {
        throw new RevenexxException(text, res.status, "", text, requestId);
      }

      if (
        path !== "/account" &&
        json.code === 401 &&
        json.type === "user_more_factors_required"
      ) {
        console.log(`${chalk.cyan("ℹ")} Unusable account found, removing...`);

        const current = globalConfig.getCurrentSession();
        globalConfig.setCurrentSession("");
        globalConfig.removeSession(current);
      }

      const isUnauthorized =
        json.code === 401 &&
        json.type === "general_unauthorized_scope" &&
        typeof json.message === "string" &&
        /role:\s*guests/i.test(json.message);

      if (isUnauthorized) {
        throw new RevenexxException(
          `You are not authenticated. Run '${EXECUTABLE_NAME} login' to authenticate and try again.`,
          json.code,
          json.type,
          text,
          requestId,
        );
      }

      throw new RevenexxException(
        json.message || text,
        json.code,
        json.type,
        text,
        requestId,
      );
    }

    if ((responseType === "sse" || responseType === "jsonl") && res.body) {
      // A streamed response: one JSON line per item on stdout, as it arrives.
      await readStream(res.body, responseType, (item) => {
        process.stdout.write(JSONBig.stringify(item) + "\n");
      });
      return undefined as T;
    }

    if (responseType === "arraybuffer") {
      const data = await res.arrayBuffer();
      return data as T;
    }

    if (responseType === "text") {
      return (await res.text()) as T;
    }

    const cookies = res.headers.getSetCookie();
    if (cookies && cookies.length > 0) {
      for (const cookie of cookies) {
        if (cookie.startsWith("a_session_console=")) {
          globalConfig.setCookie(cookie);
        }
      }
    }

    const text = await res.text();
    let json: T | undefined = undefined;
    try {
      json = JSONBig.parse(text);
    } catch (_error) {
      return text as T;
    }
    return json as T;
  }

  /**
   * Redacted, opt-in HTTP debug line on stderr (request line, status/outcome,
   * duration, and gateway request id). Everything is passed through
   * redactSecrets so auth material in the path can never leak.
   */
  private logDebug(
    method: string,
    path: string,
    outcome: string,
    durationMs: number,
    requestId?: string,
  ): void {
    if (!this.debug) return;
    const id = requestId ? ` request-id=${requestId}` : "";
    const line = `${method} ${path} → ${outcome} (${durationMs}ms)${id}`;
    console.error(chalk.dim(`[http] ${redactSecrets(line)}`));
  }

  static flatten(
    data: RequestParams,
    prefix: string = "",
  ): Record<string, unknown> {
    let output: Record<string, unknown> = {};

    for (const key in data) {
      const value = data[key];
      const finalKey = prefix ? prefix + "[" + key + "]" : key;

      if (Array.isArray(value)) {
        output = {
          ...output,
          ...Client.flatten(value as unknown as RequestParams, finalKey),
        };
      } else {
        output[finalKey] = value;
      }
    }

    return output;
  }
}

export default Client;
