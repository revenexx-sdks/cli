# classifications.label-overrides

## list

List own labels

```bash
revenexx classifications-label-overrides list
```

## create

Give a class, feature or value an own label

```bash
revenexx classifications-label-overrides create \
    --code EC000062 \
    --kind class \
    --labels '{ "key": "value" }' \
    --system ETIM
```

## delete

Remove one of the own labels

```bash
revenexx classifications-label-overrides delete \
    --id ''
```

## get

Read one of the own labels

```bash
revenexx classifications-label-overrides get \
    --id ''
```

## update

Change an own label

```bash
revenexx classifications-label-overrides update \
    --id ''
```
