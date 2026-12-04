# SFMS user manual

## Owner database maintenance
The owner has authorized migration 004 and one-time clearing of demonstration transactions. Check [PROGRESS.md](PROGRESS.md) for actual application status. Normal startup afterward uses `npm start`; it does not clear data or create backups. The only operational file is `backend/data/sfms.db`.

To view/edit records: stop SFMS, open the operational file with SQLite3 Editor, execute `PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000;`, select a base table and use its insert/edit/delete controls or SQL query editor. Refresh the grid after saving to see synchronized fields. For a multi-column correction use one UPDATE, optionally inside BEGIN IMMEDIATE/COMMIT; use ROLLBACK to cancel an uncommitted batch. No separate admin webpage or database manager is needed.

Historical sale/payment/inventory edits are allowed for the trusted owner. Deleting a sale also deletes its payments and SALE deduction; deleting a SALE deduction has the same effect. Ledger changes update stock, sales update meters, and payments update receipt availability and derived status. Reports reflect the changed records. Generated total/confirmed/change and the sale-status view are not writable; change source facts instead. Stock/meter edits must use the ledger/sales. FK relationships, tender coverage, capacity, reservations and duplicate-payment checks remain enforced. See [SQL examples and exact dependency rules](DATABASE_DESIGN.md#permanent-owner-edit-behavior).

Normal staff roles and permissions have not changed: the app does not expose owner-only historical CRUD. Staff accounts and existing passwords are preserved during cleanup. Sessions are cleared, so users must sign in again; tanks start at zero after cleanup and the manager records a delivery and opens a shift before new fueling.

## Start the application
Install Node.js 24.11 or later with npm. In the project folder run `npm install`, then `npm start`. Open `http://127.0.0.1:5050`. The first start builds the frontend if needed and creates the local SQLite database. Use `npm run dev` for development at `http://localhost:5173`; the API runs at port 5050. Stop with Ctrl+C before unplugging the drive.

For this existing checkout, dependencies and the production build are already present: use `npm start` without reinstalling. If Node is unavailable on this Mac's normal PATH:

```sh
cd /Volumes/ASSD512/SFMS
export PATH="$PWD/.temp/node-v24.11.1-darwin-arm64/bin:$PATH"
npm start
```

The local runtime path is only a fallback for this checkout. PORT defaults to 5050 and remains configurable in `.env`; QR URLs follow PORT unless APP_BASE_URL is explicitly set. Rebuild with `npm run build` after frontend source edits.

## Stop safely
Press Control+C in the terminal that launched SFMS. Wait for `SFMS stopped. HTTP server and SQLite closed.` and the shell prompt before closing the terminal or disconnecting the SSD. SIGTERM to the current SFMS process ID printed at startup is an alternative; do not reuse an old PID. Development also closes its watchers and backend child. The owner verified both SIGINT and SIGTERM, no orphaned server, and release of port 5050. Stopping the server preserves saved fueling progress; it does not perform business shift reconciliation automatically.

## First sign-in
These are **local demonstration accounts**, initialized only once:

| Role | Username | Initial password |
|---|---|---|
| Station Manager | manager | Manager@12345 |
| Fuel Attendant | attendant | Attendant@12345 |
| Cashier | cashier | Cashier@12345 |

Optional `DEMO_MANAGER_PASSWORD`, `DEMO_ATTENDANT_PASSWORD` and `DEMO_CASHIER_PASSWORD` in `.env` override first-run passwords. Setting them after initialization does not reset accounts. Staff use Profile to change their own password; the manager can reset attendant/cashier passwords in Staff Accounts. Demonstration passwords are documented for local evaluation, not intended for Internet deployment.

Existing operational database note: manager and cashier still matched these initial passwords during read-only verification. The attendant password has already changed, so `Attendant@12345` applies only to a fresh default database. Use the current attendant password or have the manager reset it through Staff Accounts if required. This development session did not reset any password or operational record.

## Manager: prepare the station
1. Select Staff login, sign in as manager and review Dashboard. New databases intentionally show no sales or collections.
2. Open Station setup. Save the station name and address used on public pages and documents.
3. Open Fuel types & prices. Edit existing demonstration prices or add a fuel type. Prices are fictional, not current regulated prices. Changes affect new authorizations only.
4. Open Storage tanks. Review capacity, current and reserved stock. Add a tank or edit its number/capacity. Its fuel type is permanent; create a new tank if needed. A new tank starts empty.
5. Open Pumps & nozzles. Add/edit pumps, add nozzles and choose their supplying tank. AVAILABLE permits fueling; DISABLED prevents new fueling. In-use nozzles cannot be edited.
6. Open Fuel deliveries. Select a tank, choose Fuel delivery, enter litres and a delivery reference. For a quick demo, deliver 100.000 litres to T-01. The system rejects capacity overflow.
7. For a correction, choose Authorized stock adjustment, enter a signed difference (for example `-2.000`) and a reason. The system protects fuel reserved for active operations. Corrections remain in Inventory transactions.
8. Open Work shifts, enter opening cash, then Open shift. Only one station shift can be open.

## Manager: staff, reports and closing
- Staff accounts: create ATTENDANT/CASHIER users with unique usernames and passwords of 10–128 characters. Edit account names, usernames, roles and active status, or enter a new password to reset. Leave password blank to retain it. Saving revokes existing sessions. Resolve the staff member's active fueling/pending payments before deactivation or role changes.
- Fuel sales: inspect all operations, PAID/UNPAID filters and transaction links. Finalized quantities/prices cannot be edited.
- Payments: inspect all cash and sandbox attempts, including FAILED/PENDING. The initiating cashier resolves a pending sandbox attempt through Collect payment.
- Reports & reconciliation: choose inclusive Dhaka dates. Review sales by fuel/nozzle, cash/digital collection totals, inventory movements, stock and meter comparisons and shift cash differences. Export source records as CSV. CSV money is in poisha and quantity is in ml, as the column names state. Shift export always contains all shift history.
- Dashboard: today's finalized sales, litres, confirmed collections, today's unpaid sales, tank stock and current shift come from the database. Stock below 20% capacity is flagged.
- Work shifts: count physical cash. Expected cash = opening cash + successful cash collections. Digital payments are excluded. Enter counted cash and close the shift; confirm the dialog. The difference is retained. Active fueling or PENDING payment prevents closing. Unpaid finalized bills can carry to the next shift.

## Attendant: dispense fuel and issue the unpaid slip
1. Sign in as attendant. Dashboard shows the active shift, available nozzles and personal activity.
2. Open Fuel dispensing. Select an available nozzle. The selection shows its pump, fuel and current price; stock availability is listed beneath the form.
3. Choose Quantity in litres or Maximum amount in BDT, enter a preset and click Start fueling. The backend locks the price and reserves the preset volume. An amount preset floors volume to whole millilitres, so its final charge can be slightly below the preset amount.
4. Click Run simulation for automatic half-litre steps, or Add 0.500 L to advance manually. The last step is capped at the remaining preset. The meter displays saved quantity and backend-calculated amount.
5. Click Stop fueling to pause. Wait for an in-flight update to finish before finalizing. You may finish at a smaller quantity than the preset.
6. Click Finish fueling and save sale. The system creates the sale and UNPAID slip, deducts stock once, updates the nozzle meter and releases the nozzle and unused reservation.
7. Select Unpaid slip to open the PDF. Use the browser's download or print controls. View transaction opens the public status page. Give the reference or QR slip to the customer.
8. My fuel sales lists your operations and saved slips.

If interrupted, return to Fuel dispensing. Recover or switch an active operation selects its persisted meter and locked price. Browser closure stops automatic steps; saved quantity remains. Cancel unused reservation is available only at zero quantity. A sale containing dispensed fuel must be finalized. If an attendant cannot access their account, the manager can reset their password; historical responsibility stays with that attendant.

## Cashier: cash settlement
1. Sign in as cashier and open Find fuel slip or Collect payment.
2. Enter the entire `SF-...` reference, or paste the URL decoded from the QR code. Camera scanning inside SFMS is not implemented. Manual lookup is always available.
3. Review fuel, litres, locked unit price, original total and current PAID/UNPAID status. The manager must have opened a collection shift.
4. Under Cash payment enter the amount tendered in BDT. The change preview updates automatically.
5. Click Confirm cash payment. Insufficient cash is rejected. On success, return the stated change and retrieve the Paid receipt.
6. A paid sale cannot be collected again. Receipt viewing/reprinting does not post another payment or change fuel stock.

## Cashier: simulated digital payment
1. Retrieve an unpaid sale and choose Start sandbox payment.
2. The attempt starts as PENDING. No real money is transferred. Never enter card numbers, bank credentials or payment passwords.
3. Choose Simulate failure to demonstrate a failed provider response. The bill remains UNPAID; the failed attempt stays in history. Start another attempt to retry.
4. Choose Simulate success to demonstrate a successful provider response. The backend checks the saved reference, expected amount and sale state before recording success and issuing the receipt reference.
5. A pending attempt blocks new cash or digital collection. If interrupted, retrieve the same slip. The initiating cashier can finish resolving it; Payment exceptions also lists pending/failed attempts.
6. Repeated identical confirmation is safe. Conflicting confirmations are rejected. Digital receipts clearly say SANDBOX SIMULATION.

## Customer: retrieve and print
1. Visit Home and choose Find fuel slip, or scan the printed QR with your phone's camera.
2. Enter the full reference or paste its QR link. No registration is required.
3. Review UNPAID/PAID status and original quantity/price. If unpaid, take the slip to the cashier; customers cannot independently mark it paid.
4. Once settled, refresh the page to see the existing paid receipt. Open its PDF to save or print, or use Print this page.
5. Keep the reference private. Anyone with the complete reference can view that transaction, but public pages exclude internal IDs and staff details.

## Profile and logout
Every staff role has Profile. Enter your name, current password and optionally a new password. Saving revokes all your sessions; sign in again. Logout revokes the current session. Sessions also expire after eight hours.

## Common operational messages
| Message | Action |
|---|---|
| No open shift | Ask the manager to open a shift. |
| Not enough unreserved fuel | Use a smaller preset, finish another active operation or record a real demonstration delivery. |
| Nozzle unavailable | Select another nozzle or finish its active operation. |
| Pending payment | Resolve the original attempt before another collection or shift close. |
| Dispensed fuel cannot be cancelled | Stop and finalize the saved quantity. |
| Session expired / security token expired | Reload and sign in again. |
| Print/download failed | Retrieve the same slip/receipt again; no new transaction is needed. |
| Stock discrepancy | Check Inventory transactions and Reports. Record an authorized correction with a reason if appropriate. |

## QR links on another device
`localhost` points to the scanning device itself. For a trusted LAN demo, set `HOST=0.0.0.0` and `APP_BASE_URL=http://YOUR-COMPUTER-LAN-IP:5050` in `.env`, allow the port through your firewall and restart. Both devices must reach that address. In development, the QR base can instead point to the accessible frontend port 5173. Restrict exposure to the intended demo network; this project has not been deployed or Internet-hardened.

## Single database policy
Do not create practice databases or backups for ordinary maintenance. Use the one operational file through VS Code. Existing backup files from earlier work are not active databases. The one-time authorized cleanup command is not a normal startup step; do not repeat it to begin another demonstration.
