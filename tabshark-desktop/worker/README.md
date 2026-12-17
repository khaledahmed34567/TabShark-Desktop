# TabShark OTP Worker (free Cloudflare plan)
Sends the 6-digit new-device code from contact@tabshark.cv through Brevo and remembers which devices passed.
1. Cloudflare dashboard > Workers & Pages > the existing worker `tabshark-otp` > Edit code, and paste `worker/worker.js` (built by `node scripts/build-worker.js`; it is a module Worker). Editing the existing worker keeps its KV binding, variables, secrets and route. The worker answers on the custom domain `api.tabshark.cv`.
2. KV: create a namespace `tabshark-otp`, bind it to the Worker as `OTP`.
3. Variables: `FIREBASE_API_KEY` (the public web key), `MAIL_FROM` = contact@tabshark.cv, `LOGO_URL` = https://tabshark.cv/logo.png, `SITE_URL` = https://tabshark.cv/. Optional: `TEAM_MAIL`, `ADMIN_EMAILS`, `PROJECT_ID`, `AI`, `AI_OFF`, `LOCK_MINUTES`, `REVIEW_EMAIL`, `SMS_WEBHOOK_URL`.
4. Secrets: `BREVO_KEY` (Brevo API key, v3 "smtp" permission), `HMAC_SECRET` (any random 32+ characters).
5. Put the Worker URL in src/cloud-config.js as `otpUrl`.
Packet data never reaches the Worker. Firestore rules: firestore.rules (publish in the Firebase console).
