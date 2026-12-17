# pipeline.opportunities

## list

List opportunities in reach

```bash
revenexx pipeline-opportunities list
```

## create

Create an opportunity

```bash
revenexx pipeline-opportunities create \
    --title ''
```

## delete

Move an opportunity to the trash

```bash
revenexx pipeline-opportunities delete \
    --id ''
```

## get

Read one opportunity

```bash
revenexx pipeline-opportunities get \
    --id ''
```

## update

Change an opportunity

```bash
revenexx pipeline-opportunities update \
    --id ''
```

## assign

Give an opportunity to another owner

```bash
revenexx pipeline-opportunities assign \
    --id '' \
    --owner ''
```

## history

The stage history of an opportunity

```bash
revenexx pipeline-opportunities history \
    --id ''
```

## interests

The products of interest of an opportunity

```bash
revenexx pipeline-opportunities interests \
    --id ''
```

## interests-save

Save the products of interest as a whole

```bash
revenexx pipeline-opportunities interests-save \
    --id '' \
    --items one two three
```

## lose

Lose an opportunity with a reason

```bash
revenexx pipeline-opportunities lose \
    --id ''
```

## move

Move an opportunity to another open stage

```bash
revenexx pipeline-opportunities move \
    --id '' \
    --stage-id ''
```

## quotes

The quotes linked to an opportunity

```bash
revenexx pipeline-opportunities quotes \
    --id ''
```

## quote-link

Link a quote to an opportunity

```bash
revenexx pipeline-opportunities quote-link \
    --id '' \
    --quote-id ''
```

## quote-unlink

Unlink a quote

```bash
revenexx pipeline-opportunities quote-unlink \
    --id '' \
    --quote-id ''
```

## quote-primary

Make a linked quote primary

```bash
revenexx pipeline-opportunities quote-primary \
    --id '' \
    --quote-id ''
```

## reopen

Reopen a won or lost opportunity

```bash
revenexx pipeline-opportunities reopen \
    --id ''
```

## restore

Restore an opportunity from the trash

```bash
revenexx pipeline-opportunities restore \
    --id ''
```

## win

Win an opportunity

```bash
revenexx pipeline-opportunities win \
    --id ''
```
