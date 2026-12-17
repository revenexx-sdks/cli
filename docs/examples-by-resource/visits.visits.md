# visits.visits

## list

List visits in reach

```bash
revenexx visits-visits list
```

## start

Start a visit, planned or unplanned

```bash
revenexx visits-visits start \
    --contacts one two three \
    --purpose ''
```

## get

Read one visit

```bash
revenexx visits-visits get \
    --id ''
```

## cancel

Cancel a visit

```bash
revenexx visits-visits cancel \
    --id ''
```

## check-ins-list

Read the check-ins of a visit

```bash
revenexx visits-visits check-ins-list \
    --id ''
```

## check-in

Check in or out of a visit

```bash
revenexx visits-visits check-in \
    --id '' \
    --kind arrival
```

## complete

Complete a visit

```bash
revenexx visits-visits complete \
    --id ''
```
