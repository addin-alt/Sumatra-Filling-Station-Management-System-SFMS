import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { JSDOM } from 'jsdom';

const root = resolve(import.meta.dirname, '..');
const html = readFileSync(resolve(root, 'index.html'), 'utf8');
const dom = new JSDOM(html);
const document = dom.window.document;

// =====================================================
// SECTION: SINGLE DOCUMENT ARCHITECTURE TESTS
// =====================================================
test('single HTML document has one authoritative page host and no React root', () => {
  assert.equal(document.querySelectorAll('[data-page-host]').length, 1);
  assert.equal(document.querySelector('#root'), null);
  assert.equal(html.includes('react'), false);
  assert.equal(html.includes('jsx'), false);
});

test('public homepage template contains editable headings, copy and actions', () => {
  const template = document.querySelector('#template-home');
  assert.ok(template);
  assert.equal(template.content.querySelector('h1').textContent, 'Fueling Your Journey Forward.');
  assert.equal(template.content.querySelector('.eyebrow').textContent, 'FUEL FOR YOUR EVERYDAY JOURNEY');
  assert.ok(template.content.querySelector('[data-station-address]'));
  const find = document.querySelector('#template-public-shell').content.querySelector('.public-header [data-route="/find"]');
  const login = template.content.querySelector('[data-route="/login"]');
  assert.equal(find.textContent, 'Find a Fuel Slip');
  assert.equal(login.textContent, 'Staff Sign In / Login');
  assert.ok(find.classList.contains('public-action') && login.classList.contains('public-action'));
});

test('homepage uses the supplied local image and dynamic fuel-service cards', () => {
  const home = document.querySelector('#template-home').content;
  const photo = home.querySelector('.home-hero-image img');
  assert.equal(photo.getAttribute('src'), '/assets/sumatra-station-hero.png');
  assert.ok(existsSync(resolve(root, 'assets/sumatra-station-hero.png')));
  assert.ok(home.querySelector('[data-fuel-services]'));
  assert.ok(document.querySelector('#template-home-fuel-card').content.querySelector('[data-fuel-price]'));
  assert.equal(home.querySelector('#home-receipt-heading').textContent, 'Your Fuel Receipts, Made Simple.');
  assert.ok(home.querySelector('.home-receipt [data-route="/find"]'));
  assert.equal(home.querySelectorAll('.station-logo').length, 0);
});

test('staff login template contains editable form labels and fields', () => {
  const template = document.querySelector('#template-login');
  assert.ok(template.content.querySelector('h2').textContent.includes('Staff Sign In'));
  assert.deepEqual([...template.content.querySelectorAll('label span')].map(node => node.textContent), ['Username', 'Password']);
});

test('manager navigation exposes every management destination', () => {
  const source = readFileSync(resolve(root, 'src/app.js'), 'utf8');
  for (const label of ['Station setup', 'Fuel types & prices', 'Storage tanks', 'Pumps & nozzles', 'Fuel deliveries', 'Inventory transactions', 'Work shifts', 'Staff accounts', 'Fuel sales', 'Payments', 'Reports & reconciliation']) assert.match(source, new RegExp(label.replace(/[&]/g, '\\&')));
});

test('attendant and cashier operations are represented in HTML templates', () => {
  assert.match(document.querySelector('#template-dispensing').innerHTML, /Fuel dispensing|Authorize fueling|Finish fueling/);
  assert.match(document.querySelector('#template-collection').innerHTML, /Find slip|collect payment|Amount tendered/);
});

test('customer slip and receipt markup remains editable in the document', () => {
  const template = document.querySelector('#template-transaction');
  assert.ok(template.content.querySelector('[data-slip-link]'));
  assert.ok(template.content.querySelector('[data-receipt-link]'));
  assert.ok(template.content.querySelector('[data-print]'));
});

test('dynamic components use HTML templates rather than page markup generated in JavaScript', () => {
  for (const id of ['template-brand', 'template-public-shell', 'template-dashboard', 'template-management', 'template-sale-card', 'template-empty']) assert.ok(document.querySelector(`#${id}`));
  const app = readFileSync(resolve(root, 'src/app.js'), 'utf8');
  assert.ok((app.match(/clone\('/g) || []).length >= 8);
});

test('all application CSS is inside the authoritative style section', () => {
  const style = document.querySelector('#application-styles');
  assert.ok(style.textContent.includes(':root'));
  assert.ok(style.textContent.includes('.workspace'));
  assert.ok(style.textContent.includes('@media print'));
  assert.equal(document.querySelector('link[rel="stylesheet"]'), null);
});

test('official Sumatra logo is available in favicon, brand and page templates', () => {
  assert.equal(document.querySelector('#station-logo').getAttribute('href'), '/assets/sumatra-logo.png');
  assert.ok(existsSync(resolve(root, 'assets/sumatra-logo.png')));
  const logos = [...document.querySelectorAll('template')].reduce((count, template) => count + template.content.querySelectorAll('img[src="/assets/sumatra-logo.png"]').length, 0);
  assert.ok(logos >= 2);
});

test('forms and tables are declared in HTML for dynamic data binding', () => {
  const forms = [...document.querySelectorAll('template')].reduce((count, template) => count + template.content.querySelectorAll('form').length, 0);
  const tables = [...document.querySelectorAll('template')].reduce((count, template) => count + template.content.querySelectorAll('table').length, 0);
  assert.ok(forms >= 5); assert.ok(tables >= 2);
  assert.ok(document.querySelector('#template-management').content.querySelector('[data-table-head]'));
});

test('vanilla JavaScript entry is separate and uses existing API helper', () => {
  assert.equal(document.querySelector('script[type="module"]').getAttribute('src'), '/src/app.js');
  const app = readFileSync(resolve(root, 'src/app.js'), 'utf8');
  assert.match(app, /from '\.\/api\.js'/);
  assert.match(app, /\/auth\/login/);
  assert.match(app, /\/sales\/\$\{sale\.id\}\/finalize/);
});

test('HTML contains searchable customization sections', () => {
  for (const heading of ['OFFICIAL SUMATRA BRAND ASSETS', 'COMPLETE INTEGRATED APPLICATION STYLES', 'SHARED MARKUP TEMPLATES', 'STAFF WORKSPACE TEMPLATES', 'DYNAMIC DATA TEMPLATES', 'SEPARATE VANILLA JAVASCRIPT ENTRY']) assert.match(html, new RegExp(heading));
});

test('React and JSX source files are removed from the frontend', () => {
  for (const path of ['src/App.jsx', 'src/main.jsx', 'src/components/Common.jsx', 'src/pages/Public.jsx', 'src/styles.css']) assert.equal(existsSync(resolve(root, path)), false, path);
});

test('responsive and print selectors remain available for direct editing', () => {
  const css = document.querySelector('#application-styles').textContent;
  assert.match(css, /@media\s*\(max-width/);
  assert.match(css, /@media print/);
  assert.match(css, /\.menu-toggle/);
});
