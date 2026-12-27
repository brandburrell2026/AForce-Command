import { defineConfig } from 'vitest/config';
import path from 'node:path';

// DB lane — real-Postgres suites carved out of the unit lane (Wave-4).
//
// These nine api-server suites execute genuine Drizzle queries against the
// DATABASE_URL database and fail in the unit lane with 'Failed query' /
// ECONNREFUSED (vitest.setup.ts's placeholder URL never connects). Each file
// is guarded with `describe.runIf(Boolean(process.env['DB_TESTS']))`, so:
//
//   - unit lane (vitest.config.ts): DB_TESTS unset -> suites SKIP, never fail
//   - DB lane:   pnpm test:db  (DB_TESTS=1 vitest run --config vitest.db.config.ts)
//     with DATABASE_URL pointing at a real Postgres whose schema has been
//     applied (`pnpm --filter @workspace/db push-force`). CI provides a
//     postgres:16 service container in the `db-lane` job (.github/workflows/ci.yml).
//
// This lane is DISTINCT from vitest.integration.config.ts (Testcontainers,
// `__integration__/*.integration.test.ts` — self-provisioning Docker): here the
// caller supplies the database via DATABASE_URL.
export default defineConfig({
  assetsInclude: ['**/*.png', '**/*.jpg', '**/*.webp'],
  esbuild: {
    jsx: 'automatic',
  },
  resolve: {
    // Mirrors vitest.config.ts so module resolution is identical in both
    // lanes (none of the nine suites currently exercise these aliases, but
    // parity keeps a future import from behaving differently per-lane).
    alias: [
      {
        find: /^(.*\/)?data\/products$/,
        replacement: path.resolve(__dirname, 'artifacts/aforce-os/data/products.node-stub.ts'),
      },
      { find: /^@\//, replacement: path.resolve(__dirname, 'artifacts/aforce-os') + '/' },
      { find: /^react-native$/, replacement: 'react-native-web' },
    ],
  },
  test: {
    setupFiles: ['./vitest.setup.ts'],
    // EXACTLY the DB-dependent suites — explicit file list, no globs, so the
    // lane's scope is auditable at a glance and can't silently grow.
    include: [
      // The trainer surface — added with production-readiness Step 3. Until
      // then NO trainer test had ever touched a database: the consent CAS,
      // the availability advisory lock, the sign-off unique index and the
      // note version chain were covered only by fakes that agreed with
      // whatever the code did.
      // Asserts the pool's statement_timeout is really applied — a
      // misspelled key in a pg config object is silently ignored, so the
      // failure mode is a setting present in source and absent in the
      // database.
      'artifacts/api-server/src/__tests__/poolStatementTimeout.drizzle.test.ts',
      // Proves each CHECK constraint refuses the bad row, by writing it with
      // raw SQL around every application validation. Through the code that
      // validates, they all pass — which is why this is the only way to test
      // a constraint.
      'artifacts/api-server/src/__tests__/trainerConstraints.drizzle.test.ts',
      // A retried note write must not file a second clinical note. The
      // interesting cases are races, so they run against real Postgres.
      'artifacts/api-server/src/__tests__/trainerNoteIdempotency.drizzle.test.ts',
      'artifacts/api-server/src/__tests__/trainerRepo.drizzle.test.ts',
      // Guards the board's O(1) query count. Fast by design — small rosters,
      // because the property is CONSTANT, not fast. The figures come from
      // `pnpm bench:trainer-board` (vitest.bench.config.ts), which is not in
      // this lane because it seeds 500 athletes per size.
      'artifacts/api-server/src/__tests__/trainerRosterQueryCount.drizzle.test.ts',
      'artifacts/api-server/src/__tests__/trainerNoteCrypto.drizzle.test.ts',
      'artifacts/api-server/src/__tests__/scanRepo.drizzle.test.ts',
      'artifacts/api-server/src/__tests__/whoopAdvisoryLock.drizzle.test.ts',
      'artifacts/api-server/src/__tests__/whoopAuthStateStore.drizzle.test.ts',
      'artifacts/api-server/src/__tests__/whoopFetchWorker.drizzle.test.ts',
      'artifacts/api-server/src/__tests__/whoopTokenStore.drizzle.test.ts',
      'artifacts/api-server/src/__tests__/providerTokenRetirement.drizzle.test.ts',
      'artifacts/api-server/src/__tests__/whoopTokenUserIds.drizzle.test.ts',
      'artifacts/api-server/src/__tests__/scansRoute.test.ts',
      'artifacts/api-server/src/routes/__tests__/earlyAccess.test.ts',
      'artifacts/api-server/src/routes/aforce/__tests__/intake.test.ts',
      // S1-2B — schema-integrity guard. `drizzle-kit push` compares CHECKs and
      // partial-index predicates by PRESENCE, not definition (proved against a
      // real PG16 in S1-2A), so a silently redefined constraint is invisible to
      // it. This asserts the POSTGRES CATALOG and the actual enforced behaviour.
      'lib/db/src/schema/__tests__/analyticsIdentityIntegrity.drizzle.test.ts',
      // S1-3 — the identity/consent authority. Race-sensitive: the laws use
      // two independent connections so contention happens in Postgres, not in
      // the driver.
      'lib/db/src/__tests__/analyticsIdentityRepo.drizzle.test.ts',
      'artifacts/api-server/src/routes/aforce/__tests__/analyticsIdentityRoutes.drizzle.test.ts',
      // S1-3 CAS repair. The laws above race two callers and hope the loser's
      // read lands inside the contended window; these FORCE it — a third
      // connection holds the row and the loser is observed to block on a real
      // database lock before the winner commits. Same verdict on every run.
      'lib/db/src/__tests__/advanceConsentCas.drizzle.test.ts',
      // Lane 1b — the same unlocked-read + unchecked-CAS defect in the erase
      // path, and the ledger invariant it broke: evidence may never claim a
      // revocation that did not become operative.
      'lib/db/src/__tests__/forgetConsentLedger.drizzle.test.ts',
    ],
    // Same phantom-checkout protection as vitest.integration.config.ts.
    exclude: ['**/node_modules/**', '**/.claude/**'],
    environment: 'node',
    // Suites share one database; parallel files would race each other's
    // seed/cleanup rows (they use fixed test-user prefixes, not per-run ids).
    fileParallelism: false,
    reporters: 'default',
  },
});
