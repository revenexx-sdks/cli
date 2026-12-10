# sales-reps.rights

## principal-holders

Who holds a permission key with a scope that covers one customer

```bash
revenexx sales-reps-rights principal-holders \
    --permission '' \
    --organization-id ''
```

## principal-membership

Which customers a sales user's own or team scope covers, for the gateway

```bash
revenexx sales-reps-rights principal-membership \
    --dimension customers \
    --rep-code VK-04711 \
    --scope own
```

## roles-list

List the roles this tenant gives its sales users

```bash
revenexx sales-reps-rights roles-list
```

## roles-create

Add one role

```bash
revenexx sales-reps-rights roles-create \
    --title 'Field sales'
```

## roles-defaults

Seed the four built-in roles

```bash
revenexx sales-reps-rights roles-defaults \
    --body '{ "key": "value" }'
```

## roles-delete

Remove one role nobody holds

```bash
revenexx sales-reps-rights roles-delete \
    --id ''
```

## roles-get

Read one role

```bash
revenexx sales-reps-rights roles-get \
    --id ''
```

## roles-update

Change one role's rights, words or order, or switch it off

```bash
revenexx sales-reps-rights roles-update \
    --id ''
```

## roles-copy

Add a role that starts with this one's rights

```bash
revenexx sales-reps-rights roles-copy \
    --id '' \
    --title 'Field sales'
```

## roles-permissions

Replace a role's whole key set

```bash
revenexx sales-reps-rights roles-permissions \
    --id '' \
    --permissions one two three
```

## teams-list

List the teams of sales users

```bash
revenexx sales-reps-rights teams-list
```

## teams-create

Add one team

```bash
revenexx sales-reps-rights teams-create \
    --code NORD \
    --name 'Sales North'
```

## teams-delete

Remove one team nobody belongs to

```bash
revenexx sales-reps-rights teams-delete \
    --id ''
```

## teams-get

Read one team

```bash
revenexx sales-reps-rights teams-get \
    --id ''
```

## teams-update

Rename one team

```bash
revenexx sales-reps-rights teams-update \
    --id ''
```
