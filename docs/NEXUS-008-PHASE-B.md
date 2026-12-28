# NEXUS 008 Phase B: offline preparation (non-executable)

**Specification and offline tests only. Nothing here can issue an attestation.** This adds this document and `scripts/nexus/phase-b.test.mjs`. It adds no workflow file, permission, dependency, key, secret or fixture, and changes no existing code or test. Running a pilot still needs separate approval before activation.

It builds on [Phase A](NEXUS-008-PHASE-A.md), its manual compatibility addendum and `scripts/nexus/manual-evidence.mjs`. Every Phase A rule and every hold from NEXUS-003 to 007 still applies.

```bash
node --test "scripts/nexus/*.test.mjs"
```

`phase-b.test.mjs` reads this document and fails if the pins, the control order or the gap table drift.

## 1. Proposed action pins (candidates, not approved)

<!-- pins:start -->
| Action | Candidate full commit SHA | Required inputs | Standing |
|---|---|---|---|
| `actions/checkout` | `f548e57e544e1ff5a4c46bf1e1b8685f8e4a348a` | `persist-credentials: false` | candidate, not approved |
| `actions/attest` | `8328c6e79c9e5a3aad215ba0398509307198c365` | `push-to-registry: false`, `create-storage-record: false` | candidate, not approved |
<!-- pins:end -->

- **Evidence.** Codex reports reading each upstream `action.yml` and source at these commits through GitHub. They are source snapshots, not approved releases.
- **Not evidenced in this repository.** No active workflow names either SHA. The existing workflows pin by tag (`v7` for checkout). This document was prepared offline and did not read upstream, so the SHAs, the input names and the action's transitive dependencies are unverified by its author.
- **Blocked until:** a second person confirms each SHA exists upstream on the action's own repository (not a fork), reads `action.yml` and the bundled code at that commit, confirms the two `actions/attest` inputs exist and default as assumed, and the project owner approves. Phase A rule 7 names GitHub's "official build-provenance action"; whether `actions/attest` is that action is part of this confirmation.
- A tag or branch reference is never acceptable. Any change of SHA restarts the review.

## 2. Controls required before any grant

"Grant" means merging a workflow that holds `id-token: write` or `attestations: write`. A certificate in the public log cannot be withdrawn, so controls that only detect a bad run afterwards are not enough. Each row must be in place and independently confirmed first, in this order.

<!-- controls:start -->
| # | Control, before issuance | Where it lives | Standing |
|---|---|---|---|
| C-1 | **Reruns blocked.** The signing job refuses any `run_attempt` other than 1, as its first step, before checkout. One run, one attempt, one certificate. A failed pilot is not rerun; it is reviewed. | pilot workflow (future) | not built |
| C-2 | **Off-main dispatch blocked.** The same first step refuses any ref other than `refs/heads/main` and any commit other than the reviewed one. The manual trigger takes no inputs. | pilot workflow (future) | not built |
| C-3 | **Named operator only.** The first step refuses any actor other than the one operator ID in the pinned policy. Who may start a run at all is a repository setting. | pilot workflow and repository settings | not built, not read |
| C-4 | **Protected environment.** The job runs in an environment limited to `main` with a required reviewer who is neither operator nor author, so GitHub itself refuses an off-main run or an unreviewed rerun before the job starts. | repository settings | assumed available, not confirmed |
| C-5 | **Cloud trust is empty.** No cloud or deployment provider trusts this repository's Actions identity. Checked by the operator on each provider account. | provider accounts | not read |
| C-6 | **Billing confirmed nil.** Section 6. | GitHub account | not read |
| C-7 | **Disclosure accepted in writing.** Section 5. | project owner | not given |
| C-8 | **External trust root and policy pinned.** Section 4. | reviewer's machine | not done |
| C-9 | **Pins approved.** Section 1. | project owner | blocked |
| C-10 | **Guard test for the pilot workflow** merged with it: exactly the permissions of Phase A 4.6, the two pinned actions, no other step, trigger, secret or cache. | `scripts/nexus` (future) | not built |
<!-- controls:end -->

C-1 and C-2 follow Grok's recommendation and are placed before every grant. Two points need a founder decision, not a quiet change:

- **Guard step.** C-1 to C-3 add a fourth step to the "one job, three steps" of Phase A rule 7. A job-level permission is held for the whole job, so the guard limits what the job does, not what it could do. C-4 is the control that acts before the job holds anything.
- **C-4 is an assumption** about GitHub environment protection, written from documentation memory.

## 3. Gaps in the offline review, and the tests

`reviewManualSnapshot` reviews a supplied snapshot after the fact. The tests use only the Mission 007 fixtures. None signs, reads a network or grants anything.

<!-- gaps:start -->
| # | Gap | Today | Test |
|---|---|---|---|
| G-1 | **Replay.** The review keeps no record, so the same snapshot can be reviewed any number of times within its hour and answers the same each time. | Open. Blocked only by age. | replay |
| G-2 | **Reruns.** A rerun that the policy did not pin is refused, and so is a second run at the same commit. But a policy may pin an attempt above 1, and a rerun after capture is invisible. | Partly open. C-1 closes it at the source. | reruns |
| G-3 | **Off-main.** A run on another branch, a moved `main` and a non-main policy ref are refused, after the certificate already exists. | Detected, not prevented. C-2 and C-4. | off-main |
| G-4 | **Operator.** Reviewer must differ from operator and author. Operator and author may be the same person. IDs are assertions. | Partly open. | operator |
| G-5 | **External trust root.** A root or policy inside the candidate directory, or with the wrong digest, is refused. The only root in the repository is the sigstore mock one; it must never be the pilot's root. | Enforced offline. Real root never seen. | trust root |
| G-6 | **One fixture.** Only the fixed fixture digest is looked up. No attestation, or a full page, is refused. More than one matching attestation is refused. | Enforced offline. | one fixture |
| G-7 | **Disclosure, cloud trust, billing.** Not readable from the repository. | Manual controls C-5 to C-7. | document |
| G-8 | **Genuine certificate.** No real manual attestation has been seen. A positive match remains unconfirmed. | Open until a pilot. | none possible |
<!-- gaps:end -->

Open gaps are recorded by tests that assert today's behaviour, so closing one later is a visible change.

## 4. External trust root

- Obtained by the reviewer from the sigstore project's own distribution, on a machine and network path independent of the repository and of the operator.
- Its SHA-256 is recorded in the pinned policy before the run. The policy digest is supplied separately. Both files stay outside the checkout.
- A second person obtains the root independently and compares digests. A mismatch stops the pilot.
- The root is assumed to rotate. A stale pin blocks; it is re-pinned by the reviewer, never by the operator or author.

## 5. Disclosure

Assumed, as in Phase A 4.8, and to be confirmed from current documentation before approval: one permanent public log entry naming the repository, workflow file and ref, commit, run ID and attempt, time and fixture digest. Confirm whether operator identity appears. Check the complete metadata for sensitive content before approval. `push-to-registry: false` and `create-storage-record: false` disable registry publication and storage-record creation only. The public log and GitHub attestation remain. The project owner accepts this in writing first, or the pilot is not run.

## 6. Cloud trust and billing

- **Cloud trust.** `id-token: write` is assumed to allow a token for any audience. Before the grant the operator confirms, on each account, that no AWS, Google Cloud, Azure, Vercel, Railway, Replit or other provider has a trust policy, workload identity pool or OIDC integration naming this repository or its owner. The result is recorded with the date. Any trust found stops the pilot.
- **Billing.** Assumed nil for a public repository and the public sigstore service; not confirmed. Before the grant an account owner reads the billing and Actions usage pages, records the result, and confirms no spending limit or paid feature is touched. Anything billable stops the pilot.

## 7. Cleanup plan

Runs whether the pilot passes, fails or is stopped. None of it is a deploy, rollback or database action.

1. Disable the pilot workflow in Actions settings as soon as the one run ends.
2. Remove the workflow file and its guard test through a reviewed pull request. Confirm no workflow holds `id-token` or `attestations`.
3. Remove the protected environment and any dispatch restriction added for the pilot, or record why it stays.
4. Decide, with separate approval, whether to delete the stored attestation from GitHub. The public log entry is assumed permanent.
5. Withdraw the policy and root pins. Keep the snapshot, policy, root digest and reason codes as review records outside the repository.
6. Re-read cloud trust and billing once, and record that nothing changed.
7. Record the outcome in a NEXUS document. A failed pilot changes no check.

## 8. Independent verification checklist

Done by the reviewer, who is neither author nor operator, outside the checkout.

Before the run:

- [ ] Controls C-1 to C-10 each confirmed by reading, not by report.
- [ ] Workflow file on `main` read in full: one job, the two pinned SHAs, the three inputs of section 1, permissions exactly as Phase A 4.6, manual trigger only, no inputs.
- [ ] Reviewed commit, author ID, operator ID, workflow ID and path, and job name pinned in the policy. Attempt pinned as 1.
- [ ] Trust root obtained independently and digest compared by a second person.
- [ ] Fixture digest computed by hand and equal to the one the review uses.

After the run:

- [ ] Exactly one run of the pilot workflow at that commit, attempt 1, started by the operator, on `main`.
- [ ] Snapshot of the five read-only responses captured within the hour and reviewed once.
- [ ] `reviewManualSnapshot` result and reason recorded as returned. `releaseAuthorized` is false in every case.
- [ ] Exactly one attestation for the fixture digest; log entry contents compared with section 5.
- [ ] No provider deployment, no secret in any log, nothing billed.
- [ ] Cleanup steps 1 to 7 completed and recorded.

A match describes one snapshot. It authorizes no release and makes no pull request eligible.

## 9. Limitations

- Prepared offline. Nothing was read from GitHub, sigstore or any provider.
- The pins are reported by Codex and unverified here.
- C-4, section 5 and section 6 rest on documentation memory.
- The tests that reach the sigstore verifier need the pinned package installed from the frozen lockfile.
