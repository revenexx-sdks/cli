# auth

## get-app-config

Read an app's published configuration

```bash
revenexx auth get-app-config
```

## register-device

Register a push device

```bash
revenexx auth register-device \
    --platform ios \
    --auth-token f1d2c3b4a5
```

## remove-device

Forget a push device

```bash
revenexx auth remove-device \
    --auth-token f1d2c3b4a5
```

## logout

Sign a person out

```bash
revenexx auth logout \
    --refresh-token rvxr_q8Xh2v0Lk9wY3dZ7rT1mB5nC4pF6sJ8eA0uG2iK4oM6
```

## list-sales-user-connections

List a sales user's connected assistants

```bash
revenexx auth list-sales-user-connections
```

## end-sales-user-connection

End one of a sales user's connected assistants

```bash
revenexx auth end-sales-user-connection \
    --id Zt3m0Qx9hV2kL8pRa1cB4w
```

## get-session

Read the signed-in person

```bash
revenexx auth get-session
```

## get-tenant

Look a tenant up for a public client

```bash
revenexx auth get-tenant \
    --slug acme-prod
```

## refresh-token

Refresh a person token

```bash
revenexx auth refresh-token \
    --refresh-token rvxr_q8Xh2v0Lk9wY3dZ7rT1mB5nC4pF6sJ8eA0uG2iK4oM6
```
