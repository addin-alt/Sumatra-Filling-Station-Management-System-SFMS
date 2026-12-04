# Requirement traceability

## Owner-maintenance extension
Migration 004 adds no entity or actor. The local project owner is a trusted database maintainer outside normal staff HTTP authorization. [maintenance.test.js](../backend/tests/maintenance.test.js) adds nine executed SQL tests (74 total passes): FR-07/13 sale/ledger CRUD and stock/meter consistency; FR-10–12 payment/receipt synchronization and generated amounts; FR-14/15 updated dashboards/reports/cash reconciliation; FR-16 fresh initialization, cleanup rollback, FK enforcement, staff/password preservation and restart. The UI/API retain the existing permissions and state-transition restrictions. See [DATABASE_DESIGN.md](DATABASE_DESIGN.md) for deletion dependencies and [PROGRESS.md](PROGRESS.md) for actual operational application status.

## Normalization continuation evidence — 2 December 2026
The final suite now reports **65 passes**, adding eight [normalization tests](../backend/tests/normalization.test.js) to the prior 57. No business entity or actor changes.

| Requirements / use cases | Entities and application surfaces | New executed evidence |
|---|---|---|
| FR-05–09: authorization, finalization, slips | fuel_sales, original supply references; /sales and /public/sales; dispensing/public pages | Virtual total equals BigInt at rounding boundaries; current price/name/nozzle changes preserve original sale and receipt fields |
| FR-10–12: settlement and paid receipts | payments, fuel_sales; /payments and receipt PDF; cashier/customer pages | Derived confirmed/change/status fields; cash/digital legacy attempts preserved; receipt generation and stable reference guard |
| FR-13–15: inventory/reports/reconciliation | storage_tanks, inventory_transactions, nozzles, work_shifts; /inventory, /reports, /shifts | Ledger/meter checks and cash-only later-shift totals remain correct; matching SALE deduction guard |
| FR-16, NFR-02/03: migration/persistence | All ten entities plus sessions/migrations; database runner and CLI | Fresh initialization, approval gate, full row comparison, SQL/FK failure rollback, restart and normalized backup reopen |
| UR-07, NFR-05: local maintenance | SQLite file in VS Code; backup/migrate scripts | Consistent backup and isolated real-backup migration; operational file remains at 001/002 with unchanged hash |

Automated legacy fixtures include cash SUCCESS and digital FAILED/SUCCESS/PENDING, because the real backup has no payment rows. Original diagrams remain unchanged. A future ERD revision should mark derived totals/payment status and historical snapshots, and clarify collection shift; see [normalization audit](DATABASE_NORMALIZATION.md#11-limitations-and-required-academic-updates). Prior manual startup/shutdown evidence is not a manual verification of migration 003.

Source: latest simplified [use case diagram](reference/USE_CASE_DIAGRAM_SIMPLIFIED.png) and [ERD](reference/ERD_SIMPLIFIED.png), with owner decisions taking precedence. FR numbers below refer to [updated requirements](PROJECT_REQUIREMENTS.md), not the superseded PDF numbering. Test numbers refer to named executed scenarios in [workflow.test.js](../backend/tests/workflow.test.js), [startup.test.js](../backend/tests/startup.test.js) and [vanilla.test.js](../frontend/tests/vanilla.test.js).

| Use case / supporting requirement | FR | ERD entities / tables | Frontend page | Backend API | Test scenario |
|---|---|---|---|---|---|
| Start Fueling | 04,05 | Fuel Sale/fuel_sales; Nozzle/nozzles; Work Shift/work_shifts; Staff User/staff_users | /app/dispensing | POST /sales | 07–12: shift, reservation, ownership, locked price |
| Simulate Fuel Dispensing | 06 | Fuel Sale/fuel_sales; Storage Tank/storage_tanks | /app/dispensing | POST /sales/:id/dispense | 13,27,32: limits, progress, recovery; 37: actual controls |
| Finish Fueling and Save Sale | 07 | Fuel Sale/fuel_sales; Nozzle/nozzles | /app/dispensing | POST /sales/:id/finalize | 14–15,37: atomic finalize and duplicate retry |
| Create Unpaid Slip | 08 | Fuel Sale/fuel_sales; Fuel Station/fuel_stations | /transaction/:reference | GET /public/sales/:reference/slip.pdf | 16: PDF, QR and unpaid status |
| Reduce Tank Stock | 07,13 | Storage Tank/storage_tanks; Inventory Transaction/inventory_transactions | /app/dispensing; /app/inventory | POST /sales/:id/finalize | 11,14–15,18: protected reservation, one deduction, no payment deduction |
| Check Sale Status | 09 | Fuel Sale/fuel_sales | /find; /transaction/:reference | GET /public/sales/:reference | 17,23–24: correct status, privacy |
| View or Print Paid Receipt | 12 | Fuel Sale/fuel_sales; Payment/payments | /transaction/:reference | GET /public/sales/:reference/receipt.pdf | 16,20,37: gated PDF, reprint, rendered receipt |
| Find Sale by QR Code or Slip Number | 09 | Fuel Sale/fuel_sales | /app/find; /app/collect | GET /sales/lookup/:reference | 17,37: full reference and decoded QR URL |
| Receive Cash Payment | 10 | Payment/payments; Fuel Sale/fuel_sales; Work Shift/work_shifts; Staff User/staff_users | /app/collect | POST /payments/cash | 18–19,25,37: change, full settlement, conflicts |
| Start Digital Payment | 11 | Payment/payments; Fuel Sale/fuel_sales | /app/collect | POST /payments/digital | 21: PENDING, conflicting collection blocked |
| Confirm Payment | 10,11 | Payment/payments; Fuel Sale/fuel_sales | /app/collect; /app/exceptions | POST /payments/cash; POST /payments/:id/resolve | 22–25: verify reference/amount, failed/success/replay |
| Generate Paid Receipt | 12 | Fuel Sale/fuel_sales; Payment/payments | /app/collect; /transaction/:reference | settlement APIs; receipt.pdf GET | 18,20,24: stable receipt only after success |
| Set Up Station, Pumps, Tanks and Nozzles | 01 | Fuel Station/fuel_stations; Pump/pumps; Storage Tank/storage_tanks; Nozzle/nozzles | /app/station; /app/tanks; /app/pumps | /stations; /tanks; /pumps; /nozzles POST/PATCH | 05,10: configuration and in-use safety |
| Set Fuel Types and Prices | 01,05 | Fuel Type/fuel_types; Fuel Sale/fuel_sales | /app/fuels | POST/PATCH /fuel-types | 05,12: current price vs locked price |
| Record Fuel Deliveries | 13 | Storage Tank/storage_tanks; Inventory Transaction/inventory_transactions | /app/deliveries | POST /inventory | 06,26,37: destination, capacity, reasons |
| Open and Close Work Shifts | 04,15 | Work Shift/work_shifts; Staff User/staff_users; Fuel Sale/fuel_sales; Payment/payments | /app/shifts | POST /shifts; POST /shifts/:id/close | 08,10,21,28–29: one shift, pending blocks, cash-only reconciliation |
| View Sales and Inventory Reports | 14,15 | Fuel Sale/fuel_sales; Payment/payments; Inventory Transaction/inventory_transactions; Work Shift/work_shifts | /app; /app/reports | GET /reports; GET /reports/export | 30: correct source totals and actual CSV |
| Manage Staff Accounts | 02,03 | Staff User/staff_users | /app/staff; /app/profile | /staff GET/POST/PATCH; PATCH /auth/profile | 02–04,34: roles, deactivation, revocation |
| Review Problems and Exceptions | 11,13,15 | Payment/payments; Inventory Transaction/inventory_transactions; Work Shift/work_shifts | /app/payments; /app/reports; /app/exceptions | GET /payments; GET /reports; POST /payments/:id/resolve | 21–26,28,30: pending/failed payment, corrections, cash variance |
| Staff login/logout (supporting requirement) | 03 | Staff User/staff_users; technical auth_sessions | /login; workspace sidebar | /auth/login; /auth/me; /auth/logout | 02–04,34–35,37 |
| Persistent local operation (supporting requirement) | 16 | All ten entities; technical schema_migrations | All pages | GET /health; startup scripts | 01,31–33,36: initialize, constraints, restart, backup, npm start |

## Diagram interpretations
The customer receipt use case means retrieve/view/print an existing system-generated receipt. The system assigns the receipt reference only inside successful settlement. Digital initiation's «include» confirmation is conditional on a verified successful result, not automatic success. The sale → inventory 1:1 relationship applies to SALE deductions only; non-sale delivery/correction movements have optional (null) sale participation. The added payment collection-shift foreign key supports earlier unpaid bills.

The ERD has ten entity rectangles. Diamonds express relationships, ovals attributes, and underlined names primary keys. Its cardinalities are preserved: 1:N one-to-many; N:1 many-to-one; 1:1 one-to-one. Runtime states and optional participation are documented in [DATABASE_DESIGN.md](DATABASE_DESIGN.md), without redrawing or expanding the supplied conceptual model.

## Verification boundaries
DOM/template tests exercise the HTML document structure and vanilla-JavaScript hooks; backend tests exercise real API/database behavior. They do not measure browser layout, CSS rendering, camera scanning or physical printer output. PDF samples are separately rendered to images and visually checked. Exact outcomes and remaining checks are in [TEST_REPORT.md](TEST_REPORT.md).

## Final continuation evidence
The original numbered scenarios above remain valid. The final sequential suite reports 57 passes including nested test accounting; see [TEST_REPORT.md](TEST_REPORT.md). The following adds evidence without changing the ten entities or five actors.

| Requirement / use case | Entities | Pages / API or source | Additional executed evidence |
|---|---|---|---|
| FR-01,02,03: configuration and staff | fuel_stations, fuel_types, storage_tanks, pumps, nozzles, staff_users | /app/station, fuels, tanks, pumps, staff, profile; configuration and auth APIs | [Vanilla frontend tests](../frontend/tests/vanilla.test.js): editable configuration/staff templates and profile hooks; backend workflow tests cover mutations |
| FR-04,13: shifts and deliveries | work_shifts, storage_tanks, inventory_transactions | /app/shifts, deliveries, inventory; /shifts, /inventory | Extended tests: delivery/correction, close confirmation and exact cash reconciliation |
| FR-05–09: dispensing and slips | fuel_sales, nozzles, storage_tanks | /app/dispensing, /find, /transaction/:reference; sale and public APIs | Extended tests: cancel unused reservation, amount preset, simulation/stop/resume, finalization, PDF/QR retrieval |
| FR-10–12: cash and digital receipt | payments, fuel_sales, work_shifts | /app/collect, payments, exceptions; payment APIs | Extended tests: stale lookup clearing, insufficient cash/change, pending conflict, failed retry, success/replay, stable paid receipt |
| FR-14,15: reports | fuel_sales, payments, inventory_transactions, work_shifts | /app/reports; /reports, /reports/export | Extended tests: date validation, accepted export range, confirmation-day collection, all four CSV exports and invalid-kind rejection |
| FR-16 / NFR-03: persistence | All ten business entities; schema_migrations | [database.js](../backend/src/database.js) | [Lifecycle tests](../backend/tests/lifecycle.test.js): fresh/empty external-volume databases, migration count, restart integrity and password preservation |
| UR-07 / NFR-03,05: local startup/shutdown | Technical server/database lifecycle | [start.js](../scripts/start.js), [dev.js](../scripts/dev.js), [server.js](../backend/src/server.js), /api/health | Automated production/development SIGINT/SIGTERM, slow client, PID/port cleanup; separate owner manual npm start, HTTP 200, health, Control+C/SIGTERM and no orphan verification |
| UR-03,07: configured address/QR | fuel_sales public reference | [config.js](../backend/src/config.js), [vite.config.js](../frontend/vite.config.js) | Automated 5050 default and PORT/APP_BASE_URL overrides; owner manually confirmed production at 5050 |

Manual confirmation is limited to the checks explicitly listed above; desktop/mobile layout, physical printing and phone/LAN QR access remain unverified.
