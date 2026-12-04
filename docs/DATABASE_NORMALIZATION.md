# Database normalization audit and verified migration

## Current owner-maintenance amendment
This document's sections 1–12 record the earlier migration-003 audit. The owner's later instructions supersede its immutability, separate-approval and backup-copy workflow. Migration [004](../backend/database/migrations/004_owner_database_maintenance.sql) preserves the normalized columns/view and all twelve tables, while replacing blanket history locks with synchronized owner CRUD. Sale deductions, stock, meter and receipt lifecycle updates now run in SQLite triggers for both direct SQL and API writes. The runner keeps foreign_keys=ON, deferring/checking references only during the legacy 003 rebuild. No new backup/practice database is created. The one-time operational cleanup is explicitly authorized; see [PROGRESS.md](PROGRESS.md) for its actual application result and [DATABASE_DESIGN.md](DATABASE_DESIGN.md) for current editing instructions. Latest verification: 74 passing tests and a passing build. Earlier immutable-history assertions remain only as tests of the historical 003 schema, not the final 004 behavior.

Date: 2 December 2026. Implementation: migration [003](../backend/database/migrations/003_normalize_financial_attributes.sql). **Verified on isolated databases only; operational application awaits explicit owner approval.** Original reference diagrams and academic documents are unchanged.

## 1. Original structure and attribute counts

The audit inspected migrations 001/002, actual SQLite schema, service writes, report queries, API responses and historical-record rules. Counts below come from `PRAGMA table_xinfo`, exclude views/indexes/triggers, and distinguish virtual columns from physically stored attributes. A virtual column retains its SQL name but is not an independently stored value.

| Table | Original columns (all stored) | Proposed declared columns | Proposed stored columns |
|---|---:|---:|---:|
| fuel_stations | 3 | 3 | 3 |
| fuel_types | 3 | 3 | 3 |
| storage_tanks | 6 | 6 | 6 |
| pumps | 3 | 3 | 3 |
| nozzles | 6 | 6 | 6 |
| staff_users | 6 | 6 | 6 |
| work_shifts | 7 | 7 | 7 |
| fuel_sales | 21 | 20 | 19 |
| payments | 13 | 13 | 11 |
| inventory_transactions | 8 | 8 | 8 |
| **Business subtotal** | **76** | **75** | **72** |
| auth_sessions | 4 | 4 | 4 |
| schema_migrations | 2 | 2 | 2 |
| **All tables** | **82** | **81** | **78** |

Table counts remain **10 business + 2 technical = 12**. One read-only view, `fuel_sale_details`, adds no entity or stored rows. Three VIRTUAL generated columns account for the difference between declared and stored counts.

## 2. Functional dependencies and keys

An arrow means the determinant fixes the dependent values under the stated business semantics. Surrogate IDs alone do not establish 3NF. Nullable UNIQUE columns and partial unique indexes are conditional identifiers, not unconditional candidate keys for every row.

| Table | Candidate keys and dependencies | Audit result |
|---|---|---|
| fuel_stations | id → name,address; id constrained to 1 | 1NF/2NF/3NF under single-station semantics |
| fuel_types | id and unique name each → other attributes, including current price | 1NF/2NF/3NF; current price is configuration, not sale history |
| staff_users | id and case-insensitive unique username each → name,role,password_hash,active | 1NF/2NF/3NF; role does not determine a name or password |
| storage_tanks | id and unique number → station_id,fuel_type_id,capacity_ml,stock_ml | 1NF/2NF; stored ledger aggregate is intentional redundancy; station_id is constant in this single-station model, so strict nontrivial-FD 3NF claims need qualification |
| pumps | id and unique number → station_id | 1NF/2NF; constant station_id retained to express the ERD relationship; not claimed as an unqualified 3NF result under constant FDs |
| nozzles | id and (pump_id,number) → tank_id,meter_ml,state | 1NF/2NF; no attribute depends on pump_id or number alone. Meter and IN_USE are deliberate cross-relation summaries |
| work_shifts | id → station_id,manager_id,times,opening/count cash | 1NF/2NF; counted closing cash is an observation, not expected cash. Constant station_id caveat as above; one-open-shift index is conditional uniqueness |
| fuel_sales | id → all sale facts; finalized slip/settled receipt are conditional identifiers. (quantity_ml,price_poisha) → total. Under permanent tank-fuel policy, tank_id → fuel_type_id | 1NF/2NF; total no longer stored and payment state derived. Original tank/fuel pair deliberately retains historical redundancy, so full 3NF is not claimed |
| payments | id → attempt facts; nonnull provider_reference conditionally identifies an attempt. (status,attempted_poisha) → confirmed; (method,tendered_poisha,attempted_poisha) → change. Full-payment rule also means sale_id → expected attempted amount, although sale_id is not unique across retries | 1NF/2NF; generated amounts remove independent calculations. Attempt amount retained as a financial attempt snapshot; this transitive duplication prevents an unqualified 3NF claim |
| inventory_transactions | id → movement facts; sale_id unique only for SALE rows; for that subtype sale_id → original tank, negative quantity and responsible attendant | 1NF/2NF; conditional sale-ledger duplication retained and checked; no blanket 3NF claim for the combined movement relation |
| auth_sessions | token_hash → staff_id,csrf_token,expires_at | 1NF/2NF/3NF; no username/role/password duplication. CSRF token is not declared a candidate key |
| schema_migrations | name → applied_at | 1NF/2NF/3NF; migration names identify execution records |

Foreign keys remain as in [DATABASE_DESIGN.md](DATABASE_DESIGN.md): station relationships, nozzle pump/tank, sale original supply/shift/attendant, payment sale/cashier/collection shift, inventory tank/staff/optional sale, and session staff. No additional entity is required for this bounded change.

## 3. First Normal Form

All attributes are scalar SQLite values; there are no repeating column groups or lists embedded as relational fields. Multiple failed payment attempts and stock movements already have separate rows. STRICT tables remain. Names, addresses and password hashes are single values for their intended use; 1NF does not require splitting them into arbitrary text pieces.

## 4. Second Normal Form

No partial dependency on a proper subset of a composite candidate key was identified. Nozzles have the relevant composite alternative key (pump_id,number): a pump alone does not determine a nozzle's tank, meter or state; a nozzle number alone is not globally unique. Other unconditional candidate keys are single attributes. This analysis considers alternative keys, not only surrogate primary keys.

## 5. Third Normal Form and anomalies

Originally, total, confirmed amount, cash change and payment state could be assigned separately from their sources. This exposed maintenance anomalies: a quantity update could leave a stale total; a successful payment could disagree with the sale's status; payment amounts could disagree with status or tender. Existing checks/services mitigated some cases but still required duplicate writes.

The implementation removes those independent assignments. It does **not** certify the complete schema as 3NF. Historical snapshots, the original tank/fuel pair, full-payment attempt amounts, cached balances, conditional SALE ledger copies and constant station references remain. Normal forms concern functional dependencies within relations; cross-table derived balances are also an operational redundancy issue even where they do not introduce a conventional intra-table non-key determinant. Both are documented rather than conflated.

Insertion/deletion tradeoffs retained: a sale needs valid staff, shift and supply references; history cannot be deleted to remove a master record. Foreign keys and history triggers intentionally reject such deletions. Configuration is created before operations; deactivation replaces staff deletion. Ledger entries and balances must be changed through application transactions, not independent editor cells.

## 6. Exact removed storage and compatible derivations

| Previous independent stored field | Replacement | SQL/API behavior |
|---|---|---|
| fuel_sales.total_poisha | VIRTUAL INTEGER column `(quantity_ml * price_poisha + 500) / 1000` | Same field name; cannot be inserted/updated directly |
| fuel_sales.payment_status | `fuel_sale_details` view: PAID iff a SUCCESS payment exists, otherwise UNPAID | Removed from base table; unchanged in sale API responses |
| payments.confirmed_poisha | VIRTUAL INTEGER column: SUCCESS → attempted_poisha, otherwise 0 | Same field name; automatically follows status |
| payments.change_poisha | VIRTUAL INTEGER column: CASH → tendered_poisha − attempted_poisha, otherwise NULL | Same field name; digital NULL preserved |

Quantity/reservation is bounded to 1,000,000,000 ml and locked price to 1,000,000 poisha/litre, matching service limits. The product plus 500 is safely inside signed SQLite 64-bit integer range and JavaScript safe integer range. SQLite integer division reproduces BigInt half-up rounding; focused tests compare half-poisha boundaries and maximum supported input. BigInt remains for service validation and amount presets. No floating-point financial calculation was introduced.

## 7. Exact retained reviewed attributes and rationale

- `fuel_sales.tank_id`: the authorized tank; current nozzle reassignment must not rewrite stock history or active reservations.
- `fuel_sales.fuel_type_id`: the recorded fuel identity. It duplicates the original tank's permanent type under current policy, but removing it would replace an explicit historical fact with current configuration. Retained intentionally; no new versioned-supply entity is introduced.
- `fuel_name`, `pump_number`, `nozzle_number`: authorization-time labels. Renaming current equipment/fuel must not relabel old slips. Current IDs do not functionally determine these historical labels across time.
- `price_poisha`: immutable historical unit price; current fuel price is unrelated to the old sale's price.
- `preset_kind`, `preset_value`, `reserved_ml`: requested limit and fixed allocation; allocation remains useful across progress/recovery and released reservations. No recalculation from current fuel prices.
- `receipt_number`, `slip_number`: stable random document identities, not monetary calculations. Receipt mutation is now additionally guarded once assigned.
- `payments.attempted_poisha`: amount presented for this attempt and used for provider verification. Full-payment scope makes it equal the sale total, so this is explicitly retained financial snapshot redundancy. Failure/pending records retain their expected amount.
- `payments.shift_id`: independent collection shift, not inferred from sale shift.
- `storage_tanks.stock_ml`: retained transactionally maintained balance. Indexed ledger aggregation can derive it, but replacing it would require a broader trigger/view design to preserve capacity checks and reservation safety against all write paths. Current services update balance and ledger atomically under BEGIN IMMEDIATE, and reports independently reconcile them.
- `nozzles.meter_ml` and `state`: cumulative dispensing balance and operational availability. IN_USE overlaps active-sale state; DISABLED is independent configuration. Retained to avoid broad lifecycle redesign, with atomic service writes and reconciliation.
- `inventory_transactions.tank_id`, `quantity_ml`, `staff_id`, `reason`: complete movement facts for deliveries, corrections and SALE rows. SALE copies are conditional redundancy; an added insert trigger checks finalized sale, original tank and exact negative quantity. Existing immutable ledger triggers remain.
- Station foreign keys, opening/count cash, timestamps, account status, password hashes, session tokens and migration records remain. Counted cash, confirmed time and attempted time are distinct observations, not safely interchangeable calculations.

## 8. Before/after schema and protections

Migrations [001](../backend/database/migrations/001_create_tables.sql) and [002](../backend/database/migrations/002_integrity_indexes.sql) remain unchanged historical sources. [003](../backend/database/migrations/003_normalize_financial_attributes.sql) rebuilds only fuel_sales and payments, copying every retained ID/attribute. Other tables remain intact. It restores all original named indexes and history triggers and adds stable-receipt, sale-deduction and payment/sale-amount guards. The sale read view provides the former payment_status field. Services write base tables and read the view where sale status is needed. No frontend redesign or endpoint rename is required.

The migration runner briefly disables foreign-key enforcement **only for the offline table rebuild**, outside BEGIN IMMEDIATE as SQLite requires. It validates legacy financial data under the write transaction, executes DDL/copies, checks all foreign keys before commit and records the migration in that same transaction. On error it rolls back DDL/data/version rows, then restores foreign_keys=ON in a finally block. Normal application connections, initial-page creation and the backup connection enable foreign keys. The backup source is read-only.

Preflight refuses mismatched rounded totals, sale/SUCCESS/receipt discrepancies, unsupported calculation bounds, non-derivable cash/digital fields or inconsistent SALE deductions. It does not invent history or silently repair discrepancies. This migration targets the canonical SFMS 001/002 schema; unrelated or customized SQLite files must first be inspected on a copy.

## 9. Migration procedure and owner approval boundary

**Not applied to operational data. Ordinary startup now stops with an approval message for existing legacy databases.** Fresh databases initialize all three migrations; already migrated databases reopen normally. The new code cannot operate an old database until the verified migration is approved and applied. Do not bypass this gate merely to start a demonstration.

A fresh consistent pre-migration backup was created with the existing mechanism at [sfms-before-normalization-2026-12-02.db](../backups/sfms-before-normalization-2026-12-02.db). The older owner backup remains untouched. Backup creation does not invoke application migrations.

After explicit owner approval only, from the workspace root, with Node 24.11+ available:

```sh
# Stop SFMS with Control+C and wait for the shell prompt first.
# Ensure DB_PATH in the shell/.env identifies the intended database.
npm run backup
npm run migrate -- --approve-normalization
npm start
```

The migration command prints the target path, integrity result and foreign-key violations. Expected: integrity `ok`, violations `[]`. If migration fails, preserve the original and error output, investigate on a copy and do not reset/delete records. Repeated approved execution skips the recorded migration. Do not run the SQL file directly in an editor: the runner provides preflight, transaction, FK validation and approval behavior.

For a separate test copy, set `DB_PATH` to its absolute path for the migration command. Never migrate the only backup: preserve it and use a separate copy. A normalized backup requires this code and SQLite with generated-column/STRICT support; a legacy backup requires approval again. The default operational file and private backups remain ignored by Git.

## 10. Executed verification

- Final `npm test`: **65 passed, 0 failed, 0 skipped**, sequential files, 16.67 seconds. Includes the previous 57 and eight new normalization tests.
- Production build: passed, 2,211 modules, 1.72 seconds; frontend output unchanged.
- Migrated isolated backup copy: every field of all ten business tables and auth_sessions compared equal using the compatibility view for sales; no password/session hash or public document reference changed.
- Real backup contained one sale, no payments, two inventory entries, two shifts, three users and one session. Because it has no payments, isolated legacy fixtures additionally cover cash SUCCESS, digital FAILED/SUCCESS/PENDING, stable receipts and later collection shifts.
- Backup-copy totals retained: sales **49,992 poisha**, collections **0 poisha**, stock **995,834 ml**.
- Migrated copy: `integrity_check = ok`, `foreign_key_check = []`, foreign_keys=1. Restart preserves all records and migration history. A normalized VACUUM backup reopens correctly.
- Injected post-DDL SQL failure and FK violation both roll back schema, records and migration version; enforcement is restored. Invalid legacy financial state is refused unchanged.
- Operational read-only checks: integrity `ok`, no FK violations, migrations still 001/002. Operational database and all five reference-file hashes unchanged during the audit.
- Original schema and final counts are recorded in ignored `.temp/normalization-evidence.json`; logs are `.temp/normalization-final-tests.log` and `.temp/normalization-build.log`. Synthetic fixtures are not operational data.
- Documented migration CLI was rerun successfully on the already migrated isolated copy (no reapplication); the updated read-only-source backup CLI created a normalized backup that passed integrity/FK checks. Final protected-file hashes were checked again and remained unchanged.

### Modified-file inventory
Implementation: [migration 003](../backend/database/migrations/003_normalize_financial_attributes.sql), [migration runner](../backend/src/migrations.js), [database initialization](../backend/src/database.js), [sales](../backend/src/services/sales.js), [payments](../backend/src/services/payments.js), [station](../backend/src/services/station.js), [reports](../backend/src/services/reports.js), [backup CLI](../scripts/backup.js), [migration CLI](../scripts/migrate.js), [npm scripts](../package.json).

Tests: [normalization](../backend/tests/normalization.test.js), [workflow](../backend/tests/workflow.test.js), [lifecycle](../backend/tests/lifecycle.test.js), and [vanilla frontend architecture](../frontend/tests/vanilla.test.js). Existing backend assertions read derived status from the view and expect four migrations; business expectations are preserved.

Documentation: this audit, [design decisions](DESIGN_DECISIONS.md), [database design](DATABASE_DESIGN.md), [requirements](PROJECT_REQUIREMENTS.md), [traceability](REQUIREMENT_TRACEABILITY.md), [API guide](API_DOCUMENTATION.md), [code guide](CODE_GUIDE.md), [user manual](USER_MANUAL.md), [test report](TEST_REPORT.md), [viva guide](VIVA_GUIDE.md), [progress](PROGRESS.md), [development plan](DEVELOPMENT_PLAN.md), [README](../README.md) and [project instructions](../AGENTS.md). No production frontend source, lockfile, original migration, reference diagram or operational database was changed by normalization.

## 11. Limitations and required academic updates

No claim of full 3NF is made. Retained redundancy is listed above. Stock/meter reconciliation remains dependent on using supported transactions; direct editor writes can bypass application permissions and some business rules. The current station name/address used in document rendering remain current configuration, as before; missing historical station-address snapshots were not fabricated. This audit does not add price-version, receipt, supply-assignment or provider entities.

For a future revised ERD (do not overwrite originals): mark Sale Total Amount Due and Payment Paid Amount as derived; show Sale Payment Status as derived from successful Payment; annotate cash change as derived; label sale fuel/equipment/price fields as authorization snapshots and stock/meter as maintained balances. Add/clarify Payment → collection Work Shift separately from Sale → original Work Shift. Entities, actors and use cases remain unchanged. Revised requirements should state approval-gated migration and compatible derived API fields.

Real-browser/mobile layout, physical printing/phone QR/LAN, Windows/Linux execution and load certification remain outside this automated evidence. Earlier manual startup/shutdown evidence predates normalization; no manual operational test was run with migration 003.

## 12. Academic explanation

1NF removes repeating groups and requires scalar fields. 2NF removes dependence on only part of a composite candidate key. 3NF requires each nontrivial dependency X → A to have a superkey determinant or a prime dependent attribute. A surrogate ID does not erase dependencies between non-key attributes. Generated columns and views eliminate independent write anomalies but do not prove a displayed relation has no functional dependency. Historical facts must be analyzed at their event time, and intentionally retained duplication must be explained rather than presented as fully normalized.
