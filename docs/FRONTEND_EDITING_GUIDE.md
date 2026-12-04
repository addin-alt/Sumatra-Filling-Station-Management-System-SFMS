# SFMS Frontend Editing Guide

The frontend is organized so the visible design can be edited by opening [frontend/index.html](../frontend/index.html) in VS Code. It is HTML5 with integrated CSS3 and separate vanilla JavaScript. The backend API, authentication rules and normalized SQLite database are unchanged.

## SECTION: OFFICIAL SUMATRA BRAND ASSETS

Edit the favicon, logo image references and logo sizing variables in the first `<style>` block. Keep `id="station-logo"` and `--station-logo-pdf-size` because PDF generation reads them.

Example: `<img class="station-logo" src="/assets/sumatra-logo.png" alt="Sumatra Filling Station logo">`

## SECTION: COMPLETE INTEGRATED APPLICATION STYLES

All application CSS is inside `#application-styles`. Search for `SECTION: DESIGN TOKENS`, `SECTION: PUBLIC WEBSITE`, `SECTION: STAFF WORKSPACE`, `SECTION: FORMS`, `SECTION: TABLES`, and `SECTION: RESPONSIVE AND PRINT` to change colors, spacing, typography, mobile navigation or print output.

Example: `:root { --green:#176852; --dark:#123c36; --border:#dce4df; }`

## SECTION: SHARED MARKUP TEMPLATES

The `template-brand`, `template-public-shell`, `template-home`, `template-login`, `template-find` and `template-transaction` templates contain the public website, staff login, customer lookup and slip/receipt markup. Edit headings, descriptions, labels, buttons and image references here. Dynamic values use `data-*` hooks.

## SECTION: STAFF WORKSPACE TEMPLATES

The `template-staff`, `template-dashboard`, `template-management`, `template-dispensing`, `template-collection` and `template-profile` templates contain the manager, attendant and cashier layouts. Sidebar labels are in `template-staff`; page headings, form labels and table headings are in the corresponding page template.

Example: `<label class="field"><span>Station name</span><input name="name"></label>`

## SECTION: DYNAMIC DATA TEMPLATES

Use `template-sale-card`, `template-empty` and the `data-table-*` hooks for records returned by the API. JavaScript may populate values and rows, but complete page layouts and user-facing static copy belong in HTML templates.

## SECTION: SEPARATE VANILLA JAVASCRIPT ENTRY

[frontend/src/app.js](../frontend/src/app.js) handles routing, event listeners, API requests and dynamic values. [frontend/src/api.js](../frontend/src/api.js) contains authenticated requests and exact money/litre formatting. Add behavior by binding a `data-form` or `data-action` already declared in HTML. Keep business rules in the Express services.

Example: `document.querySelector('[data-form="login"]').addEventListener('submit', handleLogin);`

## Safe customization workflow

1. Edit the relevant HTML template or CSS section in [frontend/index.html](../frontend/index.html).
2. Add behavior to [app.js](../frontend/src/app.js) only when the change needs dynamic data or interaction.
3. Run `npm test` and `npm run build`.
4. Use `npm run dev` for a local visual check. Do not edit or reset [backend/data/sfms.db](../backend/data/sfms.db) for frontend work.

The production build serves one HTML document at the Express root and preserves the existing `npm run dev`, `npm run build` and `npm start` commands.
