# classifications.standards

## make-filterable

Make a suggested feature a filter in the shop

```bash
revenexx classifications-standards make-filterable \
    --attribute-id ''
```

## overview

Where this tenant stands with classification and what to do next

```bash
revenexx classifications-standards overview
```

## list

List the classification standards with this tenant's access and adaptations

```bash
revenexx classifications-standards list
```

## create

Add an own standard of this tenant

```bash
revenexx classifications-standards create \
    --code ACME_GROUPS \
    --has-features true \
    --name 'ACME product groups'
```

## requests

List this tenant's licence requests

```bash
revenexx classifications-standards requests
```

## withdraw

Withdraw a licence request

```bash
revenexx classifications-standards withdraw \
    --request-id ''
```

## delete

Remove an own standard

```bash
revenexx classifications-standards delete \
    --system ETIM
```

## get

Read one classification standard

```bash
revenexx classifications-standards get \
    --system ETIM
```

## update

Change an own standard

```bash
revenexx classifications-standards update \
    --system ETIM
```

## releases

List the releases of a standard offered to this tenant

```bash
revenexx classifications-standards releases \
    --system ETIM
```

## release-remove

Remove a release loaded under the tenant's own licence

```bash
revenexx classifications-standards release-remove \
    --system ETIM \
    --release ''
```

## release-languages

List the languages a release of a standard holds

```bash
revenexx classifications-standards release-languages \
    --system ETIM \
    --release 10.0
```

## request

Ask for a licensed standard

```bash
revenexx classifications-standards request \
    --system ETIM \
    --evidence 'ETIM membership 4711, valid through 2027'
```

## stop

Stop using a standard

```bash
revenexx classifications-standards stop \
    --system ETIM
```

## use

Use a release of a standard in chosen languages

```bash
revenexx classifications-standards use \
    --system ETIM \
    --languages de en \
    --release 10.0
```
