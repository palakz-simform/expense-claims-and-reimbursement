# Road to Full Stack 201: learning and implementation plan

The goal is to work through every 201 module **on the Expense Claims POC**, not on toy examples. Each module ends with a change to the POC (or a written design), evidence that it works, and answers you can give out loud with no assistant open.

Starting point (from the repo as of 2026-11-26): phases 0–20 of `STEPS.md` are done. That means auth, layered authorization, transactions with locking, audit history, minimal tests, Docker, CI, Render deploy and the Vue client. Phase 16b (RLS) is deferred. So a lot of Stage 1 is **already partly built**, and the plan treats those modules as "explain it, harden it, fill the gap" rather than "build from zero".

> Status column: ✅ in the POC already · 🟡 partly there · ⬜ not started. These come from a quick scan of the code. Check each one when you start its module.

> Order: every table and module list below is in the order you work through it, top to bottom. The numbers (1.2, 1.1, 1.4…) are the official 201 module numbers, kept so each section still matches the 201 path.

---

## 0. How to work through this plan

**One loop per module:**
1. **Read.** The module's resources, plus the official docs for the exact versions you use (Prisma 7, Express 5, Zod 4, Node 24).
2. **Explain first.** Before you write code, write 5–10 lines in your own words in `docs/learning/<module>.md`: what the problem is, what goes wrong without the fix, and which concept names it.
3. **Plan.** Ask Claude for a plan and read it as the learning step. Push back on anything you cannot explain.
4. **Build.** One branch and one PR per module (`feat/…`, `chore/…`, `docs/…`), conventional commits, section comments, Swagger and Postman updated when endpoints change.
5. **Prove.** Every module has a "Proof" line below: a test, an `EXPLAIN ANALYZE`, a log query, a screenshot. Paste the evidence into the PR description, not just "works".
6. **Self-check (the 201 rule).** Pick three random hunks of your diff and explain each line out loud with no assistant open. If you cannot, the module is not done.
7. **Log what the tool got wrong** in `docs/learning/ai-log.md` (see section 5).

**Rules that do not change:**
- Experiments that write to the database run against the Neon `test` branch only. Ask before migrating `dev` or `production`.
- No new library without first writing down why it is needed and what the alternative was.
- Do Stage 1 before Stage 2. Stage 3 runs alongside from Stage 2 onwards.

---

## 1. Stage 1: Build the application half

**Target:** given a story that needs a new table and a few endpoints, you can build it on your own.

### Baseline map

| # | Module | Status | What the POC already has | The gap to close |
|---|---|---|---|---|
| 1.2 | Structure and config | ✅ | Feature modules, Zod `env.ts` that fails fast, compose | Enforced module boundaries, environment overlays written up |
| 1.1 | Runtime internals | 🟡 | Long-lived Express process, graceful shutdown | Streams/backpressure in export, worker threads, event-loop lag, debugger |
| 1.4 | Routing and middleware | 🟡 | Rate limiting, request ID, Multer | Request context through `AsyncLocalStorage`, per-user limits |
| 1.5 | Application architecture | ✅ | Controller → service → Prisma, rules in services | Pure-domain extraction and DI for unit tests |
| 1.6 | SQL and query design | 🟡 | Composite indexes with comments, Decimal | Raw SQL first, `EXPLAIN` at volume, N+1 audit, pool sizing |
| 1.8 | Transactions and concurrency | ✅ | `$transaction`, conditional `updateMany`, `FOR UPDATE`, concurrency test | Isolation-level experiments, deadlock reproduction |
| 1.3 | HTTP API design | 🟡 | Helmet, CORS, body limit, OpenAPI/Swagger | ETag/If-Match, Cache-Control, versioning, generated client |
| 1.7 | Migrations | 🟡 | Prisma Migrate, hand-written trigger migrations | Expand-and-contract, data migration, failure partway, pipeline stage |
| 1.14 | Server testing | 🟡 | Integration tests on the Neon test branch | Unit tests for pure logic, failure paths, the "naive implementation" check |
| 1.11 | Querying at scale | 🟡 | Offset pagination capped at 100 | Cursor pagination, stable tiebreakers, full-text search |
| 1.12 | Time, money, locale | 🟡 | `Decimal(12,2)`, UTC | Currency codes, minor units, date-only vs instant, timezone-bounded export |
| 1.13 | Audit trails | ✅ | Append-only `ClaimHistory` in the same transaction | DB-enforced immutability, before/after capture, retention |
| 1.10 | Authorization | 🟡 | RBAC + object scope (`claimScopeFor`), 404 on out-of-scope | RLS (16b), service accounts/API keys, multi-tenancy |
| 1.9 | Authentication | 🟡 | JWT HS256 pinned, bcrypt, constant-time login | Refresh and revocation, OIDC + PKCE, Entra ID |
| 1.16 | Caching | ⬜ | None (in-memory rate-limit store) | Redis rate-limit store, cache-aside on one read |
| 1.15 | Document databases | ⬜ | Not used | Optional spike only |

### Recommended order

`1.2 → 1.1 Part A → 1.4 → 1.5 → 1.6 → 1.8 → 1.3 → 1.7 → 1.14 → 1.11 → 1.12 → 1.13 → 1.10 → 1.9a → 1.9b → 1.9c → 1.1 Part B → 1.16 → (1.15)`

Why this order:
- **Runtime and pipeline first.** Event-loop basics (1.1 Part A) and middleware (1.4) underpin everything else, and both are small.
- **Then data and concurrency.** Architecture (1.5), SQL (1.6) and transactions (1.8) come next, because the rest of the API relies on them.
- **HTTP (1.3) comes after 1.8 on purpose.** ETag/If-Match *is* optimistic concurrency, so it makes sense only once 1.8 is done.
- **Then migrations and testing**, so later changes can be caught by tests.
- **The two highest-risk areas (authorization, then authentication) come last**, once the tests can catch regressions.
- **1.1 Part B (streams, export, worker threads) waits until the export and the data volume from 1.6 exist.**

### Module tasks

#### 1.2 Project structure and configuration
- **Do:** Enforce module boundaries (for example ESLint `no-restricted-imports`: `modules/claims` may not import `modules/approvals/*` internals, only its exported service). Write up how `.env` / `.env.test` / Render env act as environment overlays. Explain why a bad config value must crash startup.
- **Proof:** a lint error when a boundary is crossed.
- **Explain:** Twelve-Factor config; modular monolith vs microservices.

#### 1.1 Server runtime internals
- **Read:** Node.js Learn (event loop, streams, worker threads); `node --inspect`.
- **Part A (early): the event loop**
  - On a throwaway branch, add an isolated `/debug/block?ms=500` route that runs a plain busy loop (`while (Date.now() < end) {}`). Fire concurrent requests at it and at `/health`, and watch `/health` slow down. Do not use bcrypt for this: it mixes up "slow crypto" and "blocking", and `bcryptjs` async is chunked anyway.
  - Add an event-loop delay metric with `perf_hooks.monitorEventLoopDelay` and log it every N seconds.
  - Move the busy loop into a worker thread and show `/health` stays fast.
  - Grep for module-scope mutable state (`let` at the top level, caches) and write down which of it is safe.
  - Debug one request end to end with breakpoints in VS Code.
  - **Proof:** `/health` latency and event-loop delay readings with the loop on the main thread vs in a worker.
- **Part B (after 1.6): streams and backpressure**
  - Check that the finance CSV export streams rows in batches with backpressure (`stream.pipeline`, a cursor over the DB). Rewrite it if it builds the file in memory.
  - **Proof:** a heap/memory comparison of the export before and after on the 50k seed.
- **Explain:** Why does one slow request hurt every user? What does backpressure prevent?

#### 1.4 Routing and middleware
- **Do:** Put request context in `AsyncLocalStorage` (request ID, user ID) so service-level logs carry them without passing `req` around. Add a per-user rate limit on write routes, alongside the per-IP login limit.
- **Proof:** a log line from inside `approvals.service.ts` that shows the request ID.
- **Explain:** Why cross-cutting concerns belong in the pipeline; middleware order.

#### 1.5 Application architecture
- **Do:** Pull the pure rules (approval level routing, the state machine's allowed transitions) into plain functions with no Prisma import, and unit-test them. Inject the storage interface (already abstracted) and the clock (`now()`) so tests can control time.
- **Proof:** unit tests that run in milliseconds without a database.
- **Explain:** Entities and invariants; where a business rule lives and why not in the controller.

#### 1.6 Relational data and SQL (largest gap)
- **Do:**
  - Write the five main queries (claimant list, approver queue, claim detail with total, finance export, history) **in raw SQL first**, then compare them with what Prisma emits (enable query logging).
  - Seed the `test` branch with about **50k claims** (plus their line items and approvals). That is enough for the planner to choose your indexes, whereas on a few hundred rows it prefers a sequential scan and the plans teach nothing. Run `EXPLAIN (ANALYZE, BUFFERS)` on each query and read the plans in explain.dalibo.com.
  - **Stretch:** scale to about 500k claims (the Stretch item in `STEPS.md`) and see which plans change. Check the `test` branch's storage limit first.
  - Drop one index on purpose, measure, restore it. Check composite column order (equality first, range last).
  - Audit for N+1 (list endpoints that compute totals per claim).
  - Work out the pool size: Neon pooler limits, `pg` pool `max`, Render instance count.
- **Proof:** before/after plans and timings in `docs/learning/1.6-query-plans.md`.
- **Explain:** Selectivity; why an index can be ignored; ORM vs query builder vs raw SQL.

#### 1.8 Transactions and concurrency
- **Do:** On the test branch, reproduce a lost update and a check-then-act race in a scratch script, then show which isolation level or lock prevents each one. Reproduce a deadlock (two transactions locking two claims in opposite order), read the Postgres error, and fix it with consistent lock ordering. Add a test that runs two `submit` calls on one claim at the same time.
- **Proof:** the scratch scripts and their output; the new concurrency test.
- **Explain:** Read committed vs repeatable read vs serializable; optimistic vs pessimistic, and when you picked each in this codebase.

#### 1.3 HTTP as an author
- **Do:**
  - `ETag` on `GET /claims/:id` and `If-Match` on `PATCH`/line-item/receipt edits → `412 Precondition Failed` when stale. This is optimistic concurrency at the HTTP layer, and it fits the "two tabs" problem. Two traps to avoid:
    - **The ETag must cover related data.** Prisma's `@updatedAt` changes only when the `Claim` row itself is updated, so a line-item edit would not change it. Add a `version Int` column on `Claim`, bump it **in the same transaction** on any change to the claim, its line items or its receipts, and build the ETag from it.
    - **The check must be atomic.** Checking `If-Match` and then updating in a second step is check-then-act (see 1.8). Write `updateMany({ where: { id, version: expected }, data: { version: { increment: 1 } } })` inside the transaction and return 412 when `count` is 0.
    - Concept: *optimistic concurrency with a version column*.
  - `Cache-Control: no-store` on private responses; `private, max-age` on nothing yet, and say why.
  - Decide on API versioning (`/api/v1` prefix) and write an ADR (see Stage 3).
  - Generate typed frontend API types from `/openapi.json` (for example `openapi-typescript`) and replace hand-written types in one Vue store.
- **Proof:** Supertest tests: stale `If-Match` → 412; editing a line item changes the claim's ETag; two edits sent at the same time with the same `If-Match` → one succeeds, one gets 412. Postman shows `304` on a matching `If-None-Match`.
- **Explain:** Safe vs idempotent vs cacheable; why PUT is idempotent and POST is not.

#### 1.7 Migrations
- **Do (on the test branch):**
  - Run an **expand-and-contract** change for real, for example adding `currency` to `LineItem`: expand (nullable column), backfill (data migration in batches), switch the code, contract (`NOT NULL`, drop old path), each as its own deploy.
  - Simulate a migration that fails partway (a constraint that existing data violates) and recover with `prisma migrate resolve`.
  - Write down why "migrate in the container entry command" is risky with more than one instance, and move migrations to a separate pipeline step (pairs with 2.11).
- **Proof:** the migration sequence plus notes on what each deploy looked like.
- **Explain:** Reversible vs forward-only; why Prisma checksums migrations.

#### 1.14 Testing
- **Do:**
  - Unit tests for the pure functions from 1.5.
  - Failure-path tests: a transaction that throws halfway leaves nothing behind; a constraint violation maps to the right error code; S3 upload fails → no orphan DB row.
  - **Naive implementation check:** for three key tests, break the code (remove the scope filter, remove the lock) and confirm the test fails. Note the results.
  - Test data factories instead of repeated setup; look at why the suite takes about 6 minutes and cut it down.
- **Proof:** the list of "broke X → test Y failed".
- **Explain:** Why integration tests use a real DB here; what a deterministic fixture is.

#### 1.11 Querying at scale
- **Do:** Cursor (keyset) pagination on the claims list and the export, using `(submittedAt, id)` as a stable tiebreaker and an opaque base64 cursor. Postgres full-text search on claim/line-item descriptions (`tsvector` generated column + GIN index). Compare offset vs cursor on the 50k seed (or the 500k one if you did the stretch).
- **Proof:** `EXPLAIN` showing offset page 2,000 vs cursor page 2,000.
- **Explain:** Why offset skips or repeats rows when data changes; when you would need a separate search service.

#### 1.12 Time, money and locale
- **Do:**
  - Check that `expenseDate` is a **date-only** column (`@db.Date`) and timestamps are `timestamptz`.
  - Make the finance export range explicit about the business timezone (`Asia/Kolkata`). Write a test for a claim approved at 23:30 IST on the last day of the month.
  - Multi-currency design: ISO 4217 code per line item, FX rate and converted INR amount captured at submit (never recalculated), minor units in the API contract.
  - `Intl.NumberFormat('en-IN', { style: 'currency', currency })` and `Intl.DateTimeFormat` in the Vue client.
- **Proof:** the timezone boundary test.
- **Explain:** Timezone vs offset; why money is never a float; why DST matters even though India has none (your users and servers may not be in India).

#### 1.13 Audit trails
- **Do:** Make `ClaimHistory` immutable at the database (a trigger that rejects `UPDATE`/`DELETE`, or revoke those rights from the app role after RLS). Capture before/after JSON for edits. Audit auth events (login success and failure, refresh reuse) in a separate table. Write a retention note (how long, who may read it).
- **Proof:** a raw SQL `UPDATE` on `ClaimHistory` fails in a test.
- **Explain:** Audit log vs application log; why the audit row must be in the same transaction.

#### 1.10 Authorization (highest risk)
- **Do:**
  1. **Finish Phase 16b (Row-Level Security) as a real feature,** following `STEPS.md`. It is genuine defence in depth for this single-tenant app. Do it on its own branch and do not merge until the scope tests pass at both the app layer and the DB layer.
  2. **Service account / API key:** a scoped key for an "ERP" system that may only call the finance export. Store it hashed, give it a prefix for lookup, an expiry, and a `lastUsedAt`.
  3. **Multi-tenancy as a controlled experiment, not a full migration:**
     - Write the design first (tenant resolved from the token, `tenantId` on every row, RLS by tenant).
     - On a throwaway branch against the `test` branch, add `tenantId` to **two tables only** (`Claim` and `LineItem`) and a tenant RLS policy.
     - Write the wrong-tenant tests, and write down what a full rollout would still need. Do not merge it.
  4. Compare RBAC vs ABAC vs policy-based in a short note; try CASL on one rule to see the trade-off.
- **Proof:** RLS: denied-access tests pass at the app layer **and** at the DB layer. Multi-tenancy experiment: wrong-tenant reads return 0 rows at the DB layer, plus the written gap list.
- **Explain:** Why 404 and not 403 for out-of-scope; defence in depth.

#### 1.9 Authentication (three separate exercises, one PR each)

**1.9a Refresh tokens and revocation** (your own system)
- **Do:**
  - Short access token (15 min). Refresh token stored **hashed** in a `RefreshToken` table, rotated on every use. Reusing an old refresh token revokes the whole token family. Add `POST /auth/refresh` and `POST /auth/logout`.
  - A `tokenVersion` on `User`, bumped on password or role change and checked in `authenticate`.
  - Decide where the browser keeps tokens. Keeping the access token in memory and the refresh token in an httpOnly cookie means you now need CSRF protection on `/auth/refresh`. Write it as an ADR.
- **Proof:** tests for an expired access token, a reused refresh token → family revoked, and a password change → old tokens rejected.

**1.9b The OIDC protocol: authorization code + PKCE** (learn the protocol)
- **Do:** Walk through the authorization code flow with PKCE by hand: generate `code_verifier`/`code_challenge`, follow the redirect, exchange the code, decode the ID token at jwt.io. Write down each token check (signature via JWKS, `iss`, `aud`, `exp`, `nonce`) and the attack each one prevents. Use any test identity provider; Entra comes in 1.9c.
- **Proof:** a note with the full flow and a test per check (wrong `aud`, wrong `iss`, expired, bad signature → rejected).

**1.9c Entra ID integration** (the platform specifics)
- **Do:** An Entra ID app registration (free tenant), "Sign in with Microsoft" in the Vue client, the backend checks Entra-issued tokens using the checks from 1.9b. Define **app roles** (claimant, approver, finance) and map them to POC roles; learn scopes vs app roles and admin consent. Link an Entra user to a seeded user by email or object ID.
- **Proof:** sign in as an Entra user with the approver app role and see the approver queue; a user with no app role gets 403.

- **Explain (all three):** AuthN vs AuthZ; sessions vs tokens; why PKCE exists; why the backend checks the token instead of trusting the frontend.

#### 1.16 Caching fundamentals (as needed)
- **Do:** Add Redis to compose. Move the `express-rate-limit` store to Redis, because an in-memory limiter fails as soon as there are two instances. Cache-aside on one read that is safe to cache (for example the approval policy or `/auth/me` user lookup with a short TTL), with invalidation on change. Describe the stampede risk.
- **Proof:** two backend containers share one rate-limit counter.

#### 1.15 Document databases (as needed)
- **Do (optional):** a half-day spike modelling a claim as one MongoDB document (embedded line items) and write down what breaks: the derived total, cross-claim queries, transactions. Skip if no project needs it.

**Stage 1 exit check:** take a fresh story (for example "Advances: employees request a cash advance that is netted off their next claim"), and build the table, migration, endpoints, authorization, audit, tests and docs **without assistance** in one PR.

---

## 2. Stage 2: Ship it and support it

**Target:** it broke at 11pm, you cannot reproduce it locally, and you can still find and fix it.

### Baseline map

| # | Module | Status | What exists | Gap |
|---|---|---|---|---|
| 2.1 | Logging | 🟡 | pino + pino-http, request ID in errors | Redaction, browser → server correlation, a log query tool |
| 2.3 | Health and alerting | 🟡 | `/health` | Liveness vs readiness, uptime alert, SLO, runbook |
| 2.4 | Resilience | 🟡 | Graceful shutdown | Timeouts everywhere, retries with jitter, breaker |
| 2.10 | Docker | 🟡 | Multi-stage backend + nginx frontend | Non-root, HEALTHCHECK, scan, tags |
| 2.11 | CI/CD | 🟡 | PR: tsc + tests; Render auto-deploy | Lint, build, scan, migration stage, promotion, rollback |
| 2.6 | Security | 🟡 | Helmet, Zod strict, upload checks, CSV escaping | Dependency and image scanning in CI, PII classification |
| 2.2 | Telemetry and tracing | ⬜ | None | OpenTelemetry, traces, custom spans |
| 2.7 | Performance | ⬜ | Indexes | k6 load test, profiling, percentiles |
| 2.5 | Idempotency | 🟡 | Conditional updates | Idempotency keys, outbox |
| 2.8 | Background processing | ⬜ | None | Queue + worker, DLQ |
| 2.13 | Notifications | ⬜ | None | Email on decisions, in-app notifications |
| 2.9 | Scheduled work | ⬜ | None | A nightly job with a lock and a dead man's switch |
| 2.12 | File processing | 🟡 | Receipt upload to S3, CSV export | Async export job, Excel/PDF, virus scan, cleanup |
| 2.15 | Webhooks | ⬜ | None | Send "claim approved" to an ERP, receive "payout done" |
| 2.14 | Real-time | ⬜ | None | SSE for the approver queue or export progress |
| 2.16–2.18 | Azure | ⬜ | Render + Neon + Neon storage | See "Azure track" below |

### Recommended order

`2.1 → 2.3 → 2.4 → 2.10 → 2.11 → 2.6 → 2.2 → 2.7 → 2.5 → 2.8 → 2.13 → 2.9 → 2.12 → 2.15 → 2.14 → Azure track`

Why: you need to see the system (logs, health) before you harden it; the pipeline must exist before you rely on it; idempotency and the outbox come before queues because the queue modules depend on them.

### Module tasks

#### 2.1 Logging
- **Do:** pino `redact` for `authorization`, `cookie`, `password`, tokens, S3 keys. The Vue axios instance sends an `X-Request-Id`, which the backend accepts if it is a valid UUID, so one ID runs from browser to DB. Lower log noise (no 2xx body logging, sample high-volume info logs). Ship logs to a free log tool (or use Render's log stream) and write five useful queries. Learn the same five in KQL for Azure Monitor.
- **Proof:** a 500 in the UI → find the full request trail from the request ID alone.

#### 2.3 Health checks and alerting
- **Do:** split `/health/live` (process is up) and `/health/ready` (DB + bucket reachable, each with a timeout). Point Render's health check at the right one. Set up a free uptime monitor with an alert. Define one SLI/SLO (for example 99% of `POST /approvals/:id/approve` under 500 ms) and an error budget. Write `docs/runbooks/api-down.md`.
- **Explain:** why readiness must not cascade (one dependency down should not restart every instance).

#### 2.4 Resilience
- **Do:** timeouts everywhere: Express `server.requestTimeout`/`headersTimeout`, Postgres `statement_timeout`, pg pool `connectionTimeoutMillis`, AWS SDK request timeout. Retries with exponential backoff + jitter for S3 only on retryable errors. Show what happens to the API when the bucket is unreachable (receipts degrade, claims still work). Read about circuit breakers and bulkheads, and decide whether you need one here.
- **Proof:** a test or script where S3 hangs and the request fails in under N seconds instead of hanging.

#### 2.10 Docker
- **Do:** non-root `USER`, small base, `HEALTHCHECK`, `.dockerignore`, layer order for cache hits, tag images with the git SHA. Scan with Trivy (pairs with 2.6).
- **Proof:** image size and scan results before and after.

#### 2.11 CI/CD
- **Do:** add ESLint, `npm run build`, frontend build and type-check, Docker build + scan to `ci.yml`. Move `prisma migrate deploy` to a separate pre-deploy step (Render pre-deploy command or a workflow job). Write a rollback note: what a code rollback does when the migration has already run (this is why expand-and-contract exists). Read about blue-green and canary. Only the personal repo runs CI, per `CLAUDE.md`.
- **Proof:** a PR blocked by a lint failure; a deploy log showing migrate before start.

#### 2.6 Security
- **Do:** `npm audit` + Dependabot + CodeQL in GitHub. Trivy image scan in CI. Walk the OWASP Top 10 against the POC and write down each finding. A PII classification table (name, email, bank details if added, receipt images) with retention. Check encryption in transit (Neon TLS `sslmode=require`) and at rest (Neon, bucket).
- **Proof:** CI fails on a known-vulnerable dependency.

#### 2.2 Telemetry and tracing
- **Do:** OpenTelemetry Node SDK with auto-instrumentation (http, express, pg, aws-sdk). Send traces to Jaeger in compose locally. Add custom spans around "submit claim" and "approve". Add metrics: request duration histogram, approvals per minute.
- **Proof:** find the slowest step of a slow approve from the trace alone.

#### 2.7 Performance
- **Do:** k6 scripts for login, list claims, approve. Run them against a local or test deploy (never production). Read p50/p95/p99. Profile with `--cpu-prof` and clinic.js. Change one thing (index, pool size, `select`), measure again.
- **Proof:** a before/after p99 table.

#### 2.5 Idempotency
- **Do:** an `Idempotency-Key` header on `POST /claims`, submit and approve. Store key + user + request hash + response in an `IdempotencyKey` table, with an expiry. Same key with a different body → 422. Then the **transactional outbox**: write an `OutboxEvent` in the same transaction as the state change (this feeds 2.8, 2.13, 2.15).
- **Proof:** the same request sent twice with a key returns the same response and creates one row.

#### 2.8 Background processing and messaging
- **Do:** BullMQ + Redis (from 1.16). A worker process (a second compose service) that drains the outbox into queues. Jobs: send notification, generate export. Retries with backoff, a dead-letter queue, a poison-message test. Version the message contract (`{ type, version, payload }`).
- **Explain:** queues vs topics; at-least-once delivery means consumers must be idempotent.

#### 2.13 Notifications and email
- **Do:** email on submit, approve and reject via a provider sandbox (for example Resend), driven by the outbox. Templates. An in-app `Notification` table with read state and an unread badge in Vue. A user preference to turn off emails. Read about SPF/DKIM/DMARC; you need a domain to apply them, so this part may stay as reading.
- **Duplicate-safe processing:** before sending, the consumer checks a `NotificationDelivery` record keyed by the event ID and skips events it has already handled. It passes the event ID to the provider as an idempotency key if the provider supports one (check its docs).
- **Proof:** a test where the job runs twice for the same event → one send attempt, the second run skipped.
- **Write down the limitation:** no one can guarantee exactly-once delivery to an outside provider. If the process crashes after the provider accepts the email but before the delivery record is saved, a retry can send a duplicate (unless the provider dedupes on the idempotency key). Concept: *at-least-once delivery + idempotent consumers*.

#### 2.9 Scheduled and recurring work
- **Do:** a nightly job: remind approvers about claims pending more than 3 days, and delete orphaned receipt objects. Use a Postgres **advisory lock** (`pg_try_advisory_lock`) so two instances cannot run it at once. Keep a `JobRun` table, make the job idempotent, ping a dead man's switch on success. Use cron in a fixed timezone and write down why.
- **Proof:** start two workers; only one runs the job.

#### 2.12 File processing and reporting
- **Do:** async export: `POST /finance/exports` creates a job → worker writes CSV/XLSX to the bucket → `GET /finance/exports/:id` returns status and a short-lived signed URL. Stream a large file without loading it into memory. ClamAV in compose to scan receipts before they are marked available. Retention and cleanup for exports.
- **Proof:** a 200k-row export with flat memory usage.

#### 2.15 Webhooks and third-party integration
- **Do:** **Send:** on approval, POST a signed "claim.approved" event (Standard Webhooks format) to a mock ERP, with retries and backoff from the outbox. **Receive:** `POST /webhooks/payouts` checks the HMAC signature and timestamp (replay protection), stores the event ID (dedupe), returns 200 quickly and processes it async to mark the claim `PAID`.
- **Proof:** tests for a bad signature, a replayed event and a duplicate event.

#### 2.14 Real-time
- **Do:** Server-Sent Events: the approver queue updates live, and export progress streams to the finance page. Authenticate the stream (an `EventSource` cannot send an `Authorization` header, so decide how and write it down). Write down why a second instance needs a backplane (Redis pub/sub).
- **Reconnects:** the browser resends `Last-Event-ID` automatically, but that is only useful if the server can look up what came after that ID. Choose one and write down why:
  - **State resync (implement this):** on reconnect, the client refetches the queue, and the stream sends only new changes. It is simple and needs no event storage.
  - **Event replay (design only):** persist events with an increasing ID (the outbox table from 2.5 can serve) and replay everything after `Last-Event-ID`, up to a retention window. Past that window, fall back to a resync.
- **Proof:** cut the connection, approve a claim while disconnected, reconnect → the queue is correct.
- **Explain:** polling vs SSE vs WebSockets, and why SSE fits here.

#### Azure track (2.16 Identity and secrets, 2.17 Compute and data, 2.18 Storage and edge)
The POC runs on Render + Neon, so these modules need an Azure subscription. **Decide before starting:** a free/trial subscription with a budget alert, or a company sandbox. Then deploy a **second copy** of the POC to Azure. Keep Render as the main live app.
- **2.17:** backend on **Azure Container Apps** (compare it with App Service and Functions in an ADR). Azure Database for PostgreSQL Flexible Server (look at tiers, backups, HA). Scaling rules and revisions.
- **2.16:** a **managed identity** for the container app. Secrets in **Key Vault** via Key Vault references, with no secret in app settings. RBAC roles at the narrowest scope. Rotate the JWT secret once.
- **2.18:** receipts in **Blob Storage** behind the existing storage interface (a new adapter, which shows why the interface exists). **Direct-to-blob upload with SAS tokens** so files never pass through the API. Event Grid triggers a scan on upload. Lifecycle policy for old receipts. Read about APIM and private endpoints.
- **Proof:** the app runs with no connection string or key in any config; a receipt upload never touches the API.

**Stage 2 exit check:** someone else breaks something in the deployed app (a slow query, a bad env value, a hung dependency). You find and fix it using only logs, traces and health checks, then write a short post-incident note.

---

## 3. Stage 3: Design it

**Target:** you can design a solution others build from, defend it, and take someone through Stage 1. This runs alongside Stage 2, as design writing and review, not courses.

| # | Module | Task in this POC |
|---|---|---|
| 3.1 | Distributed systems | Write down where the POC is already distributed (app ↔ Neon ↔ bucket ↔ email provider) and what happens on a network partition between each pair. |
| 3.2 | Event-driven architecture | Design doc: claim lifecycle as events (commands vs events), outbox/inbox, a saga for "approved → paid via ERP". Say where eventual consistency is acceptable to the business. |
| 3.3 | Data architecture | Separate analytics from transactional data: a read model or nightly copy for finance reporting. Who owns which data if finance became its own service. |
| 3.4 | Scalability | Find the real bottleneck with the k6 results from 2.7 before proposing anything. List what must change to run 3 instances (rate-limit store, cron lock, in-memory state, SSE backplane). |
| 3.5 | Availability and DR | Composite SLA of Render × Neon × bucket. Define RTO/RPO. **Run a restore test** from Neon point-in-time restore to a new branch and time it. |
| 3.6 | Security architecture | A STRIDE threat model of the POC with a trust-boundary diagram (browser, API, DB, bucket, ERP webhook). |
| 3.7 | Decomposition | ADR: "Stay a modular monolith". Name the bounded contexts (Claims, Approvals, Finance, Identity) and what would justify splitting one out. Contract testing basics with the generated OpenAPI client. |
| 3.8 | Migration and modernization | Design a strangler-fig migration of receipts from Neon storage to Azure Blob (dual-write, backfill, cutover), or of auth from passwords to Entra ID only. |
| 3.9 | Trade-offs and leadership | Write ADRs (`docs/adr/NNNN-title.md`) for decisions already made: derived total, 404 vs 403, conditional update vs `FOR UPDATE`, offset → cursor, RLS, token storage. Include the options you rejected. Present one to a senior and defend it. Mentor a peer through one Stage 1 module. |

**Stage 3 exit check:** a design doc for a real feature (for example multi-tenant + multi-currency), reviewed by a senior, with an ADR for every major choice, then built from by someone else or by you without changing the design.

---

## 4. Suggested timeline

Assumes about 8–10 focused hours a week next to project work. Adjust freely; the order matters more than the dates.

| Weeks | Focus |
|---|---|
| 1 | 1.2, 1.1 Part A (event loop), 1.4; start `docs/learning/` and the AI log |
| 2 | 1.5, start 1.6 (raw SQL, 50k seed) |
| 3 | 1.6 query plans, 1.8 |
| 4 | 1.3 (ETag + version column), 1.7 expand-and-contract |
| 5 | 1.14 testing gaps + naive-implementation checks |
| 6–7 | 1.11, 1.12, 1.13 |
| 8 | 1.10 (RLS as a real feature, API keys) |
| 9 | 1.10 multi-tenancy experiment, 1.9a (refresh and revocation) |
| 10 | 1.9b (OIDC + PKCE), 1.9c (Entra ID) |
| 11 | 1.1 Part B (streams), 1.16, **Stage 1 exit check** |
| 12–13 | 2.1, 2.3, 2.4, 2.10, 2.11 |
| 14–15 | 2.6, 2.2, 2.7; start Stage 3 ADRs |
| 16–18 | 2.5, 2.8, 2.13, 2.9 |
| 19–20 | 2.12, 2.15, 2.14 |
| 21–23 | Azure track (2.16–2.18) |
| 24 | **Stage 2 exit check** (incident drill) |
| 25+ | Stage 3 design doc, review, mentoring |

---

## 5. AI-assisted engineering (every module)

- **Specification before implementation:** write the module note (step 2 of the loop) before asking for code.
- **Plan, then build:** ask for a plan, read it critically, change it, then build. The reading is the learning step.
- **Verification with evidence:** every PR has the proof artefact. "Tests pass" is a claim; the test output is evidence.
- **Context as a scarce resource:** keep `CLAUDE.md`, `backend/CLAUDE.md` and the skills (`endpoint-checklist`, `review-pr`, `new-module`) current. When a convention changes, update them in the same PR.
- **Packaging conventions:** when you notice the same review comment twice, turn it into a checklist item in a skill.
- **Mistake log:** `docs/learning/ai-log.md`, one row per mistake:

  | Date | Module | What the tool got wrong | How I caught it | What I changed so it does not recur |
  |---|---|---|---|---|

- **The rule:** before merging, pick three random hunks of the diff and explain every line with no assistant open.

---

## 6. Files this plan will create

```
docs/learning/<module>.md       your notes and proof per module
docs/learning/ai-log.md         tool mistakes log
docs/adr/NNNN-<title>.md        architecture decision records
docs/runbooks/*.md              incident runbooks
docs/design/*.md                Stage 3 design docs
```

`docs/learning/` is gitignored for now, like `STEPS.md` (decided 2026-11-27); commit it later if reviewers need it. ADRs, runbooks and design docs should be committed, because others read them.
