# FlakeLedger design

## Problem
A flaky test passes and fails on the same code. Teams re-run CI, lose trust in
the suite, and miss real regressions.

## Flake rule
- A pair is one commit + one environment. It is comparable after 2 or more
  pass/fail results. A retry inside one report counts as its own result.
- A pair conflicts when it has at least one pass and one failure.
- Suspected: 1 conflicting pair. Confirmed: 2 or more.
- Score = conflicting pairs / comparable pairs. Skipped tests are ignored.

## Collections
| Collection | Main fields | Key index |
|---|---|---|
| users | name, email, passwordHash | unique email |
| projects | ownerId, name, apiKeyHash | unique apiKeyHash |
| runs | projectId, externalId, commitSha, environment, ranAt, totals | unique projectId + externalId |
| results | projectId, runId, testId, suite, name, commitSha, environment, status, durationMs, message, ranAt | projectId + testId + ranAt |
| quarantines | projectId, testId, owner, reason, createdAt, releasedAt | unique projectId + testId while releasedAt is null |

The unique index on runs makes re-uploading the same CI run safe.

## API
| Method | Route | Auth | Query |
|---|---|---|---|
| POST | /api/auth/register | none | |
| POST | /api/auth/login | none | |
| POST | /api/auth/logout | none | |
| GET | /api/auth/me | login | |
| GET, POST | /api/projects | login | |
| GET | /api/projects/:projectId | login | |
| POST | /api/projects/:projectId/rotate-key | login | |
| POST | /api/ingest | project API key | externalId, commitSha, environment, ranAt?, projectId? |
| GET | /api/projects/:projectId/runs | login | page |
| GET | /api/projects/:projectId/tests | login | days, status, search, page |
| GET | /api/projects/:projectId/tests/:testId | login | days |
| GET | /api/projects/:projectId/quarantines | login | state (active or all) |
| POST | /api/projects/:projectId/quarantines | login | |
| DELETE | /api/projects/:projectId/quarantines/:quarantineId | login | |

## Decisions
- testId is a hash of suite + name, so it is short and safe in URLs. If a JUnit
  report omits classname and suite name, suite is stored as an empty string
  ("") and hashed directly.
- Uploads send externalId, commitSha and environment with the XML. All three
  are required.
- Uploads accept up to 5 MB of XML and 10,000 test cases per report. Failure and
  skip messages are truncated to 2,000 characters.
- Uploading an existing externalId changes nothing and returns the saved run.
- API keys are stored hashed and shown only once.
- A test can have only one active quarantine. DELETE sets releasedAt, so the
  history is kept.
- Users can only access projects they own.
- Login uses a signed JWT in an httpOnly, SameSite=Lax cookie, so page
  scripts can't read it.
- Only results from the last 7, 30 or 90 days count. The default is 30, so a
  fixed test stops being reported as flaky.
- commitSha must be the full 40 characters, so one commit can't appear under
  two names.
- A run and its results are saved in one MongoDB transaction, so a failed
  upload never leaves half a run. This needs a replica set; Atlas is one.
- A failure blocks CI only if the test's last attempt in that run failed and
  the test isn't quarantined.
- Flake status is calculated when read, not stored, so it can't go stale.
- Uploads may include projectId. When sent, it must match the API key's
  project or the server rejects it with 403 without revealing which project
  the key belongs to.
- Maven Surefire retry tags (`flakyFailure`, `flakyError`, `rerunFailure`,
  `rerunError`) each record an extra failed attempt before the final result.
- Testcases with `status="notrun"` or `status="disabled"` and no failure/error
  child are recorded as skipped.
