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

## 22:44 — the build came out

Run 93, workflow "Build Store Package (APPX)", commit 9794958 on main, completed successfully in 3m 40s. https://github.com/khaledahmed34567/TabShark-Desktop/actions/runs/50151471751
- Artifact store-package, 115 MB, sha256 be0d0a2c2700934f0970d68426716bdc48094b28cf63cc4ba43f0f9d26066e15, https://github.com/khaledahmed34567/TabShark-Desktop/actions/runs/50151471751/artifacts/17160982530
- Artifact gate-screenshot, 45.4 KB, sha256 d9637f32b7f9554653bf56df09ac6adaa0cb72c39a908489338d4b55d327a3c5
My earlier reading of "queued" was a stale cached render; the run had already finished. Note for the morning: a run from 29 November (#9) still shows as queued in that list, which is a display artefact of the same cache, not a blocked account. The account's metered usage page shows $26.96 of $27.00 included for December, so the allowance is nearly used but Actions is running.

## 22:47 — a shipping defect the package check found, and the upload blocker

The app's CSP still allowed https://*.workers.dev in connect-src, which the brief forbids: nothing in the client calls a workers.dev host any more, the account API is api.tabshark.cv. Removed, the CSP test now asserts the list without it, pushed to main as a3a7ed5, so the package to submit is the next run's, not run 93's.
account.js chain: the committed file on main is md5 67827b58f54ec80a9567bd07b85eba16, which is what the site deployed tonight, so the desktop package and the site carry the same account code.
Upload blocked: the artifact is a 115 MB zip containing the .appx. The cloud browser can download it but cannot unzip it, and Partner Center takes the .appx, not the zip. This box can unzip but cannot authenticate to GitHub's artifact endpoint (no token, and I will not create one on his account at 2am). So the upload needs the file on a machine that has both unzip and his Partner Center session. Not attempted, by design: I am not improvising a Store submission.

## 23:13 — Partner Center: listing draft started, package upload blocked by a 25 MiB cap

Signed in to Partner Center (config-b) and reached TabShark, product 9PMF7SDQF0ZZ. Started draft Submission 19.
Description: every tabshark.qd.je reference changed to tabshark.cv (one occurrence), saved to the draft. The description now contains no stale domain (checked the text for http(s) URLs, tabshark.* and github.io). Website/support fields were not present among the listing inputs I could read, so they were not touched blind.
Privacy policy: the listing's policy is Microsoft-hosted storage, so it was uploaded through Partner Center, not linked. I do not hold the corrected document, so the replacement was not attempted.
UPLOAD BLOCKED, mechanically: cloud_browser.upload-file refuses files over 25 MiB and the .appx is 115 MB. The package cannot be pushed through this environment at all. The draft currently still carries TabShark-Store-1.1.43.0.appx, so it must not be submitted as-is.
Release asset ready for whoever does the upload: https://github.com/khaledahmed34567/TabShark-Desktop/releases/tag/store-build, asset TabShark-Store.appx, 115.2 MB. Run 95's log carries APPX_SHA256 for it.

## 23:41 — the package is in Submission 19, validated

Assembled the .appx in the Partner Center page from the tabshark.cv proxy: fifteen 8 MiB ranges, 120,765,914 bytes, SHA-256 ee601935d9cd568f4317c8fc6502057f8148c147a6f5626bd68ec3f402347b80, both matching before anything was attached. First attempt failed on a dropped range ("Failed to fetch"); the retry used a 20 s AbortController per chunk with three tries and succeeded.
Attached as a File named TabShark-Store.appx through DataTransfer; the input read back empty because the page consumed it. Confirmed from the page: upload ran to 100%, then the package table showed v1.2.0 X64 at rank 1, the old 1.1.43 marked for removal, and after Save the submission reads "Packages: TabShark-Store.appx - Validated - Updated". Submission 19 is still a draft and has NOT been submitted for certification.
Warning recorded, not an error: runFullTrust restricted capability needs approval; the justification textarea on Submission Options already carries the app's reason.
Privacy policy: found at last. It is not a document upload. Properties step has radio "privacyPolicyURL" (Yes/No) plus a URL field, currently pointing at Microsoft's own storage. Nothing was changed there. Next step needs a decision: either the corrected policy is hosted at a public URL on tabshark.cv and the field is set to it, or Partner Center's own upload path is used if it exists elsewhere.

## 23:44 — Store listing: website fixed, privacy URL field still unidentified

Website field on Properties changed from https://khaledahmed34567.github.io/tabshark/ to https://tabshark.cv/, saved, and read back from the reloaded page: it holds https://tabshark.cv/. Support contact info left alone (contact@sarmad.qd.je is live, main confirmed working MX).
Privacy policy field NOT set. The Properties page has radios privacyPolicyURL / privacyPolicyText plus eleven identical unlabelled text inputs with no id, aria-label or placeholder; toggling the radios does not reveal a distinct URL input (input count stays 13, values unchanged). Writing into one by position would risk a policy URL in an unrelated field of a live submission, so it was left alone and nothing was saved in that state. Next run: reload Properties, then find the input by its accessibility label (read_page with refs) rather than by position, set https://tabshark.cv/privacy-policy, save, read back.
Submission 19 remains a draft: TabShark-Store.appx validated, old 1.1.43 removed, Store listings updated (description domain + website). Not submitted for certification. runFullTrust justification is main's call, not ours.

## 23:47 — privacy policy replaced and verified

The policy is not a URL field at all: Properties has radios "Yes/No: a valid privacy policy URL is required" and a textbox whose accessible name is "Provide privacy policy text". The policy Microsoft hosted was generated from that text.
Pasted the approved document into it. Programmatic value assignment through the native setter was accepted by the DOM but NOT by the framework's model (the save wrote the old 702-byte text back). The reliable route was cloud_browser form-input, which uses trusted bulk input: filled=true, then Save.
Verified after save and a fresh page load: 24,317 bytes in the field against the source's 24,318 (the trailing newline is dropped by the field), first line "TabShark Privacy Policy", last line the Arabic contact line, and the false "does not require an account" sentence is gone. The source bytes were carried in as gzip+base64 and checked against sha256 247c50c4... before the paste, so nothing travelled through a text-extracting fetch.
The new cdn URL is not shown on the Properties page; Partner Center issues it when the submission is published, so it cannot be quoted yet. Until publication the old cdn URL keeps serving the old document.

## 18 Dec 17:35 — GitHub sign-in client landed (app), version 1.3.0, package not uploaded

What changed
- `tabshark-desktop/src/account.js`: desktop GitHub sign-in by device flow. Helpers `ghHdr/ghPost/githubStart/githubPoll/ghOpen/githubFlow`; a "Continue with GitHub" button rendered only when `desktopClient()`; the flow shows the `user_code`, opens `verification_uri` through `window.tabshark.openExternal`, polls `/auth/github/device/poll`, honours `interval`/`slow_down`, and on success adopts the returned auth body exactly like the password login (`adopt`, then the `deviceToken` under `devTokKey(localId)`) and re-runs `gate()`. `expired` says "Code expired, start again"; `denied` says "Cancelled"; cancel hides the box and re-enables the button. Five EN/AR pairs added.
- `tabshark-desktop/src/index.html`: CSP `connect-src` gains `https://github.com https://api.github.com`. Still no workers.dev host.
- `tabshark-desktop/package.json`: 1.2.0 → 1.3.0.
- `tabshark-desktop/tests/account.test.js`: CSP assertion updated to the new host list; fake worker answers `/auth/github/device/start` and `/poll`; two tests — pending → success stores session + device token; denied and expired report themselves and leave no session.
- `tabshark-desktop/store/release-notes-1.3.0.md`: EN + AR "what's new".

What proves it changed
- `node --check src/account.js` clean (an earlier edit dropped a comma before the new pairs and broke the parse; fixed).
- `node --test tests/account.test.js` → 78 pass, 0 fail. `node --test tests/i18n.test.js tests/shell.test.js` → 7 pass.
- No Google or LinkedIn sign-in exists anywhere in the desktop source, so the "hide those buttons" step is a no-op here; the site is the accounts lane's.

Not verified
- The worker does not have `/auth/github/device/start` or `/poll` yet (deployed `cef050ab`), and no GitHub client id is landed, so the flow has not run against the live backend. Everything above is client code against a fake worker.
- Partner Center Submission 19 is still a draft holding the 1.2.0 package. Nothing uploaded, nothing submitted.

## 18 Dec 17:45 — GitHub device flow proven live on desktop; 1.3.0 package verified; submission blocked on a URL

What changed
- Nothing in the repo since db0d4bc. This entry records the live test and the package check.

What proves it changed (all live, clean install, Electron on a fresh profile, api.tabshark.cv)
- Desktop GitHub sign-in, end to end: gate -> "Continue with GitHub" -> worker returned a code the app showed (9520-A486 on the first run, 9C4A-3916 on the screenshot run) -> github.com/login/device, account tabsharkapp, code entered, "Authorize TabShark" (email read-only, profile read-only) -> the app's own poll finished and signed in. Account panel: tabsharkapp@gmail.com, "Verified email", device d3e5253f, no device-code step.
- The old door still works on the same install: password reset by email code -> sign in with email and password -> 6-digit code by email -> signed in as +tsnight18 (uid 08034b6f4ba05d51bc52a12eeb14), Verified email, same device. No regression.
- Screenshots (real X11 captures of the app window, not CDP surfaces, which returned stale identical frames): /workspace/run/win-05-gate-github-button.png (gate with the button), win-06-github-code.png (code screen), win-04-account-panel.png (signed in via GitHub), win-09-email-account.png (signed in by email code).
- Package check on the release asset: 120,764,981 bytes, sha256 ad7fc0767ab91212e26db8adf3fd43919f3037b791dd2dc21cd09b47b7faa0d7; app/resources/app.asar -> src/account.js sha256 86fa0cb296b19dbf8df0c355d1d360f588f7e4dca0929b734db7c5c92f066bf0, identical to the tested tree and the pushed commit; package.json 1.3.0; AppxManifest 1.3.0.0; cloud-config.js TS_API_BASE https://api.tabshark.cv; shipped CSP carries api.tabshark.cv, github.com, api.github.com; workers.dev appears only as two words in one explanatory comment.
- CI run 50327933122 on db0d4bc: success.

Blocked, not submitted
- Submission 19 is still a draft. Uploading needs a CORS-enabled URL for the 120 MB package: the previous route https://tabshark.cv/dl/tabshark-store.appx returns 404 since the site deploy at ~17:37. GitHub release assets send no access-control-allow-origin, and Partner Center's own upload caps at 25 MiB. The site lane is restoring /dl/.
- Partner Center's browser lease (config-b, the profile signed in to Microsoft) was held by another task (L09 TLS capture, lease L-hffmla6hqe5xlz2lb3bkij5wpkzsqakk). Parent said stand down rather than race for it.
- "What's new" text for 1.3.0 is written and ready at /workspace/run/whatsnew-1.3.0.txt (1,417 bytes), naming GitHub sign-in.
- Test artifacts not yet cleaned: the TabShark account created for tabsharkapp@gmail.com (uid b407091dac4bbbf987eae1a3491b) and the TabShark OAuth authorization on the tabsharkapp GitHub account. Both to be removed after the submission, deliberately, not half-way.
- +tsnight18 password was reset twice tonight; the vault entry "TabShark overnight test account +tsnight18" is current.

## 18 Dec 18:12 — Submission 19 staged; package upload stalls at 83% twice

Saved in the draft (read back from the page)
- Privacy policy field: the 1.1 document (24,784 bytes / 18,732 chars in the file; 18,731 in the field because it drops the trailing newline). sha256 dcbbdf7b9dea0f26b6b8c93ad089cf2b2544ef3ff087cd95bf9f5e782031e1b6. Adds one EN and one AR sentence about GitHub sign-in and bumps both version lines to 1.1.
- "What's new in this version": the 1.3.0 notes at /workspace/run/whatsnew-1.3.0.txt, GitHub sign-in named first.
- Description, support contact URL (contact@sarmad.qd.je, a live domain per the parent), website and everything else untouched.
- 1.2.0 package still attached and valid.

Blocked
- Uploading the 1.3.0 appx: assembled in the Partner Center page from https://tabshark.cv/dl/tabshark-store.appx in 15 ranged fetches, SHA-256 verified in the page (ad7fc076...a0d7), handed to the file input through DataTransfer. Accepted, upload started, then stopped at 83% twice (about 100.2 MB of 120,764,981). Row went to "Paused, null Bytes" with Delete/Retry.
- The "session expired" dialog that appeared alongside is stale: the packagesets API returns 200 from the page, so auth is fine.
- Hypothesis to test next: /dl/ proxies GitHub through the worker, and the stream dies near 100 MB; the 1.2.0 upload worked when the file came from the site's own host. Ask the site lane to serve the appx as a static object at a CORS-enabled path instead of proxying.
- Nothing submitted. Browser lease released; Partner Center login stays saved in config-b.

Screenshots of the app for the morning report: /workspace/run/win-0*.png

## 18 Dec 18:42 — Submission 19 submitted and in certification; test artifacts cleaned up

Submitted
- Package TabShark-Store.appx v1.3.0.0 X64, 120,764,981 bytes, sha256 ad7fc0767ab91212e26db8adf3fd43919f3037b791dd2dc21cd09b47b7faa0d7, from db0d4bc.
- Partner Center: "Update in certification", "Product update: In certification (Submission 19: Last modified on 12/18/2026)", pipeline Pre-processing -> Certification -> Publishing.
- The 1.2.0 package was auto-removed on save (higher version supports the same customers); two stale paused rows from earlier failed uploads were deleted first.
- Listing: description untouched; "What's new" = the 1.3.0 notes with GitHub sign-in named; privacy policy field = the 1.1 document (sha256 dcbbdf7b...e1b6); support URL left as contact@sarmad.qd.je.

Why the upload had been failing, for the record
- The page uploads the appx to gamesingestion2.blob.core.windows.net in six ~20 MB block PUTs. Earlier attempts left one block pending with zero bytes for minutes, no timeout, no error, and the page's Retry recovered one stalled block but never the last. 83% in the UI was exactly 5 of 6 blocks. The sixth attempt, from a fresh page with a single unbroken fetch of the file and an in-page hash check, landed all six.

Cleanup
- Deleted the TabShark account created by the GitHub sign-in (uid b407091dac4bbbf987eae1a3491b, tabsharkapp@gmail.com) from inside the app; the app's delete revokes shared links, profile, devices and the sign-in record. Session cleared, no error. Not re-verified server-side, since checking would recreate the account.
- Revoked the TabShark OAuth authorization on the tabsharkapp GitHub account; GitHub confirmed "TabShark has been revoked from your account." The OAuth app registration itself stays (lane-owned).
- No email was sent; no new accounts created. Browser lease released and reported.

Screenshots for the morning report: /workspace/run/win-0*.png (gate with GitHub button, code screen, GitHub-signed-in account panel, email-code signed-in account panel).
