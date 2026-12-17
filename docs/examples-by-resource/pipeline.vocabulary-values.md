# pipeline.vocabulary-values

## list

The values of the lists

```bash
revenexx pipeline-vocabulary-values list
```

## create

Add a value

```bash
revenexx pipeline-vocabulary-values create \
    --code '' \
    --labels '{ "key": "value" }' \
    --vocabulary lost_reasons
```

## delete

Delete an unused value

```bash
revenexx pipeline-vocabulary-values delete \
    --id ''
```

## update

Rename, reorder or switch off a value

```bash
revenexx pipeline-vocabulary-values update \
    --id ''
```
