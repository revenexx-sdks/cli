# sales-reps.portal

## acting-end

The shop ends a handed-over session

```bash
revenexx sales-reps-portal acting-end \
    --id ''
```

## my-acting-leave

End the signed-in rep's open handover

```bash
revenexx sales-reps-portal my-acting-leave
```

## my-colleagues-list

Colleagues by code, as a signed-in rep sees them

```bash
revenexx sales-reps-portal my-colleagues-list \
    --code VK-04711,VK-04712
```

## my-customers-list

The signed-in rep's worklist: the customers they carry

```bash
revenexx sales-reps-portal my-customers-list
```

## my-customers-contacts-list

The people of one customer the signed-in rep carries

```bash
revenexx sales-reps-portal my-customers-contacts-list \
    --organization-id ''
```

## my-customers-contacts-act

Open the shop as one buyer of a customer the rep carries

```bash
revenexx sales-reps-portal my-customers-contacts-act \
    --organization-id '' \
    --contact-id ''
```

## my-photo-delete

Remove the signed-in rep's own photo

```bash
revenexx sales-reps-portal my-photo-delete
```

## my-photo-set

Upload or replace the signed-in rep's own photo

```bash
revenexx sales-reps-portal my-photo-set \
    --content ''
```

## my-profile-read

The signed-in rep's own profile, with the photo

```bash
revenexx sales-reps-portal my-profile-read
```

## my-profile-update

Choose what a buyer sees of the signed-in rep

```bash
revenexx sales-reps-portal my-profile-update
```

## my-reps-list

The reps who carry the signed-in buyer's company

```bash
revenexx sales-reps-portal my-reps-list
```

## principal-resolve

Resolve an asserted sales user for the gateway

```bash
revenexx sales-reps-portal principal-resolve \
    --rep-code VK-04711
```
