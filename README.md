# FlakeLedger

A flaky test passes on one run and fails on the next, with no code change in between. They waste CI time and teach people to ignore red builds. FlakeLedger collects JUnit XML reports from CI and points out which tests are actually flaky. A test counts as flaky only if it both passed and failed on the same commit in the same environment.

I built it as a MERN app for the Frigga Cloud Labs SDE intern assessment.

## Features

- **Accounts and projects.** Sign up, log in, and create a project. Each project gets an API key for CI. The key is shown once and only its hash is stored.
- **Upload reports.** CI sends a JUnit XML file to `POST /api/ingest` with the API key. You can also upload from the browser, and the upload page shows a ready-to-copy `curl` command. Uploading the same run twice does nothing the second time.
- **Flaky test detection.** Each test is marked *confirmed*, *suspected*, *consistent* or *not enough data*, over the last 7, 30 or 90 days. The status is worked out when you open the page, so it always matches the window you picked.
- **Test list.** Search, filter by status, sort, and page through tests.
- **Test detail.** A timeline of recent results, every commit and environment pair with conflicts first, and the failure messages.
- **CI runs.** Every uploaded run with its commit, environment and pass/fail/skip counts.
- **Quarantine.** Mark a known flaky test as quarantined, with an owner and a reason. It keeps running and being tracked, but its failures are reported separately from the ones that should block a merge.
- **Real-world JUnit files.** Handles nested suites, Maven Surefire retry tags, `notrun`/`disabled` tests and other edge cases (see Known limitations for what it doesn't handle).

## Tech stack

- **Frontend:** React 19, TypeScript, Vite, React Router, TanStack Query, Tailwind CSS
- **Backend:** Node.js 22+, Express 5, TypeScript, Mongoose, Zod for validation, fast-xml-parser
- **Database:** MongoDB (run as a replica set, because an upload is saved in one transaction)
- **Auth:** bcrypt password hashing and a JWT stored in an httpOnly cookie
- **Testing:** Vitest, Supertest, mongodb-memory-server (no real database needed to run the tests)

Exact versions are in `server/package.json` and `client/package.json`.

## Architecture

```mermaid
flowchart LR
  CI[CI pipeline] -->|uploads JUnit XML| API[Express API]
  Client[React client] -->|calls| API
  API --> DB[(MongoDB)]
```

CI → `POST /api/ingest` (Bearer API key) → Express API on :4000 → MongoDB replica set on :27027. React client on :5173 calls the API through the Vite `/api` proxy.

### Folder map

```text
server/src/
  auth/          User model, bcrypt/JWT cookie auth, routes, requireAuth middleware
  config/        Zod env validation (env.ts) and Mongoose connection/indexes (db.ts)
  domain/        Pure flake classification rule (flakiness.ts)
  http/          AppError, shared error format, 404 and error handler middleware
  ingestion/     JUnit XML parser, testId hashing, API key auth, run/result models, /api/ingest
  projects/      Project model, SHA-256 API key generation/hashing, CRUD & rotation
  quarantines/   Quarantine model (partial unique active index), list/create/release
  runs/          Paginated CI runs listing
  scripts/       Local replica set (devDb.ts) and deterministic demo seed (seedDemo.ts)
  test/          MongoMemoryReplSet helper for integration tests
  tests/         Flaky test aggregation, ranking, list, and detail services

client/src/
  api/           Typed fetch wrapper, React Query keys, API modules per resource
  auth/          AuthProvider, auth context, safe redirect validation
  components/    AppShell, ProtectedRoute, StatusBadge, TextField, DayWindowToggle,
                 Pagination, QueryStates, and feature subfolders (projects/, quarantine/,
                 tests/, upload/)
  lib/           Date/duration/suite formatters, query param parsers, document title hook
  pages/         Home, Login, Register, Projects, ProjectTests, TestDetail, ProjectRuns,
                 ProjectQuarantine, ProjectUpload, NotFound
  types/         Shared FlakinessStatus type
```

### Flake rule

- A pair is one `commitSha` + one `environment`; it becomes comparable after 2 or more pass/fail results (retries inside one report count as separate results).
- A pair conflicts when it has at least 1 pass and at least 1 failure.
- Status is `suspected` with 1 conflicting pair, `confirmed` with 2 or more, `consistent` with 0 conflicts on comparable pairs, and `insufficient-data` when no pair is comparable.
- Flake score is `conflictingPairs / comparablePairs` (`0` when `comparablePairs` is `0`), and skipped results are ignored.
- Flake status is computed on read rather than stored so it stays consistent with the chosen `7`, `30`, or `90` day window.

See [docs/DESIGN.md](docs/DESIGN.md) for the full API table, collections, indexes, and design decisions.

## Setup

### Prerequisites

- **Node.js `>=22.12`** (from `engines` in both `server/package.json` and `client/package.json`).
- **MongoDB is not required locally.** `npm --prefix server run db` starts an in-memory single-node replica set on port `27027` (`rs0`). Data is lost when that process stops.

### Steps

```bash
git clone https://github.com/chavaliadi/flakeledger.git
cd flakeledger
cd server && npm ci && cd ../client && npm ci && cd ..
cp server/.env.example server/.env
```

Generate a secret (at least 32 characters) and set `JWT_SECRET` in `server/.env`:

```bash
openssl rand -hex 32
```

Then start the services in separate terminals:

```bash
# Terminal 1: local MongoDB replica set (127.0.0.1:27027, replicaSet=rs0)
npm --prefix server run db

# Terminal 2: seed deterministic demo data (refuses to run if NODE_ENV=production), then start API
npm --prefix server run seed
npm --prefix server run dev

# Terminal 3: start Vite dev server
npm --prefix client run dev
```

Demo account created by `server/src/scripts/seedDemo.ts` (project `"Demo shop"`, 40 runs):

- Email: `demo@flakeledger.local`
- Password: `demo-password-123`

## How to run

### Development URLs

- Client: `http://localhost:5173` (proxies `/api` requests to `http://localhost:4000`)
- Server: `http://localhost:4000`

### Upload a JUnit report with `curl`

Required query parameters (validated by `server/src/ingestion/ingestSchemas.ts`):

- `externalId`: 1–200 characters (trimmed); re-uploading the same value in a project changes nothing and returns `200` with `duplicate: true`
- `commitSha`: exactly 40 hex characters (stored lowercase)
- `environment`: 1–60 characters matching `[a-z0-9._-]` (stored lowercase)

Optional query parameters:

- `ranAt`: ISO datetime with timezone offset (at most 5 minutes in the future; defaults to now)
- `projectId`: 24-hex project ID; if provided and it does not match the API key's project, returns `403 API_KEY_PROJECT_MISMATCH`

Headers and limits:

- `Authorization: Bearer flk_...`
- `Content-Type: application/xml` or `text/xml`
- Limits: 5 MB XML body, 10,000 parsed result attempts per report, and failure/skip messages truncated to 2,000 characters.

```bash
curl --fail-with-body -X POST \
  "http://localhost:5173/api/ingest?externalId=$GITHUB_RUN_ID-$GITHUB_RUN_ATTEMPT&commitSha=$GITHUB_SHA&environment=node22-linux" \
  -H "Authorization: Bearer $FLAKELEDGER_API_KEY" \
  -H "Content-Type: application/xml" \
  --data-binary @reports/junit.xml
```

### Tests, build, and lint

```bash
# Server
npm --prefix server test
npm --prefix server run typecheck
npm --prefix server run build

# Client
npm --prefix client run build
npm --prefix client run lint
```

## Screenshots

![Home](docs/screenshots/01-home.png)

![Projects](docs/screenshots/02-projects.png)

![Tests list](docs/screenshots/03-tests-list.png)

![Test detail with timeline](docs/screenshots/04-test-detail.png)

![CI runs](docs/screenshots/05-runs.png)

![Quarantine](docs/screenshots/06-quarantine.png)

![Upload](docs/screenshots/07-upload.png)

## Code0 experience

I used the Code0 VS Code extension (v2.3.9, OpenRouter free model) for three
activities: reviewing the JUnit parser, planning and starting the parser fixes,
and finding a session bug. It was strong at reading code, explaining root causes
and following guardrails: changes needed a plan I approved, it ran a failing test
before fixing, and it worked on a separate branch. I verified every result
myself, because it also made mistakes: a backwards reading of Maven retry tags,
a deleted validation check, and a summary that contradicted the code. The free
tier (50 requests a day) ran out halfway through Activity 2, so Antigravity
finished that work. Each commit says which tool did what.

### Activity 1: Parser review (Test Writer)

#### Goal
Find real-world JUnit reports the parser would handle wrongly.

#### How Code0 helped
The Test Writer (Planned mode, read-only) reviewed
`junitParser.ts` and the tests against `docs/DESIGN.md` in about 10 minutes. It found
that an `<error>` placed directly on a `<testsuite>` is ignored, that prefixed roots
like `<junit:testsuite>` are rejected, and 9 missing test cases. It also confirmed
that the code matches every rule in the design doc.

#### What I verified myself
I ran real XML through `parseJUnitXml`. Code0 had missed 4
bugs: a `<!DOCTYPE>` inside a failure message rejected the whole report, `&#39;` was
not decoded, Maven `<flakyFailure>` attempts were recorded as passes, and
`status="notrun"` was saved as passed.

#### Outcome
The 2 Code0 findings are documented as known limitations; the 4 bugs I
found plus its 9 test gaps became the plan for Activity 2.

### Activity 2: Planned parser fixes

#### Goal
Fix the parser bugs with tests written first.

#### How Code0 helped
In Planned mode it turned the findings into a 6-task plan
whose task titles became the commit messages, worked on branch
`code0/junitparser-fix-plan`, wrote the Maven retry test, ran it to watch it fail,
and designed the fix (`extractOutcome` returns one outcome per attempt).

#### What I verified myself
Before approving, I corrected its plan in 3 places:
`<flakyFailure>` means the test failed and then passed, not a final failure; its
"strip every comma" rule turned "1,25" into 125 s; and decoding the text after
parsing would double-decode `&amp;#39;`. Halfway through an edit it deleted the
`isRecord` guard in `parseTestCase`, which broke typecheck; I had it restored. After
merging I ran 13 extra XML cases (retries, a DOCTYPE in CDATA or comments or
after a BOM, entities, notrun, durations) against the final parser.

#### Outcome
The free quota ran out (53/50 requests) mid-task; 19 requests had gone
on plan-submission schema errors. Antigravity finished the work on the same
branch. 7 commits were merged and the server suite went from 79 to 93 tests.
Later, a new prompt sent in the same chat resumed the old approved plan instead,
added a duplicate test and wrongly reported two fixed bugs as unfixed; I
discarded that change.

### Activity 3: Session bug (Bug Hunter)

#### Goal
Find why a user lost their page and typed input after leaving the tab.

#### How Code0 helped
The Bug Hunter (Normal mode) traced it in about 8 minutes:
the session query has `staleTime` 60s and `retry false`, so a background refetch
on window focus fails while the server is down, setting `sessionError` even though
React Query still holds the loaded user; `ProtectedRoute` checked `sessionError`
before user and unmounted the page. It moved the user check first (one file).

#### What I verified myself
I checked the explanation against `AuthProvider.tsx` and
React Query's behaviour (data is kept when a refetch fails), confirmed a real
401 still logs out via `setUnauthorizedHandler`, and ran client build and lint.

#### Outcome
Committed as "fix: keep the page when a background session check fails".

## Testing and debugging

The server suite has **93 tests across 10 test files** (all passing via `npm --prefix server test`):

- `server/src/domain/flakiness.test.ts` (9): empty/single-result pairs, regressions, cross-environment separation, suspected/confirmed thresholds, score calculation, zero-count pairs, ungrouped duplicate pair behavior.
- `server/src/ingestion/junitParser.test.ts` (23): `testsuites`/`testsuite` roots, nested suites, direct testcases, empty suite `""`, Maven Surefire retry tags, `status="notrun"`/`"disabled"`, numeric character references without double decoding, thousands-separated durations, DOCTYPE in CDATA/comments vs prolog, precedence, whitespace-only messages, ignored `properties`/`system-out`/`system-err`, invalid XML.
- `server/src/ingestion/ingest.test.ts` (15): `testId` boundary safety, valid upload totals and truncation, Surefire `flakyFailure`-only non-blocking check, invalid/rotated keys, wrong `Content-Type`, invalid query params, malformed XML, oversized body, >10,000 results, duplicate and concurrent identical uploads, cross-project `externalId`, transaction rollback, optional `projectId` match/mismatch/malformed checks.
- `server/src/auth/auth.test.ts` (9): registration, duplicate email, validation errors, login, wrong password, `/me` with/without cookie, tampered token, logout.
- `server/src/projects/projects.test.ts` (7): create, list isolation, hashed API key storage, key omitted from list, rotation, ownership `404`, unauthenticated `401`.
- `server/src/quarantines/quarantines.test.ts` (6): create, duplicate and concurrent quarantine `409`, release, re-quarantine, double release, empty suite handling, ingest blocking vs quarantined split.
- `server/src/runs/runs.test.ts` (4): ordering, pagination, empty project, ownership and auth checks.
- `server/src/tests/tests.test.ts` (4): ranking across all four statuses, regression and environment separation, time window cutoffs, skipped results, literal search with regex characters, list/detail parity.
- `server/src/app.test.ts` (8): unknown `/api` `404`, malformed JSON, Zod/duplicate-key/500 formatting, `413` oversized payload, safe 500 logging, `415` bad charset/encoding, malformed URL param `400`, untrusted non-framework status properties.
- `server/src/config/env.test.ts` (8): valid env values, defaults, port boundaries, missing/blank `MONGODB_URI`, missing/short `JWT_SECRET`, invalid `PORT`/`NODE_ENV`, secret non-leakage in errors.

Integration tests run against a single-node `MongoMemoryReplSet` (`server/src/test/mongoTestEnv.ts`) with no `.env` file required.

### Bugs found and fixed

From `git log` (`fix:` commits):

- `ffd7026` — `fix: keep the page when a background session check fails`
- `d893ad0` — `fix: treat notrun tests as skipped`
- `def3a06` — `fix: decode numeric character references`
- `01280ce` — `fix: allow DOCTYPE text inside failure messages`
- `3cb7436` — `fix: parse durations with thousands separators`
- `a856a70` — `fix: record Maven Surefire retry attempts`
- `e28862a` — `fix: wrap long values in tables`
- `de514f6` — `fix: separate server errors from logged out`
- `6466ad8` — `fix: keep the project list complete`
- `37e722d` — `fix: fail clearly when the server cannot start`
- `52b1a69` — `fix: improve timeline and page navigation`
- `9662449` — `fix: show quarantine conflict message`
- `a0f9ff8` — `fix: keep spaces while typing a search`
- `a9a8624` — `fix: reject uploads to the wrong project`
- `84babcb` — `fix: return client errors for bad requests`
- `e3fc63f` — `fix: accept tests without a suite name`
- `e0cdf33` — `fix: use a dedicated port for the local database`
- `b95ef02` — `fix: keep the session when logout fails`
- `f746bf9` — `fix: handle oversized requests and log unexpected errors`
- `05f6d11` — `fix: load server settings from .env`

## Known limitations

- **Suite-level `<error>` and empty reports:** `collectFromSuite` ignores `<error>` directly on a `<testsuite>`, and `parseJUnitXml` rejects any report containing zero test cases (`server/src/ingestion/junitParser.ts`).
- **Prefixed XML roots:** Root elements with namespace prefixes such as `<junit:testsuite>` are rejected with `Unexpected root element` (`server/src/ingestion/junitParser.ts`).
- **Multiple failure messages:** `extractNodeMessage` reads only the first element when a `<testcase>` has multiple `<failure>`, `<error>`, or `<skipped>` children (`server/src/ingestion/junitParser.ts`).
- **Interleaved Surefire retry tags:** `fast-xml-parser` groups child tags by name, so interleaved different retry tags keep per-tag order rather than exact document order; attempt counts are unaffected (`server/src/ingestion/junitParser.ts`).
- **10,000 result cap counts attempts:** `parseReport` checks `parsed.length > MAX_TEST_CASES`, so the 10,000 limit counts flattened attempts including retries rather than `<testcase>` elements (`server/src/ingestion/ingestService.ts`).
- **Outer `<testsuites name>` ignored:** Child suites receive `""` as `inheritedSuite`, so a `name` attribute on `<testsuites>` is not inherited (`server/src/ingestion/junitParser.ts`).
- **No flake-status caching:** Flake status and scores are computed on read via MongoDB aggregation on every list/detail request (`server/src/tests/testListService.ts`, `server/src/tests/testDetailService.ts`).
- **History limit:** Test detail returns at most the latest 100 result entries within the selected time window (`server/src/tests/testDetailService.ts`).
- **Pre-grouped pairs expected:** `assessFlakiness` does not merge duplicate `{ commitSha, environment }` entries; callers must group them first (`server/src/domain/flakiness.ts`).
- **Decimal-comma durations:** Only thousands-separated values matching `/^\d{1,3}(,\d{3})+(\.\d+)?$/` strip commas; values like `time="1,25"` fall back to `0` ms (`server/src/ingestion/junitParser.ts`).
- **No client automated tests:** `client/` has build (`tsc -b && vite build`) and lint (`oxlint`) checks only; no frontend test runner is configured.
- **No rate limiting, security headers, or team sharing:** `server/src/app.ts` does not register rate-limiting or security-header middleware, there is no password reset flow, and each project belongs to a single `ownerId` (`server/src/projects/projectModel.ts`).
- **In-memory local database:** `npm --prefix server run db` runs `MongoMemoryReplSet` in memory; data is lost when stopped.
