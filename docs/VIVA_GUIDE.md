# SFMS viva examination guide

## Current owner-maintenance policy
The owner explicitly requested permanent historical CRUD through VS Code SQLite3 Editor. Migration 004 replaces unconditional database history locks with relational synchronization triggers. Normal staff still cannot perform historical financial editing through app routes. Owner SQL can change history; stock, meters, payment amounts, receipt availability and reports update together, subject to FK/CHECK/unique/reservation constraints. Generated fields remain non-writable. This is trusted maintenance, not a public refund/void feature or immutable audit system.

Latest evidence: 74 passing tests and a passing build. The owner-authorized one-time cleanup preserves configuration, staff/passwords and migrations and is never repeated on startup. Only one operational database is used; no new persistent backup/practice files are created. Check [PROGRESS.md](PROGRESS.md) for actual operational application status. Earlier normalization and history discussions below describe the prior policy where noted.

## Normalization revision — 2 December 2026
**What was normalized?** Four independently stored values were removed: sale total and payment status, payment confirmed amount and cash change. Total/confirmed/change are virtual generated columns; a sale read view derives payment status from successful payments. Twelve tables remain; stored attributes decrease from 82 to 78. API fields remain compatible.

**Is everything in 3NF?** No. Candidate keys and partial/transitive dependencies were audited table by table. Historical supply snapshots, full-payment attempt amount, ledger/balance copies and constant station references have documented tradeoffs. A surrogate ID is not proof of 3NF, and generated output still has dependencies. See [DATABASE_NORMALIZATION.md](DATABASE_NORMALIZATION.md).

**Why retain old fuel names and prices?** They describe the authorization event. Joining current renamed fuel or reassigned nozzles would rewrite the meaning of an old slip. Original tank/fuel identity is retained even where the current permanent tank-fuel policy creates redundancy.

**Why retain stock?** It supports direct capacity checks and short reservation transactions. The ledger provides independent reconciliation. Replacing the balance safely would require a broader write/trigger design; this release preserves the proven atomic update rules.

**How was data protected?** A fresh consistent backup and isolated migrated copy were compared field by field. Eight new migration tests plus the existing suite produced 65 passes, with integrity `ok`, no FK violations, rollback coverage and a passing build. The operational database is still at migrations 001/002; applying 003 requires explicit owner approval. No passwords or operational records were reset.

## Explain the project in one minute
SFMS simulates a filling station's fuel-sale workflow. The manager prepares the equipment, stock and shift. The attendant dispenses simulated fuel and finalizes a sale. The system reduces tank stock and issues an unpaid slip with a QR code. The cashier collects cash or a simulated digital payment. Only successful settlement produces a paid receipt. SQLite keeps the data after the application restarts. Reports distinguish fuel sales from actual confirmed collections.

## Technology and architecture
**Why HTML templates and vanilla JavaScript?** The single HTML document makes every visible design element directly editable while separate JavaScript keeps API calls, routing and dynamic updates understandable. See [index.html](../frontend/index.html), [app.js](../frontend/src/app.js) and [FRONTEND_EDITING_GUIDE.md](FRONTEND_EDITING_GUIDE.md).

**Why Express?** It provides understandable HTTP routes and middleware. Middleware checks sessions, roles and CSRF before services change records. See [routes/api.js](../backend/src/routes/api.js).

**Why Node.js?** It runs JavaScript on the server and supplies built-in SQLite and cryptography. One Node installation runs the whole project without another database service.

**Why SQLite?** It is a relational database stored in a local file, with transactions, foreign keys and constraints. It suits a small single-station practicum. It is not an external hosted service.

**Why was Docker removed?** The final scope prioritizes easy installation by another student. Node and built-in SQLite remove the need for containers or a PostgreSQL server. This was an explicit scope decision, not a claim that containers are generally bad.

**Is this MERN?** No. It uses HTML/vanilla JavaScript, Express and Node, but the database is SQLite rather than MongoDB. It is also not PERN because PostgreSQL is not used.

**Frontend versus backend?** The frontend presents forms and feedback in a browser. The backend is the trusted authority: it validates quantities, calculates exact totals, applies permissions and writes SQLite. Hiding a button alone does not protect an operation.

**What is a REST API?** It exposes resources over HTTP: GET reads, POST creates or performs a workflow transition, PATCH updates configuration. `/api/sales` authorizes an operation; `/api/sales/:id/finalize` finalizes its saved quantity. JSON responses separate data from errors.

## Database concepts
**What is persistence?** Data remains in `backend/data/sfms.db` after the browser or server closes. Restart loads the existing records instead of starting with empty JavaScript arrays.

**What is a primary key?** A unique identifier for a row, such as fuel_sales.id. The public reference is separately random so a customer does not enumerate sequential IDs.

**What is a foreign key?** A column that points to a valid row elsewhere. A nozzle's tank_id references a storage tank. SQLite enforces those relationships.

**What does one-to-many mean?** One tank supplies many nozzles, but each nozzle has one current supplying tank. One sale can have many payment attempts, but a partial unique index allows only one successful payment.

**Why exactly ten entities?** The final simplified ERD defines the academic scope. Fueling progress is part of Fuel Sale, delivery is an Inventory Transaction, and document references belong to Fuel Sale. Session/migration tables are implementation infrastructure.

**What is a transaction?** A set of changes that commits together or rolls back together. Finalization must not save a sale without deducting stock, or deduct stock without saving its ledger entry. See [finalizeSale](../backend/src/services/sales.js).

**What does BEGIN IMMEDIATE do?** It obtains SQLite's write reservation before reading and modifying shared state, so conflicting writers cannot both allocate the same available fuel. Transactions are short and synchronous.

**How does automatic initialization work?** The backend creates the directory/file if absent, applies unapplied numbered SQL migrations and seeds configuration once. It never deletes an existing database. Migrations are tracked in schema_migrations. macOS metadata files are explicitly excluded.

**Why not ordinary floating-point money?** Binary floating point cannot represent many decimal amounts exactly. SFMS stores poisha and millilitres as integers and multiplies with BigInt. Half-up rounding is `(ml × price_poisha + 500) / 1000` using integer division.

**Why separate shifts for sale and payment?** Fuel may be dispensed during one shift and paid during a later shift. The sale belongs to its original shift; the collection belongs to the cashier's current shift.

## Security and reliability
**Authentication versus authorization?** Authentication establishes which staff user signed in. Authorization decides whether that role may perform an operation. ATTENDANT cannot collect payment; CASHIER cannot change prices; MANAGER manages configuration and shifts.

**How are passwords stored?** As salted scrypt hashes, never plaintext. Each password gets a random salt. Verification recomputes the hash and compares it in constant time. See [passwords.js](../backend/src/services/passwords.js).

**What is the session cookie?** A random token kept in an HttpOnly, SameSite cookie. Only its SHA-256 hash is stored in auth_sessions. Sessions expire after eight hours and logout deletes the record. Deactivated staff fail every protected request.

**What is CSRF protection here?** Mutations require JSON and a custom request header; authenticated writes additionally require a session-bound CSRF token. Cross-site fetch metadata is rejected and CORS is not enabled.

**How is SQL injection prevented?** Inputs are bound as prepared-statement parameters, rather than concatenated into SQL. Dynamic table/column choices use fixed code-defined options.

**What prevents duplicate finalization?** The service returns the existing FINALIZED sale on a retry; the stock ledger also has a unique sale-related deduction index. Stock and meter update in the same transaction.

**What prevents double payment?** The service checks unpaid/pending state under a write transaction, and a unique partial index permits only one SUCCESS per sale. Cash retries after success are rejected; matching digital confirmation replays return the original attempt.

**What if power or the browser fails?** Saved progress and active reservations remain in SQLite. The attendant resumes the existing operation or finalizes delivered fuel. A zero-volume reservation may be cancelled. A running database should be shut down before disconnecting the SSD.

**Is the audit history tamper-proof?** No. The application protects finalized economic data and preserves attempts/movements/staff references. It does not implement the older document's independent tamper-evident audit system.

## Demonstrate the workflow
**How does fuel simulation work?** Vanilla JavaScript sends an increasing cumulative meter value in 500 ml steps. The backend checks the preset, previous quantity and ownership, then calculates the amount. Manual steps work without animation. There is no physical dispenser.

**How is shared-tank overselling prevented?** Authorization reserves the whole preset in fuel_sales. The next authorization checks tank stock minus all active reservations. Finalization consumes actual volume and releases the unused part.

**When is stock deducted?** At finalization, even if the bill remains unpaid. Cash or digital settlement never deducts stock again.

**How does cash change work?** Tendered cash must cover the original total. For BDT 1,200 due and BDT 1,500 tendered, collected amount is BDT 1,200 and change is BDT 300. Only the collected amount contributes to shift cash.

**What makes digital payment a sandbox?** No bank or real gateway is called. A signed-in cashier chooses a simulated result. The local backend provider supplies the saved reference and amount, which settlement verifies. PENDING is not payment; FAILED leaves UNPAID; SUCCESS permits PAID.

**Who generates the receipt?** The system assigns its stable reference during successful settlement. PDF generation reads saved values later. Customers retrieve it; they cannot issue their own paid receipt.

**How is a QR code made?** QRCode encodes APP_BASE_URL plus the public transaction route and random slip reference. The code does not contain banking credentials. A localhost QR cannot work on another device without an accessible LAN base URL.

**How is the PDF made?** PDFKit lays out saved station/sale/payment information and embeds the QR PNG. It runs after the database commits. Reprinting is read-only and keeps the original reference.

**How is a shift reconciled?** Expected cash = opening cash + successful CASH payments in that collection shift. Counted cash minus expected cash is the difference. Digital collections are reported separately.

**How is stock reconciled?** Current stock is compared to the lifetime sum of deliveries, sale deductions and adjustments. Nozzle meter is compared to its finalized sale volume. These are simulated ledger checks, not physical sensor measurements.

**What does Git do?** Git records source history locally. GitHub hosts the remote repository. Database files, passwords, dependencies and generated builds are ignored. This implementation preserves the original academic folders and meeting log and does not auto-commit or push.

## Evidence to show the examiner
Run `npm test` and `npm run build`. Explain the test database isolation, reference/amount mismatch checks, conflicting payment test and persistence test. Show the generated PDF, original diagrams, [traceability matrix](REQUIREMENT_TRACEABILITY.md), [code guide](CODE_GUIDE.md) and [actual test report](TEST_REPORT.md). Distinguish executed API/DOM/PDF checks from unexecuted real-browser layout, physical printing and Windows/Linux runtime checks.

Features deliberately absent include live payments, real pumps, customer accounts, credit, discounts, configurable taxes, refunds, advanced accounting and supplier/payroll modules. State those limits clearly during the presentation.

## Final implementation questions
**Why port 5050?** macOS Control Center already occupied 5000. Backend, development proxy and default QR origin use 5050; PORT and APP_BASE_URL remain configurable. Production is http://127.0.0.1:5050.

**How does graceful shutdown work?** SIGINT from Control+C or SIGTERM stops accepting requests, drains connections and bounds stalled sockets to three seconds. SQLite then closes. Development also closes Vite/watchers and its backend child. Saved transactions and dispensing progress remain; a server shutdown is not a business shift close.

**What caused the external SSD initialization error?** A fresh empty file changed inode when first populated, so SQLite reported error 1032 on a later write. The initializer writes the first SQLite page and reopens before migrations. Existing nonempty databases bypass this step. Fresh/empty database and restart tests passed on the project volume.

**What actually passed?** The final sequential npm suite reported 57 tests, zero failures, in 16.41 seconds, including the extended interface parent/subtest counts. Production build passed. Separately, the owner manually verified startup, HTTP 200, database health, SIGTERM, Control+C/SIGINT, connection closure, no orphan and port release. DOM checks do not prove real-browser layout or physical printing.

**How was memory use addressed?** Test files run sequentially; development owns one backend child and cleans up its watchers. No browser automation instances were launched. The process snapshot does not prove the cause of the earlier system memory warning. No macOS settings were changed.
