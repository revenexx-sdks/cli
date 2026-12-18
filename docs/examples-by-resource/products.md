# products

## list

List products

```bash
revenexx products list
```

## create

Create product

```bash
revenexx products create \
    --sku ACME-4711-BLK
```

## batch

Resolve many products at once

```bash
revenexx products batch
```

## classification-summary

How classified the assortment is

```bash
revenexx products classification-summary
```

## classification-values-resolve

Resolve classification values for an import

```bash
revenexx products classification-values-resolve \
    --items one two three
```

## classification-values-settle

Settle classification values stored unverified

```bash
revenexx products classification-values-settle
```

## grid

Browse the product grid

```bash
revenexx products grid
```

## highlights-assign

Set the highlights of many products from feature labels

```bash
revenexx products highlights-assign \
    --rows one two three
```

## labels

Resolve product display names

```bash
revenexx products labels
```

## product-associations-list

List product associations

```bash
revenexx products product-associations-list
```

## product-associations-create

Create product association

```bash
revenexx products product-associations-create \
    --association-type-id '' \
    --product-id '' \
    --target-product-id ''
```

## product-associations-delete

Delete product association

```bash
revenexx products product-associations-delete \
    --id ''
```

## product-associations-get

Get product association

```bash
revenexx products product-associations-get \
    --id ''
```

## product-associations-update

Update product association

```bash
revenexx products product-associations-update \
    --id ''
```

## product-classifications-list

List product classifications

```bash
revenexx products product-classifications-list
```

## product-classifications-create

Create product classification

```bash
revenexx products product-classifications-create \
    --class-code EC000062 \
    --product-id '' \
    --system ETIM
```

## product-classifications-delete

Delete product classification

```bash
revenexx products product-classifications-delete \
    --id ''
```

## product-classifications-get

Get product classification

```bash
revenexx products product-classifications-get \
    --id ''
```

## product-classifications-update

Update product classification

```bash
revenexx products product-classifications-update \
    --id ''
```

## release-migration

Release the enabled drafts from before the release status, once

```bash
revenexx products release-migration
```

## setup

Read the setup checklist

```bash
revenexx products setup
```

## setup-unmark

Remove the hand mark from a setup step

```bash
revenexx products setup-unmark \
    --key release
```

## setup-mark

Mark a setup step done by hand

```bash
revenexx products setup-mark \
    --key release
```

## tax-classes-usage

Count the products using a tax class

```bash
revenexx products tax-classes-usage \
    --code reduced
```

## text-mappings-list

List text mappings

```bash
revenexx products text-mappings-list
```

## text-mappings-create

Create text mapping

```bash
revenexx products text-mappings-create \
    --feature EF000007 \
    --system ETIM \
    --text Anthrazit \
    --value-code EV000154
```

## text-mappings-delete

Delete text mapping

```bash
revenexx products text-mappings-delete \
    --id ''
```

## text-mappings-get

Get text mapping

```bash
revenexx products text-mappings-get \
    --id ''
```

## text-mappings-update

Update text mapping

```bash
revenexx products text-mappings-update \
    --id ''
```

## text-mappings-apply

Go on applying a text mapping

```bash
revenexx products text-mappings-apply \
    --id ''
```

## thumbnails-refresh

Store the thumbnail of every product again

```bash
revenexx products thumbnails-refresh
```

## empty-trash

Empty the trash of products

```bash
revenexx products empty-trash
```

## vocabularies-list

List vocabularies

```bash
revenexx products vocabularies-list
```

## vocabularies-get

Get vocabulary

```bash
revenexx products vocabularies-get \
    --name product-kinds
```

## delete

Move product to the trash, or delete it for good

```bash
revenexx products delete \
    --id ''
```

## get

Get product

```bash
revenexx products get \
    --id ''
```

## update

Update product

```bash
revenexx products update \
    --id ''
```

## attribute-set

Set one attribute value on a product

```bash
revenexx products attribute-set \
    --id '' \
    --attribute material \
    --value 
```

## channels-assign

Assign sales channels to a product

```bash
revenexx products channels-assign \
    --id '' \
    --channels webshop-de punchout
```

## classification-change

Change a product's class

```bash
revenexx products classification-change \
    --id '' \
    --class-code EC000062 \
    --system ETIM
```

## classification-form

A product's class as a form

```bash
revenexx products classification-form \
    --id '' \
    --system ETIM
```

## classification-suggestions

Suggest classes for a product

```bash
revenexx products classification-suggestions \
    --id '' \
    --system ETIM
```

## classification-values-write

Save feature values of a product

```bash
revenexx products classification-values-write \
    --id '' \
    --system ETIM
```

## completeness

Compute product completeness

```bash
revenexx products completeness \
    --id '' \
    --body '{ "key": "value" }'
```

## copy

Copy a product

```bash
revenexx products copy \
    --id '' \
    --sku ACME-4712-BLK
```

## family-assign

Assign a family to a product

```bash
revenexx products family-assign \
    --id ''
```

## highlight-options

What a product's own highlights can be picked from

```bash
revenexx products highlight-options \
    --id ''
```

## image-alt-set

Set one product image's alt text in one language

```bash
revenexx products image-alt-set \
    --id '' \
    --alt 'Karteikarten A6, Vorderseite' \
    --image S1_front \
    --locale de
```

## manufacturer-assign

Link a product to a manufacturer

```bash
revenexx products manufacturer-assign \
    --id '' \
    --manufacturer-id ''
```

## restore

Restore product from the trash

```bash
revenexx products restore \
    --id ''
```
