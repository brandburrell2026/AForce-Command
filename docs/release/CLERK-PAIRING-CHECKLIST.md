# External beta Clerk pairing checklist

The guard evaluates four profile and platform combinations in
`artifacts/aforce-os/eas.json`. It checks both iOS and Android overrides
for `beta-external` and `beta-external-apk` to catch inherited settings.
The APK is an Android artifact. These checks do not establish which
artifacts have been built or installed.
**Current verdict: BLOCKED** on all four. Each inherits a development (test)
sign-in key from `production`, and no approved server evidence was supplied.

The pairing rule comes from
(`governance/CLERK-PAIRING-STATE.md`): **the client's Clerk instance must be the
server's Clerk instance**, and for an external release both must be a
production instance.

## Run it

```bash
node scripts/release/clerk-pairing-guard.mjs
```

```bash
node --test scripts/release/clerk-pairing-guard.test.mjs
```

Both commands run offline. The tests use temporary local fixtures. For the guard, add
`--json` for a machine-readable report. Exit `0` = paired, `1` = blocked,
`2` = the check could not run. **Anything other than `0` means do not build
and do not distribute.** There is no override flag and no policy flag.

This guard runs **alongside** the release preflight
(`docs/release/BETA-EXTERNAL-PREFLIGHT.md`), not instead of it. Both must exit
`0`.

The report never prints a key, a host, a server address or anything from the
evidence file — only the profile, the platform, the field, where the value
came from, and a reason code.

## What it checks

**Per binary.** Each profile is resolved per platform the way EAS resolves it:
`extends` is followed to the root, child values replace parent values, `env`
is merged key by key, and then the platform object (`ios` / `android`, itself
merged along the chain) is laid over the result. So a platform value wins on
its platform even when a parent set it and the child set the common one. The
report says which profile and which section the sign-in key came from.

| Area | Blocks when | Codes |
|---|---|---|
| Sign-in key | none resolves from the committed file; malformed; a `pk_test_` key, set directly or inherited; a live key for a development instance | `CLERK_KEY_MISSING` `CLERK_KEY_MALFORMED` `CLERK_TEST_KEY` `CLERK_DEV_INSTANCE` |
| Pairing | the key's instance is not the one the evidenced server validates against; the API base is not the server the evidence was taken from; there is no accepted evidence | `CLERK_PAIRING_MISMATCH` `SERVER_NOT_EVIDENCED` `PAIRING_UNVERIFIED` |
| Platform overrides | `ios.env` or `android.env` sets the sign-in key, the API base, or any sign-in routing variable — at any level of the chain, **even when it restates the correct value** | `PLATFORM_AUTH_OVERRIDE` |
| Sign-in routing | `EXPO_PUBLIC_BETA_STAGING`, `EXPO_PUBLIC_BETA_CLERK_PUBLISHABLE_KEY`, `EXPO_PUBLIC_CLERK_PROXY_URL`, `EXPO_PUBLIC_DOMAIN`, or any other variable with `CLERK` in its name, **present at any value** (the app swaps its key or reroutes when these are set) | `AUTH_ROUTE_OVERRIDE` |
| One release | the four binaries do not all use the same instance, or the same server | `RELEASE_INSTANCE_SPLIT` `RELEASE_SERVER_SPLIT` |
| Hygiene | a secret-shaped value; a sign-in key parked in another variable; a missing or empty API base | `SECRET_IN_CONFIG` `STRAY_PUBLISHABLE_KEY` `API_MISSING` `API_MALFORMED` |
| Profile chain | profile or parent missing, `extends` loops or is malformed, a section is not an object | `PROFILE_MISSING` `EXTENDS_*` `PROFILE_MALFORMED` `SECTION_MALFORMED` `CONFIG_MALFORMED` |

**The evidence.** The guard holds no list of approved Clerk instances. The
instance comes from the evidence file or the release is blocked.

| Blocks when | Codes |
|---|---|
| no file; not a JSON object | `EVIDENCE_MISSING` `EVIDENCE_MALFORMED` |
| a field is absent; a field is present that is not in the record | `EVIDENCE_INCOMPLETE` `EVIDENCE_UNKNOWN_FIELD` |
| wrong schema; not produced by `scripts/verify-clerk-pairing.mjs` | `EVIDENCE_SCHEMA` `EVIDENCE_METHOD` |
| older than 14 days; dated in the future; no reference time | `EVIDENCE_STALE` `EVIDENCE_FROM_FUTURE` `EVIDENCE_CLOCK_MISSING` |
| not taken from the `production` deployment; API base not on the preflight's approved list; API base not served by the deployment that was verified | `EVIDENCE_WRONG_DEPLOYMENT` `EVIDENCE_UNTRUSTED_API` `EVIDENCE_SERVER_MISMATCH` |
| Clerk did not answer `200`; the server holds a `sk_test_` / `pk_test_` key or an `accounts.dev` instance; the server's own key and secret are for different instances | `EVIDENCE_NOT_AUTHORITATIVE` `EVIDENCE_SERVER_DEV_INSTANCE` `EVIDENCE_SERVER_SELF_MISMATCH` |
| a name is blank or a placeholder; the instance is a reserved or documentation hostname | `EVIDENCE_PLACEHOLDER` |
| a whole secret key or signing secret anywhere in the file; a whole publishable key | `EVIDENCE_CONTAINS_SECRET` `EVIDENCE_CONTAINS_KEY` |

## Checklist

Work top to bottom. Do not start a build until the last box is ticked.

**A. Server (founder-approved, outside this repository)**

- [ ] The production Clerk migration has been approved and carried out
      (`governance/PRODUCTION-CLERK-MIGRATION-PLAN.md`).
- [ ] The server's `CLERK_SECRET_KEY` and `CLERK_PUBLISHABLE_KEY` were set
      together, from the same Clerk production instance.

**B. Prove the server half**

- [ ] Run, against the production service:
      `railway run --service AForce-Command node scripts/verify-clerk-pairing.mjs`
- [ ] The output shows `secret prefix : sk_live_`, `publishable prefix :
      pk_live_`, and `AUTHORITATIVE INSTANCE (… -> 200)`.
- [ ] The host after `=> SERVER_CLERK_INSTANCE =` is the same host as
      `publishable decodes:`. If they differ, stop: the server is mispaired
      with itself.
- [ ] Nothing was read off a dashboard or relayed by a person. Every value
      below is copied from that one run's output.

**C. Record the evidence**

- [ ] Create `docs/release/evidence/clerk-pairing.json` from the template
      below. Copy each value from the run in B. The secret itself never goes in
      this file — only the 8-character prefix the script prints.
- [ ] `verifiedBy` is the person who ran the command; `founderApproval` names
      the founder who approved shipping on this instance and the date.
- [ ] `node scripts/release/clerk-pairing-guard.mjs` reports
      `server evidence: ACCEPTED`.

**D. Pair the client, in the same change**

- [ ] The sign-in key in `eas.json` that the external profiles resolve to is
      the `pk_live_` key of that same instance, set in the common `env` — not
      in `ios` or `android`.
- [ ] `SERVER_CLERK_INSTANCE` in
      `artifacts/aforce-os/lib/__tests__/clerkInstancePairing.test.ts`, the
      host pinned in `betaStagingConfig.test.ts`, and `trustedClerkHosts` in
      the preflight policy all name that host (preflight doc, "Transition").
- [ ] The guard prints `PAIRED` for **all four** lines: `beta-external / ios`,
      `beta-external / android`, `beta-external-apk / ios`,
      `beta-external-apk / android`.
- [ ] Each line's `sign-in key from:` is the profile and section you expect.
- [ ] `node scripts/release/beta-external-preflight.mjs` exits `0`.
- [ ] The three `CURRENT STATE` groups in `clerk-pairing-guard.test.mjs` are
      replaced with an assertion that the committed files pass, and both test
      files are green.

**E. What only a device can show**

- [ ] The instance host resolves in DNS (an unreachable instance is the Build
      63/64 black screen).
- [ ] Sign-in works on a **fresh install** of each binary — a cached session
      from an earlier build hides a broken pairing.
- [ ] Preflight matrix row D4 observed: a token from a different Clerk
      instance is refused with 401.
- [ ] The EAS dashboard holds no `EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY` that
      could shadow the committed one (open item in
      `governance/CLERK-PAIRING-STATE.md`).

**F. Keep it true**

- [ ] If the server's Clerk configuration changes, or 14 days pass, repeat B
      and C before the next external build.

## Evidence template

Every `<…>` must be replaced; the guard rejects a file that still contains
one. Do not add fields — an unknown field is a block.

```json
{
  "schema": "aforce.clerk-pairing-evidence.v1",
  "method": "scripts/verify-clerk-pairing.mjs",
  "verifiedAt": "<UTC time of the run, YYYY-MM-DDTHH:MM:SSZ>",
  "verifiedBy": "<who ran it>",
  "founderApproval": "<founder name and date>",
  "apiBase": "<the EXPO_PUBLIC_API_BASE the external profiles resolve to>",
  "deployment": {
    "project": "<DEPLOYMENT project>",
    "environment": "<DEPLOYMENT environment — must be production>",
    "service": "<DEPLOYMENT service>",
    "publicHost": "<DEPLOYMENT public host>"
  },
  "server": {
    "publishablePrefix": "<publishable prefix — must be pk_live_>",
    "publishableHost": "<publishable decodes>",
    "secretPrefix": "<secret prefix — must be sk_live_>",
    "bapiStatus": 200,
    "primaryFrontendApi": "<the host after => SERVER_CLERK_INSTANCE =>"
  }
}
```

## Limits

- **The evidence is an attestation.** The guard is offline, so it cannot
  confirm the record is true — only that it is complete, self-consistent,
  recent, taken from the production deployment, and matched by the client. A
  hand-written file with plausible values would be accepted. Review of the
  evidence file in the pull request is the control for that.
- **It reads the committed files only.** Variables on the EAS dashboard or the
  build machine, signing, and the built binary are outside it. Section E
  covers what those can break.
- **`verifiedBy` and `founderApproval` are free text.** The guard checks they
  are filled in, not who wrote them.
- **The 14-day limit and the 5-minute clock tolerance are policy choices**
  (`DEFAULT_POLICY` in the script), not derived from anything. Change them as
  a release decision.
- **The platform resolution follows EAS's documented merge order** and has not
  been checked against a live `eas build`. It does not need to be exact to be
  safe: any platform-level sign-in or server value is blocked outright,
  whatever it resolves to.
