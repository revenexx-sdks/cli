# links

## host-index

The tenant's link hosts

```bash
revenexx links host-index
```

## host-update

Change a host's link settings

```bash
revenexx links host-update \
    --host ''
```

## link-index

The tenant's links, newest first

```bash
revenexx links link-index
```

## link-store

Create a link on one of the tenant's hosts

```bash
revenexx links link-store
```

## link-destroy

Delete a link

```bash
revenexx links link-destroy \
    --link ''
```

## link-show

One link

```bash
revenexx links link-show \
    --link ''
```

## link-update

Change a link

```bash
revenexx links link-update \
    --link ''
```

## link-qr

The link's QR code as SVG or PNG; it encodes the link, never the target

```bash
revenexx links link-qr \
    --link ''
```

## link-qr-check

Whether the QR code will scan, and its minimum print width

```bash
revenexx links link-qr-check \
    --link ''
```

## link-stats

The clicks of a link, per day, by source, country, device and referrer, from beats

```bash
revenexx links link-stats \
    --link ''
```

## me-show

The signed-in merchant, in the tenant they named

```bash
revenexx links me-show
```

## qr-color-index

The QR palette

```bash
revenexx links qr-color-index
```

## qr-color-store

Add a colour to the QR palette

```bash
revenexx links qr-color-store
```

## qr-color-destroy

Remove a palette colour

```bash
revenexx links qr-color-destroy \
    --color ''
```

## qr-color-update

Change a palette colour

```bash
revenexx links qr-color-update \
    --color ''
```

## qr-design-index

The QR designs

```bash
revenexx links qr-design-index
```

## qr-design-store

Create a QR design

```bash
revenexx links qr-design-store
```

## qr-design-destroy

Delete a QR design and its logo

```bash
revenexx links qr-design-destroy \
    --design ''
```

## qr-design-update

Change a QR design

```bash
revenexx links qr-design-update \
    --design ''
```

## qr-design-logo-destroy

Remove the design's logo

```bash
revenexx links qr-design-logo-destroy \
    --design ''
```

## qr-design-logo-store

Upload the design's logo (PNG, JPEG, WebP or SVG, at most 512 KB)

```bash
revenexx links qr-design-logo-store \
    --design ''
```
