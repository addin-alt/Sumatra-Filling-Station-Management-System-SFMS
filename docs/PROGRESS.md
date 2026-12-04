# SFMS continuation checkpoint

## Workflow and user-facing branding correction — 4 December 2026
The workflow now uses the valid `macos-15` ARM64 hosted runner label (not the image name `macos-15-arm64`), and quotes the `on` key for YAML 1.1-compatible editors. actionlint 1.7.12 and VS Code diagnostics both report no workflow errors. Fresh station data now uses `Dhaka, Bangladesh`; the legacy academic suffix is removed only from API display fields, preserving existing rows and legitimate owner addresses. The PDF footer no longer has university text while retaining the no-tax/discount note. The operational database hash remained unchanged before/after packaging, with integrity `ok` and no FK violations. Full test suite passed 75/75, production build passed, and the rebuilt macOS ZIP passed isolated extracted-package verification. Windows native build/smoke still needs a new GitHub Actions run. No commit, push or release publication.

## Windows shutdown build correction — 4 December 2026
The first Windows CI run failed the startup test because Windows `process.kill(pid, 'SIGTERM')` terminates a process without invoking its JS signal handler. The test now requests genuine graceful shutdown with a private one-use stdin token through npm. The portable launcher and development supervisor use Node parent-child IPC; Windows portable Stop uses a random-token local named pipe to reach its launcher. Existing signal behavior is retained on macOS. The workflow now has `fail-fast: false`, Node 24-compatible official action majors and native extracted-package smoke tests before upload. No Windows-native rerun has yet occurred; the first Windows ZIP remains unverified. The operational database and academic references were not changed.

## Portable distribution work — 4 December 2026
The Apple Silicon release build now stages official checksum-verified Node 24.11.1, locked production dependencies, prebuilt frontend, server, migrations and local assets into an app bundle; ZIP is under `releases/` and ignored by Git. The macOS app uses an external writable data folder to accommodate Finder translocation. A native Windows C launcher source and Windows x64 CI packaging workflow are prepared, but no Windows build/test has been run. See [PORTABLE_DISTRIBUTION.md](PORTABLE_DISTRIBUTION.md). The operational database was not used by packaging. Full existing suite passed 74/74 and production build passed. The extracted macOS bundle passed an isolated startup, four-migration, duplicate-launch, restart and shutdown smoke test. Finder/Gatekeeper launch, offline network isolation and Windows-native execution remain unverified. No commit, push or publication.

## Current owner-maintenance checkpoint — 3 December 2026
Migration [004_owner_database_maintenance.sql](../backend/database/migrations/004_owner_database_maintenance.sql) and the one-time authorized demonstration cleanup are applied to the single operational database. The completed vanilla frontend conversion now has **73 automated tests passed, 0 failed**, sequentially in 8.07 seconds. Production build passed in 0.07 seconds (6 modules). No backup or practice database was created.

The stale SFMS process was stopped after SIGTERM did not release port 5050. Operational verification now reports migrations 001–004, integrity `ok`, no FK violations, zero payments/inventory transactions/sales/work shifts/auth sessions, three staff users, zero tank stock and zero nozzle meters, and all four nozzles AVAILABLE. Staff, passwords and station configuration were preserved.

### Implemented maintenance behavior
- Removed/replaced immutable_sale, preserve_sale, preserve_inventory_update, preserve_inventory_delete, preserve_settlement, preserve_payment_delete, preserve_receipt and matching_sale_deduction through new migration 004. Old migration files remain unchanged.
- Owner SQL edits synchronize sale deductions, ledger stock, nozzle meters/availability, payment attempt amounts, paid status and receipt availability. Sale deletion deletes related payments and SALE movement; deleting a SALE movement deletes the finalized sale and its payments.
- FK/CHECK/unique rules and virtual columns remain. Invalid balances, reservation violations, payment conflicts and insufficient cash tender abort the entire statement. Counted cash remains unchanged while expected cash/variance and reports recalculate.
- Application services retain role/security/workflow checks and now rely on the same database synchronization instead of double-posting stock/meter/receipt effects. No UI redesign or admin page.
- The runner keeps foreign_keys=ON (legacy 003 rebuild uses deferred checks); 004 only changes triggers. The explicit cleanup function deletes payments → inventory → sales → shifts → sessions in one transaction, resets stock/meters/IN_USE states, preserves DISABLED states, configuration and password hashes, and restores scoped synchronization triggers before commit. Cleanup is never called on startup.
- No new persistent database, backup or practice copy was created. Tests use memory or temporary files removed by fixtures. Existing historical backup/QA artifacts were not repurposed or deleted. No GitHub, dependency installation, commit or push.

### Operational maintenance result
The approved migration and cleanup were run against **backend/data/sfms.db only**. Do not repeat the cleanup. The helper’s post-cleanup deep comparison encountered Node SQLite null-prototype row objects after the transaction had committed; independent read-only verification confirmed the intended preserved configuration, zeroed operational rows, integrity `ok` and no FK violations. The official Sumatra logo remains the single frontend asset referenced by the HTML favicon/branding and backend PDF generation.

See [database editing instructions](DATABASE_DESIGN.md#vs-code-sqlite3-editor). Physical SQLite3 Editor GUI interaction, browser/mobile visual checks and cross-platform execution remain unverified; independent raw SQLite connection tests establish database behavior.

## Previous normalization checkpoint (historical context)

Last updated: 2 December 2026, normalization implementation and isolated verification. Preserve operational records and academic history. No commit or push was performed.

## Current development phase
Normalization migration 003 and affected services are complete and verified on isolated databases. The final sequential suite passed **65 tests**; production build passed. **Operational migration is NOT applied and requires explicit owner approval. Ordinary npm start now refuses an existing legacy database instead of auto-migrating it.** Fresh databases and migrated test copies work normally. No essential business workflow is known to be unfinished; manual visual/mobile limits remain.

## Normalization checkpoint and next action
- Ten business and two technical tables retained. Stored attributes: 82 → 78 across all tables (declared columns 82 → 81, including three virtual columns). Independently stored sale total/payment status and payment confirmed/change values are replaced by virtual columns/a read-only view; API names preserved.
- Historical supply/labels/price, receipt identity, attempted amount, stock/meter balances and reservation/state facts are retained with explicit rationale. No blanket 3NF claim; see [DATABASE_NORMALIZATION.md](DATABASE_NORMALIZATION.md) and [DESIGN_DECISIONS.md](DESIGN_DECISIONS.md).
- Fresh backup: [sfms-before-normalization-2026-12-02.db](../backups/sfms-before-normalization-2026-12-02.db). Prior owner backup preserved. A migrated audit copy remains at `.temp/normalization-audit-UYcfsH/migrated.db` for inspection; it is disposable QA data, not the operational file.
- Every business/session field matched before/after on the backup copy. Totals retained: 49,992 poisha sales; 0 collections; 995,834 ml stock. Integrity `ok`, FK violations none. Operational schema still 001/002; operational/reference hashes unchanged during audit.
- Eight new tests cover migration preservation, derived amounts, historical configuration/receipt preservation, DDL rollback, invalid-data refusal, FK rollback, integrity guards, approval/restart/backup. The initial test-helper syntax error was fixed before final passing verification.
- Existing source, records, passwords and original references preserved. No operational startup/migration was attempted. No dependencies installed, no GitHub MCP used, no commit/push. Local Git remains unavailable because developer tools are missing.
- Next action is owner review/approval of the verified migration. Only after approval: stop SFMS, confirm intended DB_PATH, `npm run backup`, `npm run migrate -- --approve-normalization`, then `npm start`. Do not run this against operational data without approval. Restored legacy backups are also gated.

## Completed functionalities
- HTML5/template frontend with integrated CSS3 and separate vanilla JavaScript, Express REST API and persistent built-in node:sqlite database; root npm workspaces, dependency lockfile, portable startup and optional VS Code tasks.
- Automatic database directory/file creation, versioned migrations, repeatable seed, foreign keys, STRICT tables, CHECK constraints, partial unique indexes and immutable history triggers.
- Three staff roles, scrypt password hashing, cookie sessions, CSRF controls, login/public lookup rate limits, logout, expiry and active-account verification.
- Manager station/fuel-price/tank/pump/nozzle configuration; staff creation, editing, activation/deactivation and password reset; own profile/password changes.
- One open shift, opening/closing cash, pending-operation guards, shift history, separate sale/collection shifts and cash-only reconciliation.
- Deliveries, reasoned stock adjustments, inventory history, capacity checks, low-stock indicators and reservation protection.
- Attendant preset by litres/BDT, locked price, transactional shared-tank reservations, automatic/manual simulation, persisted cumulative quantity, stop/recovery, zero-volume cancellation and atomic finalization.
- Exactly one sale stock deduction and meter update; stable random slip reference and duplicate-finalization recovery.
- Public and cashier lookup by full slip reference or decoded QR URL, public field allowlist, QR generation, unpaid PDF and printable transaction view.
- Cash tender/change and full settlement; local digital PENDING/FAILED/SUCCESS sandbox, backend reference/amount verification, retries, pending conflict blocking and unique successful settlement.
- Stable paid receipt references and PDFs, read-only receipt reprints, customer access without registration.
- Actual-data dashboards, sales/payment histories, failed/pending exceptions, date-filtered sales/collections/inventory, fuel/nozzle grouping, stock/meter reconciliation and CSV exports.
- Consistent SQLite backup command and documented safe restore procedure.
- Inspected all five original references (both PNGs, both draw.io graphs and all six pages of PDF text); original academic files and supervisor meeting history preserved.
- Requirements, database/API guides, traceability, code navigation, user manual, viva guide, development plan, README and permanent AGENTS instructions created/updated.

## Incomplete functionalities and verification
No known unimplemented essential business workflow remains. The following verification is outstanding, so do not claim every acceptance criterion has been visually verified:
- Real-browser desktop/mobile layout and interactive visual review. The installed Browser skill's required node_repl execution tool was unavailable. Vanilla DOM/template tests are functional structure evidence, not browser rendering evidence.
- Physical print/print-preview behavior, camera-to-QR retrieval on another device and LAN demonstration.
- Windows/Linux runtime execution; portable scripts are present but only macOS ARM64 was used for testing.
- An operational database already exists and was preserved. All automated workflow mutations used isolated databases. Do not create fictional operational sales/collections.

Camera scanning inside the app, real pumps/payments, refunds/financial voids, customer accounts, credit/partial/mixed payments, discounts/taxes, supplier/payroll/accounting modules and a tamper-evident independent audit are intentionally outside scope, not unfinished features. Reports export CSV; slips/receipts export PDF. PDF fonts support English/Latin content.

## Actual test results
Latest complete command: `npm test`, with the local Node runtime on PATH.
- **65 tests passed; 0 failed; 0 skipped**; latest complete run duration 16.67 seconds. Test files run sequentially with `--test-concurrency=1`. Prior checkpoint: 57 passes.
- 35 HTTP/SQLite scenarios in [workflow.test.js](../backend/tests/workflow.test.js): initialization, permissions, deactivation, infrastructure, reservation/price/quantity rules, finalization/replays, public privacy, PDFs/QR, cash/digital/conflicting payments, adjustments, shifts, reports, constraints, persistence, backup, logout/expiry and rate limiting.
- [startup.test.js](../backend/tests/startup.test.js): actual `npm start`, missing-build auto-compilation, production SPA serving and restart/session/database persistence.
- [vanilla.test.js](../frontend/tests/vanilla.test.js): 14 HTML/template/CSS/vanilla-JavaScript architecture checks covering public pages, staff roles, forms, tables, logo, responsive/print styling and removal of the React layer.
- [lifecycle.test.js](../backend/tests/lifecycle.test.js): six tests cover production/development SIGINT and SIGTERM, stalled HTTP requests, port/QR configuration, and fresh/empty external-volume database initialization and restart.
- `npm run build` passed after normalization: 2,211 modules, 1.72 seconds. Output chunks: application 302.75 kB, charts 440.77 kB, CSS 16.07 kB; frontend output unchanged.
- Dependency installation succeeded; npm reported 284 packages audited and **0 known vulnerabilities** at installation time.
- Editor diagnostics: no errors found in frontend/backend/scripts on the last check.
- The earlier checkpoint passed `git diff --check`; the current session could not run local Git because macOS developer tools were unavailable. No GitHub MCP, authentication, commit or push was used.
- Generated unpaid-slip and paid-receipt PDFs each rendered as one readable page and were visually inspected. Samples are ignored temporary QA files, not operational records.

## Known errors and resolved findings
No known failing application test remains.
- Default backend/production port, Vite proxy and QR origin now use 5050, avoiding Control Center on 5000. PORT and APP_BASE_URL remain configurable; the latter defaults to the selected port.
- Shutdown drains HTTP requests, closes idle sockets and bounds stalled connections to three seconds before closing SQLite. Development owns one backend child and closes Vite/watchers on exit; startup forwards signals during an automatic build.
- Fresh files on the external SSD changed inode when first populated, causing SQLite error 1032. New/empty database files now receive an initial SQLite page and are reopened before migrations. Existing nonempty files are not reinitialized; failed initialization closes its connection.
- Preserved and verified prior interface fixes: failed lookup clears the old bill, cash change remains visible, reports retain accepted dates on errors, collections use confirmation time, CSV kinds are allowlisted, and mobile navigation can be dismissed. Fixed the extended test's ambiguous Payment history heading selector.
- Memory investigation found no duplicate SFMS server or browser automation process in the inspected snapshot. Existing Brave/VS Code processes were large consumers; the earlier exhaustion cause cannot be established. Sequential tests and one development backend reduce avoidable resource use; no system settings were changed.
- The first run passed 34/35 tests and found four migration records instead of two because macOS external-drive `._` files were scanned. Fixed migration discovery to accept only numbered SQL filenames. Subsequent complete suites passed.
- Fixed an attendant dashboard date fallback for non-finalized sales before the React interaction test.
- Split chart code to remove the production bundle-size warning.
- Environment: the task shell could not locate the stated Node 26 installation; `/usr/local/bin/npm` pointed to a missing target. An official Node 24.11.1 ARM64 runtime was downloaded to ignored `.temp/` for testing. No global runtime or system settings were changed.
- Node 24 prints an experimental node:sqlite warning. This was expected and did not fail tests.
- VS Code task tools returned `No invocation context`; commands were successfully executed through the terminal. Test discovery did not find these Node tests; the configured npm test command was used.
- Browser automation unavailable as described above. Do not substitute a claimed browser pass.

## Application startup commands
These commands apply to a fresh or already migrated database. The existing operational database awaits owner approval; follow the normalization checkpoint above first. The approval gate intentionally prevents automatic operational changes.
Existing installation with Node **24.11.0+** and npm on PATH; dependencies are already installed:

```sh
npm run dev
```

Development frontend: http://localhost:5173. Backend: http://127.0.0.1:5050.

Production:

```sh
npm run build
npm start
```

Complete production app: http://127.0.0.1:5050. `npm start` builds automatically only when the frontend build is absent; rebuild after frontend source changes. Stop with Ctrl+C.

For this exact Mac checkout, the already downloaded temporary runtime can be used without installing global software:

```sh
cd /Volumes/ASSD512/SFMS
export PATH="$PWD/.temp/node-v24.11.1-darwin-arm64/bin:$PATH"
npm start
```

Other commands: `npm test`; `npm run backup`. Optional launchers: [start-mac.command](../start-mac.command), [start-windows.bat](../start-windows.bat).

Default database: `backend/data/sfms.db`; relative DB_PATH overrides resolve from backend/. HOST defaults to 127.0.0.1. PORT/FRONTEND_PORT/APP_BASE_URL are configurable in `.env`. Current production build exists. No server is intentionally left running at this checkpoint.

## Demonstration accounts and first use
| Role | Username | Initial local password |
|---|---|---|
| Manager | manager | Manager@12345 |
| Attendant | attendant | Attendant@12345 |
| Cashier | cashier | Cashier@12345 |

Optional DEMO_*_PASSWORD values apply only to first initialization. Existing passwords are preserved. Tanks start empty. Manager records a delivery and opens a shift before the attendant can dispense. All example prices are fictional.

For the existing operational database, read-only password verification confirmed the manager and cashier defaults above. The attendant password has already changed and does not match the initial default. Use the owner's current password or the manager's Staff accounts reset control if needed; no password was reset during this work.

## Owner-reported manual verification
This evidence is from the pre-normalization release. No new manual operational startup was performed with migration 003.
The owner confirmed `npm start` on port 5050, homepage HTTP 200, health/database connectivity, SIGTERM shutdown, and Control+C triggering SIGINT. HTTP and SQLite closed, no orphaned SFMS process remained, and port 5050 was released without forced termination. These are manual results, separate from automated tests. No startup/shutdown checks were repeated after the owner's final confirmation.

Stop with Control+C in the launching terminal and wait for `SFMS stopped. HTTP server and SQLite closed.` and the shell prompt before disconnecting the SSD. Alternatively send SIGTERM to the current SFMS PID printed at startup; never reuse a stale PID. Shutdown preserves active fueling progress rather than automatically closing the business shift.

## Exact next steps for a future session
1. Read [AGENTS.md](../AGENTS.md), this checkpoint and [TEST_REPORT.md](TEST_REPORT.md). Continue the current implementation; do not scaffold again.
2. Check `git status` and whether a server is already running. Preserve all source edits, original reference files, dated folders and any database created since this checkpoint. Do not commit/push without explicit permission.
3. Use an existing compatible Node installation, or temporarily prepend the documented `.temp` runtime to PATH. Do not modify system settings or install global software automatically.
4. Startup, HTTP/health and shutdown are already verified. Do not repeat them or launch another server unless a new task requires it. Use a separate DB_PATH for any future disposable QA data.
5. If browser tooling is available, read the browser skill and review Home, login, all role pages, cashier failures/retries and public receipt at desktop and mobile widths. Pay particular attention to tables, navigation, dispenser controls and print layout. Fix observed issues only.
6. Verify QR reachability with a correctly configured LAN APP_BASE_URL if the user needs another-device demonstration. Do not claim localhost QR links work on a phone.
7. Run focused tests and rebuild only if code changes or new failures justify it. The final 65-test suite already passed; avoid rerunning unchanged checks.
8. Update this checkpoint and the actual test report with new evidence. If no new issue is found, provide the handoff; do not add optional features, deployment, redesign or more cosmetic work.

## Permanent design decisions
Ten business entities plus technical session/migration tables; three registered roles and five conceptual actors. Integer poisha/ml, BigInt half-up totals, UTC storage/Dhaka display. Stock reservation lives on fuel_sales, never a separate session entity. Price and original supply snapshots are fixed at authorization. Payment and stock transactions are independent. Safe backups use SQLite, not copying an open database. All business logic remains local; no Docker, PostgreSQL, TypeScript, external service or paid integration.
