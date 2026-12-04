-- ====================================================
-- SECTION: STATION CONFIGURATION AND STAFF ACCOUNTS
-- ====================================================
CREATE TABLE fuel_stations (
 id INTEGER PRIMARY KEY CHECK(id = 1), name TEXT NOT NULL, address TEXT NOT NULL
) STRICT;
CREATE TABLE fuel_types (
 id INTEGER PRIMARY KEY, name TEXT NOT NULL UNIQUE,
 price_poisha INTEGER NOT NULL CHECK(price_poisha BETWEEN 1 AND 1000000)
) STRICT;
CREATE TABLE staff_users (
 id INTEGER PRIMARY KEY, name TEXT NOT NULL, username TEXT NOT NULL UNIQUE COLLATE NOCASE,
 role TEXT NOT NULL CHECK(role IN ('MANAGER','ATTENDANT','CASHIER')),
 password_hash TEXT NOT NULL, active INTEGER NOT NULL DEFAULT 1 CHECK(active IN (0,1))
) STRICT;
-- ====================================================
-- SECTION: STORAGE TANKS, PUMPS AND NOZZLES
-- ====================================================
CREATE TABLE storage_tanks (
 id INTEGER PRIMARY KEY, station_id INTEGER NOT NULL REFERENCES fuel_stations(id),
 number TEXT NOT NULL UNIQUE, fuel_type_id INTEGER NOT NULL REFERENCES fuel_types(id),
 capacity_ml INTEGER NOT NULL CHECK(capacity_ml BETWEEN 1 AND 1000000000),
 stock_ml INTEGER NOT NULL DEFAULT 0 CHECK(stock_ml >= 0 AND stock_ml <= capacity_ml)
) STRICT;
CREATE TABLE pumps (
 id INTEGER PRIMARY KEY, station_id INTEGER NOT NULL REFERENCES fuel_stations(id), number TEXT NOT NULL UNIQUE
) STRICT;
CREATE TABLE nozzles (
 id INTEGER PRIMARY KEY, pump_id INTEGER NOT NULL REFERENCES pumps(id),
 tank_id INTEGER NOT NULL REFERENCES storage_tanks(id), number TEXT NOT NULL,
 meter_ml INTEGER NOT NULL DEFAULT 0 CHECK(meter_ml >= 0),
 state TEXT NOT NULL DEFAULT 'AVAILABLE' CHECK(state IN ('AVAILABLE','IN_USE','DISABLED')),
 UNIQUE(pump_id, number)
) STRICT;
-- ====================================================
-- SECTION: WORK SHIFTS
-- ====================================================
CREATE TABLE work_shifts (
 id INTEGER PRIMARY KEY, station_id INTEGER NOT NULL REFERENCES fuel_stations(id),
 manager_id INTEGER NOT NULL REFERENCES staff_users(id), opened_at TEXT NOT NULL,
 closed_at TEXT, opening_cash_poisha INTEGER NOT NULL CHECK(opening_cash_poisha >= 0),
 closing_cash_poisha INTEGER CHECK(closing_cash_poisha >= 0)
) STRICT;
-- ====================================================
-- SECTION: CREATE FUEL SALES TABLE
-- ====================================================
CREATE TABLE fuel_sales (
 id INTEGER PRIMARY KEY, nozzle_id INTEGER NOT NULL REFERENCES nozzles(id),
 tank_id INTEGER NOT NULL REFERENCES storage_tanks(id), fuel_type_id INTEGER NOT NULL REFERENCES fuel_types(id),
 shift_id INTEGER NOT NULL REFERENCES work_shifts(id), attendant_id INTEGER NOT NULL REFERENCES staff_users(id),
 fuel_name TEXT NOT NULL, pump_number TEXT NOT NULL, nozzle_number TEXT NOT NULL,
 price_poisha INTEGER NOT NULL CHECK(price_poisha > 0),
 preset_kind TEXT NOT NULL CHECK(preset_kind IN ('LITRES','AMOUNT')),
 preset_value INTEGER NOT NULL CHECK(preset_value > 0),
 reserved_ml INTEGER NOT NULL CHECK(reserved_ml > 0),
 quantity_ml INTEGER NOT NULL DEFAULT 0 CHECK(quantity_ml BETWEEN 0 AND reserved_ml),
 total_poisha INTEGER NOT NULL DEFAULT 0 CHECK(total_poisha >= 0),
 fueling_status TEXT NOT NULL DEFAULT 'AUTHORIZED' CHECK(fueling_status IN ('AUTHORIZED','DISPENSING','FINALIZED','CANCELLED')),
 payment_status TEXT NOT NULL DEFAULT 'UNPAID' CHECK(payment_status IN ('UNPAID','PAID')),
 authorized_at TEXT NOT NULL, finalized_at TEXT,
 slip_number TEXT UNIQUE, receipt_number TEXT UNIQUE,
 CHECK((fueling_status = 'FINALIZED' AND quantity_ml > 0 AND slip_number IS NOT NULL AND finalized_at IS NOT NULL) OR
       (fueling_status != 'FINALIZED' AND slip_number IS NULL AND finalized_at IS NULL)),
 CHECK(fueling_status != 'CANCELLED' OR quantity_ml = 0),
 CHECK(payment_status != 'PAID' OR (fueling_status = 'FINALIZED' AND receipt_number IS NOT NULL))
) STRICT;
-- ====================================================
-- SECTION: PAYMENTS AND INVENTORY TRANSACTIONS
-- ====================================================
CREATE TABLE payments (
 id INTEGER PRIMARY KEY, sale_id INTEGER NOT NULL REFERENCES fuel_sales(id),
 cashier_id INTEGER NOT NULL REFERENCES staff_users(id), shift_id INTEGER NOT NULL REFERENCES work_shifts(id),
 method TEXT NOT NULL CHECK(method IN ('CASH','DIGITAL')),
 status TEXT NOT NULL CHECK(status IN ('PENDING','SUCCESS','FAILED')),
 attempted_poisha INTEGER NOT NULL CHECK(attempted_poisha > 0),
 confirmed_poisha INTEGER NOT NULL DEFAULT 0 CHECK(confirmed_poisha >= 0),
 tendered_poisha INTEGER CHECK(tendered_poisha >= attempted_poisha), change_poisha INTEGER CHECK(change_poisha >= 0),
 provider_reference TEXT UNIQUE, attempted_at TEXT NOT NULL, confirmed_at TEXT,
 CHECK((status = 'SUCCESS' AND confirmed_poisha = attempted_poisha AND confirmed_at IS NOT NULL) OR
       (status != 'SUCCESS' AND confirmed_poisha = 0)),
 CHECK(method != 'CASH' OR (status = 'SUCCESS' AND tendered_poisha IS NOT NULL AND change_poisha = tendered_poisha - attempted_poisha)),
 CHECK(method != 'DIGITAL' OR provider_reference IS NOT NULL)
) STRICT;
CREATE TABLE inventory_transactions (
 id INTEGER PRIMARY KEY, tank_id INTEGER NOT NULL REFERENCES storage_tanks(id),
 sale_id INTEGER REFERENCES fuel_sales(id), staff_id INTEGER NOT NULL REFERENCES staff_users(id),
 type TEXT NOT NULL CHECK(type IN ('DELIVERY','SALE','ADJUSTMENT')),
 quantity_ml INTEGER NOT NULL CHECK(quantity_ml != 0), reason TEXT NOT NULL, created_at TEXT NOT NULL,
 CHECK((type = 'SALE' AND sale_id IS NOT NULL AND quantity_ml < 0) OR (type != 'SALE' AND sale_id IS NULL)),
 CHECK(type != 'DELIVERY' OR quantity_ml > 0)
) STRICT;
-- ====================================================
-- SECTION: SECURE AUTHENTICATION SESSIONS
-- ====================================================
CREATE TABLE auth_sessions (
 token_hash TEXT PRIMARY KEY, staff_id INTEGER NOT NULL REFERENCES staff_users(id), csrf_token TEXT NOT NULL,
 expires_at TEXT NOT NULL
) STRICT;
