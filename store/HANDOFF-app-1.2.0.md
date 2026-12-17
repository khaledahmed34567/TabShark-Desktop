# Handoff: TabShark app 1.2.0 on the new backend (branch app-new-backend)

State at this handoff: the app is synced to the live tabshark.cv web app, points at
https://api.tabshark.cv, sends the desktop client header instead of a captcha, boots clean in real
Electron, and the tool test suite is 123 pass / 8 fail. Nothing is pushed.

## What is in the branch

- `tabshark-desktop/src/` is the live web app (174 scripts, styles.css, i18n.css, the new
  design94.css, info-content.js from the site root). Desktop-only files kept: desktop.js,
  desktop-tools.js, desktop-tools2.js, inapp-pages.js.
- The shell (`src/index.html`) is the live app.html with the web-only parts removed: the
  `<base href="/app/">`, mobile-gate.js, sw-register.js and the Turnstile script. CSP allows one
  API host, api.tabshark.cv. The desktop bootstrap order is i18n.js, inapp-pages.js,
  desktop-tools.js, desktop-tools2.js.
- `src/cloud-config.js` holds the one host constant (`TS_API_BASE`), the client header
  (`X-TS-Client: desktop`) and the exact paths it is sent on.
- `src/account.js` carries a three-line desktop delta: `desktopClient()`, a `window.fetch` wrapper
  that adds the header only on those paths, `tsTarget()`/`tsBody()` skipping the captcha, and
  `rateMsg()` turning a 429 into "Too many requests. Try again in a while." in both languages.
  Re-apply this delta after re-syncing account.js from the site once the OTP client lands there.
- Version 1.2.0 in package.json; Store "What's new" text in `store/release-notes-1.2.0.md` (EN + AR).
- `tests/RETIRED.md` records the two retired tool entries and where their behaviour lives now.

## The 8 open test failures (all cell formats, none in account/i18n/shell)

1. `tests/conflicts-tool.test.js` - in Arabic the tool has its own words and its cells stay
   addresses and numbers: asserts exact column translation indexes; the new pack moved them.
2. `tests/icmp-errors-tool.test.js` - same shape.
3. `tests/ipv6-ext-tool.test.js` - in Arabic the header names are Arabic and the cells stay numbers.
4. `tests/mld-tool.test.js` - same shape.
5. `tests/neighbors-tool.test.js` - same shape.
6. `tests/dhcp6-tool.test.js` - "a solicit, advertise, request and reply land on one transaction
   line": the live tool is now "DHCPv6 addresses and lifetimes" with columns Client, Address,
   Preferred / valid, DNS servers, Outcome. The old assertions (transaction id `0x123456` in row[0],
   message count 4 in row[2]) describe a table that no longer exists.
7. `tests/dhcp6-tool.test.js` - "two transactions stay apart, and the status a server sent is kept":
   same redesign; the live row carries "3600s / 7200s" where the test expects the number 2.
8. `tests/dhcp6-tool.test.js` - in Arabic the tool has its own words and its cells stay ids,
   addresses and numbers: same redesign.

Settle each by reading the pack, then update the expectation only where the live rendering is
intended. If one turns out to be an unintended regression in the live code, report it, do not paper
over it.

## Also open

- The toolbar "Features" label (id btn-info) is untranslated in Arabic; the i18n test catches it.
  The old shell's equivalent button passed the same test, so trace the translation path before
  changing anything.
- The live site has the same untranslated label, and its /app/info-content.js 404s (the file is at
  the site root). Both were reported to the site lane.
- Blocked on: the GitHub PAT approval (push -> CI builds the .appx on windows-latest -> Partner
  Center upload), and the accounts lane landing the OTP activation client on the site so the app
  can carry the same flow.
