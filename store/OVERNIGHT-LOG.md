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
