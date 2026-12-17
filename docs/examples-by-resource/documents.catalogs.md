# documents.catalogs

## catalog-profiles-list

List the catalogue profiles

```bash
revenexx documents-catalogs catalog-profiles-list
```

## catalog-profiles-create

Add a catalogue profile

```bash
revenexx documents-catalogs catalog-profiles-create \
    --patterns '### ### ##' \
    --title Standardkataloge
```

## catalog-profiles-delete

Delete a catalogue profile

```bash
revenexx documents-catalogs catalog-profiles-delete \
    --id ''
```

## catalog-profiles-update

Edit a catalogue profile

```bash
revenexx documents-catalogs catalog-profiles-update \
    --id ''
```

## list

List the catalogues

```bash
revenexx documents-catalogs list
```

## create

Create a catalogue

```bash
revenexx documents-catalogs create \
    --title 'Sortimentskatalog 2027'
```

## by-sku

Find the catalogues an article is printed in

```bash
revenexx documents-catalogs by-sku \
    --sku 08834500
```

## empty-trash

Delete every catalogue in the trash for good

```bash
revenexx documents-catalogs empty-trash \
    --body '{ "key": "value" }'
```

## purge

Delete for good the catalogues that outlived the trash retention

```bash
revenexx documents-catalogs purge \
    --body '{ "key": "value" }'
```

## delete

Move a catalogue to the trash, or delete a trashed one for good

```bash
revenexx documents-catalogs delete \
    --id ''
```

## get

Read one catalogue

```bash
revenexx documents-catalogs get \
    --id ''
```

## update

Edit a catalogue

```bash
revenexx documents-catalogs update \
    --id ''
```

## link

Get the address a viewer reads a catalogue from

```bash
revenexx documents-catalogs link \
    --id ''
```

## marks

Read the articles on pages of a catalogue

```bash
revenexx documents-catalogs marks \
    --id '' \
    --pages 50-51
```

## restore

Take a catalogue back out of the trash

```bash
revenexx documents-catalogs restore \
    --id ''
```

## catalog-versions-list

List the versions of a catalogue

```bash
revenexx documents-catalogs catalog-versions-list \
    --id ''
```

## catalog-versions-create

Add a file to a catalogue as its next version

```bash
revenexx documents-catalogs catalog-versions-create \
    --id '' \
    --storage-asset-id ast_01K7Q2M4X8V6
```

## catalog-pages-list

List what was found on the pages of a version

```bash
revenexx documents-catalogs catalog-pages-list \
    --id '' \
    --version-id ''
```

## catalog-pages-get

Read every mark on one page of a version

```bash
revenexx documents-catalogs catalog-pages-get \
    --id '' \
    --version-id '' \
    --page 50
```

## catalog-pages-update

Correct the marks on one page of a version

```bash
revenexx documents-catalogs catalog-pages-update \
    --id '' \
    --version-id '' \
    --page 50 \
    --marks one two three
```

## catalog-versions-publish

Publish a version of a catalogue

```bash
revenexx documents-catalogs catalog-versions-publish \
    --id '' \
    --version-id '' \
    --body '{ "key": "value" }'
```

## catalog-versions-recognize

Look for the article numbers in a version again

```bash
revenexx documents-catalogs catalog-versions-recognize \
    --id '' \
    --version-id '' \
    --body '{ "key": "value" }'
```
