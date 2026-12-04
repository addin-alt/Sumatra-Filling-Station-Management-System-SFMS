# REST API documentation

Migration 004 does not add any API endpoint or owner-admin webpage. Existing roles, authentication, CSRF and normal workflow restrictions remain. SQLite now synchronizes stock, meters, SALE deductions and receipts for both API writes and trusted owner SQL. Direct owner changes can alter/delete historical transactions; affected reads and reports reflect the current database. Generated financial fields and public allowlists are unchanged. See [DATABASE_DESIGN.md](DATABASE_DESIGN.md) for owner CRUD dependencies.

Base URL: `http://127.0.0.1:5050/api` (configurable port). Vite proxies `/api` during development. JSON success is `{ "data": ... }`; errors are `{ "error": { "message": "..." } }`. PDF/PNG/CSV endpoints return binary/text files. 200 = success; 201 = created; 400 = validation; 401 = sign-in required; 403 = permission/CSRF; 404 = missing; 409 = business conflict; 429 = rate limited; 500 = sanitized unexpected failure.

## Authentication contract
Migration 003 preserves API fields: `total_poisha`, `payment_status`, `confirmed_poisha` and `change_poisha` are derived instead of independently stored. PAID requires a SUCCESS payment; CASH change is tender minus attempted amount; DIGITAL change remains null. Public allowlists, stable references and historical sale fields are unchanged. Existing legacy startup requires explicit local owner-approved migration; there is no HTTP migration endpoint. See [DATABASE_NORMALIZATION.md](DATABASE_NORMALIZATION.md).

For every mutation send JSON, `Content-Type: application/json` and `X-SFMS-Request: 1`. Login returns a staff object and csrfToken; the HttpOnly `sfms_session` cookie stores the random session token. For authenticated mutations also send `X-CSRF-Token` from login or `/auth/me`. Browser fetch uses same-origin credentials. No CORS access is enabled. Cross-site fetch metadata is rejected. Sessions expire after 8 hours and active-account checks run on every protected request. Username matching is case-insensitive; passwords are 10–128 characters.

Roles below: M manager; A attendant; C cashier; S any active staff; Public no account. M does not impersonate A/C for dispensing or settlement.

## All implemented endpoints
| Method | Endpoint | Role | Input / result |
|---|---|---|---|
| GET | /health | Public | status and database readiness |
| POST | /auth/login | Public | username, password → user, csrfToken + cookie; 20 attempts/15 min/IP |
| GET | /auth/me | S | safe user and csrfToken |
| POST | /auth/logout | S | `{}` → revoke current session, clear cookie |
| PATCH | /auth/profile | S | name, current_password, optional password → revoke all own sessions |
| GET | /staff | M | safe staff list |
| POST | /staff | M | name, username, role=ATTENDANT/CASHIER, password, active=0/1 |
| PATCH | /staff/:id | M | name, username, role, active, optional password; revoke sessions; manager uses profile |
| GET | /stations | S | station, fuels, tanks (stock/reserved/available), pumps, nozzles, current shift |
| PATCH | /stations | M | name, address |
| GET | /fuel-types | S | current fuel types and prices |
| POST | /fuel-types | M | name, price_poisha |
| PATCH | /fuel-types/:id | M | name, price_poisha; prior sales retain snapshot |
| GET | /tanks | S | tank list with available/reserved quantities |
| POST | /tanks | M | number, fuel_type_id, capacity_ml; creates empty tank |
| PATCH | /tanks/:id | M | number, unchanged fuel_type_id, capacity_ml; never changes stock |
| GET | /pumps | S | pump list |
| POST | /pumps | M | number |
| PATCH | /pumps/:id | M | number |
| GET | /nozzles | S | nozzles with pump/tank/fuel/price/stock |
| POST | /nozzles | M | number, pump_id, tank_id, state=AVAILABLE/DISABLED |
| PATCH | /nozzles/:id | M | same fields; rejected while IN_USE |
| GET | /shifts | M | all shifts with sales, collection totals, expected cash and difference |
| POST | /shifts | M | opening_cash_poisha |
| POST | /shifts/:id/close | M | closing_cash_poisha; rejects active fueling/pending payment |
| GET | /inventory | M | movements with tank and responsible staff names |
| POST | /inventory | M | tank_id, type=DELIVERY/ADJUSTMENT, signed quantity_ml, reason |
| GET | /sales | S | A sees own sales; M/C see all operational sales |
| GET | /sales/lookup/:reference | M/C | finalized sale and its payment attempts |
| POST | /sales | A | nozzle_id, preset_kind=LITRES/AMOUNT, preset_value in ml/poisha → AUTHORIZED sale |
| POST | /sales/:id/dispense | A owner | cumulative quantity_ml; monotonic and capped; backend computes total |
| POST | /sales/:id/finalize | A owner | `{}`; finalizes saved quantity; idempotent |
| POST | /sales/:id/cancel | A owner | `{}`; only zero-volume active sale; repeat cancellation is safe |
| GET | /payments | M/C | M all; C own attempts, including failed/pending |
| POST | /payments/cash | C | sale_id, tendered_poisha → SUCCESS, change, receipt availability |
| POST | /payments/digital | C | sale_id → PENDING sandbox attempt |
| POST | /payments/:id/resolve | C owner | outcome=SUCCESS/FAILED; local provider generates and backend verifies result |
| GET | /reports | M | optional from/to YYYY-MM-DD, inclusive Dhaka dates; default today |
| GET | /reports/export | M | from/to and kind=sales/collections/inventory/shifts → CSV |
| GET | /public/station | Public | station name/address and fuel name/prices only |
| GET | /public/sales/:reference | Public | explicit public transaction allowlist |
| GET | /public/sales/:reference/qr | Public | PNG QR linking to APP_BASE_URL/transaction/reference |
| GET | /public/sales/:reference/slip.pdf | Public | original unpaid slip; regenerable after payment |
| GET | /public/sales/:reference/receipt.pdf | Public | paid PDF; 409 before successful settlement |

Public endpoints are limited to 120 requests/minute/IP. All API responses use Cache-Control: no-store. PDFs are generated after committed transactions and do not create records.

## Exact input example
Authorize 10.000 L: `{ "nozzle_id": 1, "preset_kind": "LITRES", "preset_value": 10000 }`.
Dispense 0.500 L cumulatively: `{ "quantity_ml": 500 }`.
Tender BDT 1,500.00: `{ "sale_id": 1, "tendered_poisha": 150000 }`.

Money must be whole poisha, quantities whole ml and IDs positive integers. Infrastructure names/reasons have maximum lengths. Price range is 1–1,000,000 poisha/L; capacity, ordinary quantity, cash and preset limits are at most 1,000,000,000 in their stored units. Values outside permitted ranges are rejected. Caller-supplied total, price or fuel references never override authorized sale values.

## Report semantics
Sales filter by finalization time. Collections filter by successful confirmation time; attempts filter by initiation time. Date ranges use `[start 00:00 Dhaka, next day after end 00:00 Dhaka)`. Unpaid in the summary is the current unpaid balance of sales in that selected period. Stock/meter checks show current lifetime ledger reconciliation. Shift list/export is all history, independent of date range. CSV headers explicitly use `_poisha` and `_ml`; text cells beginning with spreadsheet formula prefixes are neutralized.
