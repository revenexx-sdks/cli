# visits.templates

## defaults

Seed the default template and value lists

```bash
revenexx visits-templates defaults
```

## list

List report templates

```bash
revenexx visits-templates list
```

## create

Create a report template

```bash
revenexx visits-templates create \
    --code '' \
    --name ''
```

## delete

Delete an unused report template

```bash
revenexx visits-templates delete \
    --id ''
```

## get

Read one report template

```bash
revenexx visits-templates get \
    --id ''
```

## update

Change a report template

```bash
revenexx visits-templates update \
    --id ''
```

## vocabularies-list

The value lists this app publishes

```bash
revenexx visits-templates vocabularies-list
```

## vocabularies-get

One value list with its words

```bash
revenexx visits-templates vocabularies-get \
    --name purpose
```

## vocabulary-values-list

List the words of the value lists

```bash
revenexx visits-templates vocabulary-values-list
```

## vocabulary-values-create

Add a word to a value list

```bash
revenexx visits-templates vocabulary-values-create \
    --code '' \
    --vocabulary purpose
```

## vocabulary-values-delete

Delete an unused word

```bash
revenexx visits-templates vocabulary-values-delete \
    --id ''
```

## vocabulary-values-get

Read one word

```bash
revenexx visits-templates vocabulary-values-get \
    --id ''
```

## vocabulary-values-update

Change a word

```bash
revenexx visits-templates vocabulary-values-update \
    --id ''
```
