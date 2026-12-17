# classifications.systems

## classes

Search the classes of a standard, adapted for this tenant

```bash
revenexx classifications-systems classes \
    --system ETIM
```

## classes-batch

Read many classes of a standard at once, adapted, for an import

```bash
revenexx classifications-systems classes-batch \
    --system ETIM
```

## class

Read one class with its features and allowed values, adapted

```bash
revenexx classifications-systems class \
    --system ETIM \
    --class-code EC000062
```

## values

Search the values a class allows for one feature

```bash
revenexx classifications-systems values \
    --system ETIM \
    --class-code EC000062 \
    --feature-code EF000007
```

## options

Offer the codes of a standard as choices, searched by code or name

```bash
revenexx classifications-systems options \
    --system ETIM
```

## resolve

Resolve many codes of a standard at once, and record them in the lookup table

```bash
revenexx classifications-systems resolve \
    --system ETIM
```
