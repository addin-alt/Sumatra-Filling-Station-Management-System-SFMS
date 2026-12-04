# SFMS — updated requirement analysis

Implementation revision: 1 December 2026. This replaces the technology and scope decisions in the older analysis for this release; it does not replace or modify the original academic evidence.

## 1. Project overview
Sumatra Filling Station Management System is a single-station university practicum application. It simulates dispensing, records fuel sales, reduces inventory, issues unpaid slips, collects full payment, generates paid receipt references and reports station activity. HTML templates and vanilla JavaScript run in the browser; Express and Node.js enforce business rules; SQLite stores persistent relational records.

## 2. System objectives
- Demonstrate the complete attendant → customer → cashier workflow without physical pumps or financial services.
- Make stock movements, payment attempts and responsible staff traceable.
- Prevent overselling, duplicate deductions and duplicate settlement.
- Provide understandable code, simple installation and evidence for a viva.

## 3–4. Final actors and responsibilities
| Conceptual actor | Account | Responsibility |
|---|---|---|
| Station Manager | MANAGER | Station/equipment/prices, deliveries/corrections, staff, shifts, reports and cash reconciliation |
| Fuel Attendant | ATTENDANT | Authorize, simulate, stop and finalize fueling; retrieve slips; view own sales |
| Cashier | CASHIER | Find slips, collect cash, initiate/resolve sandbox attempts, retrieve receipts and review own attempts |
| Customer | None | Present a slip; view status, existing slip and paid receipt; download/print |
| Payment Provider | Local simulation | Return PENDING, SUCCESS or FAILED for a digital attempt |

Accountant and System Administrator responsibilities from the older PDF are consolidated into Station Manager. Customers cannot create paid receipts or settle bills through public endpoints.

## 5. User requirements
UR-01: The manager can prepare station infrastructure and opening stock without editing database files.
UR-02: The attendant can complete a fueling sale in one page, including optional animation and manual simulation steps.
UR-03: The customer can use the complete unpredictable slip reference or QR link without registering.
UR-04: The cashier sees the original locked quantity, unit price and amount; collects the whole bill once.
UR-05: Failed digital attempts remain visible and can be retried; pending attempts must be resolved first.
UR-06: The manager can distinguish fuel sales from cash/digital collections and unpaid bills.
UR-07: The owner can install, start, test, back up and explain the system using documented commands.

## 6. Functional requirements
| ID | Implemented behavior |
|---|---|
| FR-01 | Create/update station, fuel types/prices, empty tanks, pumps and nozzle/tank connections. Disable unused nozzles. |
| FR-02 | Create attendant/cashier accounts; update identity/role, activate/deactivate and reset passwords; self-service profile/password changes. |
| FR-03 | Authenticate staff with expiring, revocable sessions; enforce role and active-account checks on protected API operations. |
| FR-04 | Open exactly one shift with opening cash. Close with counted cash only when active fueling and pending collection are resolved. Preserve history. |
| FR-05 | Authorize a sale in an open shift, locking price, fuel and supply references and reserving its whole preset on the sale. |
| FR-06 | Simulate dispensing in 500 ml steps, capped at the preset. Persist cumulative progress and backend-calculated totals. Pause on browser close. |
| FR-07 | Finalize once: update sale, stock, inventory ledger, nozzle meter, slip reference and nozzle availability atomically. |
| FR-08 | Generate a stable unpaid slip and QR link; retrieve the same document on later requests. |
| FR-09 | Public/private lookup by unpredictable slip number; public fields exclude staff and internal IDs. |
| FR-10 | Collect full cash payment; validate tender, calculate change and issue a stable paid receipt reference atomically. |
| FR-11 | Create a PENDING sandbox attempt; verify server-produced reference/amount/result before SUCCESS. Preserve FAILED attempts and support retries. |
| FR-12 | Make the paid PDF and printable receipt view available after settlement; reprints do not write financial or stock records. |
| FR-13 | Record delivery/correction and stock change in a transaction; retain staff and reason; enforce capacity and reservation limits. |
| FR-14 | Display daily sales, litres, cash, digital, unpaid sales, stock, recent records and shift state from SQLite. |
| FR-15 | Report by date, fuel/nozzle, payment method; reconcile shift cash, tank ledger and nozzle meter; export sales, collections, inventory and shifts as CSV. |
| FR-16 | Automatically initialize fresh databases; preserve records across restarts; require explicit owner approval for normalization of existing legacy databases; back up through SQLite VACUUM INTO. |

## 7. Non-functional requirements
- NFR-01 Security: salted scrypt, constant-time verification, HttpOnly/SameSite cookies, 8-hour session expiry, per-request account checks, CSRF header/token checks and login/public lookup rate limits.
- NFR-02 Integrity: strict SQLite tables, prepared statements, foreign keys, checks, partial unique indexes, dependent-record synchronization and short BEGIN IMMEDIATE write transactions. Normal staff cannot edit historical economics through the API; the trusted local owner can maintain them through SQLite3 Editor.
- NFR-03 Reliability: recovered in-progress sales retain quantities/reservations; replays of finalization and identical provider outcomes are idempotent; PDF generation occurs outside transactions.
- NFR-04 Usability: role-specific navigation, clear statuses, form errors, success/empty/loading states, responsive CSS and printable transactions.
- NFR-05 Portability: Node.js 24.11+ and npm; no database server, container, native database extension or external service. Windows/macOS/Linux entry points are provided; actual OS testing is recorded separately.
- NFR-06 Maintainability: JavaScript modules, versioned SQL, searchable SECTION comments, endpoint documentation and automated tests.
- NFR-07 Privacy: bearer-like random slip references; no customer registration or financial credentials; public allowlists and no-store API responses.
- NFR-08 Performance: appropriate indexes and bounded synchronous write sections for a small single-station demonstration. The old PDF's 95th-percentile two-second target has not been load-certified.

Operational acceptance for UR-07/NFR-03/05: default production address http://127.0.0.1:5050 with configurable PORT and QR APP_BASE_URL; graceful SIGINT/SIGTERM shutdown closes HTTP and SQLite and releases the port. Automated tests run sequentially with isolated databases, including project-volume fresh/empty initialization. Final evidence is 57 reported automated passes plus separately recorded owner manual startup/shutdown confirmation in [TEST_REPORT.md](TEST_REPORT.md). No entity, actor or business-scope change is required.

## 8. Database requirements

Owner-maintenance revision: the owner authorized migration 004 and one-time clearing of demonstration transaction/session rows while preserving configuration/accounts/passwords. Keep one operational database; do not create persistent backup or practice files. Permanent direct SQL CRUD must synchronize ledger stock, meters, payments and receipts; generated fields remain derived. Application security and workflows are unchanged. Latest test evidence is 74 passes and a passing build; consult PROGRESS for operational application status. This instruction supersedes earlier backup/immutable-history requirements for trusted owner maintenance.

Normalization revision, 2 December 2026: migration 003 derives sale total, confirmed payment and cash change through VIRTUAL columns and payment status through a read-only sale view. SQL integer arithmetic within explicit bounds matches BigInt half-up rounding. API response names and historical supply/price/receipt facts remain compatible. Stock/meter balances, original supply snapshots and attempted amount remain intentional documented redundancy; full 3NF is not claimed. See [DATABASE_NORMALIZATION.md](DATABASE_NORMALIZATION.md). Latest evidence: 65 automated passes and a passing build; operational migration remains unapplied pending owner approval. Earlier manual verification predates this schema revision.
Exactly ten business tables from the simplified ERD, plus `schema_migrations` and `auth_sessions` as technical tables. No independent Fueling Session, Receipt, Delivery, Provider or Report entity. The default file is `backend/data/sfms.db`, automatically created and retained. Use DELETE journal mode, FULL synchronization, foreign keys and a 5-second busy timeout. Paths resolve from application modules, not the caller's directory.

All money is integer poisha; quantities are integer millilitres. Gross/payable = `(quantity_ml × price_poisha + 500) / 1000`, using integer division and BigInt: half-up to one poisha. Amount presets floor `(preset_poisha × 1000) / price_poisha` to millilitres. Zero discount; no tax configured. Stored timestamps are UTC ISO strings; displayed dates and daily report boundaries use Asia/Dhaka (UTC+06:00).

See [database design](DATABASE_DESIGN.md) for implementation attributes and constraints.

## 9. Critical business rules
1. Only an active ATTENDANT authorizes/dispenses/finalizes their own sales; only CASHIER collects; only MANAGER changes configuration, stock or shifts.
2. A nozzle has one active sale. The sum of active presets on a tank cannot exceed its stock. Stock corrections cannot consume reserved fuel.
3. Fuel price and fuel/pump/nozzle labels are copied at authorization. Later configuration changes do not change sale amounts or historical supply references.
4. Cancel only a zero-volume operation. Dispensed fuel must be finalized; there is no ordinary financial void or refund.
5. Finalization posts exactly one negative SALE inventory movement and updates the cumulative nozzle meter once.
6. A sale remains UNPAID until a verified full settlement. Payment never changes fuel stock.
7. A pending attempt blocks all other methods for the sale. Multiple failed attempts are allowed; one SUCCESS maximum.
8. Sale shift and collection shift may differ. Closing cash = opening cash + successful CASH collections; digital does not enter the cash drawer.
9. A shift cannot close with active fueling or pending payment. Finalized unpaid bills can carry forward.
10. Public references have 96 random bits and are nonsequential. Anyone holding a complete reference can view that transaction; keep it private.
11. Manager corrections require a reason. Historical inventory entries, resolved payments and finalized sale economics cannot be edited/deleted by application operations.
12. Seeding never overwrites existing users or records. New tanks begin empty; deliveries establish stock.

## 10–11. Scope and excluded functionality
Included: local web workflow, customer lookup, PDF slips/receipts, CSV reports, basic cash/stock reconciliation, manager stock corrections, staff management and safe backup.

Excluded: customer accounts/credit, partial or mixed payments, expenses, payroll/attendance, supplier module, physical equipment, live gateway, multiple stations, loyalty, installments, advanced accounting, discounts, configurable taxes, financial refunds/voids and independent tamper-evident auditing. Camera scanning is optional and not implemented: a phone camera can open the QR link; a cashier can paste the decoded link or enter the slip number.

## 12. Technology stack
HTML5 templates + Vite + vanilla JavaScript + integrated CSS3 + Fetch. Express + Node.js + node:sqlite + node:crypto + PDFKit + QRCode. SQLite is the only primary database. This is not a complete MERN or PERN stack. No Docker/PostgreSQL requirement applies to this implementation.

## 13. Operational workflow
Manager records opening fuel delivery and opens shift → attendant selects available nozzle/preset → authorizes with locked price and reserved stock → simulates and stops → finalizes atomically → system issues UNPAID slip and QR → cashier retrieves → cash or pending sandbox attempt → verified success → system assigns PAID receipt → customer views/downloads/prints → manager reconciles and closes shift.

## 14. Acceptance criteria
The isolated automated scenarios in [TEST_REPORT.md](TEST_REPORT.md) cover initialization, login/permissions, station configuration, open shifts, stock reservations, price locking, finalization, slips, cash and sandbox payments, replay prevention, public privacy, stock corrections, reconciliation, restart persistence, backup and production startup. Build and PDF checks must be recorded as executed. Browser visual/mobile review and physical printer checks must never be represented as passed without evidence.

## Reference inspection and conflicts
All five files in [reference/](reference/) were inspected: both PNGs visually, both draw.io XML graphs for labels/edges, and all six PDF pages by text extraction. The PNGs and XML agree on the ten entities and five conceptual actors. Original references remain unchanged.

| Older PDF reference | Final decision |
|---|---|
| p1 actors, UR-07/08; p3 FR-15 | Three staff roles; manager absorbs essential accountant/administrator duties. |
| p2 FR-02 | Current price on fuel_types plus a historical locked sale price; no price-rule/version entity. |
| p2 FR-03–06; p5 ERD mapping | Fueling lifecycle, slip and receipt references reside on fuel_sales; zero discount. |
| p2 FR-10/11, simplified digital «include» | Initiation is PENDING; confirmation is conditional on verified SUCCESS. |
| p2 FR-12, customer receipt use case | System issues receipt; customer retrieves/prints only. |
| p3 FR-16/18 | Basic shift cash and ledger/meter reconciliation; no assignments, physical readings or variance-case entities. |
| p3 FR-17 | Delivery is an inventory transaction with reason/reference; no supplier/delivery item module. |
| p3 FR-20/21, p4 NFR-04, p5 BR-07 | Preserve attempt/stock/staff history; defer independent tamper-evident audits, refunds and financial voids. |
| p3 FR-22, p4 technology/NFR-02/07/09 | SQLite migration/backup and npm startup replace PostgreSQL and Docker. Essential reports export CSV; transaction documents export PDF. |
| p5 sale → inventory 1:1 mapping | Exactly one SALE deduction per finalized sale; deliveries/adjustments have no sale reference. |

The simplified ERD omits the implementation-only payment → collection shift relationship. It is added as a foreign key to support collection of earlier unpaid sales. Rectangles are entities; diamonds relationships; ovals attributes; underlined attributes primary keys. 1:N means one-to-many, N:1 many-to-one, 1:1 one-to-one. Optional participation is explained by the business rules (for example, no payment before collection), without making the original academic diagram more complex.
