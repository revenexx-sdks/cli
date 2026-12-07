# integrations

## list-credential-types

List credential types

```bash
revenexx integrations list-credential-types
```

## get-credential-type

Show a credential type

```bash
revenexx integrations get-credential-type \
    --slug ''
```

## list-credentials

List credentials

```bash
revenexx integrations list-credentials
```

## create-credential

Create a credential

```bash
revenexx integrations create-credential \
    --config '{ "key": "value" }' \
    --credential-type-slug '' \
    --name ''
```

## test-credential-draft

Test an unsaved credential

```bash
revenexx integrations test-credential-draft \
    --config '{ "key": "value" }' \
    --credential-type-slug ''
```

## delete-credential

Delete a credential

```bash
revenexx integrations delete-credential \
    --id ''
```

## get-credential

Show a credential

```bash
revenexx integrations get-credential \
    --id ''
```

## update-credential

Update a credential

```bash
revenexx integrations update-credential \
    --id ''
```

## test-credential

Test a saved credential

```bash
revenexx integrations test-credential \
    --id ''
```

## list-dead-letters

List the tenant's missed firings

```bash
revenexx integrations list-dead-letters
```

## get-dead-letters-summary

Count the tenant's missed firings

```bash
revenexx integrations get-dead-letters-summary
```

## discard-dead-letter

Discard a dead-lettered firing

```bash
revenexx integrations discard-dead-letter \
    --id ''
```

## replay-dead-letter

Replay a dead-lettered firing

```bash
revenexx integrations replay-dead-letter \
    --id ''
```

## list-nodes

List nodes

```bash
revenexx integrations list-nodes
```

## list-node-versions

List versions for a node

```bash
revenexx integrations list-node-versions \
    --slug ''
```

## get-node

Show a node

```bash
revenexx integrations get-node \
    --slug '' \
    --integrations-version ''
```

## get-node-usage

Show how widely a node version is used

```bash
revenexx integrations get-node-usage \
    --slug '' \
    --integrations-version ''
```

## list-packages

List integrations

```bash
revenexx integrations list-packages
```

## create-package

Create integration

```bash
revenexx integrations create-package \
    --integration-id '' \
    --name ''
```

## delete-package

Delete integration

```bash
revenexx integrations delete-package \
    --package-id ''
```

## get-package

Get integration

```bash
revenexx integrations get-package \
    --package-id ''
```

## update-package

Update integration

```bash
revenexx integrations update-package \
    --package-id '' \
    --name ''
```

## list-package-deployments

List deployments

```bash
revenexx integrations list-package-deployments \
    --package-id ''
```

## create-package-deployment

Create deployment

```bash
revenexx integrations create-package-deployment \
    --package-id '' \
    --code 'path/to/file.png'
```

## create-package-vcs-deployment

Create VCS deployment

```bash
revenexx integrations create-package-vcs-deployment \
    --package-id '' \
    --reference '' \
    --type branch
```

## get-package-deployment

Get deployment

```bash
revenexx integrations get-package-deployment \
    --package-id '' \
    --deployment-id ''
```

## list-package-releases

List integration releases

```bash
revenexx integrations list-package-releases \
    --package-id ''
```

## accept-package-release

Accept integration release candidate

```bash
revenexx integrations accept-package-release \
    --package-id ''
```

## rebuild-package-release

Rebuild integration release

```bash
revenexx integrations rebuild-package-release \
    --package-id '' \
    --integrations-version ''
```

## list-tenant-runs

List the tenant's runs

```bash
revenexx integrations list-tenant-runs
```

## list-latest-runs

The latest run of each workflow

```bash
revenexx integrations list-latest-runs
```

## get-runs-summary

Count the tenant's runs

```bash
revenexx integrations get-runs-summary
```

## list-schedules

List the tenant's schedules

```bash
revenexx integrations list-schedules
```

## list-secrets

List secrets

```bash
revenexx integrations list-secrets
```

## create-secret

Create or update a secret

```bash
revenexx integrations create-secret \
    --key '' \
    --value ''
```

## delete-secret

Delete a secret

```bash
revenexx integrations delete-secret \
    --key ''
```

## update-secret

Update a secret value

```bash
revenexx integrations update-secret \
    --key '' \
    --value ''
```

## list-templates

List templates

```bash
revenexx integrations list-templates
```

## get-template

Show a template

```bash
revenexx integrations get-template \
    --slug ''
```

## instantiate-template

Instantiate a template

```bash
revenexx integrations instantiate-template \
    --slug ''
```

## get-template-requirements

Template installation requirements

```bash
revenexx integrations get-template-requirements \
    --slug ''
```

## list-workflows

List workflows

```bash
revenexx integrations list-workflows
```

## create-workflow

Create a workflow

```bash
revenexx integrations create-workflow \
    --blob-definition-version v0-draft \
    --name ''
```

## delete-workflow

Delete a workflow

```bash
revenexx integrations delete-workflow \
    --id ''
```

## get-workflow

Show a workflow

```bash
revenexx integrations get-workflow \
    --id ''
```

## update-workflow

Replace a workflow

```bash
revenexx integrations update-workflow \
    --id '' \
    --active true \
    --blob-definition-version v0-draft \
    --execution-mode async_only \
    --name ''
```

## list-workflow-dead-letters

List dead-lettered firings for a workflow

```bash
revenexx integrations list-workflow-dead-letters \
    --workflow-id ''
```

## list-runs

List runs for a workflow

```bash
revenexx integrations list-runs \
    --workflow-id ''
```

## create-run

Start a workflow run

```bash
revenexx integrations create-run \
    --workflow-id ''
```

## get-run

Get a workflow run

```bash
revenexx integrations get-run \
    --workflow-id '' \
    --run-id ''
```

## cancel-run

Cancel a running workflow run

```bash
revenexx integrations cancel-run \
    --workflow-id '' \
    --run-id ''
```

## get-run-details

Get execution details for a workflow run

```bash
revenexx integrations get-run-details \
    --workflow-id '' \
    --run-id ''
```

## get-run-history

Get execution history for a workflow run

```bash
revenexx integrations get-run-history \
    --workflow-id '' \
    --run-id ''
```

## resume-run

Resume a failed workflow run from its failed step

```bash
revenexx integrations resume-run \
    --workflow-id '' \
    --run-id ''
```

## retry-run

Re-run a previous workflow run

```bash
revenexx integrations retry-run \
    --workflow-id '' \
    --run-id ''
```

## get-run-stack-trace

Get the current call stack of a running workflow

```bash
revenexx integrations get-run-stack-trace \
    --workflow-id '' \
    --run-id ''
```

## list-run-steps

Get the per-node steps of a workflow run

```bash
revenexx integrations list-run-steps \
    --workflow-id '' \
    --run-id ''
```

## terminate-run

Terminate a running workflow run

```bash
revenexx integrations terminate-run \
    --workflow-id '' \
    --run-id ''
```

## list-triggers

List triggers for a workflow

```bash
revenexx integrations list-triggers \
    --workflow-id ''
```

## create-trigger

Create a trigger

```bash
revenexx integrations create-trigger \
    --workflow-id '' \
    --handle '' \
    --type manual
```

## rotate-trigger-secret

Rotate the ingest secret of a public webhook trigger

```bash
revenexx integrations rotate-trigger-secret \
    --workflow-id '' \
    --trigger-handle ''
```

## delete-trigger

Delete a trigger

```bash
revenexx integrations delete-trigger \
    --workflow-id '' \
    --trigger-id ''
```

## update-trigger

Update a trigger

```bash
revenexx integrations update-trigger \
    --workflow-id '' \
    --trigger-id '' \
    --active true \
    --type manual
```
