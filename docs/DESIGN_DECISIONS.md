# Design decisions

## Scope and historical facts
Retain ten business entities, two technical tables, three staff roles and five conceptual actors. Use one authoritative HTML5/Vite document with templates, integrated CSS3 and separate vanilla JavaScript, plus Express and built-in SQLite. Original academic references are preserved. See [requirements](PROJECT_REQUIREMENTS.md).

## Financial normalization, 2 December 2026
Migration 003 replaces independently stored sale total, confirmed amount and cash change with VIRTUAL generated columns; a read-only sale view derives PAID/UNPAID from successful payment records. SQL/API field compatibility is preserved. Integer bounds make SQLite's integer arithmetic agree with the existing BigInt rounding. No new table is needed.

Historical supply IDs, labels and unit price remain snapshots. Attempt amounts remain financial attempt evidence despite full-payment duplication. Stock/meter balances and nozzle state remain transactionally maintained for existing checks, reservation safety and beginner-readable workflows. The normalization audit explicitly qualifies 3NF and documents these tradeoffs in [DATABASE_NORMALIZATION.md](DATABASE_NORMALIZATION.md).

## Approval and migration safety
The owner explicitly authorized migration 004 and the one-time operational demonstration cleanup. The migration runner keeps foreign_keys=ON; the 003 table rebuild uses deferred references and checks them before commit, while 004 changes triggers without rebuilding tables. The cleanup is a separate explicit atomic command, never invoked by startup. See PROGRESS for actual operational completion. No new backup is created.

## Local maintenance
Use the existing VS Code SQLite3 Editor on the single operational database. The owner may insert, update and delete historical rows; ordinary users retain app authorization. No scratch-copy workflow, additional database app, admin webpage or new dependency is required. Temporary automated test databases are cleaned up.

## Synchronization rather than unconditional immutability
Migration 004 removes immutable_sale, preserve_sale, preserve_inventory_update, preserve_inventory_delete, preserve_settlement, preserve_payment_delete, preserve_receipt and matching_sale_deduction. It retains the normalized calculation columns and payment/sale amount validation, and installs narrowly scoped owner_* consistency triggers.

SQLite becomes the single writer of derived balances/deductions/receipt availability. Services stop double-posting those effects but retain normal role checks and workflow restrictions. Direct sale deletion deletes related payments and the SALE ledger row; direct SALE movement deletion deletes its finalized sale. Both abort if the resulting stock is invalid. Direct sale amount changes update associated attempted amounts and fail atomically when cash tender no longer covers them. Payment status remains derived, not manually duplicated. Counted closing cash remains an observation; expected cash and variance are recalculated from current payments.

One-time full clearing temporarily suspends only owner synchronization triggers inside the same transaction, restores their exact SQL before commit and never disables foreign keys. This avoids artificial negative/over-capacity intermediate balances while all transactions are being removed together. Tests inject a cleanup failure and verify that rows and triggers are restored by rollback.
