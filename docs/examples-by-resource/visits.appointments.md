# visits.appointments

## list

List appointments in reach

```bash
revenexx visits-appointments list
```

## create

Plan an appointment with a customer

```bash
revenexx visits-appointments create \
    --organization-id '' \
    --starts-at 2026-01-01T12:00:00Z
```

## get

Read one appointment

```bash
revenexx visits-appointments get \
    --id ''
```

## update

Change, confirm or mark an appointment missed

```bash
revenexx visits-appointments update \
    --id ''
```

## cancel

Cancel an appointment

```bash
revenexx visits-appointments cancel \
    --id ''
```

## planner-range

The planner range for the Cockpit week grid

```bash
revenexx visits-appointments planner-range
```
