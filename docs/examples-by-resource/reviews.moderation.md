# reviews.moderation

## publish-pending

Publish every waiting review of one star rating

```bash
revenexx reviews-moderation publish-pending \
    --rating 1
```

## publish

Publish a review

```bash
revenexx reviews-moderation publish \
    --id '' \
    --body '{ "key": "value" }'
```

## reject

Reject a review, or take a published one down

```bash
revenexx reviews-moderation reject \
    --id '' \
    --reason ''
```

## reply

Answer a review publicly, or remove the answer

```bash
revenexx reviews-moderation reply \
    --id ''
```

## summary

Read this app's part of the marketing start page

```bash
revenexx reviews-moderation summary
```
