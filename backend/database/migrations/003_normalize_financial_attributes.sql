-- =====================================================
-- SECTION: DERIVED FINANCIAL VALUES AND PRESERVED HISTORY
-- =====================================================
-- The runner validates legacy data, disables FK enforcement only for this
-- table rebuild, and checks all foreign keys before the atomic commit.
DROP INDEX one_open_shift;
DROP INDEX one_active_nozzle;
DROP INDEX one_successful_payment;
DROP INDEX one_pending_payment;
DROP INDEX one_sale_deduction;
DROP INDEX sales_by_shift;
DROP INDEX payments_by_shift;
DROP INDEX active_reservations;
DROP INDEX inventory_by_tank;
DROP INDEX sessions_by_staff;
DROP TRIGGER immutable_sale;
DROP TRIGGER preserve_sale;
DROP TRIGGER preserve_inventory_update;
DROP TRIGGER preserve_inventory_delete;
DROP TRIGGER preserve_settlement;
DROP TRIGGER preserve_payment_delete;
CREATE TABLE fuel_sales_new (
 id INTEGER PRIMARY KEY, nozzle_id INTEGER NOT NULL REFERENCES nozzles(id),
 tank_id INTEGER NOT NULL REFERENCES storage_tanks(id), fuel_type_id INTEGER NOT NULL REFERENCES fuel_types(id),
 shift_id INTEGER NOT NULL REFERENCES work_shifts(id), attendant_id INTEGER NOT NULL REFERENCES staff_users(id),
 fuel_name TEXT NOT NULL, pump_number TEXT NOT NULL, nozzle_number TEXT NOT NULL,
 price_poisha INTEGER NOT NULL CHECK(price_poisha BETWEEN 1 AND 1000000),
 preset_kind TEXT NOT NULL CHECK(preset_kind IN ('LITRES','AMOUNT')),
 preset_value INTEGER NOT NULL CHECK(preset_value > 0),
 reserved_ml INTEGER NOT NULL CHECK(reserved_ml BETWEEN 1 AND 1000000000),
 quantity_ml INTEGER NOT NULL DEFAULT 0 CHECK(quantity_ml BETWEEN 0 AND reserved_ml),
 total_poisha INTEGER GENERATED ALWAYS AS ((quantity_ml * price_poisha + 500) / 1000) VIRTUAL,
 fueling_status TEXT NOT NULL DEFAULT 'AUTHORIZED' CHECK(fueling_status IN ('AUTHORIZED','DISPENSING','FINALIZED','CANCELLED')),
 authorized_at TEXT NOT NULL, finalized_at TEXT,
 slip_number TEXT UNIQUE, receipt_number TEXT UNIQUE,
 CHECK((fueling_status = 'FINALIZED' AND quantity_ml > 0 AND slip_number IS NOT NULL AND finalized_at IS NOT NULL) OR
       (fueling_status != 'FINALIZED' AND slip_number IS NULL AND finalized_at IS NULL)),
 CHECK(fueling_status != 'CANCELLED' OR quantity_ml = 0),
 CHECK(receipt_number IS NULL OR fueling_status = 'FINALIZED')
) STRICT;

CREATE TABLE payments_new (
 id INTEGER PRIMARY KEY, sale_id INTEGER NOT NULL REFERENCES fuel_sales(id),
 cashier_id INTEGER NOT NULL REFERENCES staff_users(id), shift_id INTEGER NOT NULL REFERENCES work_shifts(id),
 method TEXT NOT NULL CHECK(method IN ('CASH','DIGITAL')),
 status TEXT NOT NULL CHECK(status IN ('PENDING','SUCCESS','FAILED')),
 attempted_poisha INTEGER NOT NULL CHECK(attempted_poisha > 0),
 confirmed_poisha INTEGER GENERATED ALWAYS AS (CASE WHEN status='SUCCESS' THEN attempted_poisha ELSE 0 END) VIRTUAL,
 tendered_poisha INTEGER CHECK(tendered_poisha >= attempted_poisha), change_poisha INTEGER GENERATED ALWAYS AS (CASE WHEN method='CASH' THEN tendered_poisha-attempted_poisha ELSE NULL END) VIRTUAL,
 provider_reference TEXT UNIQUE, attempted_at TEXT NOT NULL, confirmed_at TEXT,
 CHECK((status = 'SUCCESS' AND confirmed_poisha = attempted_poisha AND confirmed_at IS NOT NULL) OR
       (status != 'SUCCESS' AND confirmed_poisha = 0)),
 CHECK(method != 'CASH' OR (status = 'SUCCESS' AND tendered_poisha IS NOT NULL AND change_poisha = tendered_poisha - attempted_poisha)),
 CHECK(method != 'DIGITAL' OR (provider_reference IS NOT NULL AND tendered_poisha IS NULL))
) STRICT;

INSERT INTO fuel_sales_new(id,nozzle_id,tank_id,fuel_type_id,shift_id,attendant_id,fuel_name,pump_number,nozzle_number,price_poisha,preset_kind,preset_value,reserved_ml,quantity_ml,fueling_status,authorized_at,finalized_at,slip_number,receipt_number) SELECT id,nozzle_id,tank_id,fuel_type_id,shift_id,attendant_id,fuel_name,pump_number,nozzle_number,price_poisha,preset_kind,preset_value,reserved_ml,quantity_ml,fueling_status,authorized_at,finalized_at,slip_number,receipt_number FROM fuel_sales;
INSERT INTO payments_new(id,sale_id,cashier_id,shift_id,method,status,attempted_poisha,tendered_poisha,provider_reference,attempted_at,confirmed_at) SELECT id,sale_id,cashier_id,shift_id,method,status,attempted_poisha,tendered_poisha,provider_reference,attempted_at,confirmed_at FROM payments;
DROP TABLE payments;
DROP TABLE fuel_sales;
ALTER TABLE fuel_sales_new RENAME TO fuel_sales;
ALTER TABLE payments_new RENAME TO payments;
-- ====================================================
-- SECTION: DUPLICATE OPERATION PREVENTION
-- ====================================================
CREATE UNIQUE INDEX one_open_shift ON work_shifts(station_id) WHERE closed_at IS NULL;
CREATE UNIQUE INDEX one_active_nozzle ON fuel_sales(nozzle_id) WHERE fueling_status IN ('AUTHORIZED','DISPENSING');
CREATE UNIQUE INDEX one_successful_payment ON payments(sale_id) WHERE status = 'SUCCESS';
CREATE UNIQUE INDEX one_pending_payment ON payments(sale_id) WHERE status = 'PENDING';
CREATE UNIQUE INDEX one_sale_deduction ON inventory_transactions(sale_id) WHERE type = 'SALE';
CREATE INDEX sales_by_shift ON fuel_sales(shift_id, finalized_at);
CREATE INDEX payments_by_shift ON payments(shift_id, status);
CREATE INDEX active_reservations ON fuel_sales(tank_id, fueling_status);
CREATE INDEX inventory_by_tank ON inventory_transactions(tank_id, created_at);
CREATE INDEX sessions_by_staff ON auth_sessions(staff_id);

-- ====================================================
-- SECTION: PRESERVE FINALIZED FINANCIAL AND STOCK HISTORY
-- ====================================================
CREATE TRIGGER immutable_sale BEFORE UPDATE OF nozzle_id,tank_id,fuel_type_id,shift_id,attendant_id,
 fuel_name,pump_number,nozzle_number,price_poisha,preset_kind,preset_value,reserved_ml,quantity_ml,total_poisha,
 fueling_status,authorized_at,finalized_at,slip_number ON fuel_sales
 WHEN OLD.fueling_status = 'FINALIZED'
 BEGIN SELECT RAISE(ABORT, 'Finalized sales cannot be edited'); END;
CREATE TRIGGER preserve_sale BEFORE DELETE ON fuel_sales
 BEGIN SELECT RAISE(ABORT, 'Sales history cannot be deleted'); END;
CREATE TRIGGER preserve_inventory_update BEFORE UPDATE ON inventory_transactions
 BEGIN SELECT RAISE(ABORT, 'Inventory history cannot be edited'); END;
CREATE TRIGGER preserve_inventory_delete BEFORE DELETE ON inventory_transactions
 BEGIN SELECT RAISE(ABORT, 'Inventory history cannot be deleted'); END;
CREATE TRIGGER preserve_settlement BEFORE UPDATE ON payments WHEN OLD.status != 'PENDING'
 BEGIN SELECT RAISE(ABORT, 'Resolved payments cannot be edited'); END;
CREATE TRIGGER preserve_payment_delete BEFORE DELETE ON payments
 BEGIN SELECT RAISE(ABORT, 'Payment history cannot be deleted'); END;

-- =====================================================
-- SECTION: COMPATIBLE SALE READ MODEL
-- =====================================================
CREATE VIEW fuel_sale_details AS
 SELECT s.*, CASE WHEN EXISTS(SELECT 1 FROM payments p WHERE p.sale_id=s.id AND p.status='SUCCESS')
 THEN 'PAID' ELSE 'UNPAID' END AS payment_status FROM fuel_sales s;

-- =====================================================
-- SECTION: STABLE RECEIPTS AND CONSISTENT STOCK HISTORY
-- =====================================================
CREATE TRIGGER preserve_receipt BEFORE UPDATE OF receipt_number ON fuel_sales
 WHEN OLD.receipt_number IS NOT NULL AND NEW.receipt_number IS NOT OLD.receipt_number
 BEGIN SELECT RAISE(ABORT, 'Receipt reference cannot be changed'); END;
CREATE TRIGGER matching_sale_deduction BEFORE INSERT ON inventory_transactions
 WHEN NEW.type='SALE' AND NOT EXISTS(SELECT 1 FROM fuel_sales s WHERE s.id=NEW.sale_id
 AND s.fueling_status='FINALIZED' AND s.tank_id=NEW.tank_id AND s.quantity_ml=-NEW.quantity_ml)
 BEGIN SELECT RAISE(ABORT, 'Sale deduction must match the finalized sale'); END;

-- A derived PAID status must never be created for an unfinished sale.
CREATE TRIGGER payment_matches_sale BEFORE INSERT ON payments
 WHEN NOT EXISTS(SELECT 1 FROM fuel_sales s WHERE s.id=NEW.sale_id
 AND s.fueling_status='FINALIZED' AND s.total_poisha=NEW.attempted_poisha)
 BEGIN SELECT RAISE(ABORT, 'Payment must match the finalized sale amount'); END;
CREATE TRIGGER pending_payment_matches_sale BEFORE UPDATE ON payments
 WHEN NOT EXISTS(SELECT 1 FROM fuel_sales s WHERE s.id=NEW.sale_id
 AND s.fueling_status='FINALIZED' AND s.total_poisha=NEW.attempted_poisha)
 BEGIN SELECT RAISE(ABORT, 'Payment must match the finalized sale amount'); END;
