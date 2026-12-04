-- =====================================================
-- SECTION: OWNER CRUD AND REMOVAL OF BLANKET HISTORY LOCKS
-- =====================================================
DROP TRIGGER IF EXISTS immutable_sale;
DROP TRIGGER IF EXISTS preserve_sale;
DROP TRIGGER IF EXISTS preserve_inventory_update;
DROP TRIGGER IF EXISTS preserve_inventory_delete;
DROP TRIGGER IF EXISTS preserve_settlement;
DROP TRIGGER IF EXISTS preserve_payment_delete;
DROP TRIGGER IF EXISTS preserve_receipt;
DROP TRIGGER IF EXISTS matching_sale_deduction;
-- =====================================================
-- SECTION: LEDGER BACKED STOCK AND SALE BACKED METERS
-- =====================================================
CREATE TRIGGER owner_tank_insert BEFORE INSERT ON storage_tanks
 WHEN NEW.stock_ml != COALESCE((SELECT SUM(quantity_ml) FROM inventory_transactions WHERE tank_id=NEW.id),0) OR NEW.stock_ml < COALESCE((SELECT SUM(reserved_ml) FROM fuel_sales WHERE tank_id=NEW.id AND fueling_status IN ('AUTHORIZED','DISPENSING')),0)
 BEGIN SELECT RAISE(ABORT,'Tank stock must match ledger and cover reservations'); END;
CREATE TRIGGER owner_tank_update BEFORE UPDATE OF stock_ml,capacity_ml ON storage_tanks
 WHEN NEW.stock_ml != COALESCE((SELECT SUM(quantity_ml) FROM inventory_transactions WHERE tank_id=NEW.id),0) OR NEW.stock_ml < COALESCE((SELECT SUM(reserved_ml) FROM fuel_sales WHERE tank_id=NEW.id AND fueling_status IN ('AUTHORIZED','DISPENSING')),0)
 BEGIN SELECT RAISE(ABORT,'Tank stock must match ledger and cover reservations'); END;
CREATE TRIGGER owner_nozzle_insert BEFORE INSERT ON nozzles
 WHEN NEW.meter_ml != COALESCE((SELECT SUM(quantity_ml) FROM fuel_sales WHERE nozzle_id=NEW.id AND fueling_status='FINALIZED'),0) OR (NEW.state='IN_USE') != (EXISTS(SELECT 1 FROM fuel_sales WHERE nozzle_id=NEW.id AND fueling_status IN ('AUTHORIZED','DISPENSING')))
 BEGIN SELECT RAISE(ABORT,'Nozzle meter and availability must match sales'); END;
CREATE TRIGGER owner_nozzle_update BEFORE UPDATE OF meter_ml,state ON nozzles
 WHEN NEW.meter_ml != COALESCE((SELECT SUM(quantity_ml) FROM fuel_sales WHERE nozzle_id=NEW.id AND fueling_status='FINALIZED'),0) OR (NEW.state='IN_USE') != (EXISTS(SELECT 1 FROM fuel_sales WHERE nozzle_id=NEW.id AND fueling_status IN ('AUTHORIZED','DISPENSING')))
 BEGIN SELECT RAISE(ABORT,'Nozzle meter and availability must match sales'); END;
-- =====================================================
-- SECTION: SALE VALIDATION AND AUTOMATIC DEPENDENT RECORDS
-- =====================================================
CREATE TRIGGER owner_sale_validate_insert BEFORE INSERT ON fuel_sales
 BEGIN
  SELECT CASE WHEN NEW.fueling_status IN ('AUTHORIZED','DISPENSING') AND
   (EXISTS(SELECT 1 FROM nozzles WHERE id=NEW.nozzle_id AND state='DISABLED') OR
    EXISTS(SELECT 1 FROM work_shifts WHERE id=NEW.shift_id AND closed_at IS NOT NULL))
   THEN RAISE(ABORT,'Active fueling requires an enabled nozzle and open shift') END;
  SELECT CASE WHEN NEW.fueling_status!='FINALIZED' AND EXISTS(SELECT 1 FROM payments WHERE sale_id=NEW.id)
   THEN RAISE(ABORT,'Remove payments before changing a sale to unfinished') END;
  SELECT CASE WHEN NEW.fueling_status='FINALIZED' AND NEW.total_poisha<1
   THEN RAISE(ABORT,'Finalized fuel must have a positive total') END;
 END;
CREATE TRIGGER owner_sale_validate_update BEFORE UPDATE OF nozzle_id,tank_id,fuel_type_id,shift_id,attendant_id,fuel_name,pump_number,nozzle_number,price_poisha,preset_kind,preset_value,reserved_ml,quantity_ml,fueling_status,authorized_at,finalized_at,slip_number ON fuel_sales
 BEGIN
  SELECT CASE WHEN NEW.fueling_status IN ('AUTHORIZED','DISPENSING') AND
   (EXISTS(SELECT 1 FROM nozzles WHERE id=NEW.nozzle_id AND state='DISABLED') OR
    EXISTS(SELECT 1 FROM work_shifts WHERE id=NEW.shift_id AND closed_at IS NOT NULL))
   THEN RAISE(ABORT,'Active fueling requires an enabled nozzle and open shift') END;
  SELECT CASE WHEN NEW.fueling_status!='FINALIZED' AND EXISTS(SELECT 1 FROM payments WHERE sale_id=NEW.id)
   THEN RAISE(ABORT,'Remove payments before changing a sale to unfinished') END;
  SELECT CASE WHEN NEW.fueling_status='FINALIZED' AND NEW.total_poisha<1
   THEN RAISE(ABORT,'Finalized fuel must have a positive total') END;
 END;
CREATE TRIGGER owner_sale_sync_insert AFTER INSERT ON fuel_sales
 BEGIN
  UPDATE payments SET attempted_poisha=NEW.total_poisha WHERE sale_id=NEW.id AND attempted_poisha!=NEW.total_poisha;
  DELETE FROM inventory_transactions WHERE sale_id=NEW.id AND NEW.fueling_status!='FINALIZED';
  UPDATE inventory_transactions SET tank_id=NEW.tank_id,quantity_ml=-NEW.quantity_ml,staff_id=NEW.attendant_id,created_at=NEW.finalized_at
   WHERE sale_id=NEW.id AND NEW.fueling_status='FINALIZED' AND (tank_id!=NEW.tank_id OR quantity_ml!=-NEW.quantity_ml OR staff_id!=NEW.attendant_id OR created_at!=NEW.finalized_at);
  INSERT INTO inventory_transactions(tank_id,sale_id,staff_id,type,quantity_ml,reason,created_at)
   SELECT NEW.tank_id,NEW.id,NEW.attendant_id,'SALE',-NEW.quantity_ml,NEW.slip_number,NEW.finalized_at
   WHERE NEW.fueling_status='FINALIZED' AND NOT EXISTS(SELECT 1 FROM inventory_transactions WHERE sale_id=NEW.id);
  UPDATE nozzles SET meter_ml=COALESCE((SELECT SUM(quantity_ml) FROM fuel_sales WHERE nozzle_id=nozzles.id AND fueling_status='FINALIZED'),0),
 state=CASE WHEN EXISTS(SELECT 1 FROM fuel_sales WHERE nozzle_id=nozzles.id AND fueling_status IN ('AUTHORIZED','DISPENSING')) THEN 'IN_USE' WHEN state='DISABLED' THEN 'DISABLED' ELSE 'AVAILABLE' END WHERE id IN (NEW.nozzle_id);
  UPDATE storage_tanks SET stock_ml=COALESCE((SELECT SUM(quantity_ml) FROM inventory_transactions WHERE tank_id=storage_tanks.id),0) WHERE id IN (NEW.tank_id);
  UPDATE fuel_sales SET receipt_number=CASE WHEN EXISTS(SELECT 1 FROM payments WHERE sale_id=fuel_sales.id AND status='SUCCESS') THEN COALESCE(receipt_number,'RC-'||hex(randomblob(12))) ELSE NULL END WHERE id IN (NEW.id);
 END;
CREATE TRIGGER owner_sale_sync_update AFTER UPDATE OF nozzle_id,tank_id,fuel_type_id,shift_id,attendant_id,fuel_name,pump_number,nozzle_number,price_poisha,preset_kind,preset_value,reserved_ml,quantity_ml,fueling_status,authorized_at,finalized_at,slip_number ON fuel_sales
 BEGIN
  UPDATE payments SET attempted_poisha=NEW.total_poisha WHERE sale_id=NEW.id AND attempted_poisha!=NEW.total_poisha;
  DELETE FROM inventory_transactions WHERE sale_id=NEW.id AND NEW.fueling_status!='FINALIZED';
  UPDATE inventory_transactions SET tank_id=NEW.tank_id,quantity_ml=-NEW.quantity_ml,staff_id=NEW.attendant_id,created_at=NEW.finalized_at
   WHERE sale_id=NEW.id AND NEW.fueling_status='FINALIZED' AND (tank_id!=NEW.tank_id OR quantity_ml!=-NEW.quantity_ml OR staff_id!=NEW.attendant_id OR created_at!=NEW.finalized_at);
  INSERT INTO inventory_transactions(tank_id,sale_id,staff_id,type,quantity_ml,reason,created_at)
   SELECT NEW.tank_id,NEW.id,NEW.attendant_id,'SALE',-NEW.quantity_ml,NEW.slip_number,NEW.finalized_at
   WHERE NEW.fueling_status='FINALIZED' AND NOT EXISTS(SELECT 1 FROM inventory_transactions WHERE sale_id=NEW.id);
  UPDATE nozzles SET meter_ml=COALESCE((SELECT SUM(quantity_ml) FROM fuel_sales WHERE nozzle_id=nozzles.id AND fueling_status='FINALIZED'),0),
 state=CASE WHEN EXISTS(SELECT 1 FROM fuel_sales WHERE nozzle_id=nozzles.id AND fueling_status IN ('AUTHORIZED','DISPENSING')) THEN 'IN_USE' WHEN state='DISABLED' THEN 'DISABLED' ELSE 'AVAILABLE' END WHERE id IN (OLD.nozzle_id,NEW.nozzle_id);
  UPDATE storage_tanks SET stock_ml=COALESCE((SELECT SUM(quantity_ml) FROM inventory_transactions WHERE tank_id=storage_tanks.id),0) WHERE id IN (OLD.tank_id,NEW.tank_id);
  UPDATE fuel_sales SET receipt_number=CASE WHEN EXISTS(SELECT 1 FROM payments WHERE sale_id=fuel_sales.id AND status='SUCCESS') THEN COALESCE(receipt_number,'RC-'||hex(randomblob(12))) ELSE NULL END WHERE id IN (NEW.id);
 END;
CREATE TRIGGER owner_sale_delete AFTER DELETE ON fuel_sales
 BEGIN
  DELETE FROM payments WHERE sale_id=OLD.id;
  DELETE FROM inventory_transactions WHERE sale_id=OLD.id;
  UPDATE nozzles SET meter_ml=COALESCE((SELECT SUM(quantity_ml) FROM fuel_sales WHERE nozzle_id=nozzles.id AND fueling_status='FINALIZED'),0),
 state=CASE WHEN EXISTS(SELECT 1 FROM fuel_sales WHERE nozzle_id=nozzles.id AND fueling_status IN ('AUTHORIZED','DISPENSING')) THEN 'IN_USE' WHEN state='DISABLED' THEN 'DISABLED' ELSE 'AVAILABLE' END WHERE id IN (OLD.nozzle_id);
 END;
-- =====================================================
-- SECTION: INVENTORY CRUD WITH RELATIONAL SALE SYNCHRONIZATION
-- =====================================================
CREATE TRIGGER owner_inventory_insert BEFORE INSERT ON inventory_transactions
 WHEN NEW.type='SALE' AND NOT EXISTS(SELECT 1 FROM fuel_sales WHERE id=NEW.sale_id AND fueling_status='FINALIZED' AND tank_id=NEW.tank_id AND quantity_ml=-NEW.quantity_ml AND attendant_id=NEW.staff_id)
 BEGIN SELECT RAISE(ABORT,'SALE movement must match a finalized sale'); END;
CREATE TRIGGER owner_inventory_identity BEFORE UPDATE ON inventory_transactions
 WHEN (OLD.type='SALE' OR NEW.type='SALE') AND (NEW.type!=OLD.type OR NEW.sale_id IS NOT OLD.sale_id)
 BEGIN SELECT RAISE(ABORT,'Delete the sale to remove its relationship; do not reassign a SALE movement'); END;
CREATE TRIGGER owner_inventory_sync_insert AFTER INSERT ON inventory_transactions
 BEGIN UPDATE storage_tanks SET stock_ml=COALESCE((SELECT SUM(quantity_ml) FROM inventory_transactions WHERE tank_id=storage_tanks.id),0) WHERE id IN (NEW.tank_id); END;
CREATE TRIGGER owner_inventory_sync_update AFTER UPDATE ON inventory_transactions
 BEGIN
  UPDATE fuel_sales SET tank_id=NEW.tank_id,quantity_ml=-NEW.quantity_ml,attendant_id=NEW.staff_id,finalized_at=NEW.created_at
   WHERE id=NEW.sale_id AND NEW.type='SALE' AND (tank_id!=NEW.tank_id OR quantity_ml!=-NEW.quantity_ml OR attendant_id!=NEW.staff_id OR finalized_at!=NEW.created_at);
  UPDATE storage_tanks SET stock_ml=COALESCE((SELECT SUM(quantity_ml) FROM inventory_transactions WHERE tank_id=storage_tanks.id),0) WHERE id IN (OLD.tank_id,NEW.tank_id);
 END;
CREATE TRIGGER owner_inventory_sync_delete AFTER DELETE ON inventory_transactions
 BEGIN
  DELETE FROM fuel_sales WHERE id=OLD.sale_id AND OLD.type='SALE' AND fueling_status='FINALIZED';
  UPDATE storage_tanks SET stock_ml=COALESCE((SELECT SUM(quantity_ml) FROM inventory_transactions WHERE tank_id=storage_tanks.id),0) WHERE id IN (OLD.tank_id);
 END;
-- =====================================================
-- SECTION: PAYMENT CRUD AND AUTOMATIC RECEIPT AVAILABILITY
-- =====================================================
CREATE TRIGGER owner_payment_conflict_insert BEFORE INSERT ON payments
 BEGIN
  SELECT CASE WHEN NEW.status IN ('PENDING','SUCCESS') AND EXISTS(SELECT 1 FROM payments WHERE sale_id=NEW.sale_id AND id!=NEW.id AND status IN ('PENDING','SUCCESS') AND status!=NEW.status)
   THEN RAISE(ABORT,'Resolve or remove the existing pending/successful payment first') END;
  SELECT CASE WHEN NEW.status='PENDING' AND EXISTS(SELECT 1 FROM work_shifts WHERE id=NEW.shift_id AND closed_at IS NOT NULL)
   THEN RAISE(ABORT,'Pending payment requires an open collection shift') END;
 END;
CREATE TRIGGER owner_payment_conflict_update BEFORE UPDATE ON payments
 BEGIN
  SELECT CASE WHEN NEW.status IN ('PENDING','SUCCESS') AND EXISTS(SELECT 1 FROM payments WHERE sale_id=NEW.sale_id AND id!=NEW.id AND status IN ('PENDING','SUCCESS') AND status!=NEW.status)
   THEN RAISE(ABORT,'Resolve or remove the existing pending/successful payment first') END;
  SELECT CASE WHEN NEW.status='PENDING' AND EXISTS(SELECT 1 FROM work_shifts WHERE id=NEW.shift_id AND closed_at IS NOT NULL)
   THEN RAISE(ABORT,'Pending payment requires an open collection shift') END;
 END;
CREATE TRIGGER owner_payment_sync_insert AFTER INSERT ON payments
 BEGIN UPDATE fuel_sales SET receipt_number=CASE WHEN EXISTS(SELECT 1 FROM payments WHERE sale_id=fuel_sales.id AND status='SUCCESS') THEN COALESCE(receipt_number,'RC-'||hex(randomblob(12))) ELSE NULL END WHERE id IN (NEW.sale_id); END;
CREATE TRIGGER owner_payment_sync_update AFTER UPDATE ON payments
 BEGIN UPDATE fuel_sales SET receipt_number=CASE WHEN EXISTS(SELECT 1 FROM payments WHERE sale_id=fuel_sales.id AND status='SUCCESS') THEN COALESCE(receipt_number,'RC-'||hex(randomblob(12))) ELSE NULL END WHERE id IN (OLD.sale_id,NEW.sale_id); END;
CREATE TRIGGER owner_payment_sync_delete AFTER DELETE ON payments
 BEGIN UPDATE fuel_sales SET receipt_number=CASE WHEN EXISTS(SELECT 1 FROM payments WHERE sale_id=fuel_sales.id AND status='SUCCESS') THEN COALESCE(receipt_number,'RC-'||hex(randomblob(12))) ELSE NULL END WHERE id IN (OLD.sale_id); END;
CREATE TRIGGER owner_receipt_sync AFTER UPDATE OF receipt_number ON fuel_sales
 WHEN (NEW.receipt_number IS NULL AND EXISTS(SELECT 1 FROM payments WHERE sale_id=NEW.id AND status='SUCCESS')) OR
 (NEW.receipt_number IS NOT NULL AND NOT EXISTS(SELECT 1 FROM payments WHERE sale_id=NEW.id AND status='SUCCESS'))
 BEGIN UPDATE fuel_sales SET receipt_number=CASE WHEN EXISTS(SELECT 1 FROM payments WHERE sale_id=fuel_sales.id AND status='SUCCESS') THEN COALESCE(receipt_number,'RC-'||hex(randomblob(12))) ELSE NULL END WHERE id IN (NEW.id); END;
CREATE TRIGGER owner_shift_close BEFORE UPDATE OF closed_at ON work_shifts
 WHEN NEW.closed_at IS NOT NULL AND (EXISTS(SELECT 1 FROM fuel_sales WHERE shift_id=NEW.id AND fueling_status IN ('AUTHORIZED','DISPENSING')) OR EXISTS(SELECT 1 FROM payments WHERE shift_id=NEW.id AND status='PENDING'))
 BEGIN SELECT RAISE(ABORT,'Resolve active fueling and pending payments before closing this shift'); END;
