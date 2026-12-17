# signals

## cleanup

Delete the closed hints and stored briefings older than the retention period.

```bash
revenexx signals cleanup \
    --body '{ "key": "value" }'
```

## hints-list

The open hints of the tenant, ordered by priority. Names no recipient, only whether a hint is unassigned.

```bash
revenexx signals hints-list
```

## hints-take

The Cockpit user named by the gateway takes an unassigned hint into their own list.

```bash
revenexx signals hints-take \
    --id '' \
    --body '{ "key": "value" }'
```

## my-briefing-get

The caller's briefing: a short text a model words from their open hints, with the list underneath.

```bash
revenexx signals my-briefing-get
```

## my-hints-list

The caller's own open hints, ordered by priority.

```bash
revenexx signals my-hints-list
```

## my-hints-get

One of the caller's own hints; another person's answers 404.

```bash
revenexx signals my-hints-get \
    --id ''
```

## my-hints-dismiss

Dismiss one of the caller's hints.

```bash
revenexx signals my-hints-dismiss \
    --id '' \
    --body '{ "key": "value" }'
```

## my-hints-done

Mark one of the caller's hints done.

```bash
revenexx signals my-hints-done \
    --id '' \
    --body '{ "key": "value" }'
```

## my-hints-snooze

Snooze one of the caller's hints until a moment, or for some hours; at most 30 days.

```bash
revenexx signals my-hints-snooze \
    --id ''
```

## my-mutes-get

The rules the caller muted for themself.

```bash
revenexx signals my-mutes-get
```

## my-mutes-update

Set the rules the caller mutes; a muted rule makes no hint and no notice for them.

```bash
revenexx signals my-mutes-update \
    --rules one two three
```

## rules-list

The ten rules, with their switch, thresholds, priority and whether each can run.

```bash
revenexx signals rules-list
```

## rules-defaults

Seed the ten rules, idempotently; a rule the tenant changed stays as it is.

```bash
revenexx signals rules-defaults \
    --body '{ "key": "value" }'
```

## rules-settings-update

Save one rule row from the Cockpit rule form: switch, priority, the thresholds the rule has.

```bash
revenexx signals rules-settings-update \
    --id ''
```

## rules-get

One rule.

```bash
revenexx signals rules-get \
    --rule ''
```

## rules-update

Switch a rule, set the thresholds it has and its priority.

```bash
revenexx signals rules-update \
    --rule ''
```

## rules-dry-run

How many hints a rule would create today, with the thresholds sent. Creates nothing and sends nothing.

```bash
revenexx signals rules-dry-run \
    --rule ''
```

## run

Run the hourly rules now, and close the hints whose cause is gone.

```bash
revenexx signals run \
    --body '{ "key": "value" }'
```

## team-counts

The number of open hints per team. Names no person and nothing a person did with a hint.

```bash
revenexx signals team-counts
```
