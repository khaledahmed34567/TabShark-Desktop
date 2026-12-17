# Overnight work log, 17 Dec 2026 from 22:18

Per item: what changed, what proves it, screenshot where a person could see it.
Status values: done / in progress / blocked (with what it needs).

## 1. App control audit, three languages, reachable states
- Machinery: scripts/audit-controls.cjs boots the real app, loads a real capture through the app's own loader,
  enumerates every button, link, input, select and role=button, presses each, and records whether anything
  observable changed. scripts/audit-tools.cjs runs every registered tool and checks it produces output.
- Facts so far: 369 tools registered; 336 render immediately for a loaded capture; 33 are form tools that need
  input first, which is correct. 481 controls pressed in the signed-in loaded state.
- Fixed tonight: the Account and Profile buttons raised three unhandled "Sign in" rejections when signed out
  (inapp-pages.js readVerified + state). Proven by a probe showing zero rejections after the fix.
- Open: the classifier still counts legitimate no-ops (find-next with no results, filters with no packets,
  tool buttons before a capture is loaded). Needs per-view enumeration before the failure list is trustworthy.
- Screenshot: pending (needs a rendered window).

## 2. Windows build
- Not started. Blocked on: tree green on the exact file to ship (the escape-hatch removal is still held until
  the site lane's three cold sends), then merge to main, then workflow_dispatch.
- Note: the workflow only triggers on main or manual dispatch; the deploy key is SSH-only and cannot dispatch.

## 3. Package verification
- Not started. Needs the appx artifact from the build. Planned checks: bundled account.js hash equals the tested
  file, cloud-config points at https://api.tabshark.cv, no workers.dev string anywhere in the bundle, no
  Turnstile script.

## 4. Desktop-mode sign-in against the live backend
- Not started. Desktop path needs no captcha (X-TS-Client header), so it is testable from here. Needs the sign-in
  code read from the connected Gmail (khaledahmedelbrbary80@gmail.com) rather than asking him.

## 5. Partner Center upload
- Not started. No Partner Center entry in the vault; a Microsoft account login exists
  ("Microsoft khaledahmedelbrbary80@gmail.com", sites live.com / microsoftonline.com). Standing authorisation
  from Khaled to sign in and upload verified updates.

## Mail bug: empty security-alert bodies
- Ruled out: the live worker's templates exist (security, signin, shareopened, xfer, cmwelcome, cmfollow, cmreq)
  and fill() on a missing template throws rather than rendering empty, so this path cannot produce a chrome-only
  body. Waiting for one raw received message with headers to name the actual sending service.

## Worker CORS
- Patched file delivered: /downloads/tabshark-otp-patched.js (md5 18d6013f2beeacb7e2ac6ad48aeb764a).
- Proven locally: OPTIONS through the patched module worker returns allow-headers with x-ts-device-id and
  x-ts-device-token; the original returns without them.
- Handed to the site lane for deploy; deploy not confirmed yet.

## 22:32 — line-by-line review fixes (repo 0089fc1, branch app-new-backend)

- Support mail: /contact only takes a signed-in caller now, so sendSupport sends the person's bearer token; 401/403 reads "Your session ended. Sign in again, then send your message." instead of "try again in a moment". Audited every other account call: only /reset/send and /reset/confirm are anonymous, by design. Test asserts the header and the 403 wording.
- The nine "No internet connection" throw sites: the fix was in netFail() (offline only when navigator.onLine is false), so the reviewer read a copy older than the fix. One real gap found and closed: the email-check panel treated any code-less error as offline; it now asks the device.
- Activation token: the Worker reads the verified flag off the token, so a token minted before activation keeps saying unverified. checkVerifyCode now drops it. Found against the live backend, guarded by a test.
- Device confirmation can no longer be skipped: skip button, its note, the ts.gatepass pass and its text are gone; a support address (contact@tabshark.cv) takes their place. Decision made by main on Khaled's behalf, reversible.
- Offline gate: when the device is online but the service cannot be reached it says so, instead of blaming the connection.
- Verify panel: code, not link ("Code sent. Enter the six digits from the email.", "Not confirmed yet..."), button label Confirm. Tour no longer claims there is no account. Community translated. Appearance chooser is bilingual and carries the language switch. Two dead account strings deleted (the "not turned on in this build" branch now says the account service is not set up in this copy). Busy minute is no longer a busy day (share summary). Ten captures vs 200 MB get their own messages.
- explain.js anonymize: bare host names and DOMAIN\user are mapped, URL paths and query strings are stripped to the host, secrets quoted in a sentence are redacted. Before/after on the reviewer's cases: "WORKGROUP\ali connected to server01, fileserver and printer2" -> "Machine A connected to Host A, Host C and Host B"; "GET https://fileserver.local/share/report.pdf?token=abc123secret" -> "GET Domain 1"; 'password "hunter2"' -> "password secret".
- Tests: account 76, explain 9, i18n/share/share-summary/community 108+ - all green.

## 22:34 — KV writes: where they come from

320 writes/day with a handful of users traced to ONE line in the deployed worker: the review-account counter at the /device/status and /device/send branch (`rv:<date>`, REVIEW_DAILY = 300) increments on every poll, and the Store-review account is polled continuously, so it alone can spend ~300 of the ~320 writes. Nothing else writes on a schedule: every other env.OTP.put is on an event (a code sent, a share opened, a device verified) or a first-time-only key.
Recommended change (not applied, the review path is live while certification may poll it): count only real actions, i.e. increment for /device/send and not for the /device/status poll, which leaves the cap doing its job and drops the writes to the handful of sends. Projected writes/day after: under 30 for a handful of users. Three claims in the privacy policy checked against the deployed file: a share is deleted by KV TTL at expiry + 1 hour (days*86400+3600); a transfer blob is deleted at 660 s, i.e. 10 minutes plus a one-minute grace, and also on an expired read; the per-user daily caps are 5 for shares, 5 for transfers, 5 for support replies.
