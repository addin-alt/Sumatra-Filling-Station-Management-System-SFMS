import { api, setCsrf, money, litres, date, units, slipReference } from './api.js';

// =====================================================
// SECTION: VANILLA APPLICATION STATE AND DOM UTILITIES
// =====================================================
const host = document.querySelector('[data-page-host]');
const state = { user: null, setup: null, station: null, currentSale: null, menuOpen: false };
const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
const clone = id => document.getElementById(id).content.cloneNode(true);
const text = (node, value) => { if (node) node.textContent = value ?? ''; return node; };
const formData = form => Object.fromEntries(new FormData(form));
const route = path => { history.pushState({}, '', path); render(); };
function message(root, value, error = false) {
  const target = $('[data-form-message]', root) || $('[data-work-notice]');
  if (!target) return;
  target.className = value ? `notice ${error ? 'error' : 'success'}` : '';
  target.textContent = value || '';
}
function fillBrands(root = document) {
  $$('.brand', root).forEach(item => item.replaceWith(clone('template-brand')));
  $$('[data-brand]', root).forEach(slot => { slot.replaceChildren(clone('template-brand')); });
}
function mount(templateId) { host.replaceChildren(clone(templateId)); fillBrands(host); return host; }
function moneyOrDash(value) { return value === undefined || value === null ? '—' : money(value); }
function badge(value) { return String(value || '—').replaceAll('_', ' '); }
function safeLink(element, href, enabled = true) { element.href = enabled ? href : '#'; element.hidden = !enabled; }

// =====================================================
// SECTION: PUBLIC PAGE TEMPLATES AND CUSTOMER LOOKUP
// =====================================================
async function publicShell(contentTemplate) {
  const root = mount('template-public-shell');
  $('[data-public-content]', root).replaceChildren(clone(contentTemplate));
  fillBrands(root);
  text($('[data-current-year]', root), new Date().getFullYear());
  $$('[data-route]', root).forEach(link => link.addEventListener('click', event => { event.preventDefault(); route(link.dataset.route); }));
  return root;
}
async function renderHome() {
  const root = await publicShell('template-home');
  const services = $('[data-fuel-services]', root);
  try {
    const result = await api('/public/station');
    state.station = result.station;
    text($('[data-station-address]', root), result.station.address);
    services.replaceChildren();
    for (const fuel of result.fuels) {
      const card = clone('template-home-fuel-card');
      text($('[data-fuel-name]', card), fuel.name);
      text($('[data-fuel-price]', card), `${money(fuel.price_poisha)} / L`);
      services.append(card);
    }
    if (!result.fuels.length) text(services, 'Fuel services are currently unavailable.');
  } catch { text(services, 'Fuel services are temporarily unavailable.'); }
}
async function renderLogin() {
  const root = await publicShell('template-login');
  $('[data-form="login"]', root).addEventListener('submit', async event => {
    event.preventDefault(); const button = $('button', event.currentTarget); button.disabled = true;
    try { const result = await api('/auth/login', formData(event.currentTarget)); setCsrf(result.csrfToken); state.user = result.user; route('/app'); }
    catch (error) { message(root, error.message, true); button.disabled = false; }
  });
}
function saleCard(sale) {
  const card = clone('template-sale-card');
  text($('[data-sale-fuel]', card), `${sale.fuel_name || 'Fuel'} · ${sale.pump_number || '—'} / ${sale.nozzle_number || '—'}`);
  text($('[data-sale-quantity]', card), litres(sale.quantity_ml)); text($('[data-sale-price]', card), money(sale.price_poisha));
  text($('[data-sale-total]', card), money(sale.total_poisha)); text($('[data-sale-time]', card), date(sale.finalized_at || sale.authorized_at));
  const status = $('[data-sale-status]', card); text(status, badge(sale.payment_status)); status.classList.add(sale.payment_status === 'PAID' ? 'good' : 'warn'); return card;
}
function displaySale(root, sale) {
  const result = $('[data-lookup-result]', root) || $('[data-collection-result]', root); if (!result) return;
  result.replaceChildren(); const panel = document.createElement('section'); panel.className = 'panel';
  const heading = document.createElement('h2'); heading.textContent = `Fuel sale · ${sale.slip_number}`; panel.append(heading, saleCard(sale));
  const links = document.createElement('div'); links.className = 'actions';
  const slip = document.createElement('a'); slip.className = 'button secondary'; slip.textContent = 'Download unpaid slip'; slip.href = `/api/public/sales/${sale.slip_number}/slip.pdf`; slip.target = '_blank'; links.append(slip);
  if (sale.payment_status === 'PAID') { const receipt = document.createElement('a'); receipt.className = 'button'; receipt.textContent = 'Download paid receipt'; receipt.href = `/api/public/sales/${sale.slip_number}/receipt.pdf`; receipt.target = '_blank'; links.append(receipt); }
  panel.append(links); result.append(panel);
}
async function renderFind(staff = false) {
  const root = await publicShell('template-find'); const form = $('[data-form="lookup"]', root);
  if (staff) { root.querySelector('.public-content').classList.add('staff-lookup'); }
  form.addEventListener('submit', async event => { event.preventDefault(); try { const reference = slipReference(formData(event.currentTarget).reference); const sale = await api(`/public/sales/${encodeURIComponent(reference)}`); displaySale(root, sale); message(root, 'Transaction found.'); } catch (error) { message(root, error.message, true); } });
}
async function renderTransaction(reference) {
  const root = await publicShell('template-transaction');
  try { const sale = await api(`/public/sales/${encodeURIComponent(reference)}`); text($('[data-transaction-reference]', root), sale.slip_number); $('[data-sale-details]', root).replaceChildren(saleCard(sale)); safeLink($('[data-slip-link]', root), `/api/public/sales/${sale.slip_number}/slip.pdf`); safeLink($('[data-receipt-link]', root), `/api/public/sales/${sale.slip_number}/receipt.pdf`, sale.payment_status === 'PAID'); $('[data-print]', root).addEventListener('click', () => window.print()); }
  catch (error) { message(root, error.message, true); }
}

// =====================================================
// SECTION: ROLE NAVIGATION AND STAFF WORKSPACE
// =====================================================
const navigation = {
  MANAGER: [['','Dashboard'],['station','Station setup'],['fuels','Fuel types & prices'],['tanks','Storage tanks'],['pumps','Pumps & nozzles'],['deliveries','Fuel deliveries'],['inventory','Inventory transactions'],['shifts','Work shifts'],['staff','Staff accounts'],['sales','Fuel sales'],['payments','Payments'],['reports','Reports & reconciliation']],
  ATTENDANT: [['','Dashboard'],['dispensing','Fuel dispensing'],['sales','My fuel sales']],
  CASHIER: [['','Dashboard'],['find','Find fuel slip'],['collect','Collect payment'],['payments','Payment history'],['exceptions','Payment exceptions']]
};
const titles = { station:['Station setup','Public station information and identity.'], fuels:['Fuel types & prices','Prices apply to new authorizations only.'], tanks:['Storage tanks','Monitor capacity and stock reservations.'], pumps:['Pumps & nozzles','Manage physical dispensing points.'], deliveries:['Fuel deliveries','Record traceable stock movements.'], inventory:['Inventory transactions','Review stock movement history.'], shifts:['Work shifts','Open, reconcile and close one shift.'], staff:['Staff accounts','Manage active station staff.'], sales:['Fuel sales','Review authorized and finalized sales.'], payments:['Payments','Review successful and attempted collections.'], reports:['Reports & reconciliation','Actual sales, collections and inventory reports.'], exceptions:['Payment exceptions','Review failed and pending payment attempts.'], find:['Find fuel slip','Retrieve a customer transaction.'], collect:['Collect payment','Collect cash or sandbox digital payments.'], dispensing:['Fuel dispensing','Authorize and save a fueling operation.'], profile:['Profile','Update your own account details.'] };
function navLink(path, label, active) { const link = document.createElement('a'); link.href = `/app${path ? `/${path}` : ''}`; link.dataset.route = `/app${path ? `/${path}` : ''}`; link.className = active === path ? 'active' : ''; link.textContent = label; return link; }
function buildNavigation(root, active) {
  const nav = $('[data-navigation]', root); nav.replaceChildren(); [...(navigation[state.user.role] || []), ['profile','Profile']].forEach(([path, label]) => { const link = navLink(path, label, active); link.addEventListener('click', event => { event.preventDefault(); route(link.dataset.route); }); nav.append(link); });
}
async function ensureUser() { if (state.user) return state.user; try { const result = await api('/auth/me'); state.user = result.user; setCsrf(result.csrfToken); return state.user; } catch { return null; } }
async function renderStaff(path) {
  const user = await ensureUser(); if (!user) { route('/login'); return; }
  const root = mount('template-staff'); text($('[data-role]', root), user.role); text($('[data-user-name]', root), `${user.name} · ${user.role.toLowerCase()}`); buildNavigation(root, path);
  $('[data-action="logout"]', root).addEventListener('click', async () => { try { await api('/auth/logout', {}); } finally { state.user = null; setCsrf(''); route('/login'); } });
  $('[data-menu-toggle]', root).addEventListener('click', () => { state.menuOpen = !state.menuOpen; root.querySelector('.workspace').classList.toggle('menu-open', state.menuOpen); });
  $('[data-menu-close]', root).addEventListener('click', () => root.querySelector('.workspace').classList.remove('menu-open'));
  try { state.setup = await api('/stations'); } catch (error) { message(root, error.message, true); return; }
  await renderStaffPage(root, path || '');
}
function stat(label, value, detail = '') { const card = document.createElement('div'); card.className = 'stat'; card.innerHTML = `<span>${label}</span><strong></strong><small></small>`; text($('strong', card), value); text($('small', card), detail); return card; }
async function renderDashboard(root) {
  const view = clone('template-dashboard'); text($('[data-role-heading]', view), `${state.user.role} WORKSPACE`); const stats = $('[data-dashboard-stats]', view); const setup = state.setup; stats.append(stat('Open shift', setup.shift ? 'OPEN' : 'CLOSED', setup.shift ? `Opening ${money(setup.shift.opening_cash_poisha)}` : 'Manager action required'), stat('Fuel types', setup.fuels.length), stat('Storage tanks', setup.tanks.length), stat('Available nozzles', setup.nozzles.filter(n => n.state === 'AVAILABLE').length));
  const tanks = $('[data-dashboard-tanks]', view); setup.tanks.forEach(tank => { const item = document.createElement('div'); item.className = 'tank-mini'; item.innerHTML = `<div><span></span><strong></strong></div><progress max="100" value="0"></progress>`; text($('span', item), `${tank.number} · ${tank.fuel_name}`); text($('strong', item), litres(tank.available_ml)); $('progress', item).value = tank.capacity_ml ? tank.stock_ml / tank.capacity_ml * 100 : 0; tanks.append(item); });
  const actions = $('[data-quick-actions]', view); (navigation[state.user.role] || []).slice(1, 4).forEach(([path, label]) => { const link = navLink(path, label); link.className = 'button secondary'; link.addEventListener('click', e => { e.preventDefault(); route(link.dataset.route); }); actions.append(link); });
  $('[data-work-content]', root).replaceChildren(view); text($('[data-page-title]', root), 'Dashboard');
}

// =====================================================
// SECTION: MANAGER AND OPERATIONS DATA VIEWS
// =====================================================
const config = {
  station: { endpoint:'/stations', title:'Station setup', description:'This information appears on the public website and transaction documents.' },
  fuels: { endpoint:'/fuel-types', title:'Fuel types & prices', description:'Change prices for future authorizations.' },
  tanks: { endpoint:'/tanks', title:'Storage tanks', description:'Capacity and stock are protected by the backend.' },
  pumps: { endpoint:'/pumps', title:'Pumps & nozzles', description:'Configure pumps and their connected nozzles.' },
  deliveries: { endpoint:'/inventory', title:'Fuel deliveries', description:'Record deliveries or reasoned stock corrections.' },
  inventory: { endpoint:'/inventory', title:'Inventory transactions', description:'Review every stock movement.' },
  shifts: { endpoint:'/shifts', title:'Work shifts', description:'Reconcile cash and protect active operations before closing.' },
  staff: { endpoint:'/staff', title:'Staff accounts', description:'Manage station accounts and role access.' },
  sales: { endpoint:'/sales', title:'Fuel sales', description:'Review actual station sales.' },
  payments: { endpoint:'/payments', title:'Payments', description:'Review cash and sandbox payment attempts.' },
  reports: { endpoint:'/reports', title:'Reports & reconciliation', description:'Reports are calculated from saved business records.' },
  exceptions: { endpoint:'/payments', title:'Payment exceptions', description:'Review pending and failed collections.' }
};
function formFor(path, setup) {
  const forms = {
    station:'<form data-form="station" class="form-grid"><label class="field"><span>Station name</span><input name="name" required></label><label class="field"><span>Station address</span><input name="address" required></label><div data-form-message></div><button class="button">Save changes</button></form>',
    fuels:'<form data-form="fuel" class="form-grid"><label class="field"><span>Fuel type ID (edit existing)</span><input name="id" type="number"></label><label class="field"><span>Fuel name</span><input name="name" required></label><label class="field"><span>Price · BDT/L</span><input name="price" inputmode="decimal" required></label><div data-form-message></div><button class="button">Save fuel type</button></form>',
    deliveries:'<form data-form="inventory" class="form-grid"><label class="field"><span>Destination tank</span><select name="tank_id" data-tank-options required></select></label><label class="field"><span>Movement type</span><select name="type"><option>DELIVERY</option><option>ADJUSTMENT</option></select></label><label class="field"><span>Quantity change · litres</span><input name="quantity" placeholder="1000.000 or -2.000" required></label><label class="field"><span>Delivery reference or correction reason</span><input name="reason" required></label><div data-form-message></div><button class="button">Record stock movement</button></form>',
    shifts:'<form data-form="shift" class="form-grid"><label class="field"><span>Cash · BDT</span><input name="cash" value="0.00" required></label><div data-form-message></div><button class="button" data-shift-submit>Open shift</button></form>',
    staff:'<form data-form="staff" class="form-grid"><label class="field"><span>Name</span><input name="name" required></label><label class="field"><span>Username</span><input name="username" required></label><label class="field"><span>Role</span><select name="role"><option>MANAGER</option><option>ATTENDANT</option><option>CASHIER</option></select></label><label class="field"><span>Password</span><input name="password" type="password" minlength="10" required></label><div data-form-message></div><button class="button">Save staff account</button></form>'
  }; return forms[path] || `<p class="muted">Use the table below to review ${titles[path]?.[0]?.toLowerCase() || 'records'}.</p>`;
}
function rowsFor(path, data) { const rows = Array.isArray(data) ? data : data?.sales || data?.payments || []; return rows; }
function renderRows(root, path, rows) { const head = $('[data-table-head]', root), body = $('[data-table-body]', root); const keys = rows.length ? Object.keys(rows[0]).filter(key => !['id','station_id','staff_id','user_id'].includes(key)).slice(0, 7) : ['status']; head.innerHTML = `<tr>${keys.map(key => `<th>${key.replaceAll('_',' ')}</th>`).join('')}</tr>`; body.replaceChildren(); rows.forEach(row => { const tr = document.createElement('tr'); keys.forEach(key => { const td = document.createElement('td'); const value = row[key]; td.textContent = key.includes('poisha') ? moneyOrDash(value) : key.endsWith('_ml') ? litres(value) : key.endsWith('_at') ? date(value) : badge(value); tr.append(td); }); body.append(tr); }); if (!rows.length) body.innerHTML = '<tr><td colspan="7">No records to display.</td></tr>'; }
async function renderManagement(root, path) { const view = clone('template-management'), detail = config[path] || titles[path] || ['', '']; const item = detail.title ? detail : { title:detail[0], description:detail[1] }; text($('[data-role-heading]', view), `${state.user.role} WORKSPACE`); text($('[data-section-title]', view), item.title); text($('[data-section-description]', view), item.description); $('[data-section-form]', view).innerHTML = formFor(path, state.setup); $('[data-work-content]', root).replaceChildren(view); text($('[data-page-title]', root), item.title); const data = path === 'station' ? [state.setup.station] : await api(config[path].endpoint); renderRows(root, path, rowsFor(path, data)); bindManagementForm(root, path); }
async function bindManagementForm(root, path) { const form = $('[data-form]', root); if (!form) return; if (path === 'station') { form.name.value = state.setup.station.name; form.address.value = state.setup.station.address; } if (path === 'deliveries') { state.setup.tanks.forEach(tank => { const option = document.createElement('option'); option.value = tank.id; option.textContent = `${tank.number} · ${tank.fuel_name}`; $('[data-tank-options]', form).append(option); }); }
  form.addEventListener('submit', async event => { event.preventDefault(); try { const fields = formData(form); let result; if (path === 'station') result = await api('/stations', fields, 'PATCH'); else if (path === 'inventory') result = await api('/inventory', { tank_id:Number(fields.tank_id), type:fields.type, quantity_ml:units(fields.quantity, 3), reason:fields.reason }); else if (path === 'shift') { result = state.setup.shift ? await api(`/shifts/${state.setup.shift.id}/close`, { closing_cash_poisha:units(fields.cash) }) : await api('/shifts', { opening_cash_poisha:units(fields.cash) }); } else if (path === 'staff') result = await api('/staff', fields); else if (path === 'fuel') { const payload = { name:fields.name, price_poisha:units(fields.price) }; result = fields.id ? await api(`/fuel-types/${fields.id}`, payload, 'PATCH') : await api('/fuel-types', payload); } message(root, 'Saved successfully.'); state.setup = await api('/stations'); await renderStaffPage(root, path); } catch (error) { message(root, error.message, true); } }); }

// =====================================================
// SECTION: ATTENDANT DISPENSING AND CASHIER COLLECTION
// =====================================================
async function renderDispensing(root) { const view = clone('template-dispensing'); const nozzles = $('[data-nozzles]', view); state.setup.nozzles.filter(n => n.state === 'AVAILABLE').forEach(n => { const option = document.createElement('option'); option.value = n.id; option.textContent = `${n.pump_number} / ${n.number} · ${n.fuel_name} · ${money(n.price_poisha)}/L`; nozzles.append(option); }); state.setup.tanks.forEach(t => { const row = document.createElement('div'); row.innerHTML = '<span></span><strong></strong>'; text($('span', row), `${t.number} · ${t.fuel_name}`); text($('strong', row), `${litres(t.available_ml)} available`); $('[data-stock-list]', view).append(row); }); $('[data-work-content]', root).replaceChildren(view); text($('[data-page-title]', root), 'Fuel dispensing'); let sale = null;
  $('[data-form="dispense"]', root).addEventListener('submit', async event => { event.preventDefault(); try { const fields = formData(event.currentTarget); sale = await api('/sales', { nozzle_id:Number(fields.nozzle_id), preset_kind:fields.preset_kind, preset_value:units(fields.preset_value, fields.preset_kind === 'LITRES' ? 3 : 2) }); state.currentSale = sale; updateDispense(root); message(root, 'Fuel reserved. Add volume and finish when dispensing is complete.'); } catch (error) { message(root, error.message, true); } });
  $('[data-action="dispense-tick"]', root).addEventListener('click', async () => { if (!sale) return; try { sale = await api(`/sales/${sale.id}/dispense`, { quantity_ml:Math.min(500, sale.reserved_ml - sale.quantity_ml) }); state.currentSale = sale; updateDispense(root); } catch (error) { message(root, error.message, true); } });
  $('[data-action="dispense-finish"]', root).addEventListener('click', async () => { if (!sale?.quantity_ml) return; try { sale = await api(`/sales/${sale.id}/finalize`, {}); state.currentSale = sale; updateDispense(root); message(root, 'Sale saved. Give the customer the unpaid slip.'); } catch (error) { message(root, error.message, true); } }); }
function updateDispense(root) { const sale = state.currentSale; if (!sale) return; text($('[data-dispense-nozzle]', root), `${sale.pump_number || ''} / ${sale.nozzle_number || ''}`); text($('[data-dispense-volume]', root), litres(sale.quantity_ml)); text($('[data-dispense-total]', root), money(sale.total_poisha)); text($('[data-current-sale]', root), sale.fueling_status === 'FINALIZED' ? `Slip: ${sale.slip_number}` : `Reserved: ${litres(sale.reserved_ml)}`); }
async function renderCollection(root) { const view = clone('template-collection'); $('[data-work-content]', root).replaceChildren(view); text($('[data-page-title]', root), 'Collect payment'); $('[data-form="staff-lookup"]', root).addEventListener('submit', async event => { event.preventDefault(); try { const reference = slipReference(formData(event.currentTarget).reference); const sale = await api(`/sales/lookup/${encodeURIComponent(reference)}`); const result = $('[data-collection-result]', root); result.replaceChildren(); result.append(saleCard(sale)); if (sale.payment_status !== 'PAID') { const form = document.createElement('form'); form.className = 'form-grid'; form.innerHTML = '<label class="field"><span>Amount tendered · BDT</span><input name="tendered" inputmode="decimal" required></label><button class="button">Confirm cash payment</button>'; form.addEventListener('submit', async e => { e.preventDefault(); try { const payment = await api('/payments/cash', { sale_id:sale.id, tendered_poisha:units(formData(form).tendered) }); message(root, `Payment recorded. Return ${money(payment.change_poisha)} in change.`); } catch (error) { message(root, error.message, true); } }); result.append(form); } } catch (error) { message(root, error.message, true); } }); }

// =====================================================
// SECTION: ROUTING AND APPLICATION STARTUP
// =====================================================
async function renderStaffPage(root, path) { if (!path) return renderDashboard(root); if (path === 'dispensing') return renderDispensing(root); if (path === 'collect' || path === 'find') return renderCollection(root); if (path === 'profile') { const view = clone('template-profile'); text($('[data-profile-name]', view), state.user.name); $('[data-work-content]', root).replaceChildren(view); text($('[data-page-title]', root), 'Profile'); $('[data-form="profile"]', root).addEventListener('submit', async event => { event.preventDefault(); try { await api('/auth/profile', formData(event.currentTarget), 'PATCH'); state.user = null; route('/login'); } catch (error) { message(root, error.message, true); } }); return; } return renderManagement(root, path); }
async function render() { const path = location.pathname.replace(/\/$/, '') || '/'; if (path === '/') return renderHome(); if (path === '/login') return renderLogin(); if (path === '/find') return renderFind(); if (path.startsWith('/transaction/')) return renderTransaction(decodeURIComponent(path.split('/').at(-1))); if (path === '/app' || path.startsWith('/app/')) return renderStaff(path.split('/')[2] || ''); route('/'); }
document.addEventListener('click', event => { const link = event.target.closest('[data-route]'); if (link && !event.defaultPrevented) { event.preventDefault(); route(link.dataset.route); } });
window.addEventListener('popstate', render); render();
