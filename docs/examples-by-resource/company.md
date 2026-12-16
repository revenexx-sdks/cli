# company

## get-brand

Only the brand

```bash
revenexx company get-brand
```

## list-brand-profiles

The looks the tenant's surfaces choose from, the default first

```bash
revenexx company list-brand-profiles
```

## create-brand-profile

Add a brand profile

```bash
revenexx company create-brand-profile \
    --key '' \
    --name '' \
    --primary-color ''
```

## delete-brand-profile

Remove a brand profile

```bash
revenexx company delete-brand-profile \
    --key '' \
    --if-match ''
```

## get-brand-profile

One brand profile

```bash
revenexx company get-brand-profile \
    --key ''
```

## update-brand-profile

Change the name or a colour. Only the fields given change

```bash
revenexx company update-brand-profile \
    --key '' \
    --if-match ''
```

## delete-brand-asset

Take a picture out of the profile

```bash
revenexx company delete-brand-asset \
    --key '' \
    --slot logo_light \
    --if-match ''
```

## put-brand-asset

Upload a logo, a symbol or a favicon

```bash
revenexx company put-brand-asset \
    --key '' \
    --slot logo_light \
    --body '' \
    --if-match ''
```

## set-default-brand-profile

Make it the default, shown wherever nobody names another

```bash
revenexx company set-default-brand-profile \
    --key ''
```

## restore-brand-profile

Go back to an earlier version

```bash
revenexx company restore-brand-profile \
    --key '' \
    --revision 1 \
    --if-match ''
```

## list-brand-profile-usages

What builds on it, and so keeps it from being removed

```bash
revenexx company list-brand-profile-usages \
    --key ''
```

## list-certificates

The certificates and standards the companies hold

```bash
revenexx company list-certificates
```

## create-certificate

Add a certificate

```bash
revenexx company create-certificate
```

## delete-certificate

Remove a certificate

```bash
revenexx company delete-certificate \
    --key '' \
    --if-match ''
```

## get-certificate

One certificate

```bash
revenexx company get-certificate \
    --key ''
```

## update-certificate

Change a certificate. Only the fields given change

```bash
revenexx company update-certificate \
    --key '' \
    --if-match ''
```

## delete-certificate-document

Take the PDF away from a certificate

```bash
revenexx company delete-certificate-document \
    --key '' \
    --if-match ''
```

## get-certificate-document

The PDF kept with a certificate

```bash
revenexx company get-certificate-document \
    --key ''
```

## put-certificate-document

Keep a PDF with a certificate

```bash
revenexx company put-certificate-document \
    --key '' \
    --body 'path/to/file.png' \
    --if-match ''
```

## list-entities

Keys and names for a field in which somebody chooses

```bash
revenexx company list-entities
```

## list-legal-entities

The companies the tenant sells as, the default first, 25 a page

```bash
revenexx company list-legal-entities
```

## create-legal-entity

Add a legal entity

```bash
revenexx company create-legal-entity \
    --key '' \
    --address '{ "key": "value" }' \
    --imprint-contact '{ "key": "value" }' \
    --legal-form '' \
    --legal-name '' \
    --trading-name ''
```

## delete-legal-entity

Remove a legal entity

```bash
revenexx company delete-legal-entity \
    --key '' \
    --if-match ''
```

## get-legal-entity

One legal entity

```bash
revenexx company get-legal-entity \
    --key ''
```

## update-legal-entity

Change a legal entity. Only the fields given change

```bash
revenexx company update-legal-entity \
    --key '' \
    --if-match ''
```

## set-default-legal-entity

Make it the default, the seller wherever a domain or a market names none

```bash
revenexx company set-default-legal-entity \
    --key ''
```

## list-legal-entity-usages

What builds on it, and so keeps it from being removed

```bash
revenexx company list-legal-entity-usages \
    --key ''
```

## get-profile

Social profiles and a short description of the tenant

```bash
revenexx company get-profile
```

## update-profile

Change the profile. Only the fields given change

```bash
revenexx company update-profile \
    --if-match ''
```

## get-public

Everything a domain may show

```bash
revenexx company get-public \
    --domain ''
```

## list-revisions

Who changed what, newest first, 50 a page

```bash
revenexx company list-revisions
```
