# NEXUS 005: read-only evidence collector

**Report only.** `scripts/nexus/evidence-collector.mjs` gathers evidence about one pull request and says whether it is *eligible for human review*. It approves nothing, reserves nothing, writes nothing and has no deployment authority. The holds in [NEXUS-003](NEXUS-003.md) and [NEXUS-004](NEXUS-004.md) still apply.

Run the tests: `node --test "scripts/nexus/*.test.mjs"`.

## Rules it follows

- **Policy is trusted and pinned.** It is loaded from outside the candidate checkout and must match a SHA-256 digest the caller fixed in advance.
- **The candidate is never run.** The collector does not import, parse or execute anything from the checkout. It hashes artifact bytes and nothing more.
- **GitHub is read through one narrow adapter.** The adapter can only ask for an allowlisted path of one repository. It has no method, body or header to set. The collector ships no network client and takes no credential; the caller injects the transport.
- **Missing means blocked.** An unavailable source, a full page of results or an unstated provider setting blocks. Nothing is inferred from an absence of activity.

## What it checks

| Area | Evidence | Blocks on |
|---|---|---|
| Revision | PR head, base, GitHub's test merge and its two parents, current base branch tip | closed or draft PR, fork, no test merge, test merge that is not head-on-base, base moved, any change between the first and last read |
| Identity | PR author, commit authors and committers, latest review per reviewer | no approval on the exact head, self-approval, unlisted approver, stale or withdrawn approval, commit with no identity |
| CI | Required workflows by numeric ID and file path, newest run and attempt, each required job, the head's check runs | missing run, same name under another ID or file, wrong event, other revision or fork, incomplete, failed, skipped, cancelled, stale, earlier attempt, same-named check from another app or run |
| Artifact | SHA-256 of local bytes, approved digest, provenance (subject, builder, source, run) | digest mismatch, other builder, wrong repository or revision, a run that was not verified above |
| Providers | Two independent observers, each stating account, project, service, environment, branch, automatic deployment and previews | fewer than two observers, an observer who authored the change, unavailable or stale observation, target not stated exactly, either setting not `disabled`, an unlisted target |

Each workflow in the policy says whether it must have run on the **test merge** (a `pull_request` run) or the **exact head** (a `push` run). The report records which one each run was. Provenance must name the same kind.

## The report

JSON: verdict, sorted reason codes, the subject revisions, the runs and attempts used, approvals, artifact digests, and every source with the time it was observed. Identities appear only as hashed labels. Strings from GitHub are copied only when they are a known status code or a timestamp.

## Examples

- **Clean synthetic case:** built in `evidence-collector.test.mjs`. Every identifier is made up. Result: eligible for review.
- **Historical, PR 1449:** `scripts/nexus/evidence/pr-1449.snapshot.json` is a read-only capture of public metadata taken after the PR merged, with `pr-1449.policy.example.json`. Result: **not eligible**, for six reasons. The PR is closed, GitHub no longer reports a test merge as mergeable, the base branch has moved, there was no review, and no artifact or provider observations were supplied. What the capture does confirm: the merge commit's parents are exactly the recorded base and head, and all three required workflows (7 jobs) succeeded on attempt 1 for that head.

## Gaps

- **No live transport.** Only the offline snapshot transport ships. A real run needs a protected caller to supply a GET-only transport and a credential with read access only; neither exists here.
- **A snapshot is not proof.** Whoever captures it can alter it. The PR 1449 file shows the collector's logic on real shapes; it is not evidence about that PR for any decision.
- **Provenance is unsigned.** It is compared, not verified. A real check needs a signed attestation and a verified builder identity.
- **Observers are names.** Provider observations are supplied as input. Nothing here reads a provider, and nothing proves who an observer is.
- **The clock is supplied.** The caller passes the current time.
- **The policy example is not real policy.** Approvers, builder, observers and provider IDs in it are placeholders. Required workflow IDs are the real ones as of the capture.
- **Required checks are the policy's list.** The collector does not read branch protection, so it cannot confirm GitHub enforces the same list.
- **One page only.** More than 99 commits, reviews, runs, jobs or checks blocks instead of paginating.
- **A merged PR cannot pass.** After merge GitHub reports the real merge commit and a moved base, so history can be inspected but not re-qualified.
