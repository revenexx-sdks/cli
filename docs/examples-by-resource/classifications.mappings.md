# classifications.mappings

## list

List own mappings

```bash
revenexx classifications-mappings list
```

## create

Map a code of one system to a code of another

```bash
revenexx classifications-mappings create \
    --from-code EC000062 \
    --from-system ETIM \
    --to-code 39111800 \
    --to-system UNSPSC
```

## delete

Remove one of the own mappings

```bash
revenexx classifications-mappings delete \
    --id ''
```

## get

Read one of the own mappings

```bash
revenexx classifications-mappings get \
    --id ''
```

## update

Change how a mapping relates

```bash
revenexx classifications-mappings update \
    --id ''
```
