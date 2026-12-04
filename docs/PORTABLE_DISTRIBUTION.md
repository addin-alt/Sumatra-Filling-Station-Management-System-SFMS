# Portable SFMS distribution

## Status and architecture

The Apple Silicon package is built locally with official Node 24.11.1, verified against Node's published SHA-256 file. Windows packaging is defined for a native Windows x64 GitHub Actions runner but has not been executed or verified here. No signing, notarization, or public release has occurred. macOS Gatekeeper may warn about the unsigned app; do not disable security controls. The `.command` launcher is a fallback.

Each archive contains the built frontend, backend, migration SQL, production npm dependencies, official Node runtime, branding, PDF/QR resources, license summary, and launch/stop controls. No npm, compiler, internet connection, or development tools are needed at application startup. Payments and dispensing are simulations.

## Build

Run `npm ci`, `npm test`, and `npm run package:macos` on Apple Silicon macOS, or `npm run package:windows` on Windows x64 with MSVC available. `npm run package:release` is for environments able to build both targets; platform-specific builds are expected. The packaging command fetches only official Node binaries, checks published hashes, installs production dependencies from the lockfile in a temporary staging directory, and emits a ZIP plus `SHA256SUMS.txt` under `releases/`. Release builds require internet; installed packages do not.

## Launch and data

Extract the archive, then double-click `Start SFMS.app` on macOS or `Start SFMS.exe` on Windows. Windows also includes `Start SFMS.bat` as a fallback; the EXE requires the native Windows build. The launchers resolve their resources even if the extracted path contains spaces or Unicode. A bundled Node process starts Express, waits for `/api/health`, and then opens the default browser. Use `Stop SFMS.command` or `Stop SFMS.bat` to terminate it gracefully. Browser closure alone does not stop the server. macOS stores the single database at `~/Library/Application Support/SFMS Portable/sfms.db`, outside its potentially read-only/translocated app bundle. All copies run by one macOS user share this data folder. Windows stores `SFMS/Data/sfms.db` beside each extracted application; keep that folder writable. Subsequent launches preserve all records and passwords. No operational database is included in an archive.

The launcher prefers loopback port 5050. If occupied, it selects another local port and sets the same URL for browser and receipt/QR links. A second launch of the same folder reopens the first instance. Localhost QR links are not reachable from another device without a configured LAN origin. Never point the portable launcher at an existing operational database; its purpose is a fresh install. Existing database migration approval protections remain unchanged.

Windows `Stop SFMS.bat` sends a random-token request over a private local named pipe to the launcher. The launcher then requests shutdown over its private Node parent-child IPC channel and waits for the backend to close HTTP and SQLite. It does not call `TerminateProcess` or expose an HTTP shutdown route. The isolated `npm start` test uses a random test-only stdin token because npm is an intermediate parent that cannot pass Node IPC from the test process.

The CI workflow uses Node 24-compatible official checkout, setup-node and artifact actions. Windows MSVC is initialized from the hosted runner's own Visual Studio installation rather than a JavaScript helper action that still used Node 20 at the time of this correction. Windows-native behavior remains unverified until that workflow completes successfully.

## Troubleshooting and limits

- If the app does not start, check that the whole folder was extracted and that `runtime/node` or `runtime/node.exe` exists. The fallback launcher shows startup errors.
- If the data folder cannot be written, move the extracted folder to a user-writable location.
- On macOS, unsigned/unnotarized applications may require a user-approved first launch through Finder's normal security interface. App Translocation is compatible only when the original extracted folder remains accessible; the direct `.command` fallback uses that folder.
- Windows native launch and execution, offline operation, Finder launch, signing/notarization, and real-browser behavior remain platform-verification items until run on the target systems. No claims of a verified Windows release are made.
