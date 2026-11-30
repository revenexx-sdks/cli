# marketing-consents.subscriptions

## confirm

Confirm a sign-up by its link

```bash
revenexx marketing-consents-subscriptions confirm \
    --subscriptions-token '' \
    --purchase-request-id ''
```

## contacts-link-run

Link subscriptions to the one contact holding their address

```bash
revenexx marketing-consents-subscriptions contacts-link-run \
    --body '{ "key": "value" }'
```

## eligibility-check

Ask which recipients may get a marketing send of a type

```bash
revenexx marketing-consents-subscriptions eligibility-check \
    --recipients one two three \
    --subscription-type newsletter
```

## setup-overview

Read the setup checklist and the figures of the consent page

```bash
revenexx marketing-consents-subscriptions setup-overview
```

## preferences-links

Issue preference centre links for addresses

```bash
revenexx marketing-consents-subscriptions preferences-links \
    --recipients one two three
```

## preferences-get

Read what the preference centre shows

```bash
revenexx marketing-consents-subscriptions preferences-get \
    --subscriptions-token ''
```

## preferences-update

Save what a recipient chose in the preference centre

```bash
revenexx marketing-consents-subscriptions preferences-update \
    --subscriptions-token ''
```

## list

List the subscriptions

```bash
revenexx marketing-consents-subscriptions list
```

## request

Sign an address up for a subscription type

```bash
revenexx marketing-consents-subscriptions request \
    --subscription-type newsletter
```

## get

Read one subscription

```bash
revenexx marketing-consents-subscriptions get \
    --id ''
```

## create-contact

Create the contact of a subscription without one

```bash
revenexx marketing-consents-subscriptions create-contact \
    --id ''
```

## link-contact

Link a subscription without a contact to a contact

```bash
revenexx marketing-consents-subscriptions link-contact \
    --id '' \
    --contact-id ''
```

## withdraw

Withdraw a subscription from the back office

```bash
revenexx marketing-consents-subscriptions withdraw \
    --id '' \
    --purchase-request-id ''
```

## setup-summary

Read this app's part of the marketing start page

```bash
revenexx marketing-consents-subscriptions setup-summary
```
