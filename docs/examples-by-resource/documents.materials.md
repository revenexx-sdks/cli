# documents.materials

## material-categories-list

List the material categories this merchant keeps

```bash
revenexx documents-materials material-categories-list
```

## material-categories-create

Add a material category of your own

```bash
revenexx documents-materials material-categories-create \
    --code price_lists \
    --title 'Price lists'
```

## material-categories-delete

Remove one material category

```bash
revenexx documents-materials material-categories-delete \
    --id ''
```

## material-categories-get

Read one material category

```bash
revenexx documents-materials material-categories-get \
    --id ''
```

## material-categories-update

Edit one material category

```bash
revenexx documents-materials material-categories-update \
    --id ''
```

## material-categories-make-default

Make one material category the default

```bash
revenexx documents-materials material-categories-make-default \
    --id ''
```

## material-shares-list

List the shares of sales material — a sales user their own

```bash
revenexx documents-materials material-shares-list
```

## material-shares-open

Open a share for the customer who followed its link

```bash
revenexx documents-materials material-shares-open \
    --materials-token q3Xv2Lr9TzB7cWm1Ka0pYe5uJ8fHd4Ns6Gi1Ro2Ex0A
```

## material-shares-revoke

Withdraw one share

```bash
revenexx documents-materials material-shares-revoke \
    --id ''
```

## list

List the sales material — searched, filtered, current only for a sales user

```bash
revenexx documents-materials list
```

## create

Record one item of sales material, or update the one its source already filed

```bash
revenexx documents-materials create \
    --category price_lists \
    --filename Preisliste-Industrie-2027.pdf \
    --title 'Preisliste Industrie 2027'
```

## empty-trash

Delete every item of sales material in the trash for good

```bash
revenexx documents-materials empty-trash \
    --body '{ "key": "value" }'
```

## purge

Delete for good the sales material that outlived the trash retention

```bash
revenexx documents-materials purge \
    --body '{ "key": "value" }'
```

## delete

Move one item to the trash, or delete a trashed one for good

```bash
revenexx documents-materials delete \
    --id ''
```

## get

Read one item of sales material

```bash
revenexx documents-materials get \
    --id ''
```

## update

Edit one item of sales material

```bash
revenexx documents-materials update \
    --id ''
```

## link

Get a link to one item's bytes

```bash
revenexx documents-materials link \
    --id ''
```

## replace

Replace the file of one item: a new version

```bash
revenexx documents-materials replace \
    --id '' \
    --filename Preisliste-Industrie-2027.pdf
```

## restore

Take one item of sales material back out of the trash

```bash
revenexx documents-materials restore \
    --id ''
```

## material-shares-create

Pass one item of sales material to a customer as a tracked link

```bash
revenexx documents-materials material-shares-create \
    --id '' \
    --organization-id ''
```
