# quotes.releases

## request

Ask for a discount above the own limit to be released

```bash
revenexx quotes-releases request \
    --id ''
```

## list

List discount release requests

```bash
revenexx quotes-releases list
```

## get

Read one discount release request

```bash
revenexx quotes-releases get \
    --id ''
```

## decline

Decline a discount release, with a reason

```bash
revenexx quotes-releases decline \
    --id '' \
    --reason 'Above 15 % only with a frame agreement.'
```

## release

Release a discount

```bash
revenexx quotes-releases release \
    --id '' \
    --body '{ "key": "value" }'
```
