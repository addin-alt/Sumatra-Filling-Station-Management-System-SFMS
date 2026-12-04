# Actual test report

## Final UI branding and workflow validation — 4 December 2026

- `npm test`: **75 passed, 0 failed**. Added a test that a legacy station address is clean in public and manager API responses while the stored row remains unchanged; fresh seeding now checks the clean address.
- `npm run build`: passed; six Vite modules. No frontend markup, styling or JavaScript changed.
- Full workflow: actionlint 1.7.12 passed; VS Code Problems reports no errors. Corrected invalid macOS hosted runner label and quoted YAML trigger key.
- Apple Silicon ZIP rebuilt (Node 24.11.1, official runtime checksum verification) and isolated extracted-package smoke passed, including public address, database integrity, migrations, duplicate launch, restart and graceful shutdown. One earlier package attempt encountered a transient official-download timeout; retry succeeded.
- Operational database read-only SHA-256 was identical before and after packaging; integrity `ok`, no foreign-key violations, four migrations, three staff, zero sales/payments, and the owner address `Mirpur-1, Dhaka, Bangladesh` were retained. Windows native build and extracted-package test remain unverified until GitHub Actions runs.

## Shutdown correction verification — 4 December 2026

The first post-edit full run passed 72/74 and exposed an IPC channel left open by the development supervisor; this was fixed. The final local macOS `npm test` passed **74/74**. Production `npm run build` passed (six modules). The extracted Apple Silicon package was rebuilt and its smoke test passed using a temporary database: bundled runtime, fresh migrations, integrity and foreign keys, duplicate launch, actual shutdown control, released port, stable password hash and restart. Windows-native suite, package build and extracted-package smoke remain pending until the updated GitHub Actions workflow runs. No operational database was used for tests or packaging.

## Portable distribution checks — 4 December 2026

- Existing full suite: 74 passed, 0 failed, 0 skipped, using local Node 24.11.1; the first sandbox run failed before tests due host OpenSSL configuration access, then the approved external run passed.
- Production frontend build: passed, 6 modules. Apple Silicon package built from official Node 24.11.1 archive after verifying published SHA-256; bundled `node:sqlite` imported successfully. Isolated `npm ci --omit=dev` installed 119 production packages.
- Package audit rejected AppleDouble metadata on the first attempt; staging filter fixed it. Final archive audit excludes operational DB, `.env`, AppleDouble and `.DS_Store`. The ZIP includes app resources and license summary.
- Extracted macOS app executable test: passed with temporary data only, fresh migrations 001–004, database integrity, duplicate launch, graceful stop, restart persistence and startup on an available loopback port. The test folder was removed. No actual Finder/Gatekeeper first launch, offline network isolation, Windows execution, or receipt/PDF within the package was run; existing workflow tests cover receipt/PDF behavior in the source application.
- Windows launcher source and CI recipe are present but unbuilt and unverified. No Windows ZIP is claimed. No signing or notarization was performed.

## Operational maintenance and frontend verification — 3 December 2026

The authorized migration 004 and one-time transaction cleanup were applied to `backend/data/sfms.db` after stopping the stale SFMS process. Read-only verification confirmed migrations 001–004, integrity `ok`, no foreign-key violations, zero payments/inventory transactions/fuel sales/work shifts/auth sessions, three preserved staff users, zero tank stock/meters, and four AVAILABLE nozzles. No backup or practice database was created.

The official Sumatra logo is served from the single HTML document shell and backend PDF branding. The shell contains the public/staff templates and integrated CSS; [app.js](../frontend/src/app.js) provides separate vanilla-JavaScript behavior. React, JSX and their dependencies were removed after the replacement build passed.

Latest `npm test`: **73 passed, 0 failed, 0 skipped, 0 cancelled**, sequentially in 8.07 seconds. Latest `npm run build`: passed, 6 modules in 0.07 seconds; the single `dist/index.html` contains the integrated application CSS and the official logo asset emitted successfully. No React, JSX, chart or icon dependency remains. See [FRONTEND_EDITING_GUIDE.md](FRONTEND_EDITING_GUIDE.md).

## Owner-maintenance release — 2 December 2026
Final `npm test`: **74 passed, 0 failed, 0 skipped, 0 cancelled**, sequential files, 35.72 seconds. This adds nine tests in [maintenance.test.js](../backend/tests/maintenance.test.js) to the previous 65. Existing workflow test 31 now verifies transactional owner editing rather than unconditional history locks. Historical normalization tests still verify the intermediate 003 schema independently. Migration counts in fresh/current tests are four.

Production `npm run build`: passed, 2,211 modules, 4.21 seconds; unchanged frontend output (application 302.75 kB, charts 440.77 kB, CSS 16.07 kB). Editor diagnostics: no backend/scripts errors. Logs: ignored `.temp/maintenance-final-tests.log`, `.temp/maintenance-build.log`. No dependencies reinstalled.

| Direct SQL verification | Actual result |
|---|---|
| Sale insert/update/delete with recursive triggers OFF and ON | Passed: one ledger deduction, stock, cash amount/change, receipt and meter synchronization; parent deletion removes dependents |
| Ledger update/delete and invalid balance | Passed: edits propagate to sale/payments/meters; deleting SALE deletes parent; deleting consumed delivery rolls back |
| Payment insert/update/reassignment/delete | Passed: failed/success status changes, stable paid reference, old/new receipt availability and derived amounts |
| FK/generated fields/transaction rollback | Passed: orphan attempts and generated writes rejected; insufficient cash tender rolls back economic changes |
| Active reservations/nozzle/shift state | Passed: overselling, manual inconsistent balances/state and closing with active work rejected |
| Historical tank/nozzle reassignment and capacity | Passed: both tanks/meters updated; over-capacity deletion rolls back |
| Explicit cleanup and injected failure | Passed: atomic row/trigger rollback; staff/passwords/configuration/migration history and DISABLED nozzle preserved |
| Independent raw editor-like connection and restart | Passed: CRUD persists; cleanup does not recur on startup and later records survive restart |

These checks use in-memory or automatically removed temporary databases, not new persistent practice copies. They exercise SQLite directly without Express services and with both recursion settings. No actual SQLite3 Editor GUI interaction is claimed.

**Operational status at this checkpoint:** migration 004 and cleanup are not yet applied because existing SFMS PID 33057 still holds port 5050 despite SIGTERM and SIGINT. Owner response is pending for manual stop or forced termination authorization. No forced termination has been used. Read-only operational checks returned integrity `ok` and `foreign_key_check=[]`; migrations are 001/002/003. Before-cleanup rows: payments 0, inventory 2, sales 1, shifts 1, auth_sessions 1, staff 3. No operational deletion occurred during this read-only inspection. The owner's migration/cleanup authorization is already recorded; only safe process shutdown remains unresolved.

## Normalization release — 2 December 2026
Latest executed `npm test`: **65 passed, 0 failed, 0 skipped, 0 cancelled**, 16.67 seconds, sequential test files. This includes the previous 57 reported tests and eight additional tests in [normalization.test.js](../backend/tests/normalization.test.js). Latest `npm run build`: passed, 2,211 modules, 1.72 seconds; application 302.75 kB, charts 440.77 kB, CSS 16.07 kB. Existing dependencies and Node 24.11.1 were reused. Editor diagnostics reported no errors in backend/scripts.

| New check | Actual result |
|---|---|
| Full legacy business/session record preservation | Passed; field-by-field comparison including derived compatibility fields, IDs, hashes and receipts |
| Derived totals/confirmed/change | Passed; exact half-up boundaries and maximum supported quantity/price; generated writes rejected |
| Historical configuration change and PDF | Passed; original supply IDs/labels/price/receipt retained after current changes; receipt PDF generated |
| Post-DDL injected SQL failure | Passed; schema, data, triggers and migration row rolled back; foreign keys restored |
| Invalid legacy financial state | Refused unchanged; no silent repair |
| Injected foreign-key violation in migration | Passed; entire migration rolled back and enforcement restored |
| FK/history/stock/payment guards | Passed; invalid references, immutable history edits, over-capacity balance and inconsistent deductions/amounts rejected |
| Approval gate/restart/backup | Passed; unapproved legacy open preserved exact file bytes; approved isolated migration/restart and normalized VACUUM backup preserved rows |
| Fresh/empty external-volume initialization | Passed in full lifecycle suite with three migrations |

Fresh consistent backup created using `npm run backup -- backups/sfms-before-normalization-2026-12-02.db`. An isolated copy was migrated and reopened; all business/session fields compared equal. It contained 1 sale, 0 payments, 2 inventory transactions, 2 shifts, 3 users and 1 session. Fixtures independently cover cash SUCCESS and digital PENDING/FAILED/SUCCESS, since real backup payment count is zero. Preserved totals: 49,992 poisha sales, 0 poisha collections, 995,834 ml stock.

Migrated copy: integrity `ok`, FK violations `[]`, enforcement=1. Operational read-only checks also returned integrity `ok` and no FK violations; its migration list remains **001/002 only**. Hash checks found the operational file and all five references unchanged during the audit. No operational records/passwords were changed and no operational migration was applied. Audit evidence and logs are ignored `.temp/normalization-evidence.json`, `.temp/normalization-final-tests.log`, `.temp/normalization-build.log`.

Final CLI checks on the already migrated isolated copy: `npm run migrate -- --approve-normalization` completed idempotently; `npm run backup -- .temp/normalization-cli-backup.db` created a consistent normalized backup using the updated read-only-source implementation. That backup passed integrity/FK checks. Protected operational/reference hashes were rechecked unchanged. These were CLI checks, not additional counted automated tests or operational migration.

The first focused normalization run found a syntax error in the new snapshot test helper; it was fixed. The next focused run passed seven tests; a further FK rollback test was added and the final full run passed all 65. This supersedes the historical results below. Manual startup/shutdown confirmations below predate normalization; operational application of migration 003 still requires owner approval. No browser visual or physical printing pass is claimed by this release.

## Previous verified checkpoint — 1 December 2026

Date: 1 December 2026. Platform: macOS ARM64, project on external SSD. Runtime used: official project-local Node.js 24.11.1, npm 11.6.2. Built-in node:sqlite emitted its expected experimental warning.

## Latest automated execution
Commands used the existing ignored temporary runtime on PATH. Dependencies were not reinstalled during this continuation:

```sh
export PATH="$PWD/.temp/node-v24.11.1-darwin-arm64/bin:$PATH"
npm run build
npm test
```

| Check | Actual result |
|---|---|
| Dependencies | Reused existing installation; no new audit claim |
| Production frontend build | Passed; 2,211 modules; 1.63 s; application 302.75 kB, charts 440.77 kB, CSS 16.07 kB |
| Latest complete npm test | **57 passed, 0 failed, 0 skipped, 0 cancelled**; 16.41 s; sequential test files |
| Real npm start | Passed inside isolated startup test, including automatic build when absent |
| Restart persistence | Passed for saved transactions, passwords, sessions and in-progress fueling |
| SQLite backup/reopen | Passed; business record counts retained, integrity_check = ok |
| Vanilla HTML workflow | Template and API hooks verified against the converted frontend source; backend workflow tests remain the business-behavior evidence |
| PDF rendering | Unpaid slip and paid receipt each rendered to one page and visually inspected; no observed clipping/overlap |
| Editor diagnostics | No reported errors in frontend/backend/scripts on last check |
| Git whitespace check | Earlier checkpoint passed; current local Git unavailable because macOS developer tools are missing |

The final suite ran after the external-volume initialization fix and HTTP timeout changes. Its ignored execution log is `.temp/resume-final-tests.log`. Test accounting: 35 backend scenarios + 1 startup + 1 basic interface + 6 lifecycle/configuration/volume tests + 13 extended interface subtests and their parent = 57 reported tests. Counting the parent does not mean 57 separate business workflows. The frontend build preceded backend-only changes and remains current.

## Manual verification reported by the owner
These results are supplied by the owner, independently of the automated suite:

| Manual check | Confirmed result |
|---|---|
| `npm start` | SFMS starts at http://127.0.0.1:5050 |
| Homepage | HTTP 200 |
| Backend health | Database connectivity confirmed |
| SIGTERM | Graceful shutdown; no forced termination required |
| Terminal Control+C | Triggers SIGINT successfully |
| Resource cleanup | HTTP server and SQLite connection close correctly |
| Process and port cleanup | No orphaned SFMS server remains; port 5050 released |

The agent's interactive terminal verification was interrupted, so it is not claimed as an independently completed automated terminal test. The owner's final manual confirmation completes that evidence. No further server startup, shutdown or polling was performed after this confirmation.

## Preservation and resource evidence
Read-only inspection returned operational `PRAGMA integrity_check = ok`. At the recorded hash check, the operational database and all five original references matched the continuation baseline. No operational records or passwords were changed. Manager/cashier default passwords matched; the attendant password had previously changed. No credentials were reset.

Test files now run with `--test-concurrency=1`; workflow data is isolated, including fresh/empty databases created on the project volume and removed by their fixtures. Lifecycle startup/HTTP waits are bounded and shutdown tests enforce deadlines. A process snapshot found no duplicate SFMS or browser automation server; Brave and VS Code were large memory consumers, but the earlier exhaustion cause is unproven. No system setting was changed.

Expected non-failing output: Node's experimental SQLite warning and Recharts zero-size warnings in jsdom, which has no real layout. Neither establishes a browser rendering result.

## Test scenarios
[workflow.test.js](../backend/tests/workflow.test.js), scenarios 01–35:

1. Health, automatic database initialization, FK/journal/migration configuration and no fake sales.
2. Valid role logins, invalid credentials and HttpOnly/SameSite cookie.
3. Role boundaries, unauthenticated access and CSRF/cross-site rejection.
4. Staff creation, deactivation, session revocation and password reset.
5. Station/fuel/tank/pump/nozzle configuration and input validation.
6. Atomic delivery, correct destination and capacity enforcement.
7. Fueling/collection rejected without an open shift.
8. Exactly one open work shift.
9. Fuel authorization with reservation and locked price.
10. Duplicate active nozzle, in-use reassignment and premature shift closing rejected.
11. Shared-tank overselling and unsafe negative correction rejected.
12. Price change preserves authorized sale price.
13. Monotonic bounded dispensing; dispensed fuel cannot be cancelled.
14. Atomic finalization, exact amount, stock decrement and meter/ledger update.
15. Concurrent duplicate finalization returns original record without another deduction.
16. Unpaid PDF/QR available; paid PDF gated before settlement.
17. Public lookup correctness and exclusion of private/internal fields.
18. Insufficient cash rejected; exact tender, collection and change; no second stock deduction.
19. Second cash/digital settlement rejected.
20. Receipt reprint keeps references, payments and stock unchanged.
21. Digital initiation is PENDING and blocks conflicting collection/shift close.
22. Mismatched provider reference/amount cannot verify success.
23. Failed digital attempt retained while bill stays unpaid.
24. Successful retry, idempotent confirmation and conflicting callback rejection.
25. Competing cash requests yield one successful settlement.
26. Authorized corrections record staff/reason; missing reason and wrong role rejected.
27. Exact rounding and floored amount preset.
28. Cash reconciliation excludes digital and retains counted difference.
29. Later collection shift leaves original sale shift unchanged.
30. Database-derived reports, reconciliation and actual CSV export.
31. Database history triggers, stock CHECK and successful-payment unique constraint.
32. Restart preserves records/passwords/migrations/sessions and active fueling progress.
33. SQLite VACUUM INTO backup reopens with matching records and integrity check.
34. Logout and session expiry prevent protected operations.
35. Login rate limiting returns 429 after repeated failures.

[startup.test.js](../backend/tests/startup.test.js), scenario 36: starts the documented npm command with a temporary DB_PATH, verifies absent-build automatic compilation, production SPA fallback, health, login and persistence after server restart. This test temporarily preserves/restores the generated frontend build; it never resets an operational database.

[vanilla.test.js](../frontend/tests/vanilla.test.js), scenarios 37–50: verifies the single HTML document, public/customer/staff templates, editable headings/forms/tables, logo references, CSS sections, responsive/print hooks and separate vanilla-JavaScript entry. This verifies document architecture; it does not measure CSS layout or actual printing.

## Discovered issues and fixes
The initial backend run passed 34/35 tests. Migration discovery had included macOS `._` metadata sidecars, producing four migration records instead of two. It now accepts only numbered migration filenames; the complete suite passed afterward. A non-finalized-sale timestamp fallback was corrected during frontend review. Chart code was separated to eliminate the initial production chunk warning.

The earlier checkpoint passed 37 tests. The final continuation passed all 57 reported tests after these additional fixes:

- Port 5050 replaces 5000 in backend defaults, Vite proxy, QR fallback, example configuration and current documentation; custom PORT/APP_BASE_URL remain supported.
- HTTP shutdown drains requests, closes idle connections and destroys stalled sockets after three seconds, then closes SQLite. Production build signals are forwarded; development closes its backend child, Vite and watchers.
- External SSD fresh-file inode changes reproduced SQLite error 1032. Initial SQLite-page creation followed by reopening fixes fresh/empty database migration; nonempty databases are not reinitialized. Initialization errors close the connection.
- Retained and verified prior fixes for stale cashier lookup, persistent cash-change feedback, accepted report date ranges, confirmation-time collections, CSV-kind validation and dismissible navigation. The extended test's ambiguous heading query was corrected.

[lifecycle.test.js](../backend/tests/lifecycle.test.js) passes production and development SIGINT/SIGTERM, slow HTTP shutdown, default/custom port and QR configuration, plus fresh/empty project-volume initialization/restart/password preservation. Development checks assert the backend PID is gone and both ports can be rebound.

The backend workflow suite continues to cover station/prices, tanks/pumps/nozzles, staff management, shifts/deliveries/corrections, dispensing/cancellation/resume, unpaid slip/QR, cash/change, digital pending/failure/retry/success, reports/CSV and reconciliation against isolated HTTP/SQLite data.

## Unverified checks and limits
- Real-browser desktop/mobile rendering and print preview: not executed. Required Browser skill node_repl execution tool was unavailable after discovery.
- Actual physical printer, phone QR/LAN access and camera scanning: not executed. No in-app camera scanner is implemented.
- Windows/Linux runtime: not executed; scripts use portable Node APIs and npm commands.
- No performance/load certification against the older PDF's two-second percentile target.
- No live payment provider or physical fuel hardware; both are outside scope.
- Original PDF was read by text extraction and representative rendered pages; original PNG diagrams were visually inspected. Reference documents were preserved.

The test suite provides strong functional evidence for the local application. It does not justify claiming all manual/visual acceptance checks have passed.
