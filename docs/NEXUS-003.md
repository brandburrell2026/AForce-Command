# Release approval and recovery

**Hold all publishing until provider settings have been verified.** A draft PR can still trigger a preview. Repository checks alone cannot intercept independent provider integrations.

## Before a push

1. Inventory every Git integration, deploy hook, workflow, bot, preview rule and service replica. Record provider, account, project ID, service ID, environment ID and release revision. Resolve identities from the provider. Never infer environment from a display name.
2. Under a separate authorized infrastructure change, disable automatic deployments on pushes, merges and previews at each provider. Retain CI. Check Railway AForce Command, Circle API and One Breath separately. One Breath has a production environment despite its staging name. Check Vercel project root and existing config before applying the template. Inspect manual hooks and restrict release credentials to the protected release runner.
3. Require a second operator to attest the complete inventory and effective settings. In an isolated replica with no production credentials, simulate a feature push, PR open, PR sync and main merge. Check provider event history for zero builds, previews, releases and maintenance jobs. Fail closed on stale evidence, disconnected accounts or new targets. Do not test by pushing to the live repository.

## Manual release boundary

The offline check is one policy component. Do not connect a release executor until it can independently authenticate the approver and protected CI provenance, fetch the exact immutable artifact, require green checks, and recheck provider settings. Use a trusted clock, restrict who can issue approvals, prevent self-approval and consume a unique approval once atomically. Never take authority or evidence from the candidate branch. Record the decision and revision without secrets.

## Recovery rehearsal

Use disposable targets A and B. Record both known-good revisions, schema compatibility and health. Simulate a failed release to A. Reject reuse of its deploy approval. Obtain a distinct rollback approval for the prior immutable revision and A only. Verify A recovers, B stays unchanged and no maintenance task starts. Halt on an incompatible schema or missing artifact. Production rollback is itself a release.

## Data operations

API startup must never schedule plaintext retirement. A future maintenance runner needs separate review, a single-use cleanup approval for the precise database, operation, row limit and time window, independent reconciliation and an approved recovery plan. Rollback does not restore cleared values. No maintenance executor ships here.
