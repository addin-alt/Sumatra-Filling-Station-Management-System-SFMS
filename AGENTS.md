# Sumatra Filling Station Management System (SFMS)

## Permanent project instructions

- This is a beginner-readable university CSE practicum application. Build locally in this repository; preserve all dated academic folders, reference files, supervisor meeting history and Git history.
- Stack: React, Vite, JavaScript/JSX, React Router, simple CSS, Lucide React, Recharts; Express, Node.js (24.11+), built-in `node:sqlite`, `node:crypto`, PDFKit and QRCode. No TypeScript, Docker, PostgreSQL, external database, ORM, paid service or real payment gateway.
- Ten business entities: fuel_stations, fuel_types, storage_tanks, pumps, nozzles, work_shifts, staff_users, fuel_sales, payments, inventory_transactions. Migration and authentication tables are technical infrastructure.
- Five conceptual actors: Fuel Attendant, Customer, Cashier, Station Manager, simulated Payment Provider. Exactly three staff roles: MANAGER, ATTENDANT, CASHIER. No customer registration.
- Read the five original files in `docs/reference/`. Priority: owner requirements, simplified ERD, simplified use case diagram, compatible older PDF. Never overwrite these references.
- Use absolute paths derived from application modules for the default `backend/data/sfms.db`. Initialize/migrate/seed safely without resetting existing records or passwords. Foreign keys, prepared statements, CHECK/unique constraints, DELETE journaling, busy timeout and short BEGIN IMMEDIATE transactions are required.
- Money is integer poisha; fuel is integer millilitres. Use exact integer arithmetic for final totals. Store UTC timestamps; display Asia/Dhaka. Document rounding.
- Fuel prices lock at authorization. Reserve stock on the sale itself to prevent shared-tank overselling. Only one active sale per nozzle and one open shift. Persist each dispensing update. Never cancel dispensed fuel.
- Finalization atomically creates one stock deduction, updates stock/meter, assigns a stable unpredictable slip reference and releases the nozzle. Repeated finalization is idempotent.
- Payment never deducts stock. Pending attempts block other collections. Verify sandbox reference/amount/status in the backend. At most one SUCCESS per sale. Failed attempts remain recorded. Receipt references are stable and available only after settlement.
- Keep original sale shift and payment collection shift separate. Closing cash equals opening cash plus successful CASH collections; exclude digital. Do not close shifts with active fueling/pending payments.
- Staff permissions must be enforced by the backend. Hash passwords with salted scrypt. Use expiring/revocable cookie sessions, CSRF checks, rate limiting and active-account checks. Public responses must use allowlisted fields, excluding staff and internal IDs.
- Use prominent comments before every major logical section:
  `// =====================================================`
  `// SECTION: DESCRIPTIVE UPPERCASE HEADING`
  `// =====================================================`
  Use SQL/CSS-compatible comments in those languages. No comments in JSON.
- Keep frontend pages/components, backend routes/services, SQL migrations, scripts and docs understandable. Keep business rules out of HTTP handlers where practical.
- Maintain `docs/PROJECT_REQUIREMENTS.md`, `docs/REQUIREMENT_TRACEABILITY.md`, `docs/CODE_GUIDE.md`, `docs/PROGRESS.md` and actual `docs/TEST_REPORT.md`. Link use cases to requirements, entities, pages, APIs and executed tests.
- Execute meaningful tests against separate temporary databases. Check restart persistence, authorization, rounding, reservations, duplicate finalization/settlement, receipts, shift reconciliation and production startup/build. Never test destructively on operational data.
- Do not add accounting, payroll, credit, installments, mixed/partial payments, refunds, financial voids, tax configuration, supplier modules or physical pumps. Zero discount.
- Never auto-commit/push/publish, reset Git, modify unrelated directories, install global software or change system settings. Do not delete operational records without owner authorization. The owner explicitly authorized the one-time demonstration cleanup for migration 004; never repeat it automatically. Keep lockfiles; ignore secrets, databases, dependencies, builds, logs and temporary files.
- Use `npm install`, `npm run dev`, `npm run build`, `npm start`, `npm test` as portable entry points. Production serves the built frontend from Express.
- At every continuation, read `docs/PROGRESS.md` and `docs/TEST_REPORT.md` first. Continue the existing implementation, never regenerate or redesign it. The owner explicitly prioritizes essential working functionality over additional documentation/cosmetics because of usage limits.
- Preserve existing source, configuration, staff/passwords and migration history. The trusted owner may permanently insert/update/delete historical records using SQLite3 Editor after migration 004; maintain relational consistency with the scoped synchronization triggers. Normal staff API security and business workflows remain enforced. No GitHub push is authorized.
- Current verification runtime is an ignored project-local Node 24.11.1 under `.temp/node-v24.11.1-darwin-arm64/bin`; use it temporarily on PATH only if the user's normal Node is unavailable. Do not add machine-specific paths to application source or install global software without permission.
- Single operational database: backend/data/sfms.db. Do not create persistent backups or practice databases. Use only necessary temporary isolated test databases and remove them afterward; never back up automatically during startup or maintenance.
- Latest maintenance verification has 74 passing tests and a passing production build. The owner approved applying the verified migrations and clearing payments, inventory_transactions, fuel_sales, work_shifts and auth_sessions, resetting stock/meters and IN_USE nozzles while preserving disabled nozzles. Consult docs/PROGRESS.md for actual operational application status before acting. Do not repeat the one-time cleanup. DOM/SQL tests do not count as real-browser or SQLite3 Editor GUI verification.
