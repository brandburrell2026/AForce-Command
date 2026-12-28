# NEXUS 006: revision capture and provider baseline

**Report only.** This extends the read-only evidence collector in [NEXUS-005](NEXUS-005.md). Nothing here approves, reserves, deploys, rolls back or cleans up anything, and the holds in NEXUS-003 to 005 still apply.

Run the tests: `node --test "scripts/nexus/*.test.mjs"`.

## What was added

| File | Role |
|---|---|
| `scripts/nexus/capture-revision.mjs` | Runs in CI. Prints what the job actually checked out. |
| `.github/workflows/nexus.yml` | One new step that runs the capture after the tests. Still read-only. |
| `scripts/nexus/evidence-collector.mjs` | Compares the capture with GitHub's own metadata; adds a provider baseline and new report fields. |

## The capture is an unsigned candidate statement

The CI step prints one line, `NEXUS-REVISION-CAPTURE {…}`, to the job log: the checked-out commit, its parents in order, the pull request number, the repository ID, the workflow file and its revision, the run ID and attempt, and the SHA-256 of the harmless fixture `scripts/nexus/evidence/artifact.fixture.txt`. It writes no file, uses no credential and contacts nothing.

The candidate controls both the script and the workflow that runs it, so the capture **proves nothing by itself**. The collector treats it as input to be checked:

- A capture with any extra field (a claimed signature, `verified`, a linkage) is rejected.
- Each field is compared with what GitHub reports through the read adapter: repository ID, the newest run and attempt of that workflow file, event kind, pull request, checkout commit, the commit's ordered parents, and the fixture digest computed locally.
- Any difference blocks with a `capture_*` reason. Agreement is recorded as `agreesWithGitHub: true` and `statedBy: candidate_unsigned`.
- With no GitHub metadata, a capture is worth nothing: the report blocks on the unavailable source.

The numeric workflow ID is never taken from the capture. It comes from GitHub's run record and the pinned policy.

## The Mission 005 block is preserved

A matching capture does **not** make a test-merge run eligible. Nothing authenticated links a `pull_request` run to the merge commit it tested, and an unsigned statement by the candidate cannot supply that link. Such runs still report `linkage: unverified` and block with `test_merge_linkage_unverified`. The capture only adds a recorded, consistent claim next to it.

## Provider baseline

Each provider target in the policy now pins a baseline: whether a Git repository is connected, and the provider's settings revision. Each of two independent observers must state, for every target, production deployment, previews, Git connection and settings revision.

- A target whose Git connection reads `connected` against a `disconnected` baseline blocks with `provider_reconnected` (for example, Vercel linked to a repository again).
- Any other difference in connection or settings revision blocks with `provider_changed` (for example, a Railway settings change).
- One observer reporting a change is enough to block. A field left unstated blocks.

## Report additions

- `revision`: the captured checkout, parents, run and attempt, who stated it, whether GitHub agrees, and the linkage.
- `checks`: each required check with its run, attempt, conclusion and whether it passed.
- `evidenceAgeMs`: the age of the newest and oldest source at report time.

Identities remain hashed labels, and GitHub strings appear only as known codes or timestamps.

## What the tests show

- **Corroborated synthetic positive:** an exact-head case where the capture, GitHub metadata, artifact, provenance and two provider observations all agree. It has no blocking reason. It is still reported as not eligible, because test evidence is a replay or a test double (`not_live_evidence`).
- **Blocked:** changed base, parents in the wrong order, an old green attempt or run, a substituted workflow or artifact, missing or conflicting provider observations, a reconnect or settings change, an unavailable API, a closed pull request replayed, and captures that assert their own verification.
- **No approval is consumed:** the collector, transport and capture do not reference the approval store or simulator.

## Limitations

- **The capture is in the job log only.** It is not uploaded or signed. Someone has to copy it out, and the log itself is produced by the candidate's job.
- **Authenticated linkage is still missing.** Closing it needs a statement the candidate cannot forge, such as a provider-signed attestation of the checkout. That would need a new workflow permission, which this mission does not add.
- **No pull request in this repository can pass yet.** Its workflows run on `pull_request`, which is a test-merge run.
- **The capture step has not run in CI.** It runs for the first time when a pull request is opened for this branch. Locally it was run against this checkout with a synthetic environment.
- **Provider observations are still supplied, not read.** Observers are names; the settings revision is whatever the observer writes. Nothing here contacts Railway or Vercel.
- **The live transport is still untested against GitHub**, as in NEXUS-005.
- **A capture covers one workflow.** Only the NEXUS workflow prints one; other required workflows are checked through GitHub metadata alone.
