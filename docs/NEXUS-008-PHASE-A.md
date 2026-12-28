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

`scripts/nexus/phase-a.test.mjs` reads this document. It fails if the field map or the policy template below drift from what the verifier does.

## 1. Why a pilot would be needed

Mission 007 found no attestation in this repository and no workflow able to produce one. The verifier has only ever seen synthetic bundles signed by the sigstore project's mock authority. Whether a real GitHub attestation passes it is unknown. A pilot would answer that with one harmless file.

## 2. GitHub provenance fields and the verifier

Sources for this table: the verifier's code, the 007 synthetic bundles, and the installed `@sigstore/verify` 4.1.5 source. The GitHub side is written from documentation memory, not from a real bundle. Nothing was fetched.

**Status** means: *tested* (a 007 synthetic bundle exercises the check), *unconfirmed* (expected to match a real attestation, never observed).

<!-- field-map:start -->
| GitHub field | Carried in | Verifier expects | Reason code | Status |
|---|---|---|---|---|
| OIDC issuer | certificate | the policy's issuer, exactly | `attestation_wrong_issuer` | tested |
| Repository ID | certificate | the policy's repository ID | `attestation_wrong_repository` | tested |
| Signer workflow (`job_workflow_ref`) | certificate | this repository's build workflow file, at any ref | `attestation_wrong_builder` | tested |
| Event commit (`sha`) | certificate | head commit for a push run, test merge commit for a pull request run | `attestation_wrong_revision` | tested |
| Workflow commit (`job_workflow_sha`) | certificate | the same commit as the event commit | `attestation_wrong_workflow_revision` | unconfirmed |
| Event (`event_name`) | certificate | `push` or `pull_request`, by how the policy says the workflow runs | `attestation_wrong_event` | tested |
| Run and attempt | certificate | GitHub's newest run and newest attempt of that workflow | `attestation_not_latest_run` | tested |
| Statement type | signed statement | in-toto Statement v1 | `attestation_wrong_statement_type` | tested |
| Predicate type | signed statement | SLSA provenance v1 | `attestation_wrong_predicate_type` | tested |
| Subject digest | signed statement | SHA-256 of the fixture bytes, computed by the collector | `attestation_wrong_subject` | tested |
| Build type, workflow, builder ID, invocation, event, repository ID, source commit | signed statement | all present and equal to the certificate's answers | `attestation_provenance_unbound` | unconfirmed |
| Log time | transparency-log entry | within the policy's maximum age | `stale_attestation` | tested |
| Log time present | transparency-log entry | a signed log time above zero | `attestation_untimed` | unconfirmed |
| Signature, chain, log entry | bundle | accepted by the library under the pinned root | `attestation_rejected` | tested |
<!-- field-map:end -->

The two *unconfirmed* statement and certificate rows are the main thing a pilot would settle. The verifier compares the provenance fields for exact equality, so any difference in how GitHub writes them stops the pilot instead of passing quietly.

## 3. Incompatibilities and unknowns

None of these was worked around. Each either blocks today or is unknown until a real bundle is seen.

| # | Item | Effect today | Basis |
|---|---|---|---|
| I-1 | **Pull request runs only.** This repository's workflows run on `pull_request`, so a pilot attestation binds GitHub's test merge commit, not the head. | It must be re-issued whenever the base moves. Blocks as `attestation_wrong_revision` otherwise. | repository workflows |
| I-2 | **Log time.** The wrapper reads signing time from the log entry's integrated time. A bundle timed only by a timestamp authority, or by a newer log that records no integrated time, has none. | Blocks. Where the library finds no verified time at all it rejects the bundle (`attestation_rejected`, shown offline). Where a timestamp authority supplies the time, the library may accept and the wrapper then blocks as `attestation_untimed` (not testable offline). | library source |
| I-3 | **Log entry type.** The synthetic bundles use the `intoto` entry type because the mock log supports it. Real attestations are expected to use `dsse`. | The library's `dsse` path has never run here. Untested, not known to fail. | fixtures, library source |
| I-4 | **Private-repository attestations.** These are expected to carry no public log entry. | The library's default needs one. Blocks as `attestation_rejected`. Not relevant while the repository is public. | library source |
| I-5 | **Reusable workflows.** The signer would be the called workflow while the provenance names the caller. | The verifier needs them to be the same file. Blocks as `attestation_provenance_unbound`. | verifier code |
| I-6 | **Pull requests from forks.** GitHub gives fork runs no identity to sign with. | No attestation can exist. Blocks as missing or inaccessible. | documentation memory |
| I-7 | **Other events.** Manual, merge-queue, tag and release runs. | Not one of the two events the policy can name. Blocks as `attestation_wrong_event`. | verifier code |
| I-8 | **Bundles not listed inline.** If GitHub returns a link instead of the bundle. | The collector does not follow links. Blocks as `attestation_rejected`. | collector code |
| I-9 | **Reading without credentials.** The live transport sends none. GitHub answered 404 for this route in Mission 007. | Reports `inaccessible`, never `missing`. May make the route unreadable for the live transport altogether. | Mission 007 observation |
| I-10 | **Real trust root.** Not pinned, not fetched. It also rotates. | With no pinned root, blocks as `trust_root_pin_mismatch`. A pinned root goes stale and must be re-pinned by the policy owner. | policy design |
| I-11 | **Workflow commit on a pull request.** Whether GitHub's workflow commit equals the test merge commit is not confirmed. | If it differs, blocks as `attestation_wrong_workflow_revision`. | documentation memory |
| I-12 | **More than twenty attestations for one digest.** | Only the first twenty are checked. A valid one beyond that is not seen. | collector code |

## 4. Pilot design (not executable)

This section is prose on purpose. It contains no workflow file and no commands for signing. Writing the workflow is Phase B work and needs its own authorization and review.

### 4.1 What the pilot would do

1. **One fixed, harmless file.** The subject is `scripts/nexus/evidence/artifact.fixture.txt`, already in the repository. Nothing is built, packaged, uploaded as a release or deployed.
2. **From a reviewed revision.** The pilot runs on one pull request whose head commit a named reviewer has approved. The attestation is issued for GitHub's test merge of that head.
3. **One new, separate workflow.** It would be the only workflow with signing permissions. The existing NEXUS workflow stays read-only, and its guard test keeps failing if it gains any.
4. **One job, three steps:** check out, hash the fixture, ask GitHub to attest that digest with its official build-provenance action pinned by full commit SHA. No package install, no secrets, no cache, no other step.
5. **Never on forks, never on main, never on a schedule.**

### 4.2 Independent policy and trust root

- The policy is written by someone other than the pull request author, kept outside the repository checkout, and pinned by SHA-256 when the collector is started.
- The policy pins the SHA-256 of the trust root. The trust root is obtained by the policy owner from the sigstore project's own distribution, independently of the pull request, and its digest is recorded before the pilot runs.
- A trust root or policy found inside the candidate checkout is refused, as today.

Template. The angle-bracket values are placeholders; with any of them left in, the collector refuses the policy.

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
      "ranOn": "test_merge", "jobs": ["<PILOT_JOB_NAME>"] }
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

### 4.3 Verification

Run by someone other than the author, outside the candidate checkout, with the collector as it is on main.

- **Digest.** The collector hashes the fixture bytes itself and looks up attestations for that digest only.
- **Builder.** The certificate must name the pilot workflow file in this repository, the pinned issuer and this repository's ID.
- **Run.** The certificate must name the newest run and newest attempt GitHub reports for that workflow on the pull request.
- **Revision.** The certificate must name GitHub's current test merge commit, whose parents GitHub records as base then head.
- **Statement.** in-toto Statement v1, SLSA provenance v1, agreeing with the certificate.

### 4.4 Build proof and test proof stay separate

- **Build proof** would read `verified` only if the attestation passes every check above.
- **Test proof** is unaffected by it. The required checks must still pass on their newest attempt, and each test-merge run still needs its own attestation to be linked. The pilot attests one workflow only, so other required workflows would still read `unverified`.
- A successful pilot therefore proves that one real attestation verifies. It does not make any pull request eligible.

### 4.5 Permission comparison

| Permission | NEXUS workflow today | Pilot workflow would need | Why |
|---|---|---|---|
| `contents` | `read` | `read` | check out the fixture |
| `id-token` | none | `write` | obtain the short-lived signing identity |
| `attestations` | none | `write` | store the attestation with GitHub |
| secrets | none | none | not needed |
| deployment, packages, pull requests, actions | none | none | not needed |

`id-token: write` lets a job request an identity token for any audience, not only for signing. That is the main new exposure, and the reason the pilot is one job with no other steps. Whether a further permission is needed to record artifact metadata is unconfirmed and must be checked against current GitHub documentation in Phase B.

### 4.6 Risk register

| # | Risk | Likelihood | Effect | Control |
|---|---|---|---|---|
| R-1 | The signing permission is reused by another step or a later edit to mint a token for a cloud provider. | Low | High | One job, no other steps, no cloud trust configured for this repository; guard test on the pilot workflow like the existing one; review of every change to that file. |
| R-2 | A pull request edits the pilot workflow itself and signs something else. | Medium | Medium | The verifier binds the workflow file, commit, run and digest; a changed workflow still cannot attest a different digest as the fixture. Approval of the exact head is required. |
| R-3 | The public log entry discloses more than intended. | Certain | Low | See disclosure below; the repository is already public. |
| R-4 | The third-party action is replaced upstream. | Low | High | Pin by full commit SHA; review the pinned revision. |
| R-5 | A real attestation is read as authority to deploy. | Low | High | The report states review only; nothing consumes it; approval store and gates are not connected. |
| R-6 | The pilot workflow triggers a provider. | Low | High | Codex's trigger checks before any push; provider observations by two observers remain required. |
| R-7 | The trust root is pinned wrongly or goes stale. | Medium | Medium | Independent retrieval, recorded digest, re-pin procedure owned by the policy owner; a mismatch blocks. |
| R-8 | The verifier rejects a genuine attestation (section 3). | Medium | Low | Expected outcome of a pilot; record the reason code, change nothing during the pilot. |
| R-9 | The verifier accepts something it should not. | Low | High | Signed synthetic negatives in 007 and this phase; independent review before Phase B. |
| R-10 | Stored attestations accumulate. | Low | Low | One pull request, one fixture; removal needs the same write permission and is a separate, authorized step. |

### 4.7 Costs and disclosure

- **Money.** No purchase is planned. GitHub-hosted runs for public repositories and the public sigstore service are expected to be free of charge. Confirm against the account's billing page before Phase B; if anything is billable, stop.
- **Time.** One short job per attempt; reviewer time for the workflow file, the policy and the result.
- **Disclosure, permanent.** A real attestation writes an entry to a public, append-only log. It cannot be deleted. It would show the repository name, the workflow file and ref, the pull request number, the commit SHA, the run ID and attempt, the time, and the fixture's digest. All of that is already public for this repository. It would not contain file contents, secrets or member data.
- **Disclosure, GitHub.** The attestation is listed against the repository and visible to anyone who can read it.

### 4.8 Stop procedure

Any one of these stops the pilot. None needs a deploy, a rollback or a database action.

1. **Before it runs:** do not merge or push the pilot workflow. Nothing else in this repository can sign.
2. **While it runs:** cancel the run, then disable the pilot workflow in the repository's Actions settings.
3. **Afterwards:** remove the pilot workflow file through a reviewed pull request. No long-lived key exists to revoke; the signing certificate expires within minutes of issue.
4. **Verification side:** withdraw the policy pin. With no pinned policy or trust root, the collector blocks.
5. **Always stop if:** a provider trigger is found active, a secret appears in a log, the workflow needs any permission beyond section 4.5, anything is billable, or the run touches anything other than the fixture.

Log entries already written stay public. That is accepted in advance or the pilot is not run.

## 5. What Phase A tested

All offline, with the 007 synthetic bundles only.

- **Field map.** Every row in section 2 has a reason code the verifier really emits, and every `attestation_*` code the verifier emits has a row. For each tested field, changing only that expectation yields that row's reason code.
- **Policy template.** With placeholders it is refused. Filled with synthetic values it is accepted, and it then blocks on evidence, not on shape. A template that pins no trust root, or a different one, blocks.
- **Pilot scenario.** A pull request run attested for the test merge: no blocking reason, and still not eligible because replayed evidence never is.
- **Blocked:** altered fixture bytes, a signed SBOM and other unrelated statements, each certificate mismatch, reversed parents, a changed base, an old and a superseded attempt, a stale attestation, and inaccessible evidence (404, no answer, malformed), which is never reported as missing.
- **Incompatibilities I-2, I-4, I-7, I-8 and I-12** are shown to block with the checks as they are. I-3 is confirmed as untested: every fixture uses the mock log's entry type.
- **No authority, no mutation.** The report grants nothing; nothing is written; only allowlisted GET paths are asked for; the approval store and gates are not touched; no workflow, permission or dependency was added.

## 6. Limitations

- **No real attestation has been seen.** Every *unconfirmed* row and every item in section 3 marked documentation memory is a prediction.
- **The GitHub field names are from memory.** They were not checked against GitHub's documentation or the action's source in this phase.
- **Certificate mismatches are tested by changing the expectation**, because Phase A may not sign new bundles. The 007 fixtures cover the signed side of the same checks.
- **I-3 cannot be tested without a `dsse`-type bundle**, which the mock log does not produce. The `attestation_untimed` half of I-2 cannot be tested without a bundle timed by a timestamp authority.
- **I-1, I-5, I-6, I-9, I-10 and I-11 are not tested here.** They concern GitHub's behaviour or the real trust root, which Phase A does not touch.
- **The risk ratings are judgments**, not measurements.
- **Earlier gaps remain:** provider observations are supplied, the live transport is untested against GitHub, branch protection is not read.
