<!-- SFMS | PROJECT BRANDING -->
<div align="center">
  <img src="frontend/assets/sumatra-logo.png" alt="Sumatra Filling Station logo" width="150" />

  <h1>Sumatra Filling Station Management System</h1>
  <p><strong>SFMS · Fuel Operations, Inventory, Payments & Reporting</strong></p>
  <p>A portable, browser-based management system for filling station operations.</p>

  <a href="https://github.com/addin-alt/Sumatra-Filling-Station-Management-System-SFMS/releases"><img src="https://img.shields.io/badge/Version-1.0.0-176B55?style=flat-square" alt="Project version 1.0.0" /></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/License-MIT-176B55?style=flat-square" alt="MIT License" /></a>
  <img src="https://img.shields.io/badge/Windows-x64-0078D4?style=flat-square&logo=windows&logoColor=white" alt="Windows x64" />
  <img src="https://img.shields.io/badge/macOS-Apple%20Silicon-333333?style=flat-square&logo=apple&logoColor=white" alt="macOS Apple Silicon" />
  <img src="https://img.shields.io/badge/Automated%20tests-74%20passed-176B55?style=flat-square" alt="74 automated tests passed in the reported build" />

  <p><a href="#download--run"><strong>Download & Run</strong></a> · <a href="#features">Features</a> · <a href="#developer-setup">Developer Setup</a> · <a href="#academic-documentation">Diagrams</a> · <a href="#author--supervisor">Author</a></p>

  <img src="frontend/assets/sumatra-station-hero.png" alt="Digitally enhanced illustration of the Sumatra Filling Station exterior" width="100%" />
  <sub>Station exterior image digitally enhanced for presentation.</sub>
</div>

---

## Overview

**Sumatra Filling Station Management System (SFMS)** is a university internship/practicum project designed to streamline day-to-day fuel station operations through a single, integrated web application. It connects station management, fuel dispensing, inventory movements, payment collection, receipt generation and shift reconciliation in a role-based workflow.

The system uses a lightweight relational SQLite database and a straightforward HTML, CSS and JavaScript frontend. Portable distributions are designed to run locally in the user's default browser, without requiring a separately installed Node.js runtime, database server or development environment.

> **Scope:** Fuel dispensing hardware and digital payments are simulated. The system does not connect to physical fuel dispensers or process real digital payments.

## Download & Run

<div align="center">
  <a href="https://github.com/addin-alt/Sumatra-Filling-Station-Management-System-SFMS/releases"><img src="https://img.shields.io/badge/Windows%20x64-Get%20Release-0078D4?style=for-the-badge&logo=windows&logoColor=white" alt="Windows release page" /></a>
  <a href="https://github.com/addin-alt/Sumatra-Filling-Station-Management-System-SFMS/releases"><img src="https://img.shields.io/badge/macOS%20ARM64-Get%20Release-333333?style=for-the-badge&logo=apple&logoColor=white" alt="macOS release page" /></a>
</div>

The project version is **1.0.0**. Both platform launchers have been reported working by the project owner. Public GitHub Release publication and downloadable asset links are not yet confirmed; use the [Releases page](https://github.com/addin-alt/Sumatra-Filling-Station-Management-System-SFMS/releases) to check availability. The source-code ZIP from GitHub's **Code** menu is not the standalone portable package.

| Platform | Intended release archive | Launcher | Local status |
| :--- | :--- | :--- | :--- |
| Windows x64 | `SFMS-Windows-x64.zip` | `Start SFMS.exe` | Startup confirmed by owner |
| macOS Apple Silicon (ARM64) | `SFMS-macOS-Apple-Silicon.zip` | `Start SFMS.app` | Finder startup confirmed by owner |

### One-click startup

1. Download the ZIP for your operating system when available.
2. Extract the entire archive into a writable folder. Do not run the launcher from inside the ZIP.
3. Double-click **Start SFMS.exe** on Windows or **Start SFMS.app** on an Apple Silicon Mac.
4. The launcher starts the local server and opens SFMS in your default browser when ready.
5. Sign in using an initial demonstration account on a fresh installation.

The preferred address is `http://127.0.0.1:5050`. If that port is occupied, the portable launcher can select an available port and open the corresponding address.

| Included in the portable package | Not required from the end user |
| :--- | :--- |
| Platform-specific Node.js runtime | Separate Node.js or npm installation |
| Production application dependencies | VS Code, Git or compilers |
| Prebuilt frontend and Express backend | Manual frontend build |
| SQLite database engine and migrations | SQLite server setup, PostgreSQL or MySQL |
| Local images, PDF and QR generation resources | Docker or virtualization |

The database is created automatically in a writable location on first launch. Subsequent launches preserve records and passwords. Do not delete the application's data directory when updating or moving an installation. Consult the [Portable Distribution Guide](docs/PORTABLE_DISTRIBUTION.md) for the exact data location and safe shutdown instructions for each platform.

**Security and compatibility:** The reported macOS package is unsigned and unnotarized. macOS Gatekeeper or Windows SmartScreen may display security warnings for downloaded applications. Only run trusted packages, verify the published checksum when available, and follow the operating system's normal security prompts. Do not disable system security features. Intel Mac and native Linux portable packages are not part of this distribution target.

Local features are designed for offline use after extraction; a fully network-isolated test has not yet been documented. No real external payment service is included.

## Features

| Module | Capabilities |
| :--- | :--- |
| **Station Management** | Configure station details, fuel types, unit prices, storage tanks, pumps and nozzles. |
| **Staff Management** | Role-based staff accounts, activation, deactivation, profile changes and authorized password resets. |
| **Fuel Dispensing** | Quantity or amount presets, stock reservation, locked unit prices, simulated dispensing and sale finalization. |
| **Inventory** | Fuel deliveries, stock adjustments, transaction history, capacity checks and automatic sale deductions. |
| **Payments** | Cash collection, exact cash change and simulated digital payment attempts with pending, successful and failed outcomes. |
| **Slips & Receipts** | Unique unpaid fuel slips, QR links, payment status, paid receipts, PDF generation and printing. |
| **Work Shifts** | Shift opening and closing, opening and counted cash, reconciliation and cash differences. |
| **Reports** | Sales, collections, inventory and shift reporting, with CSV export. |
| **Database Maintenance** | Direct local SQLite inspection and controlled record editing in VS Code, subject to relational integrity rules. |

## User Roles

| Role | Main responsibilities |
| :--- | :--- |
| **Station Manager** | Configure station resources, manage staff, record deliveries, manage shifts, monitor inventory and review reports. |
| **Fuel Attendant** | Authorize and simulate fuel dispensing, finalize sales and issue unpaid fuel slips. |
| **Cashier** | Retrieve unpaid slips, collect cash or simulated digital payments and issue paid receipts. |
| **Customer** | Search for a fuel slip, check payment status and retrieve, download or print a paid receipt without creating an account. |

The conceptual payment provider is a local simulation, not an additional staff login or real external service.

## Application Workflow

```mermaid
flowchart TD
    A[Manager records fuel delivery and opens shift] --> B[Attendant authorizes fuel sale]
    B --> C[Reserve stock and lock unit price]
    C --> D[Simulate fuel dispensing]
    D --> E[Finalize sale and deduct stock]
    E --> F[Generate unpaid fuel slip and QR]
    F --> G[Cashier retrieves slip]
    G --> H{Payment method}
    H --> I[Cash collection]
    H --> J[Simulated digital payment]
    J --> K{Successful?}
    K -->|No| G
    K -->|Yes| L[Issue paid receipt]
    I --> L
    L --> M[Customer retrieves receipt]
    L --> N[Manager reviews reports and reconciles shift]
```

## Technology Stack

<div align="center">
  <img src="https://img.shields.io/badge/HTML5-E34F26?style=for-the-badge&logo=html5&logoColor=white" alt="HTML5" />
  <img src="https://img.shields.io/badge/CSS3-1572B6?style=for-the-badge&logo=css3&logoColor=white" alt="CSS3" />
  <img src="https://img.shields.io/badge/JavaScript-F7DF1E?style=for-the-badge&logo=javascript&logoColor=black" alt="JavaScript" />
  <img src="https://img.shields.io/badge/Node.js-43853D?style=for-the-badge&logo=node.js&logoColor=white" alt="Node.js" />
  <img src="https://img.shields.io/badge/Express.js-333333?style=for-the-badge&logo=express&logoColor=white" alt="Express.js" />
  <img src="https://img.shields.io/badge/SQLite-003B57?style=for-the-badge&logo=sqlite&logoColor=white" alt="SQLite" />
  <img src="https://img.shields.io/badge/Vite-646CFF?style=for-the-badge&logo=vite&logoColor=white" alt="Vite" />
</div>

| Layer | Technology |
| :--- | :--- |
| Presentation | HTML5, CSS3 integrated into a single master HTML file |
| Client-side logic | Vanilla JavaScript and Fetch API |
| Backend | Node.js and Express.js REST API |
| Database | SQLite through built-in `node:sqlite` |
| Frontend tooling | Vite |
| Security | Session cookies, CSRF protection, scrypt password hashing, Helmet and rate limiting |
| Documents | PDFKit and QRCode |
| Testing | Node.js test runner and frontend template checks |
| Development | VS Code, Git, GitHub |
| Packaging | Platform-specific bundled runtime, native launchers and GitHub Actions workflow |

No React, JSX, ORM, Docker or external database server is required.

## System Architecture

```mermaid
flowchart TD
    U[Manager / Attendant / Cashier / Customer] --> A[Browser interface: HTML5, CSS3, JavaScript]
    A <-->|REST API / JSON| B[Node.js and Express.js]
    B --> C[Authentication and authorization]
    B --> D[Business services and transactions]
    C --> E[(SQLite relational database)]
    D --> E
    D --> F[PDF, QR and CSV generation]
    F --> A
```

Express serves the prebuilt frontend and API in production. Vite is used for development and frontend builds, not required on portable application startup. Money is represented as integer poisha and fuel quantities as integer millilitres, with documented exact rounding. Timestamps are stored in UTC and displayed in Asia/Dhaka.

## Developer Setup

These instructions are for developers working with the **source code**, not users of the portable release.

**Prerequisites:** Git (or the extracted source ZIP), a compatible Node.js installation with npm, and optionally VS Code. The project requires Node.js **24.11.0 or newer**; the existing portable build workflow pins Node.js 24.11.1. Use a supported, security-patched compatible runtime and run the test suite when changing versions.

```bash
# Clone the repository
git clone https://github.com/addin-alt/Sumatra-Filling-Station-Management-System-SFMS.git
cd Sumatra-Filling-Station-Management-System-SFMS

# Install dependencies and start
npm install
npm start
```

Open **[http://127.0.0.1:5050](http://127.0.0.1:5050)** when the server is ready. Stop the development server with `Ctrl+C`.

| Command | Purpose |
| :--- | :--- |
| `npm install` | Install locked project dependencies for development; use `npm ci` for reproducible builds with the lockfile. |
| `npm start` | Start the production-style local server. |
| `npm run dev` | Start the development environment. |
| `npm run build` | Rebuild the frontend after source changes. |
| `npm test` | Run the automated test suite. |
| `npm run migrate` | Run database migrations subject to approval protections. |
| `npm run package:macos` | Build the Apple Silicon portable package in the appropriate environment. |
| `npm run package:windows` | Build the Windows x64 portable package with the required native build tools. |

The source convenience launchers, [`start-mac.command`](start-mac.command) and [`start-windows.bat`](start-windows.bat), are distinct from the standalone portable launchers and require developer prerequisites. See the [Portable Distribution Guide](docs/PORTABLE_DISTRIBUTION.md) for packaging and checksum instructions. The [GitHub Actions workflow](.github/workflows/portable-release.yml) provides a manually triggered native build process.

### Initial demonstration accounts

These are documented **fresh-install defaults**, not credentials for a private operational database. Existing passwords are preserved on restart. Change defaults before using the application with real operational data.

| Staff role | Username | Initial demonstration password |
| :--- | :--- | :--- |
| Station Manager | `manager` | `Manager@12345` |
| Fuel Attendant | `attendant` | `Attendant@12345` |
| Cashier | `cashier` | `Cashier@12345` |

Set optional `DEMO_*_PASSWORD` variables before first initialization if desired. The manager can reset attendant and cashier passwords. There is no public staff registration.

### First transaction walkthrough

1. Sign in as manager, record a fuel delivery (for example, 100 L to T-01) and open a shift.
2. Sign in as attendant, choose an available nozzle and authorize a 1 L fuel preset.
3. Run the dispensing simulation, finalize the sale and retrieve its unpaid slip.
4. Sign in as cashier, search for the slip and collect cash against the actual displayed amount, or use the simulated digital payment workflow.
5. Retrieve the paid receipt from the public lookup page.
6. Review the sales, collections and inventory records, then close the shift with the counted cash.

Fresh databases start with empty tanks and no fabricated sales or collections. Digital collections do not increase expected physical cash.

## Database Design & Management

The development installation uses one persistent operational SQLite file:

```text
backend/data/sfms.db
```

The portable installation may use a separate platform-specific writable data location for that installation. See the [distribution guide](docs/PORTABLE_DISTRIBUTION.md). No private operational database is included in a public release.

The schema contains ten core business entities and two technical support tables. It uses primary and foreign keys, unique and check constraints, transaction boundaries, indexes, generated financial attributes and a derived payment-status view. Historical price and configuration snapshots are retained where necessary for accurate receipts and reporting. The database is 3NF-oriented, with documented intentional exceptions rather than a claim of unconditional full 3NF compliance.

| Core business entity | Responsibility |
| :--- | :--- |
| Fuel Station | Station identity and address |
| Fuel Type | Fuel names and current unit prices |
| Storage Tank | Capacity, fuel assignment and stock |
| Pump | Pump configuration |
| Nozzle | Fuel dispensing and meter records |
| Staff User | Staff identity, roles and authentication |
| Work Shift | Shift timing and cash reconciliation |
| Fuel Sale | Fueling transactions and slip/receipt identifiers |
| Payment | Payment attempts and settlement |
| Inventory Transaction | Deliveries, sale deductions and adjustments |

Technical tables `auth_sessions` and `schema_migrations` support authentication and versioned schema changes. They are not separate conceptual business entities.

### Direct database editing in VS Code

Install the optional **SQLite3 Editor** extension (`yy0931.vscode-sqlite3-editor`) and open the relevant `.db` file. You can inspect tables, run SQL queries and edit permitted records directly. Stop the application before manual database writes. Respect generated columns, foreign keys and dependent-data rules; use the documented maintenance procedures for multi-table corrections.

Startup never resets records. No persistent practice database or automatic backup database is required. An optional explicit backup command remains available; without a recovery copy, destructive changes may be irreversible.

- [Database Design](docs/DATABASE_DESIGN.md)
- [Database Normalization](docs/DATABASE_NORMALIZATION.md)
- [Design Decisions](docs/DESIGN_DECISIONS.md)
- [User Manual](docs/USER_MANUAL.md)

## Frontend Customization

The single authoritative visual source is **[`frontend/index.html`](frontend/index.html)**. All static page designs, templates, visible interface text, integrated CSS, responsive styling and print styles are organized there using searchable uppercase section comments.

| Customize | Source |
| :--- | :--- |
| Headings, buttons, forms, navigation and dashboards | `frontend/index.html` |
| Colors, fonts, spacing and layouts | Integrated `<style>` section in `frontend/index.html` |
| Official logo | `frontend/assets/sumatra-logo.png` |
| Homepage photograph | `frontend/assets/sumatra-station-hero.png` |
| Client-side behavior and routing | `frontend/src/app.js` |
| API requests and formatting helpers | `frontend/src/api.js` |

After changing frontend source, run `npm run build` and refresh the browser. Do not edit generated files under `frontend/dist/`. Rebuild portable archives to distribute frontend changes. See the [Frontend Editing Guide](docs/FRONTEND_EDITING_GUIDE.md).

## Configuration

The source installation uses defaults unless overridden. Copy [`.env.example`](.env.example) to `.env` only when needed. Never commit private configuration.

| Variable | Default / purpose |
| :--- | :--- |
| `PORT` | `5050` — backend port |
| `HOST` | `127.0.0.1` — local binding |
| `FRONTEND_PORT` | `5173` — Vite development port |
| `APP_BASE_URL` | `http://127.0.0.1:5050` — QR link origin |
| `DB_PATH` | Optional database path override; source default is `backend/data/sfms.db` |
| `COOKIE_SECURE` | `false` for local HTTP; `true` with HTTPS |
| `DEMO_MANAGER_PASSWORD` | Optional initial manager password |
| `DEMO_ATTENDANT_PASSWORD` | Optional initial attendant password |
| `DEMO_CASHIER_PASSWORD` | Optional initial cashier password |

The portable launcher manages its local startup configuration. Localhost QR links refer to the scanning device itself; a phone cannot reach a computer's localhost. A trusted LAN demonstration requires an appropriate reachable `APP_BASE_URL`, network binding and access controls. No public production deployment is configured.

## Project Structure

```text
SFMS/
├── .github/workflows/           Portable build workflow
├── backend/
│   ├── database/migrations/     Versioned relational schema
│   ├── data/                    Private local database (created at runtime)
│   ├── src/                     Express server, routes and business services
│   └── tests/                   Backend and integration tests
├── frontend/
│   ├── index.html               Master HTML and integrated CSS
│   ├── assets/                  Logo and homepage image
│   ├── src/                     Vanilla JavaScript and API helpers
│   ├── tests/                   Frontend template tests
│   └── vite.config.js           Frontend build configuration
├── distribution/windows/        Windows launcher source
├── scripts/                     Startup, migration and packaging scripts
├── docs/                        Technical guides and reference documents
├── releases/                    Generated local release archives (ignored by Git)
├── AGENTS.md                    Coding-agent instructions
├── package.json                 Root commands and workspaces
├── package-lock.json            Dependency lockfile
├── LICENSE                      MIT License
└── README.md                    Project overview
```

Dated academic folders are retained separately. Generated builds, local database files, secrets, dependencies and temporary artifacts are excluded from ordinary source tracking.

## Academic Documentation

The following diagram files correspond to the latest dated academic files in the proposed source tree. Original reference documents are retained separately for comparison.

### Entity Relationship Diagram (ERD)

<details>
<summary><strong>View final conceptual ERD — Chen notation</strong></summary>
<br />
<img src="27%20November%202026/SFMS_ERD_Final.png" alt="SFMS entity relationship diagram" width="100%" />
<br />
<a href="27%20November%202026/SFMS_ERD_Final%20.drawio">Editable Draw.io source</a>
</details>

### Use Case Diagram

<details>
<summary><strong>View final use case diagram — UML</strong></summary>
<br />
<img src="27%20November%202026/SFMS_Use_Case_Final.png" alt="SFMS use case diagram" width="100%" />
<br />
<a href="27%20November%202026/SFMS_Use_Case_Final%20%281%29.drawio">Editable Draw.io source</a>
</details>

### Requirement Analysis & References

| Document | Link |
| :--- | :--- |
| Revised academic requirement analysis | [PDF](13%20November%202026/SFMS_Requirement_Analysis_REVISED.pdf) · [Word](13%20November%202026/SFMS_Requirement_Analysis_REVISED.docx) |
| Updated implementation requirements | [PROJECT_REQUIREMENTS.md](docs/PROJECT_REQUIREMENTS.md) |
| Requirement traceability | [REQUIREMENT_TRACEABILITY.md](docs/REQUIREMENT_TRACEABILITY.md) |
| Earlier simplified diagrams and analysis | [Reference folder](docs/reference/) |

The latest academic diagrams are conceptual representations. Final comparison against the current implemented schema and business workflows remains part of academic verification. Further DFDs and other diagrams can be added using the same terminology.

## Technical Documentation

| Guide | Description |
| :--- | :--- |
| [User Manual](docs/USER_MANUAL.md) | Role-based workflows and application usage |
| [API Documentation](docs/API_DOCUMENTATION.md) | REST endpoints and permissions |
| [Code Guide](docs/CODE_GUIDE.md) | Source code organization and business logic |
| [Frontend Editing Guide](docs/FRONTEND_EDITING_GUIDE.md) | Text, image, color and layout customization |
| [Database Design](docs/DATABASE_DESIGN.md) | Relational tables, keys and integrity |
| [Database Normalization](docs/DATABASE_NORMALIZATION.md) | Functional dependencies and derived attributes |
| [Portable Distribution Guide](docs/PORTABLE_DISTRIBUTION.md) | Platform launchers, packaging and troubleshooting |
| [Design Decisions](docs/DESIGN_DECISIONS.md) | Architectural choices and rationale |
| [Development Plan](docs/DEVELOPMENT_PLAN.md) | Implementation roadmap |
| [Test Report](docs/TEST_REPORT.md) | Executed tests and verification limitations |
| [Progress](docs/PROGRESS.md) | Completed and pending implementation work |
| [Viva Guide](docs/VIVA_GUIDE.md) | Academic presentation and examination preparation |
| [Agent Instructions](AGENTS.md) | Project-specific development conventions |

## Testing & Verification

| Verification | Result / status |
| :--- | :--- |
| Latest reported automated test suite | **74 passed, 0 failed** |
| Production frontend build | Passed in the reported build |
| Database integrity and foreign key checks | Passed in the reported build |
| macOS isolated extraction, initialization, restart and shutdown | Passed in the packaging report |
| macOS Apple Silicon one-click startup | Confirmed by project owner |
| Windows x64 one-click startup | Confirmed by project owner |
| Full network-isolated offline testing | Not yet documented |
| Full post-redesign browser workflow, responsive and physical print verification | Pending final documentation/verification |
| Public release publication and download verification | Pending confirmation |

The tests cover authentication, permissions, stock reservation, exact financial calculations, duplicate prevention, payments, receipts, inventory, shift reconciliation, migrations, owner maintenance, persistence and frontend template structure. A passing template test does not replace interactive browser testing.

### Known limitations

- Physical fuel pumps and digital payments are simulated; real external hardware and payment integrations are outside scope.
- Customer accounts, supplier accounting, payroll, credit, partial/mixed payments, configurable discounts or taxes, refunds and financial voids are excluded.
- PDF documents use English/Latin text. Physical printing and cross-device camera/QR behavior require environment-specific verification.
- macOS unsigned/unnotarized distribution and potential Windows security warnings should be considered before wider distribution.

## Troubleshooting

| Issue | Recommended action |
| :--- | :--- |
| Portable launcher does not start | Extract the entire ZIP, verify the platform architecture, check the documented startup messages and consult the distribution guide. |
| Port occupied | Use the URL shown by the portable launcher, or configure an available source-development port. Do not terminate unrelated processes. |
| Source startup cannot locate Node.js | Install a compatible Node.js version and reopen the terminal. This is not required for a portable release. |
| Frontend edits are not visible | Rebuild using `npm run build`, then refresh the browser. |
| No fuel is available | Record a delivery and open a shift before dispensing. |
| Shift cannot close | Resolve active dispensing and pending simulated payments. Unpaid finalized sales may carry forward. |
| Session expired | Reload or sign in again. |
| Forgotten attendant or cashier password | Ask the manager to reset it through Staff Accounts. |
| Database busy | Stop other application instances and database editors before writing. |
| QR code fails on another device | Configure a reachable LAN origin and regenerate the document if appropriate. |

## Supervisor Meetings & Progress Log

| Meeting | Date | Milestone & Decisions | Status |
| :---: | :--- | :--- | :---: |
| **01** | **16 October 2026** | **Orientation & Scope Definition** — Received project orientation; tasked with understanding the domain and proposing candidate project titles. | Done |
| **02** | **30 October 2026** | **Project Acceptance & Systems Analysis** — Supervisor approved the Sumatra Filling Station Management System (SFMS) proposal; assigned comprehensive requirement analysis and use case diagram preparation. | Done |
| **03** | **13 November 2026** | **Use Case Diagram & Requirement Analysis Review** — Presented the documents; supervisor suggested edits and improvements to the use case diagram for the next meeting. | Done |
| **04** | **20 November 2026** | **Revised Analysis & ERD Development** — Presented revised use case diagram and requirement analysis; assigned ERD preparation, which was completed, and a four-week logbook. | Done |

## Author & Supervisor

**Developer and Maintainer**  
Addin · [@addin-alt](https://github.com/addin-alt)

**Academic Supervisor**  
Dr. Md. Shafenoor Amin  
Assistant Professor  
Department of Computer Science and Engineering  
IUBAT — International University of Business Agriculture and Technology

## License

This project is distributed under the [MIT License](LICENSE). Copyright © 2026 Addin.

Bundled third-party runtimes and libraries remain subject to their respective licenses. The source-code license does not automatically grant separate rights to third-party trademarks or imagery.

---

<div align="center">
  <img src="frontend/assets/sumatra-logo.png" width="75" alt="Sumatra logo" />
  <p><strong>Sumatra Filling Station Management System</strong><br />University Internship / Practicum Project · 2026</p>
  <p><a href="https://github.com/addin-alt/Sumatra-Filling-Station-Management-System-SFMS">Repository</a> · <a href="https://github.com/addin-alt/Sumatra-Filling-Station-Management-System-SFMS/releases">Releases</a> · <a href="docs/USER_MANUAL.md">User Manual</a></p>
</div>
