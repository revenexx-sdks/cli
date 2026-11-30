# campaigns.campaigns

## list

List campaigns

```bash
revenexx campaigns-campaigns list
```

## create

Write a campaign down

```bash
revenexx campaigns-campaigns create \
    --name ''
```

## empty-trash

Empty the campaign trash, deleting each one for good

```bash
revenexx campaigns-campaigns empty-trash
```

## purge

Delete the campaigns that outlived the trash retention

```bash
revenexx campaigns-campaigns purge
```

## delete

Move a campaign to the trash, or delete it for good from there

```bash
revenexx campaigns-campaigns delete \
    --id ''
```

## get

Read one campaign

```bash
revenexx campaigns-campaigns get \
    --id ''
```

## update

Correct a campaign

```bash
revenexx campaigns-campaigns update \
    --id ''
```

## attach

Attach an asset to a campaign

```bash
revenexx campaigns-campaigns attach \
    --id ''
```

## collect

Take in the assets that name this campaign in their own app

```bash
revenexx campaigns-campaigns collect \
    --id '' \
    --body '{ "key": "value" }'
```

## detach

Release an asset from a campaign

```bash
revenexx campaigns-campaigns detach \
    --id ''
```

## links

Build a URL tagged with the campaign UTM values

```bash
revenexx campaigns-campaigns links \
    --id '' \
    --medium '' \
    --url ''
```

## performance

Read what a campaign achieved against its goal

```bash
revenexx campaigns-campaigns performance \
    --id ''
```

## restore

Bring a campaign back out of the trash

```bash
revenexx campaigns-campaigns restore \
    --id ''
```

## results

Read the result of a campaign: one main figure, a comparison, revenue per euro of budget, the best channels

```bash
revenexx campaigns-campaigns results \
    --id ''
```

## workspace

Read where a campaign stands: its five steps, what is open, its reach and its channels

```bash
revenexx campaigns-campaigns workspace \
    --id ''
```

## summary

Read this app's part of the marketing start page

```bash
revenexx campaigns-campaigns summary
```
