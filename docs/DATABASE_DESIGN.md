# Database design

**Owner-maintenance release, 2 December 2026:** migration [004](../backend/database/migrations/004_owner_database_maintenance.sql) enables direct SQLite3 Editor CRUD with automatic consistency updates. The owner authorized its application and a one-time transaction cleanup; actual application status is recorded in [PROGRESS.md](PROGRESS.md). The normalized structure remains 12 tables, 81 declared columns including three VIRTUAL columns, and 78 stored attributes. No additional entity or operational database is introduced.

## Connection and initialization
[database.js](../backend/src/database.js) creates the parent directory, opens the configured SQLite file, enables foreign keys, DELETE journaling, FULL synchronization and a 5-second busy timeout. Numbered migrations run once inside BEGIN IMMEDIATE transactions; macOS `._` metadata files are excluded. Seeding happens transactionally only when the single station does not exist. Existing operational data and passwords remain intact.

Schema sources: [001_create_tables.sql](../backend/database/migrations/001_create_tables.sql), [002_integrity_indexes.sql](../backend/database/migrations/002_integrity_indexes.sql).

For a missing or zero-byte file, initialization first writes SQLite's initial page through `PRAGMA user_version = 0`, closes that connection and reopens it before migrations. This avoids SQLite error 1032 on the external SSD, where the inode changes when an empty file first grows. Nonempty databases bypass this step; existing schemas, records and passwords are preserved. Initialization errors close the connection. Fresh-file, empty-file and restart behavior were exercised on the project volume in [lifecycle.test.js](../backend/tests/lifecycle.test.js).

[server.js](../backend/src/server.js) handles SIGINT, SIGTERM and SIGHUP, stops accepting HTTP connections, drains requests and bounds stalled sockets to three seconds before closing SQLite. This does not finalize a sale or close a business shift. Persisted fueling reservations and progress remain recoverable. The owner manually confirmed HTTP/SQLite closure and port release; see [TEST_REPORT.md](TEST_REPORT.md).

## Ten business entities
| Table | Primary key / main fields | Relationships |
|---|---|---|
| fuel_stations | id=1, name, address | Parent of tanks, pumps, shifts |
| fuel_types | id, unique name, price_poisha | One fuel → many tanks; historical reference on sales |
| storage_tanks | id, number, capacity_ml, stock_ml | station_id, fuel_type_id; supplies nozzles and owns movements |
| pumps | id, number | station_id; contains nozzles |
| nozzles | id, number, meter_ml, state | pump_id, tank_id; used by sales; number unique within pump |
| work_shifts | id, opened_at, closed_at, opening_cash_poisha, closing_cash_poisha | station_id, manager_id; sale shifts and collection shifts |
| staff_users | id, name, username, role, password_hash, active | Managers/shifts, attendants/sales, cashiers/payments, staff/movements |
| fuel_sales | id, slip_number, quantity_ml, price_poisha, virtual total_poisha; payment_status belongs to the read view | nozzle_id, tank_id, fuel_type_id, shift_id, attendant_id |
| payments | id, method, status, stored attempted/tendered_poisha, virtual confirmed/change_poisha, provider_reference | sale_id, cashier_id, shift_id |
| inventory_transactions | id, type, quantity_ml, reason, created_at | tank_id, staff_id, optional sale_id |

The physical schema preserves the simplified Chen model. Additional columns support implementation, rather than additional conceptual entities.

## Meaningful implementation additions
- Staff password_hash and active: secure sign-in and account deactivation without deleting history.
- Nozzle state: AVAILABLE / IN_USE / DISABLED; meter is integer millilitres.
- Sale fueling_status: AUTHORIZED / DISPENSING / FINALIZED / CANCELLED, separate from UNPAID / PAID.
- Sale authorized_at/finalized_at: recoverable lifecycle and reliable reporting periods.
- Sale preset_kind, preset_value, reserved_ml: a fixed allocation for the entire operation; reservations are summed only for active statuses.
- Sale original tank_id/fuel_type_id and copied fuel_name/pump_number/nozzle_number: preserve the original supply path and printed labels after configuration changes.
- Sale slip_number and receipt_number: random, stable document identities; slip_number also serves as public sale reference. No extra sequential public ID.
- Payment shift_id: collection may occur after the sale's work shift.
- Payment attempted/confirmed/tendered/change values and attempt/confirmation timestamps: separate unsuccessful attempts, real simulated collection and change.
- Unique provider_reference: ties a local sandbox result to its exact attempt.
- Inventory staff_id and reason: responsibility and source context for stock movement.
- Technical schema_migrations: migration filename and applied_at; not a business entity.
- Technical auth_sessions: SHA-256 hash of random session token, staff_id, csrf_token, expires_at. Raw session tokens exist only in the browser cookie and transient login response handling.

## Constraints and history
All business and session tables use SQLite STRICT typing. Money/volume checks reject negative or impossible values. Tank stock is between zero and capacity. Unique partial indexes enforce one open shift, one active operation per nozzle, one pending payment, one successful payment and one SALE deduction per sale. Foreign keys protect historical references.

Migration 004 removes the six unconditional history locks from migration 002 and the stable-receipt/matching-deduction locks from 003. New narrowly scoped triggers synchronize dependent rows and reject inconsistent states rather than forbid historical edits. Normal application ownership, role checks, CSRF, account/session security and business state transitions remain unchanged. Trusted local SQL access is not an authenticated application role and does not provide an immutable audit trail.

## Transactions and retries
1. Authorization checks open shift, nozzle and shared tank stock, inserts the sale with a reservation and marks the nozzle IN_USE.
2. Each simulation step writes an increasing cumulative quantity, capped at reservation; repeating the same quantity is safe.
3. Finalization validates stored quantity and reservations, assigns slip, posts one stock movement, decrements stock and increments meter. Duplicate calls return the finalized row, including after its shift has closed.
4. Cash inserts SUCCESS and assigns a receipt reference in one transaction; the sale view derives PAID from the successful payment.
5. Digital initiation inserts PENDING. Local sandbox resolution verifies reference, amount and state before changing to SUCCESS/FAILED. Identical replay returns the prior attempt; conflicting replay fails.
6. Deliveries/adjustments write both stock and movement or neither. A negative correction cannot consume a reservation.

No await, file generation or network operation occurs inside a write transaction. Synchronous writes are suitable for this small local project, not high-volume multi-station processing.

## Units and time
`12000` poisha = BDT 120.00. `10000` ml = 10.000 L. Price multiplication uses BigInt and half-up rounding; preset amount floors to millilitres. Browser decimal strings are parsed exactly; the backend accepts validated integer units and ignores client-supplied totals. UTC ISO timestamps sort consistently; UI and reports use Asia/Dhaka.

## Single operational database policy
Use only `backend/data/sfms.db` for operation. No backups or practice databases are created during startup, migration or cleanup. Temporary databases required by automated tests are removed by their fixtures. Existing earlier backup artifacts are not used as operational databases; this change does not delete unrelated existing files. The old optional backup command is retained for compatibility but is not part of the maintenance procedure and must not be invoked without a new owner request.

Keep the database on its attached local SSD and shut down before unplugging. Do not replace the file, clear migrations, reseed accounts or point DB_PATH at another persistent database. An unknown external SQLite file may be inspected read-only but is not automatically compatible with SFMS.

## Normalized read model and safe maintenance
`fuel_sale_details` is a read-only view of sales with payment_status derived from existence of a SUCCESS payment. Sale total, confirmed amount and cash change are VIRTUAL generated columns, not independent stored inputs. SQLite bounded INTEGER arithmetic matches the service BigInt half-up calculation; no floating-point total is used. Historical snapshots, attempted amount, stock/meter balances and operational state remain intentionally stored; full 3NF is not claimed.

The runner in [migrations.js](../backend/src/migrations.js) keeps foreign_keys=ON throughout. When applying legacy migration 003 it temporarily defers FK checks during the table rebuild, validates all references before commit and releases the deferred rebuild counters. Migration 004 changes triggers only; it does not rebuild tables or disable foreign keys. Old migration files remain unchanged. Payment amount/finalized-sale checks from 003 remain because generated financial values must match their sale.

The owner-authorized one-time cleanup uses [maintenance.js](../backend/src/maintenance.js). Within one BEGIN IMMEDIATE transaction it temporarily suspends only the new owner synchronization triggers, deletes payments → inventory transactions → sales → shifts → sessions, resets stock/meters and IN_USE nozzles, and restores the exact trigger definitions. This avoids meaningless intermediate balances during wholesale clearing. Foreign keys, unique and CHECK constraints stay enabled; failures restore rows and triggers together. Startup never calls cleanup.

## VS Code SQLite3 Editor
Open the selected database with the owner's installed SQLite3 Editor in this workspace. Confirm the filename/schema before executing queries; an external SQLite database is not necessarily compatible with SFMS. Inspect unfamiliar files on a copy without application initialization. No external database manager is needed.

Execute these checks on each editor connection, because foreign keys are a connection setting:

```sql
PRAGMA foreign_keys = ON;
PRAGMA foreign_keys;
PRAGMA integrity_check;
PRAGMA foreign_key_check;
SELECT name, applied_at FROM schema_migrations ORDER BY name;
SELECT name, type FROM sqlite_schema WHERE name NOT LIKE 'sqlite_%';
-- After migration 003:
SELECT id, slip_number, total_poisha, payment_status FROM fuel_sale_details;
PRAGMA table_xinfo(payments);
```

Expected: foreign_keys=1, integrity `ok`, no FK violation rows. `table_xinfo` includes virtual columns. Configure `PRAGMA busy_timeout=5000` for editor writes. Both recursive_triggers=OFF and ON are tested. Open base tables for edits and refresh the grid afterward to see trigger-generated changes. Use SQL statements for multi-column changes so constraints see one complete edit. Use BEGIN IMMEDIATE/COMMIT, or ROLLBACK to cancel a batch. Do not disable foreign keys or the consistency triggers.

### Permanent owner edit behavior
| Owner action | Automatic result / remaining condition |
|---|---|
| Insert/update/delete DELIVERY or ADJUSTMENT | Stock recomputed from the ledger for affected tanks; bounds and active reservations must remain valid |
| Insert/finalize a sale | Exactly one SALE deduction generated; stock, nozzle meter and availability synchronized |
| Edit sale quantity/price/tank/nozzle | Its movement, affected tanks/meters and all payment attempt amounts synchronized; insufficient cash tender rejects the entire edit |
| Edit a SALE movement's quantity/tank/staff/time | Related sale corrected; totals/payments/meters/stock follow. Quantity must fit the sale's reserved limit |
| Delete a sale | Its payments and SALE movement deleted in the same statement; stock restored and meter reduced; capacity/reservations still enforced |
| Delete a SALE movement | Deletes its finalized parent sale and that sale's payments; use with the same care as deleting the sale |
| Insert/update/delete payment | PAID/UNPAID derives from SUCCESS; a receipt is created on settlement, retained while settled and cleared when no SUCCESS remains |
| Edit receipt reference on paid sale | Allowed subject to uniqueness; an unpaid sale cannot retain a receipt, and clearing a paid receipt regenerates one |
| Delete referenced shift/staff/equipment | FK rejection; remove/reassign dependent records first. Referenced primary-key edits are likewise restricted |
| Update counted shift cash | Counted observation changes; expected cash and differences recalculate from current CASH collections. Digital remains excluded |

Derived SQL columns total_poisha, confirmed_poisha and change_poisha cannot be written. payment_status belongs to the read-only view. Stock and meter are stored but ledger/sale-maintained; edit their source records instead of overriding the balances. A SALE movement cannot be changed into another movement type or reassigned to another sale: delete its sale relationship and create the intended records. Pending and successful collection cannot coexist for a sale; at most one of each state is permitted. Active fueling requires an enabled nozzle/open shift and adequate reservations; pending payment requires an open collection shift. Closing a shift with either is rejected.

Deleting a consumed delivery may make stock negative; deleting a sale after a tank refill may exceed capacity. These operations fail atomically. Correct the relevant source records/capacity first rather than disabling checks. Reports, dashboards, public lookup and reconciliation read current rows, so deleted transactions disappear and historical reports can change. Counted closing cash is not silently rewritten.

### SQL examples in SQLite3 Editor
Replace example IDs with existing rows. Use UTC timestamps, integer millilitres and integer poisha. Do not supply generated columns.

```sql
PRAGMA foreign_keys=ON;
PRAGMA busy_timeout=5000;
SELECT * FROM fuel_sale_details ORDER BY id DESC;
SELECT * FROM payments ORDER BY id DESC;
-- Insert a delivery for an existing tank and staff account.
INSERT INTO inventory_transactions(tank_id,staff_id,type,quantity_ml,reason,created_at)
VALUES(1,1,'DELIVERY',100000,'Owner-recorded delivery',strftime('%Y-%m-%dT%H:%M:%fZ','now'));
-- Correct a delivery or adjustment; stock follows automatically.
UPDATE inventory_transactions SET quantity_ml=120000 WHERE id=123 AND type='DELIVERY';
-- Correct a finalized sale within its reserved limit; related totals follow.
UPDATE fuel_sales SET quantity_ml=500 WHERE id=123;
-- Correct tender; generated change follows.
UPDATE payments SET tendered_poisha=20000 WHERE id=123 AND method='CASH';
-- Delete the selected sale AND its payments/deduction.
DELETE FROM fuel_sales WHERE id=123;
PRAGMA integrity_check;
PRAGMA foreign_key_check;
```

To insert a sale, fill its required nozzle/tank/fuel/shift/attendant IDs, authorization snapshots, locked price, preset and reservation. A FINALIZED row also needs positive quantity/total, finalized_at and a unique `SF-` plus 24 uppercase hexadecimal characters as slip_number (e.g. `'SF-'||hex(randomblob(12))`). Do not manually insert its SALE deduction. Insert payments only for a finalized sale using its exact total as attempted_poisha; CASH needs SUCCESS, tendered amount and confirmed_at, while DIGITAL needs a unique provider_reference. Omit receipt_number to let SQLite generate it on success. Public routes expect the normal slip format.

Normal staff use the existing forms and permissions. Owner SQL should be done with SFMS stopped, then restart/refresh to avoid stale UI data. If deliberately changing a staff password hash/role through SQL, also revoke that staff member's auth_sessions; the app's staff/profile forms do this automatically. Existing password hashes were not reset by the authorized cleanup.
