# Deploy health check

Railway calls a path on every new deployment and sends traffic to it only after a 2xx answer. If none arrives inside the timeout, the deploy is marked failed and the previous deployment keeps serving.

## The setting of record

Set on the **service**, not in `railway.toml`:

| Setting | Value |
|---|---|
| `deploy.healthcheckPath` | `/api/healthz/deep` |
| `deploy.healthcheckTimeout` | `120` |

`railway.toml` is not the place for these. Railway stops reading that file on 1 January 2027, so a value that lives only there would silently stop applying. `artifacts/api-server/src/__tests__/railwayHealthcheck.test.ts` pins the path and timeout in this table to the mounted route, and fails if the keys reappear in `railway.toml`.

## What the route answers

`GET /api/healthz/deep` (`artifacts/api-server/src/routes/health.ts`):

- **503** when a critical check fails: the database is unreachable or hangs, or `CLERK_SECRET_KEY` or `DATABASE_URL` is missing in production, or the instance is draining. The deploy must not go live.
- **200** otherwise, including `degraded` (an optional dependency is down). An optional outage must never block a deploy.

`GET /api/healthz` is the cheap liveness route and touches no dependency.

Railway checks at deploy time only. This is not uptime monitoring.

## How to set it

Non-interactively, with JSON on standard input keyed by the **service id** (flags are ignored when not interactive, and a service name is rejected):

```
echo '{"services":{"<service-id>":{"deploy":{"healthcheckPath":"/api/healthz/deep","healthcheckTimeout":120}}}}' \
  | railway environment edit -e <environment> -m "Deploy health check" --json
```

Saving the setting triggers a redeploy. The dashboard's service settings do the same thing.

## Evidence

Rehearsed on staging (`aforce-one-breath-staging`, environment `staging`, service `aforce-command-candidate`) on 14 December 2026:

- A healthy deploy from the GitHub source went live after "Healthcheck succeeded".
- A deliberately unhealthy deploy (unreachable database) was rejected after eight 503 answers: "1/1 replicas never became healthy".
- During the rejected deploy the previous deployment answered 54 of 54 probes with 200.
- A redeploy from source afterwards went live with the check passing.

Not proven there: a real sign-in, and the dashboard's manual rollback button.

**Production: not set.** It needs separate founder approval.

## Rolling back

1. Clear the two settings on the service (set `healthcheckPath` to an empty value). Saving redeploys.
2. If a deploy is stuck or failed: `railway redeploy --from-source -y`. The CLI has no rollback command; a manual rollback to an earlier deployment is done in the dashboard.

## Why 120 seconds

The server listens within seconds. A deploy that cannot reach its database should fail in two minutes, not in the 300-second default.
