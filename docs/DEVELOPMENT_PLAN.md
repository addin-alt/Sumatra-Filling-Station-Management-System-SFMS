# Development plan

1. Inspect the existing repository and all five references; preserve academic history. Record diagram clarifications and revised scope.
2. Create npm workspaces, configuration, portable scripts and dependencies.
3. Build versioned SQLite migrations, constraints, safe initialization and demonstration configuration.
4. Implement scrypt authentication, sessions, permissions and staff administration.
5. Implement station infrastructure, inventory and shift services.
6. Implement persistent dispensing, reservations, locked prices and atomic finalization.
7. Implement public slips, cash settlement, verified local sandbox attempts and paid receipts.
8. Implement database-backed reports, CSV exports and reconciliation.
9. Build responsive public and staff interfaces with every action connected to the API.
10. Execute isolated integration tests, production build/startup checks, PDF and interface verification where tools permit; fix failures.
11. Complete code/API/database guides, user manual, viva guide, traceability and actual test report.

Implementation remains local. No commit, push, deployment or changes to original academic files are authorized.

Final status: essential implementation and documentation are complete. Automated suite: 57 passes, zero failures; production build passed. Owner manually confirmed startup at 5050 and graceful SIGTERM/Control+C cleanup. Outstanding verification is limited to real-browser desktop/mobile layout, physical print/phone QR/LAN access, Windows/Linux execution and load certification. See [PROGRESS.md](PROGRESS.md) and [TEST_REPORT.md](TEST_REPORT.md); do not repeat completed checks without a new reason.

2 December normalization continuation: implemented migration 003 and compatible service queries, with eight added migration tests; latest total is 65 passes and a passing build. Isolated backup migration preserved history and integrity. Operational application is deliberately pending owner approval; ordinary startup will not auto-migrate it. See [DATABASE_NORMALIZATION.md](DATABASE_NORMALIZATION.md) for the audit and exact approval procedure.
