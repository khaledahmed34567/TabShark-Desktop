# TabShark OTP Worker (free Cloudflare plan)
Sends the 6-digit new-device code from contact@tabshark.qd.je through Brevo and remembers which devices passed.
1. Cloudflare dashboard > Workers & Pages > Create > Worker, name `tabshark-otp`. Paste `worker/worker.js` (built by `node scripts/build-worker.js`; it is a module Worker).
2. KV: create a namespace `tabshark-otp`, bind it to the Worker as `OTP`.
3. Variables: `FIREBASE_API_KEY` (the public web key), `MAIL_FROM` = contact@tabshark.qd.je, `LOGO_URL` = public URL of the TabShark logo PNG.
4. Secrets: `BREVO_KEY` (Brevo API key, v3 "smtp" permission), `HMAC_SECRET` (any random 32+ characters).
5. Put the Worker URL in src/cloud-config.js as `otpUrl`.
Packet data never reaches the Worker. Firestore rules: firestore.rules (publish in the Firebase console).
