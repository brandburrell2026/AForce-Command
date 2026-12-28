# NEXUS 008 • controlled signing review

**Decision requested now — review the design only. Keep activation blocked.** The companion [disabled YAML](NEXUS-008-pilot.yml.disabled) lives outside GitHub's workflow directory and its job condition starts with literal false. Even copying the file into place would leave the job disabled. No approval, grant, environment, variable or dispatch is created here.

## What a future run would cover

One manual event with no inputs, one approved main revision, one operator, one attempt, one regular file. The checkout is sparse and credentials must not persist. The digest is fixed twice so a modified checkout cannot select a different signing subject. No registry push, storage record, custom build, cache or deployment. The two upstream commits remain candidates. The proposed job has contents read and two write scopes for identity and attestation only. These are job-wide, including checkout. The shell guard cannot prevent token issuance by itself.

## Decisions before installation

1. Resolve every [Phase B control](NEXUS-008-PHASE-B.md). Verify the bundled actions and dependency chain, identity trust across providers, zero billing, permanent public disclosure and external trust root. No production role may trust this identity.
2. Prove that untrusted branches, tags and modified workflow copies cannot receive signing authority. Require independently enforced branch and workflow protections, a dedicated main-only environment without secrets, an independent reviewer, no self-review and no bypass. Confirm native reviewer enforcement with [deployment disabled](https://docs.github.com/en/actions/reference/workflows-and-actions/workflow-syntax#example-using-an-environment-without-creating-a-deployment). Custom deployment protection rules are incompatible with that setting. Stop if controls cannot be enforced.
3. The proposed repository variables NEXUS_OPERATOR_ID and NEXUS_REVIEWED_SHA must come from the independent policy owner after the installation commit is known. Compare them with an external record. Do not permit duplicate names or operator edits. Verify the final main commit, parents and workflow bytes independently. Never embed the containing commit's own SHA in its file.
4. Under separate run approval, the independent reviewer would verify exactly one pending run and bind its numeric ID with the environment-only NEXUS_APPROVED_RUN_ID before job start. Prove variable visibility and timing in a harmless separate exercise before relying on it. Never approve a second dispatch. Concurrency alone cannot prevent replay. The first step checks this ID before checkout, after job permissions become available. A missing, stale or inconsistent value must stop the run. If the reviewer cannot enforce single use before granting access, keep the pilot blocked.
5. A future installation PR must replace the three-workflow inventory assertions with equally strict controls over the exact reviewed fourth workflow. Keep all current guards in this draft. Installation and dispatch need separate decisions. The proposed job has four steps because Phase B requires a pre-check before the three Phase A steps.

## Evidence and stop conditions

A skipped job, a green check or a snapshot alone proves nothing about signing. Require fresh independent run and attempt reads, latest main and ordered parents, the pinned external policy and root, one matching certificate and signed statement, log time, fixture digest, and unchanged deployment controls. Reject a retry even if the offline reader accepts a pinned later attempt. No result grants release authority.

Stop on drift, missing evidence or unexpected cost. For any future authorized pilot, arrange cancellation and removal of access with the owner in advance. Withdrawal of the policy, workflow removal and any settings changes require separate approval. A public log record cannot be recalled.
