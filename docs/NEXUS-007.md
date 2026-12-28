# NEXUS 007: attestation inventory and verification

**Review report only.** This extends the read-only evidence collector in [NEXUS-005](NEXUS-005.md) and [NEXUS-006](NEXUS-006.md). Nothing here signs, approves, reserves, deploys, rolls back or cleans up anything. It adds no workflow permission and no signing step. All earlier holds still apply.

Run the tests (the verifier must be installed first):

```bash
pnpm install --frozen-lockfile --ignore-scripts --filter @workspace/scripts
```

```bash
node --test "scripts/nexus/*.test.mjs"
```

## What was added

| File | Role |
|---|---|
| `scripts/nexus/attestation-verifier.mjs` | Thin wrapper around the sigstore project's verifier. No cryptography of its own. |
| `scripts/nexus/evidence-collector.mjs` | Inventories attestations and stored run artifacts; reports build proof and test proof separately. |
| `scripts/nexus/github-transport.mjs` | Tells "404 Not Found" apart from no answer. |
| `scripts/nexus/evidence/attestations.fixture.json`, `trusted-root.fixture.json` | Synthetic bundles and the synthetic trust root that vouches for them. |
| `scripts/nexus/evidence/make-attestation-fixture.mjs` | Development tool that made the fixtures. Not run by tests or CI. |
| `scripts/package.json`, `pnpm-lock.yaml` | Three verifier packages, exact versions, locked by integrity hash. |
| `.github/workflows/nexus.yml` | One frozen, script-free install step so CI can run the verifier tests. |

## Inventory: missing is not inaccessible

For the artifact's SHA-256 the collector asks GitHub for attestations, and for the build run it asks for stored artifacts. Each answer is one of three states, and the report says which:

| State | `answer` | Meaning | Reason code |
|---|---|---|---|
| `present` | `listed` | GitHub listed rows. | none by itself |
| `missing` | `empty` | GitHub listed the collection and it is empty. Only this confirms absence. | `build_attestation_missing` |
| `inaccessible` | `not_found_unconfirmed` | GitHub answered 404. It says the same to a caller who may not see the rows, so absence is not confirmed. | `build_attestation_inaccessible` |
| `inaccessible` | `no_answer` or `malformed` | No usable answer (401, 403, 429, 5xx, timeout, redirect, bad body). Nothing is known. | `build_attestation_inaccessible` |

Both states block. They are never merged, and neither a 404 nor silence is read as absence.

### What exists today (read 2026-12-28, about 00:17 to 00:27 UTC)

Read with this session's read-only GitHub access, GET only. The live transport was not used.

| Evidence | Finding |
|---|---|
| Attestations for the fixture digest | **Inaccessible (not found, unconfirmed).** GitHub answered 404. The route asks for an attestations read permission, so a 404 cannot be told apart from "not visible to this caller". |
| Workflows that sign or attest | **None.** No workflow requests an identity token or calls an attestation action, so no build in this repository can have produced one. |
| Stored artifacts, latest `nexus.yml` run | **Missing:** GitHub listed zero. |
| Stored artifacts, latest `ci.yml` run | **Present:** one, `vitest-report`, with a GitHub-computed digest. It is a test report archive, not a deployable build, and it expires. |
| Releases | **Missing:** GitHub listed zero. |

No existing attestation was found to verify, and no workflow could have produced one. The verifier is exercised on synthetic fixtures only.

## Verification

- **Established verifier.** `@sigstore/verify` 4.1.5 checks the signature, certificate chain, transparency-log entry, certificate-transparency timestamp and the identity policy. The wrapper only prepares inputs and reads the result.
- **Pinned trust root, outside the candidate.** The policy names the SHA-256 of the trust root. The policy is itself pinned and loaded from outside the checkout. A root with any other digest is refused before anything is verified.
- **Identity is decided by the certificate, not the build.** These certificate fields are checked, each by the library:

| Check | Certificate field | Reason code |
|---|---|---|
| Issuer | OIDC issuer | `attestation_wrong_issuer` |
| Repository | source repository ID | `attestation_wrong_repository` |
| Approved builder | signer identity: this repository's build workflow file | `attestation_wrong_builder` |
| Exact tested commit | source repository digest | `attestation_wrong_revision` |
| Workflow revision | build signer digest | `attestation_wrong_workflow_revision` |
| Event | build trigger | `attestation_wrong_event` |
| Run and latest attempt | run invocation URI | `attestation_not_latest_run` |

- **The statement must be build provenance.** Being signed by the right run for the right bytes is not enough. The signed statement must be:

| Check | Requirement | Reason code |
|---|---|---|
| Statement type | in-toto Statement v1 | `attestation_wrong_statement_type` |
| Predicate type | SLSA provenance v1 | `attestation_wrong_predicate_type` |
| Subject | names the SHA-256 the collector computed from the fixture bytes | `attestation_wrong_subject` |
| Provenance binding | GitHub workflow build type; this repository, workflow file and ref; builder ID for that workflow; this run and attempt; this event and repository ID; a source dependency at the tested commit | `attestation_provenance_unbound` |

  An SBOM, a scan result or any other attestation for the same bytes is rejected as build proof and as test linkage. The provenance is written by the build, so it can only narrow the answer: every field must also agree with the certificate, and a certificate mismatch fails whatever the statement says.
- **Age.** The transparency-log time must be within the policy's maximum age (`stale_attestation`).
- **Anything the library rejects** (altered statement or signature, unknown root, malformed bundle) is `attestation_rejected`.
- **Ordered parents and base** are still taken from GitHub's commit record, as in 005 and 006. An attestation does not carry them.
- **Nothing is executed.** The artifact is hashed. Bundles are parsed as data.

## Build proof and test proof

The report carries both, and neither stands in for the other.

- **`buildProof`:** a verified attestation shows the artifact came from the approved build workflow, in its latest attempt, at the tested commit. It says nothing about whether checks passed.
- **`testProof`:** every required workflow passed on its latest attempt, and each run is linked to the commit it tested.

Approvals and provider observations are still required beside both.

### Authenticated test linkage

Missions 005 and 006 block every test-merge (`pull_request`) run, because GitHub's run record names the pull request head, not the merge commit tested. That block stays.

One thing can now lift it for a given run: an attestation the pinned verifier accepts, whose certificate names that run and attempt, the `pull_request` event, and the current test merge commit. The run's `linkage` then reads `authenticated`. Each run needs its own; one workflow's attestation does not cover another's. The unsigned capture from 006 never lifts it.

No workflow here produces attestations, so in practice every test-merge run still blocks.

## Report additions

- `inventory`: one row per listing, with state, answer, rows listed and rows the verifier trusted.
- `buildProof`: state (`verified`, `missing`, `inaccessible`, `rejected`, `not_checked`), workflow, run, attempt, revision and log time.
- `testProof`: state, required and passed counts, and linkage.
- `sources` and `evidenceAgeMs` now include the inventory reads.

Bundle contents (certificates, signatures, statements) never appear in the report.

## What the tests show

- **Valid fixture:** the synthetic build attestation verifies under the pinned synthetic root; the clean case has no blocking reason and is still not eligible, because replayed evidence never is.
- **Blocked:** altered bytes, altered statement, altered signature, unknown root, wrong issuer, wrong builder, wrong repository, wrong commit, wrong event, old attempt, superseded attempt, stale attestation, unsigned provenance alone, wrong or missing trust root.
- **Blocked though correctly signed:** a signed SBOM, an older statement or provenance version, empty provenance, and provenance naming another run, builder, workflow, commit or build type.
- **Carried over from 005 and 006:** reversed parents, changed base, moved base branch, missing approval, missing provider observation.
- **Missing versus inaccessible:** only a listed, empty collection reports `missing`. A 404 reports `inaccessible` as not found, unconfirmed; 401, 403, 429, 5xx, timeout and malformed listings report `inaccessible`.
- **Test linkage:** attested test-merge runs read `authenticated`; unattested ones block exactly as before.

## The fixtures are synthetic

`make-attestation-fixture.mjs` used the sigstore project's own mock certificate authority and logs to sign twenty-one bundles, including the signed negatives above. Every key was generated in memory and discarded; no private key is stored anywhere. The synthetic root is trusted only because the test policy pins it. No real trust root would accept these bundles.

## Dependency and workflow change

This mission adds the first third-party dependency to the NEXUS scripts, because writing a verifier by hand was ruled out.

- `@sigstore/verify` 4.1.5, `@sigstore/bundle` 5.0.1 and `@sigstore/protobuf-specs` 0.5.2 are dev dependencies of `@workspace/scripts`, at exact versions. They pull in one more package, `@sigstore/core`. None has install scripts or other dependencies.
- The NEXUS workflow now installs them with `pnpm install --frozen-lockfile --ignore-scripts --filter @workspace/scripts`. Permissions are unchanged (`contents: read`), with no secrets and no cache.
- The lockfile also gained three "deprecated" notes on unrelated existing packages, which pnpm writes on any install. No resolved version changed.

## Limitations

- **No real attestation has been verified.** None exists, and the real sigstore trust root is not pinned or fetched here.
- **The workflow change is untested in CI.** It first runs when a pull request is opened. A clean checkout with the same two commands passes locally on Node 22.
- **A 404 never confirms absence.** If GitHub answers 404 when no attestation exists, a repository with none will always read as inaccessible here, never as missing. Confirming absence needs a caller GitHub will list the collection for.
- **Only attestations GitHub lists inline are read.** A row that points to a bundle elsewhere is counted and rejected, not followed.
- **The certificate proves the run's event commit, not what the job checked out.** A workflow can check out something else after it starts.
- **Trust is whatever the policy pins.** A policy that pins a weak or wrong root gets weak or wrong answers. The policy owner must pin the real root deliberately.
- **Producing attestations needs new workflow permissions** (identity token and attestation write). That is signing infrastructure and was out of scope.
- **Stored run artifacts are listed, not verified.** GitHub's digest covers an archive the collector does not open.
- **The fixture generator is not exercised by tests.** Regenerating needs two extra packages installed outside the repository.
- **Earlier gaps remain:** provider observations are supplied, the live transport is untested against GitHub, and branch protection is not read.
