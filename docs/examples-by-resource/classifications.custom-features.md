# classifications.custom-features

## list

List own features

```bash
revenexx classifications-custom-features list
```

## create

Add an own feature to a class

```bash
revenexx classifications-custom-features create \
    --class-code EC000062 \
    --code X-FINISH \
    --system ETIM
```

## batch

Add many own features at once

```bash
revenexx classifications-custom-features batch \
    --items one two three
```

## delete

Remove one of the own features

```bash
revenexx classifications-custom-features delete \
    --id ''
```

## get

Read one of the own features

```bash
revenexx classifications-custom-features get \
    --id ''
```

## update

Change an own feature

```bash
revenexx classifications-custom-features update \
    --id ''
```
