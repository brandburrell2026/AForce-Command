# NEXUS 008 Phase A: offline preparation for an attestation pilot

**Design and tests only. Nothing here can be run as a pilot.** Phase A adds this document and one offline test file. It adds no workflow, no permission, no dependency, no key and no new attestation. It signs nothing. Phase B (running a pilot) is not authorized and is not started here.

All holds from [NEXUS-003](NEXUS-003.md) to [NEXUS-007](NEXUS-007.md) still apply. The verifier and collector are unchanged; no check was relaxed.

Run the tests:

```bash
pnpm install --frozen-lockfile --ignore-scripts --filter @workspace/scripts
```

```bash
node --test "scripts/nexus/*.test.mjs"
```

`scripts/nexus/phase-a.test.mjs` reads this document. It fails if the field map, the signing rules or the policy template below drift from what the verifier does.

## 1. Why a pilot would be needed

Mission 007 found no attestation in this repository and no workflow able to produce one. The verifier has only ever seen synthetic bundles signed by the sigstore project's mock authority. Whether a real GitHub attestation passes it is unknown. A pilot would answer that with one harmless file.

## 2. GitHub provenance fields and the verifier

Sources for this table: the verifier's code, the 007 synthetic bundles, and the installed `@sigstore/verify` 4.1.5 source. The GitHub side is an assumption written from documentation memory, not from a real bundle. Nothing was fetched.

**Status** means: *tested* (a 007 synthetic bundle exercises the check), *unconfirmed* (expected to match a real attestation, never observed).

<!-- field-map:start -->
| GitHub field | Carried in | Verifier expects | Reason code | Status |
|---|---|---|---|---|
| OIDC issuer | certificate | the policy's issuer, exactly | `attestation_wrong_issuer` | tested |
| Repository ID | certificate | the policy's repository ID | `attestation_wrong_repository` | tested |
| Signer workflow (`job_workflow_ref`) | certificate | this repository's build workflow file, at any ref | `attestation_wrong_builder` | tested |
| Event commit (`sha`) | certificate | head commit for a push run, test merge commit for a pull request run | `attestation_wrong_revision` | tested |
| Workflow commit (`job_workflow_sha`) | certificate | the same commit as the event commit | `attestation_wrong_workflow_revision` | unconfirmed |
| Event (`event_name`) | certificate | `push` or `pull_request` only, by how the policy says the workflow runs | `attestation_wrong_event` | tested |
| Run and attempt | certificate | GitHub's newest run and newest attempt of that workflow | `attestation_not_latest_run` | tested |
| Statement type | signed statement | in-toto Statement v1 | `attestation_wrong_statement_type` | tested |
| Predicate type | signed statement | SLSA provenance v1 | `attestation_wrong_predicate_type` | tested |
| Subject digest | signed statement | SHA-256 of the fixture bytes, computed by the collector | `attestation_wrong_subject` | tested |
| Build type, workflow, builder ID, invocation, event, repository ID, source commit | signed statement | all present and equal to the certificate's answers | `attestation_provenance_unbound` | unconfirmed |
| Log time | transparency-log entry | within the policy's maximum age | `stale_attestation` | tested |
| Log time present | transparency-log entry | a signed log time above zero | `attestation_untimed` | unconfirmed |
| Signature, chain, log entry | bundle | accepted by the library under the pinned root | `attestation_rejected` | tested |
| Manual source ref | certificate | OID 1.3.6.1.4.1.57264.1.14 equals `refs/heads/main` | `attestation_wrong_ref` | unconfirmed |
| Manual builder ref | certificate | Exact workflow SAN on `refs/heads/main` | `attestation_wrong_builder_ref` | unconfirmed |
| Manual provenance | signed statement | One subject and workflow ref `refs/heads/main` | `attestation_manual_provenance_mismatch` | unconfirmed |
<!-- field-map:end -->

The verifier compares the provenance fields for exact equality, so any difference in how GitHub writes them stops a pilot instead of passing quietly.

## 3. Incompatibilities and unknowns

None of these was worked around. Each either blocks today or is unknown until a real bundle is seen.

| # | Item | Effect today | Basis |
|---|---|---|---|
| I-1 | **The verifier is built around a pull request.** The three existing workflows (`ci.yml`, `integration.yml`, `nexus.yml`) each run on `pull_request` and on pushes to `main`. The collector starts from a pull request number and accepts only runs for that pull request's head: `pull_request` runs, or `push` runs of the head commit. A push to `main` creates a different commit, so `main` push runs are never matched to a pull request. | A run on `main`, however it was started, cannot be verified by the collector today. | workflow files, collector code |
| I-2 | **Log time.** The wrapper reads signing time from the log entry's integrated time. A bundle timed only by a timestamp authority, or by a newer log that records no integrated time, has none. | Blocks. Where the library finds no verified time at all it rejects the bundle (`attestation_rejected`, shown offline). Where a timestamp authority supplies the time, the library may accept and the wrapper then blocks as `attestation_untimed` (not testable offline). | library source |
| I-3 | **Log entry type.** The synthetic bundles use the `intoto` entry type because the mock log supports it. Real attestations are assumed to use `dsse`. | The library's `dsse` path has never run here. Untested, not known to fail. | fixtures, library source |
| I-4 | **Private-repository attestations.** These are assumed to carry no public log entry. | The library's default needs one. Blocks as `attestation_rejected`. Not relevant while the repository is public. | library source |
| I-5 | **Reusable workflows.** The signer would be the called workflow while the provenance names the caller. | The verifier needs them to be the same file. Blocks as `attestation_provenance_unbound`. | verifier code |
| I-6 | **Pull requests from forks.** Signing on pull requests is prohibited by section 4.1 whatever GitHub allows. Separately, it is assumed that GitHub gives fork runs no identity to sign with. | No attestation should exist. The collector also refuses a head from another repository (`foreign_repository`, tested). | section 4.1, collector code; fork behaviour assumed |
| I-7 | **Manual runs (`workflow_dispatch`).** The pilot in section 4 is manual. The policy can name only two kinds of run, and the verifier maps them to `push` and `pull_request`. | **Blocked.** A policy naming a manual run is refused (`bad_policy`), and a certificate for a manual run fails as `attestation_wrong_event`. Supporting it is separate future work needing its own approval. | verifier and collector code |
| I-8 | **Bundles not listed inline.** If GitHub returns a link instead of the bundle. | The collector does not follow links. Blocks as `attestation_rejected`. | collector code |
| I-9 | **Reading without credentials.** The live transport sends none. GitHub answered 404 for this route in Mission 007. | Reports `inaccessible`, never `missing`. May make the route unreadable for the live transport altogether. | Mission 007 observation |
| I-10 | **Real trust root.** Not pinned, not fetched. It is assumed to rotate. | With no pinned root, blocks as `trust_root_pin_mismatch`. A pinned root goes stale and must be re-pinned by the policy owner. | policy design |
| I-11 | **Workflow commit.** Whether GitHub's workflow commit equals the event commit for every kind of run is not confirmed. | If it differs, blocks as `attestation_wrong_workflow_revision`. | assumed |
| I-12 | **More than twenty attestations for one digest.** | Only the first twenty are checked. A valid one beyond that is not seen. | collector code |
| I-13 | **Other events.** Merge-queue, tag, release and scheduled runs. | Not one of the two events the policy can name. Refused as `bad_policy`. | verifier code |

## 4. Pilot design (not executable)

This section is prose on purpose. It contains no workflow file and no commands for signing. Writing the workflow is Phase B work and needs its own authorization and review.

### 4.1 Signing rules

These are prohibitions, not preferences.

1. **Manual only.** A future pilot is started by a named person through a manual trigger. Nothing starts it automatically.
2. **Never on `pull_request`.** No workflow that can sign may run on the `pull_request` event.
3. **Never on `pull_request_target`.** That event runs with the base repository's permissions while a pull request controls inputs. It is prohibited outright, for signing and for anything else in the pilot.
4. **Never from a candidate workflow.** The workflow that signs must be the copy already on `main`, reviewed and merged. A workflow file as changed by an open pull request, or on any other branch, must never sign.
5. **Trusted, reviewed revision only.** The revision attested is a commit already on `main` that a named reviewer has reviewed. The pilot is isolated from pull request code: it never checks out, builds, or reads anything from a pull request ref or a fork.
6. **One fixed, harmless file.** The subject is `scripts/nexus/evidence/artifact.fixture.txt` as it stands at that reviewed commit. Nothing is built, packaged, released or deployed.
7. **One job, three steps:** check out the reviewed commit, hash the fixture, ask GitHub to attest that digest with its official build-provenance action pinned by full commit SHA. No package install, no secrets, no cache, no other step.
8. **Separate workflow.** It would be the only workflow with signing permissions. The existing workflows stay as they are; the NEXUS workflow's guard test keeps failing if it gains any.

### 4.2 The current verifier cannot check a manual pilot

This is a block, stated here so it is not discovered later.

- The verifier accepts certificates for `push` and `pull_request` runs only (I-7). A manual run's certificate fails as `attestation_wrong_event`.
- The collector needs a pull request to start from (I-1). A manual run on `main` belongs to none.
- A policy that names a manual run is refused before any evidence is read.

So a manual pilot, run today, could produce an attestation that nothing in this repository would accept. That is the correct outcome. **No check will be loosened to make it pass.** Teaching the verifier and collector about a manual run on a reviewed `main` commit is separate future work. It needs its own proposal, review and approval before any pilot is run.

### 4.3 Independent policy and trust root

- The policy is written by someone other than the author of the reviewed change, kept outside the repository checkout, and pinned by SHA-256 when the collector is started.
- The policy pins the SHA-256 of the trust root. The trust root is obtained by the policy owner from the sigstore project's own distribution, independently of the repository, and its digest is recorded before a pilot runs.
- A trust root or policy found inside the checkout is refused, as today.

Template for the future manual pilot. The collector refuses it today for two separate reasons: the angle-bracket placeholders, and `"ranOn": "workflow_dispatch"`, which stays refused even when every placeholder is filled.

<!-- pilot-policy-template -->
```json
{
  "v": 1,
  "repo": { "id": 1250747668, "fullName": "brandburrell2026/AForce-Command" },
  "baseBranch": "main",
  "maxAgeMs": 3600000,
  "approvers": ["<INDEPENDENT_REVIEWER_LOGIN>"],
  "minApprovals": 1,
  "workflows": [
    { "id": "<PILOT_WORKFLOW_NUMERIC_ID>", "path": ".github/workflows/<PILOT_WORKFLOW_FILE>",
      "ranOn": "workflow_dispatch", "jobs": ["<PILOT_JOB_NAME>"] }
  ],
  "builder": "<UNSIGNED_PROVENANCE_BUILDER_LABEL>",
  "attestation": {
    "issuer": "https://token.actions.githubusercontent.com",
    "buildWorkflow": ".github/workflows/<PILOT_WORKFLOW_FILE>",
    "trustedRootDigest": "<SHA256_OF_INDEPENDENTLY_OBTAINED_TRUST_ROOT>"
  },
  "providers": [
    { "provider": "<PROVIDER>", "account": "<ACCOUNT_ID>", "project": "<PROJECT_ID>", "service": "<SERVICE_ID>",
      "environment": "<ENVIRONMENT_ID>", "branch": "main",
      "baseline": { "gitConnection": "disconnected", "settingsRevision": "<SETTINGS_REVISION>" } }
  ],
  "observers": ["<OBSERVER_ONE>", "<OBSERVER_TWO>"]
}
```

### 4.4 What verification would check, once supported

Run by someone other than the author, outside the checkout.

- **Digest.** The verifier hashes the fixture bytes itself and looks up attestations for that digest only.
- **Builder.** The certificate must name the pilot workflow file in this repository, on `main`, with the pinned issuer and this repository's ID.
- **Run.** The certificate must name the newest attempt of the manual run GitHub reports.
- **Revision.** The certificate must name the reviewed commit on `main`, with the parents GitHub records for it, in order.
- **Statement.** in-toto Statement v1, SLSA provenance v1, agreeing with the certificate.

Every one of these exists in the verifier today except the manual event and the starting point on `main`.

### 4.5 Build proof and test proof stay separate

- **Build proof** would read `verified` only if the attestation passes every check above.
- **Test proof** is unaffected by it. Required checks must still pass on their newest attempt, and each test-merge run still needs its own attestation to be linked. Since no workflow may sign on `pull_request`, test-merge runs stay unlinked and keep blocking.
- A successful pilot would therefore prove that one real attestation verifies. It would not make any pull request eligible.

### 4.6 Permission comparison

No permission is added in Phase A. This compares what exists with what a future pilot would need.

| Permission | NEXUS workflow today | Pilot workflow would need | Why |
|---|---|---|---|
| `contents` | `read` | `read` | check out the fixture |
| `id-token` | none | `write` | obtain the short-lived signing identity |
| `attestations` | none | `write` | store the attestation with GitHub |
| secrets | none | none | not needed |
| deployment, packages, pull requests, actions | none | none | not needed |

`id-token: write` is assumed to let a job request an identity token for any audience, not only for signing. That is the main new exposure, and the reason the pilot is one job with no other steps. Whether a further permission is needed to record artifact metadata is not known and must be checked against current GitHub documentation in Phase B.

### 4.7 Risk register

Ratings are judgments, not measurements.

| # | Risk | Likelihood | Effect | Control |
|---|---|---|---|---|
| R-1 | The signing permission is reused by another step or a later edit to mint a token for a cloud provider. | Low | High | One job, no other steps; a guard test on the pilot workflow like the existing one; review of every change to that file. |
| R-2 | Pull request code reaches the signing job. | Low | High | Section 4.1: no signing on `pull_request` or `pull_request_target`, no candidate workflow, no checkout of a pull request ref. The workflow and the revision both come from `main`. |
| R-3 | The public log entry discloses more than intended. | Assumed certain | Low | See section 4.8; accepted in advance or the pilot is not run. |
| R-4 | The third-party action is replaced upstream. | Low | High | Pin by full commit SHA; review the pinned revision. |
| R-5 | A real attestation is read as authority to deploy. | Low | High | The report states review only; nothing consumes it; approval store and gates are not connected. |
| R-6 | The pilot workflow triggers a provider. | Low | High | Codex's trigger checks before any push; provider observations by two observers remain required. |
| R-7 | The trust root is pinned wrongly or goes stale. | Medium | Medium | Independent retrieval, recorded digest, re-pin procedure owned by the policy owner; a mismatch blocks. |
| R-8 | The verifier rejects a genuine attestation. | Certain today | Low | Section 4.2: a manual run is blocked until separately approved work. Record the reason code; change nothing during a pilot. |
| R-9 | The verifier accepts something it should not. | Low | High | Signed synthetic negatives in 007 and this phase; independent review before Phase B. |
| R-10 | Someone with write access starts the manual run on a branch other than `main`. | Medium | Medium | The certificate names the ref and commit; anything not on `main` at the reviewed commit must fail verification. Restricting who may start it is a repository setting, outside this phase. |
| R-11 | Stored attestations accumulate. | Low | Low | One manual run, one fixture; removal needs the same write permission and is a separate, authorized step. |

### 4.8 Costs and disclosure

Nothing in this section was checked against a live account or a real log entry.

- **Money: assumed nil, not confirmed.** No purchase is planned. GitHub-hosted runs for public repositories and the public sigstore service are assumed to be free of charge. Confirm on the account's billing page before Phase B; if anything is billable, stop.
- **Time.** One short job per attempt; reviewer time for the workflow file, the policy and the result.
- **Disclosure: assumed permanent and public.** A real attestation is assumed to write an entry to a public, append-only log that cannot be deleted. It is assumed to show the repository name, the workflow file and ref, the commit SHA, the run ID and attempt, the time, and the fixture's digest, and not file contents, secrets or member data. The exact contents must be confirmed from documentation before Phase B.
- **Disclosure through GitHub: assumed.** The attestation is assumed to be listed against the repository for anyone who can read it.

### 4.9 Stop procedure

Any one of these stops a pilot. None needs a deploy, a rollback or a database action.

1. **Before it runs:** do not merge the pilot workflow. Nothing else in this repository can sign.
2. **While it runs:** cancel the run, then disable the pilot workflow in the repository's Actions settings.
3. **Afterwards:** remove the pilot workflow file through a reviewed pull request. No long-lived key exists to revoke; the signing certificate is assumed to expire within minutes of issue.
4. **Verification side:** withdraw the policy pin. With no pinned policy or trust root, the collector blocks.
5. **Always stop if:** a provider trigger is found active, a secret appears in a log, the workflow needs any permission beyond section 4.6, anything is billable, the run was started by anything other than a person's manual action, or the run touches anything other than the fixture on `main`.

Log entries already written are assumed to stay public. That is accepted in advance or the pilot is not run.

## 5. Confirmed facts and assumptions

<!-- basis:start -->
| Statement | Basis | Standing |
|---|---|---|
| The three existing workflows run on `pull_request` and on pushes to `main`, and on nothing else. | workflow files, checked by test | confirmed |
| No existing workflow has `id-token` or `attestations` permission, or calls an attestation action. | workflow files, checked by test | confirmed |
| The verifier accepts only `push` and `pull_request` certificates, and the policy only `exact_head` and `test_merge`. | verifier and collector code, checked by test | confirmed |
| A policy naming `workflow_dispatch` is refused. | checked by test | confirmed |
| The repository is public. | GitHub metadata read in Mission 005 | confirmed then, not re-read |
| GitHub answered 404 for the attestation listing of the fixture digest. | read in Mission 007 | confirmed then, not re-read |
| The library needs a log entry and a verified time by default. | installed library source, checked by test | confirmed |
| The synthetic bundles use the `intoto` log entry type. | fixtures, checked by test | confirmed |
| GitHub's provenance field names and shapes match the 007 synthetic bundles. | documentation memory | assumed |
| Real attestations use the `dsse` log entry type. | documentation memory | assumed |
| A pilot would cost nothing. | documentation memory | assumed |
| Runs from forks get no identity to sign with. | documentation memory | assumed |
| A real attestation creates a permanent public log entry with the contents listed in 4.8. | documentation memory | assumed |
| `id-token: write` allows tokens for any audience. | documentation memory | assumed |
| `id-token: write` and `attestations: write` are the only permissions a pilot needs. | documentation memory | assumed |
| The real trust root rotates. | documentation memory | assumed |
<!-- basis:end -->

Every *assumed* row must be confirmed from current documentation, or by observation in an approved pilot, before it is relied on.

## 6. What Phase A tested

All offline, with the 007 synthetic bundles only.

- **Field map.** Every row in section 2 has a reason code the verifier really emits, and every `attestation_*` code the verifier emits has a row. For each tested field, changing only that expectation yields that row's reason code.
- **Signing rules.** The document prohibits signing on `pull_request` and `pull_request_target` and from candidate workflows, and states the manual-run block. The existing workflows have exactly the triggers section 5 says, none of them manual, and none can sign.
- **Manual runs are blocked.** The policy template is refused as written, and is still refused with every placeholder filled, because it names a manual run. A certificate expectation of a manual run fails against every synthetic bundle.
- **Supported shapes still fail closed.** Using the two run kinds the verifier does support, replayed offline: altered fixture bytes, a signed SBOM and other unrelated statements, each certificate mismatch, reversed parents, a changed base, an old and a superseded attempt, a stale attestation, and inaccessible evidence, which is never reported as missing. These are regression tests of the verifier, not a pilot.
- **Incompatibilities I-2, I-4, I-7, I-8, I-12 and I-13** are shown to block with the checks as they are. I-3 is confirmed as untested: every fixture uses the mock log's entry type.
- **No authority, no mutation.** No report grants anything; nothing is written; only allowlisted GET paths are asked for; no workflow, permission or dependency was added.

## 7. Limitations

- **No real attestation has been seen.** Every *unconfirmed* row in section 2 and every *assumed* row in section 5 is a prediction.
- **Nothing was checked against GitHub's documentation or the action's source** in this phase. It was offline.
- **A manual pilot cannot be verified by the current code.** That is a block, not a gap to close quietly (section 4.2).
- **Certificate mismatches are tested by changing the expectation**, because Phase A may not sign new bundles. The 007 fixtures cover the signed side of the same checks.
- **I-3 cannot be tested without a `dsse`-type bundle**, which the mock log does not produce. The `attestation_untimed` half of I-2 cannot be tested without a bundle timed by a timestamp authority.
- **I-5, I-6 (fork behaviour), I-9, I-10 and I-11 are not tested here.** They concern GitHub's behaviour or the real trust root.
- **Who may start a manual run is a repository setting**, not something this phase reads or changes.
- **Earlier gaps remain:** provider observations are supplied, the live transport is untested against GitHub, branch protection is not read.

## Manual compatibility addendum (before Phase B)

Section 4.2 and I-7 describe the Phase A baseline. The PR collector still refuses the pilot template.
The separate offline function `reviewManualSnapshot` in `scripts/nexus/manual-evidence.mjs` now
passes `workflow_dispatch` directly to the verifier. It never starts a run or grants release authority.

Use the test's policy shape, with independently reviewed values. The reviewer pins the exact main
commit, author and operator IDs, workflow ID and path, job, run and attempt, review time in epoch
milliseconds and external root digest. Supply the final policy digest separately and keep both files
outside the candidate directory. The reviewer must confirm authorship, prior review, workflow contents
and provider controls independently. IDs in a pinned policy are assertions, not proof of review.
The snapshot is a replay of the five read-only GitHub responses illustrated in the test.
It cannot prove live freshness, provider state or absence of subsequent reruns.
Multiple runs for this workflow at the same SHA or full result pages block review.

An evidence match only describes the supplied snapshot. The existing synthetic push bundle proves
rejection. A genuine manual certificate, statement shape and positive end-to-end match remain
unconfirmed. Phase B requires separate approval. No workflow, permission or signing change is included.
