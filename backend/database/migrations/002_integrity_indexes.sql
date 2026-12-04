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
