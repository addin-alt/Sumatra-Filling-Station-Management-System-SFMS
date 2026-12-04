import { fail } from './validation.js';
import { setupData, shifts } from './station.js';

// =====================================================
// SECTION: REPORTS AND DHAKA CALENDAR DATES
// =====================================================
export const dhakaDate = () => new Date(Date.now()+6*3600000).toISOString().slice(0,10);
function dateRange(query) {
  const from=query.from || dhakaDate(), to=query.to || from;
  for (const date of [from,to]) if (typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isFinite(Date.parse(date)) || new Date(date).toISOString().slice(0,10) !== date) fail('Use valid YYYY-MM-DD report dates.');
  if (from > to) fail('Start date must not follow end date.');
  return {from,to,start:new Date(`${from}T00:00:00+06:00`).toISOString(),end:new Date(Date.parse(`${to}T00:00:00+06:00`)+86400000).toISOString()};
}
export function report(db,query={}) {
  const range=dateRange(query);
  const sales=db.prepare("SELECT * FROM fuel_sale_details WHERE fueling_status='FINALIZED' AND finalized_at>=? AND finalized_at<? ORDER BY finalized_at DESC").all(range.start,range.end);
  const payments=db.prepare("SELECT p.*,s.slip_number FROM payments p JOIN fuel_sales s ON s.id=p.sale_id WHERE p.attempted_at>=? AND p.attempted_at<? ORDER BY p.id DESC").all(range.start,range.end);
  // Collections use confirmation time, not attempt time; a pending payment can cross midnight.
  const collections=db.prepare("SELECT * FROM payments WHERE status='SUCCESS' AND confirmed_at>=? AND confirmed_at<?").all(range.start,range.end);
  const sum=(rows,key)=>rows.reduce((total,row)=>total+row[key],0);
  const summary={sale_count:sales.length,quantity_ml:sum(sales,'quantity_ml'),sales_poisha:sum(sales,'total_poisha'),
    cash_poisha:sum(collections.filter(p=>p.method==='CASH'),'confirmed_poisha'),digital_poisha:sum(collections.filter(p=>p.method==='DIGITAL'),'confirmed_poisha'),
    unpaid_poisha:sum(sales.filter(s=>s.payment_status==='UNPAID'),'total_poisha')};
  const grouped=new Map();
  for (const sale of sales) {
    const key=`${sale.fuel_name} / ${sale.pump_number} / ${sale.nozzle_number}`;
    const row=grouped.get(key) || {name:key,quantity_ml:0,total_poisha:0,sale_count:0};
    row.quantity_ml+=sale.quantity_ml; row.total_poisha+=sale.total_poisha; row.sale_count++; grouped.set(key,row);
  }
  const setup=setupData(db);
  const inventory=db.prepare(`SELECT i.*,t.number tank_number,u.name staff_name FROM inventory_transactions i
    JOIN storage_tanks t ON t.id=i.tank_id JOIN staff_users u ON u.id=i.staff_id WHERE i.created_at>=? AND i.created_at<? ORDER BY i.id DESC`).all(range.start,range.end);
  const stockChecks=setup.tanks.map(t=>{
    const expected=db.prepare('SELECT COALESCE(SUM(quantity_ml),0) total FROM inventory_transactions WHERE tank_id=?').get(t.id).total;
    return {...t,expected_ml:expected,variance_ml:t.stock_ml-expected,low_stock:t.stock_ml*100 < t.capacity_ml*20};
  });
  const meterChecks=setup.nozzles.map(n=>{
    const expected=db.prepare("SELECT COALESCE(SUM(quantity_ml),0) total FROM fuel_sale_details WHERE nozzle_id=? AND fueling_status='FINALIZED'").get(n.id).total;
    return {number:`${n.pump_number} / ${n.number}`,meter_ml:n.meter_ml,expected_ml:expected,variance_ml:n.meter_ml-expected};
  });
  return {from:range.from,to:range.to,summary,sales,payments,collections,by_nozzle:[...grouped.values()],inventory,stock_checks:stockChecks,meter_checks:meterChecks,shifts:shifts(db)};
}

// =====================================================
// SECTION: SAFE CSV REPORT EXPORTS
// =====================================================
export function reportCsv(data,kind) {
  const options={sales:['slip_number','finalized_at','fuel_name','pump_number','nozzle_number','quantity_ml','price_poisha','total_poisha','payment_status'],
    collections:['id','sale_id','shift_id','method','confirmed_poisha','confirmed_at'],
    inventory:['tank_number','type','quantity_ml','reason','staff_name','created_at'],
    shifts:['id','opened_at','closed_at','opening_cash_poisha','cash_poisha','digital_poisha','expected_cash_poisha','closing_cash_poisha','difference_poisha']};
  if (typeof kind !== 'string' || !Object.hasOwn(options,kind)) fail('Choose sales, collections, inventory or shifts.');
  const columns=options[kind];
  const escape=value=>{ let text=String(value??''); if (/^[=+@\-\t\r]/.test(text) && typeof value !== 'number') text=`'${text}`; return `"${text.replaceAll('"','""')}"`; };
  return [columns.join(','),...data[kind].map(row=>columns.map(key=>escape(row[key])).join(','))].join('\r\n');
}
