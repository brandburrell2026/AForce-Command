# NEXUS 004: single-use approvals, simulated

**Simulation only.** Nothing here deploys, rolls back or cleans up anything, and a passing run authorizes nothing. The hold in [NEXUS-003](NEXUS-003.md) still applies: do not publish until provider settings have been verified.

## What is here

| File | Role |
|---|---|
| `scripts/nexus/release-gate.mjs` | Policy. Pure; reads no file, clock or network. |
| `scripts/nexus/reservation-store.mjs` | Disposable store and decision journal on a local directory. |
| `scripts/nexus/simulate.mjs` | Runs one decision and records a pretend result in the store. |
| `scripts/nexus/fixtures.mjs` | Synthetic keys, IDs and "secrets" for the tests. |
| `.github/workflows/nexus.yml` | Runs every `scripts/nexus/*.test.mjs` on Node 24. Read-only. |

Run locally: `node --test "scripts/nexus/*.test.mjs"`.

## What an approval binds

An Ed25519 signature over one canonical JSON payload: immutable repository ID, full commit, artifact digest, provider account, exact service ID, exact environment ID, action, approver, approval ID, issue time and expiry (one hour at most). `deploy`, `rollback` and `cleanup` are separate actions; an approval for one never passes for another. A cleanup approval also carries its own scope: operation, database, row limit (1,000 at most) and a window that closes within the hour.

## What must come from outside the candidate

The caller supplies these. The simulator refuses to read them, the store or the journal from inside the candidate checkout.

- **Policy:** repository ID, approver keys with their identity and per-target grants, required check names, inventory observers, and whether maintenance is enabled.
- **Clock:** the current time.
- **Identity:** who is asking, and who authored the revision. The approver must be neither, and may not attest the inventory.
- **CI:** results for this repository and this exact commit, every required check green, observed in the last 15 minutes.
- **Provider inventory:** two observers named in the policy, each listing provider, account, project, service, environment and whether automatic deployment is off. The two lists must be identical and fresh, must contain the target under the approved account, and must show automatic deployment off for every listed target.

Missing, stale or conflicting evidence denies.

## Order of one decision

1. Policy. A denial is journaled and nothing else happens.
2. Journal `policy_passed`. If the journal cannot be written, deny; the approval is not spent.
3. Reserve: take the target lock, then create the approval record. Both are atomic create-if-absent.
4. Simulated action.
5. Journal `completed`, mark the approval done, release the lock.

The journal line holds five fields and no others: decision ID, time, target (`service/environment`), revision, reason code. Values that fail validation are written as `null`. Approval IDs appear in the store only as hashes.

## Recovery

A target lock that outlives its process means an action started and its outcome is unknown. Every later attempt on that target is denied with `target_locked`. Other targets are unaffected.

1. Find the cause in the journal: a `policy_passed` line with no `completed` line for the same decision ID, or a `reconcile_required` line.
2. Establish the real state of the target from the provider. Do not infer it from the store.
3. Record it: `node scripts/nexus/simulate.mjs reconcile --store … --trusted … --candidate … --service … --environment … --operator … --outcome applied|not_applied`. This writes a reconciliation record and releases the lock.
4. Obtain a new approval. The one that held the lock stays spent, and any approval signed at or before the reconciliation time is refused (`approval_predates_reconciliation`).
5. Restoring the previous revision is a `rollback`: its own approval, for that target, with green checks for the revision being restored.

`store_unavailable` and `journal_unavailable` deny before anything is reserved. Fix the store or journal and retry with the same approval. Never repair a store by deleting records; provision a new empty one and treat every outstanding approval as void.

## Limitations

- **It gates nothing.** Provider integrations act on pushes regardless of this code. Only provider settings stop them.
- **Evidence is taken as given.** The gate checks that evidence is present, fresh, consistent and matches the target. It does not fetch it. A real runner must obtain CI results, identities and inventory itself from the provider, and must prove who the observers are; here an observer is a name in a file.
- **The clock is a file.** A real runner needs a time source that neither the candidate nor the approver can set.
- **The store is local.** Atomicity rests on hard-link creation in one directory on one machine. It is not safe on network filesystems, across hosts or replicas, and it has no backup. The 32-process test proves the property on a local Linux filesystem only.
- **The store is not tamper-evident.** Anyone who can write the directory can delete a record or a lock, or edit the journal. A real ledger needs access control and integrity protection.
- **No artifact is fetched.** The digest is compared, never computed from a real image.
- **No cleanup executor exists.** Cleanup is denied by policy unless maintenance is enabled, and the simulator refuses it even then.
- **Reconciliation is trusted.** The operator's statement is recorded, not verified, and one operator is enough.
- **The workflow is a test job.** It is not a required check and changes no branch protection.
- **Not run on Node 24 yet.** Local runs used Node 22; the workflow's Node 24 run happens only after a push.
