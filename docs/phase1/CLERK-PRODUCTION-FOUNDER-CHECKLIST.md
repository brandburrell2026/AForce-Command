# Clerk production migration — founder dashboard checklist

**Date:** 14 December 2026. **Status: checklist only. Nothing here has been done.** It lists every action that only Brandon can take, in order. It extends `governance/PRODUCTION-CLERK-MIGRATION-PLAN.md`, which holds the engineering order and the verification gates.

Facts marked **(Clerk docs)** were read from Clerk's documentation on 14 December. Anything about your own accounts is marked UNVERIFIED until you look.

## Why this cannot wait for launch

Clerk's documentation says a development instance has "a default limit of 100 users". AForce OS runs every build on a development instance today. The hundred-and-first signup would be refused. **(Clerk docs)**

## Before you start: three decisions

| # | Decision | Why it comes first |
|---|---|---|
| 1 | Which domain hosts sign-in. Clerk requires a domain you own, even for a mobile-only app. The app's links already use `joinaforce.com`; the website is `drinkaforce.com`. Pick one | It appears in DNS, in the Apple and Google setup, and cannot be changed casually later |
| 2 | Which accounts are kept. A production instance "starts with none". Moved users get new ids; sessions, social sign-ins and passkeys do not move, and passwords move only through the dashboard export | The standing rule: no account is left behind without an inventory, a backup, an identity mapping and your approval |
| 3 | Whether to pay for Clerk Pro now. Clerk asks you to upgrade on deploy "if you are using paid features". Requiring a minimum app version, which would let you retire old builds, needs Pro or Business | Purchase, so yours to decide. Current plan is UNVERIFIED |

## Part A — look, change nothing (15 minutes)

| # | Where | What to note |
|---|---|---|
| A1 | https://dashboard.clerk.com → the AForce OS application, Development instance → Users | How many accounts exist, and which are real people rather than testers. This is the inventory for decision 2 |
| A2 | Same → Billing or Plan | Current plan |
| A3 | Same → SSO connections | Whether Google uses Clerk's shared credentials. In production "these are not secure and you will need to provide your own" **(Clerk docs)** |
| A4 | Same → Webhooks | The existing endpoint and which events it sends. The server has one Clerk webhook route |
| A5 | Your DNS provider for the chosen domain | That you can add records. If it is Cloudflare, Clerk's records must be set to "DNS only" **(Clerk docs)** |

## Part B — create the production instance

| # | Where | Action | Requirement |
|---|---|---|---|
| B1 | https://dashboard.clerk.com → top of the page, select **Development** → **Create production instance** | Choose to clone the development settings | "SSO connections, Integrations, and Paths settings do not copy over." Users do not copy either **(Clerk docs)** |
| B2 | Enter the domain from decision 1 | | A domain you own and can add DNS records to |
| B3 | https://dashboard.clerk.com/~/domains | Copy the DNS records it lists into your DNS provider, exactly | Clerk shows the records there; do not take them from anywhere else. "It can take up to 48hrs for DNS records to fully propagate." If your domain has CAA records that block Let's Encrypt or Google Trust Services, Clerk says to remove them **(Clerk docs)** |
| B4 | Same page | Wait until every record shows verified, then press **Deploy certificates** when it appears | Do not go further until this is green |

**Stop here and tell engineering.** Nothing in the app has changed yet. Everything to this point can be abandoned by deleting the production instance.

## Part C — sign-in providers

### Google (keep)

| # | Where | Action |
|---|---|---|
| C1 | Clerk production instance → SSO connections → Google → turn on **Use custom credentials** | Copy the **Authorized Redirect URI** Clerk shows |
| C2 | https://console.cloud.google.com/apis/credentials | Create an OAuth client ID. Type: "Web application" in most cases. Paste Clerk's redirect URI under Authorized redirect URIs. Add your domain, with and without `www`, under Authorized JavaScript origins **(Clerk docs)** |
| C3 | Google Cloud → OAuth consent screen | Set publishing status to **In production**. In Testing it is "limited to 100 test users" **(Clerk docs)** |
| C4 | Back in Clerk | Paste the Client ID and Client Secret. Never send them by chat or email |

### Apple (add)

Apple requires Sign in with Apple in any iOS app that offers another third-party sign-in. The app has no Apple sign-in code today, so this needs an engineering change and a new build as well as the steps below.

| # | Where | Action |
|---|---|---|
| C5 | https://developer.apple.com/account/resources/identifiers/list | Open the App ID `com.aforce.os` and enable the **Sign In with Apple** capability |
| C6 | Clerk production instance → https://dashboard.clerk.com/~/native-applications | Add the iOS app with its **App ID Prefix (Team ID)** and **Bundle ID** `com.aforce.os`. Add the Android app with its package `com.aforce.os` **(Clerk docs)** |
| C7 | Clerk → SSO connections → Apple | Enable for sign-up and sign-in. The native iOS flow needs no Services ID or private key **(Clerk docs)** |
| C8 | Only if Apple sign-in must also work on Android or the web | Create an Apple **Services ID** and a **private key (.p8)**, and give Clerk the Services ID, Team ID, Key ID and key. Clerk's native Apple hook is iOS only **(Clerk docs)**. Decide whether Android members get Apple sign-in at all |

### Both

| # | Where | Action |
|---|---|---|
| C9 | Clerk → Native applications → **Allowlist for mobile SSO redirect** | Add the app's redirect. Engineering will give you the exact value; the app's scheme is `aforce-os`. Production requires the allowlist **(Clerk docs)** |
| C10 | Clerk production instance settings | Confirm the **Native API** is enabled. Otherwise sign-in fails with `native_api_disabled` **(Clerk docs)** |

## Part D — webhook

| # | Where | Action |
|---|---|---|
| D1 | https://dashboard.clerk.com/~/webhooks on the **production** instance | Create an endpoint pointing at the production API's Clerk webhook address (engineering will give you the exact path). Subscribe to the same events as the development endpoint from A4 |
| D2 | Select the new endpoint | Copy its signing secret. It is different from the development one **(Clerk docs)** |

## Part E — hand the keys to the server (this is the cutover)

Do this only at the agreed time. From this moment every installed build stops signing in until a new build is installed.

| # | Where | Action |
|---|---|---|
| E1 | Clerk production instance → API keys | You will see a publishable key beginning `pk_live_` and a secret key beginning `sk_live_` |
| E2 | Railway → the production API service → Variables | Replace `CLERK_SECRET_KEY` and `CLERK_PUBLISHABLE_KEY` with the production values, and `CLERK_WEBHOOK_SIGNING_SECRET` with the secret from D2. Paste directly from Clerk into Railway |
| E3 | Railway | Let it redeploy. With the health check from P1-A in place, a deploy whose sign-in secret is missing will not go live |
| E4 | Tell engineering | They run the pairing check and the verification gates in the migration plan |

## Part F — the apps

Engineering does these, each needing your approval because they touch `eas.json` and cut builds.

| # | Action | Your part |
|---|---|---|
| F1 | Put the `pk_live_` publishable key into the build profiles and update the pairing guard test | Approve the `eas.json` edit |
| F2 | Add Sign in with Apple to the app | Approve the change |
| F3 | Cut a new iOS and a new Android build | Approve each build |
| F4 | Install on a phone that has **never** had AForce installed | A phone with an old session hides a broken sign-in. This is what went wrong with Builds 63 and 64 |
| F5 | Submit to TestFlight and Play | Your explicit request, as always |

Every tester must install the new build. Old builds cannot be made to work and, without Clerk Pro, cannot be told to update.

## Rollback

| If it goes wrong at | Do this | Result |
|---|---|---|
| Parts B to D | Nothing. The app is untouched | No effect on anyone |
| Part E, before any new build is installed | Put the three previous values back in Railway and redeploy | Old builds work again at once |
| After testers have installed new builds | Rolling back the server breaks the new builds instead | Choose forward or back for everyone; there is no mixed state. Keep the old values until the new builds are confirmed |

Keep the development instance and its keys untouched for at least 30 days after cutover.

## Known gate that must pass after cutover

A request carrying `?__clerk_handshake=y` turns a normal refusal into a server error today, because of the development instance. The migration plan makes fixing this a blocking check after the move. It is expected to close with production keys; that is unverified until tested.

## What engineering still needs from you to plan dates

1. The domain (decision 1).
2. The account inventory (A1) and your ruling on each real account (decision 2).
3. The Clerk plan (A2, decision 3).
4. A cutover window when no tester is mid-session.
