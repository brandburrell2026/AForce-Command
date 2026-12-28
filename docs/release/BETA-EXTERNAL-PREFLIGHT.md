# External beta release preflight

**Scope:** the `beta-external` and `beta-external-apk` EAS build profiles in
`artifacts/aforce-os/eas.json`. **Added:** Beta Sprint 001.
**Current verdict: BLOCKED** — both profiles inherit a development (test) Clerk
sign-in key from `production`. See [Transition](#transition).

**Companion check (Beta Sprint 002):** the Clerk pairing guard holds each
external binary, per platform, to recorded evidence of the server's Clerk
instance. Both must exit `0`. See
[CLERK-PAIRING-CHECKLIST.md](CLERK-PAIRING-CHECKLIST.md).

## Run it

```bash
node scripts/release/beta-external-preflight.mjs
```

```bash
node --test scripts/release/beta-external-preflight.test.mjs
```

Both are offline: Node only, no install, no network, nothing written. Add
`--json` for a machine-readable report. Exit `0` = releasable, `1` = blocked,
`2` = the check could not run. **Anything other than `0` means do not build
and do not distribute.** The command has no override flag.

The report never prints a configuration value — only the profile, the field
and a reason code.

## What it checks

Each profile is resolved the way EAS resolves it: `extends` is followed to the
root, child values replace parent values, and `env` is merged key by key. So a
value is checked whether it is inherited (from `production`, or by the APK
from `beta-external`) or set directly on the profile.

| Area | Blocks when | Codes |
|---|---|---|
| Profile chain | profile or a parent missing, `extends` loops, is malformed or too deep; an ancestor is internal/staging/demo/preview/development; `production` is not an ancestor | `PROFILE_MISSING` `EXTENDS_*` `PROFILE_MALFORMED` `SECTION_MALFORMED` `UNSAFE_ANCESTOR` `MISSING_REQUIRED_ANCESTOR` |
| Sign-in key | missing; not a well-formed publishable key; a `pk_test_` key; a live key for a development instance; a live key for an instance not on the approved list | `CLERK_KEY_MISSING` `CLERK_KEY_MALFORMED` `CLERK_TEST_KEY` `CLERK_DEV_INSTANCE` `CLERK_UNTRUSTED_INSTANCE` |
| Server | API base missing, empty, or not exactly an approved base | `API_MISSING` `API_MALFORMED` `UNTRUSTED_API` |
| Update channel | missing, malformed, or anything other than `beta-external` | `CHANNEL_MISSING` `CHANNEL_MALFORMED` `WRONG_CHANNEL` |
| Internal surfaces | internal switch, demo, Social v0.4, staging, capture, Clerk proxy or legacy domain variable **present at any value** | `INTERNAL_OVERLAY` `DEMO_MODE` `INTERNAL_CAPABILITY` `STAGING_BUILD` `UNTRUSTED_AUTH_ROUTE` `UNTRUSTED_API` |
| Capabilities | the five approved `EXPO_PUBLIC_CAP_*` variables are not exactly present and `'true'`; any other capability | `CAPABILITY_MISSING` `CAPABILITY_VALUE` `UNAPPROVED_CAPABILITY` |
| Member isolation | `EXPO_PUBLIC_BETA_EXTERNAL` is missing or is not exactly `'1'`. This marker makes the binary keep each member's device data under that member's own keys from launch (docs/privacy/MEMBER-ISOLATION-BETA-SPRINT-002.md) | `REQUIRED_ENV_MISSING` `REQUIRED_ENV_VALUE` |
| Platform overrides | `ios` or `android` carries anything except `ios.resourceClass`, `ios.simulator: false`, `android.buildType` (`apk` / `app-bundle`) — set directly or inherited | `PLATFORM_OVERRIDE` `UNKNOWN_PLATFORM_KEY` `ANDROID_BUILD_TYPE` |
| Profile properties | a top-level property outside the approved list (e.g. `credentialsSource`, `withoutCredentials`, `releaseChannel`, `prebuildCommand`, `config`); an unknown `distribution` | `UNKNOWN_PROFILE_KEY` `DISTRIBUTION_MALFORMED` |
| Everything else | any variable not on the allow-list; a non-string value; a secret-shaped value; a development client; a simulator build; a non-production EAS `environment` | `UNKNOWN_ENV` `ENV_VALUE_MALFORMED` `SECRET_IN_CONFIG` `DEV_CLIENT` `SIMULATOR_BUILD` `UNTRUSTED_EAS_ENVIRONMENT` |

**Platform objects.** EAS accepts common properties (`env`, `channel`,
`environment`, `developmentClient`, `distribution`, ...) inside `ios` and
`android`, and the platform value wins on that platform. A platform object
could therefore replace a checked value for one platform only. The preflight
does not try to resolve those: it blocks them outright, even when the value
restates an approved one. Every security-relevant value must sit at the top
level of the profile, where it is checked once for both platforms. To add a
platform or profile property, add it to `allowedPlatformKeys` /
`allowedProfileKeys` after review.

The approved values live in `DEFAULT_POLICY` at the top of the script. Changing
that list is a release decision, not a refactor.

**Not covered (it only reads the committed file):** variables held on the EAS
dashboard or build machine, signing, the binary itself, and everything the
server does. The matrix below covers the server.

## Transition

The block is real, not a tooling artefact: the deployed server validates
against a Clerk **development** instance (`governance/CLERK-PAIRING-STATE.md`),
and the existing tests hold the client to it on purpose:

- `lib/__tests__/clerkInstancePairing.test.ts` pins `production`, `internal`
  and `preview` to the server's development instance and requires all three to
  agree.
- `featureFlags/__tests__/betaExternalProfile.test.ts` requires both external
  profiles to use **production's** sign-in key and API base.
- `utils/__tests__/betaStagingConfig.test.ts` pins `production`, `internal` and
  `internal-social` to the same development instance.

So no `eas.json` edit on its own can pass both this preflight and those tests.
That is intended. None of them were changed in this sprint, and they must not
be loosened to get a green preflight. Unblocking is one founder-approved
change, in this order:

1. Move the **server** to the production Clerk instance
   (`governance/PRODUCTION-CLERK-MIGRATION-PLAN.md`).
2. Prove it: `railway run --service AForce-Command node scripts/verify-clerk-pairing.mjs`.
   Use the host it prints. Do not infer it.
3. In the same change: set that host in `SERVER_CLERK_INSTANCE`, update the
   client keys in `eas.json` to match, update the host pinned in
   `betaStagingConfig.test.ts`, and add the host to `trustedClerkHosts` in the
   preflight policy.
4. Replace the two `CURRENT STATE` tests in
   `beta-external-preflight.test.mjs` with an assertion that the committed file
   passes.

If the founders instead want the external profiles on a different key from
`production`, that is a separate decision: it contradicts the "uses
production's server and sign-in" rule in `betaExternalProfile.test.ts`, which
would have to be amended deliberately, and the server must still verify tokens
from that instance.

## Server denial test matrix (external beta)

A passing preflight says the binary is configured correctly. It says nothing
about what the server will hand an outside tester. Run these against the
server the external build points at, signed in as an **external tester account
with no admin, founder or trainer role**, and record the observed status.
Expected values are taken from the api-server middleware. None of these were
run in this sprint (offline only).

| # | Request | As | Must be denied with |
|---|---|---|---|
| D1 | `GET /api/entitlement` | no token | 401 |
| D2 | `GET /api/aforce/drinks`, `GET /api/aforce/intake` | no token | 401 |
| D3 | any authenticated route | malformed / expired token | 401 |
| D4 | any authenticated route | token minted by a **different** Clerk instance (e.g. an internal build's development instance) | 401 |
| D5 | `GET /api/admin/metrics` and the Command Center admin routes (`requireFounder`) | external tester | 403 `forbidden` |
| D6 | `/api/admin/demand`, `/api/admin/circle-reports`, `/api/admin/whoop/*`, early-access `/api/admin/*` (`requireAdmin`) | no token / external tester | 401 / 403 `forbidden` |
| D7 | trainer and role-gated routes (`requireRole`, `requireProgramAccess`) | external tester | 403 `forbidden` |
| D8 | another member's data on any per-member route | external tester, someone else's id | 403 or 404, never the data |
| D9 | entitlement-gated features (`requireEntitlement`) | external tester without the entitlement | 403 `entitlement_required` |
| D10 | Social v0.4 / Circle write routes (Social stays internal — founder decision 2026-12-10) | external tester | denied; record the status and confirm it is server-enforced, not only hidden in the client. Circle: every non-DELETE `/api/circle/*` route answers 403 `circle_pilot_only` for an account not in `CIRCLE_PILOT_MEMBER_IDS` (Sprint 006; see `docs/CIRCLE-PILOT.md`) |
| D11 | account deletion and other destructive routes (`requireRealAuth`) | no token | 401 |
| D12 | `POST` Stripe webhook unsigned; `POST /api/shopify/webhook` bad HMAC | anyone | 400; 401 `invalid_hmac` |
| D13 | browser request from an origin not in `CORS_ALLOWED_ORIGINS` | anyone | no CORS allow header |
| D14 | any authenticated route while auth is not configured | anyone | 503 `auth_unavailable` (never a pass-through) |
| D15 | a kill-switched feature route | external tester | the kill-switch denial, not a 200 |

A row passes only with an observed denial. A 200, a 5xx other than D14, or
"the app doesn't show that screen" is a fail. D4 and D10 are the two that are
specific to the external beta and have no existing probe evidence.
