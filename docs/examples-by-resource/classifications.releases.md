# classifications.releases

## switches

List the release switches and their progress

```bash
revenexx classifications-releases switches
```

## switch-get

Read one release switch

```bash
revenexx classifications-releases switch-get \
    --id ''
```

## continue

Go on with a running release switch now

```bash
revenexx classifications-releases continue \
    --id ''
```

## stop

Stop a running release switch

```bash
revenexx classifications-releases stop \
    --id ''
```

## compare

Compare two releases of a standard, with the tenant's products per class

```bash
revenexx classifications-releases compare \
    --system ETIM
```

## switch

Move the products of one release to another: write the new class as derived beside the old

```bash
revenexx classifications-releases switch \
    --system ETIM \
    --from '' \
    --to ''
```
