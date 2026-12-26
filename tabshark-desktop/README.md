# TabShark Desktop

The desktop version of TabShark: open `.pcap` and `.pcapng` capture files and inspect every packet, layer, field and byte. It runs entirely on your device. Nothing is uploaded.

It is the same application as the web version, packaged with Electron, plus:

- **Native Open dialog** (File > Open capture, or Ctrl/Cmd+O).
- **File association**: double-click a `.pcap`, `.pcapng` or `.cap` file and TabShark opens it.
- **One window**: opening another capture while TabShark is running reuses the window.
- **Application menu** with Open, Load sample, Close, Zoom, Full screen and Help.
- Captures are read on the device and never uploaded. The app talks to `tabshark.cv` only for the account: sign-in, the plan, the count of captures a day (it sends the file size) and the signature on a report (it sends a hash).
- **The same plans as the site**, and links between the two (see below). Without a connection the last plan read stays valid for 24 hours.

## Requirements

- Node.js 18 or newer (20 recommended) and npm.
- To build an installer for an operating system, build on that operating system.

## Run

```bash
npm install
npm start
```

To open a capture straight from the command line:

```bash
npm start -- samples/tabshark-sample.pcap
```

## Build installers

```bash
npm run dist          # current operating system
npm run dist:win      # Windows: installer (NSIS) and portable .exe
npm run dist:mac      # macOS: .dmg
npm run dist:linux    # Linux: AppImage and .deb
```

Files are written to `dist/`. The installers register the `.pcap`, `.pcapng` and `.cap` file associations.

Notes:
- The builds are unsigned. Windows SmartScreen and macOS Gatekeeper will warn the first time. Code signing needs a certificate, which this project does not include.
- `package.json` pins Electron 33. Update it with `npm install electron@latest --save-dev` before publishing a release.

## How it is organized

```
main.js        Main process: window, native dialog, file association, menu
preload.js     The only bridge to the page (4 members, no Node access)
src/           The application page
  index.html   Page (logo and fonts are embedded)
  styles.css   Styling
  app.js       Capture reader, dissector, filter engine, UI
  desktop.js   Connects the page to the native shell
  gate.js      The plan in front of every file, button and tool
  seal.js      The verification code on reports (qr.js draws it)
build/         Icons
samples/       Two test captures (pcap and pcapng, same 27 packets)
```

### The plan, and the link with the site

- The server decides. `src/plan.js` reads `/v1/entitlements`; anything it does not name as open stays locked, and an unknown plan opens nothing.
- Free: one capture a day up to 5 MB, and the file's name, size, packet count and duration only. The sample needs a plan too.
- Every capture is counted by `/v1/app/capture` on the account, so the site and the app share one daily count. What was opened offline is kept in `ts.app.pending` and counted at the next connection.
- The account page reads `/v1/app/home`: what is left today, the renewal date, the invite link, and the site pages the plan opens.
- `tabshark://open`, `tabshark://account`, `tabshark://plans`, `tabshark://refresh` (read the plan again) and `tabshark://tool/<id>` open the app from the site. `LINK_RE` in `main.js` is the whole list; anything else is ignored.

### What each plan adds inside the app

- Any paid plan: **Evidence sheet** (`src/pack-evidence.js`): file SHA-256, case details, marked and noted packets, saved as HTML or JSON.
- Pro: **Watch rules** (`src/pack-watch-rules.js`): saved filters checked every time a capture is opened. Follows the `compare` capability unless the service sends `rules`.
- Student: **Packet quiz** (`src/pack-lab-quiz.js`): questions made from the open capture. Follows the `lab` capability unless the service sends `quiz`.
- `src/plans-page.js` compares the plans, `src/plan.js` decides what is open, and `src/shell.js` with `src/shell.css` order and style the window.

## Security

- The page runs with `contextIsolation` and `sandbox` on, and `nodeIntegration` off.
- A Content Security Policy blocks remote scripts, and allows connections only to the account service.
- The window never navigates away from the local page. `https` links open in your default browser.
- Captures are read by the main process and handed to the page as bytes. Files over 1.5 GB are refused, because the page loads the whole capture into memory.

## Limits

Same as the web version: no TCP stream reassembly, TLS is summarized not decrypted, and HTTP/2 and QUIC appear as plain TCP or UDP.

## Author

Khaled Ahmed Abdel Razek: [linkedin.com/in/khaled-ahmed-241002386](https://www.linkedin.com/in/khaled-ahmed-241002386)

## Arabic and language choice

On first launch the app asks for a language (English or Arabic). The choice is saved and can be switched from the top bar. The menu and the update screen follow it. Packet data, field names and protocol names stay in English.

## Mandatory updates (Microsoft Store build)

The Store build checks Microsoft Store before it opens. If a newer version exists, the app shows an update screen with the logo, in the chosen language, and a button that opens the Store page. It does not open until it is updated. If the check fails (offline, Store error), the app stays closed and offers a retry. This applies only to the Store package, not to the plain installer builds.

Tests: `npm test` (language, update screen, Store check logic). The Windows workflow also builds the native Store helper and runs a real Electron smoke test.
