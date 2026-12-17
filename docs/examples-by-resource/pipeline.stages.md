# pipeline.stages

## create

Add an open stage

```bash
revenexx pipeline-stages create \
    --id '' \
    --name '' \
    --probability 1
```

## order

Reorder the open stages

```bash
revenexx pipeline-stages order \
    --id '' \
    --stage-ids one two three
```

## delete

Delete an unused open stage

```bash
revenexx pipeline-stages delete \
    --id '' \
    --stage-id ''
```

## update

Change a stage

```bash
revenexx pipeline-stages update \
    --id '' \
    --stage-id ''
```
