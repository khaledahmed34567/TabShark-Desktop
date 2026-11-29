'use strict';
/* Public Firebase web settings for TabShark accounts (project tabshark-c535b). These values are
   meant to be public. Security comes from Firebase Auth and the Firestore rules, not from hiding them.
   Set otpUrl to the TabShark OTP Worker address to require an emailed code on every new device. requireAccount: true locks the app behind sign-in. Leave apiKey empty to turn accounts off: the analyzer then works exactly as before. */
window.TABSHARK_CLOUD = { apiKey: 'AIzaSyA7BnDl8Vo_S4Mduvlf0o7H_yfzsDAY3Z8', projectId: 'tabshark-c535b', otpUrl: 'https://tabshark-otp.khaledahmedelbrbary80.workers.dev', requireAccount: true };
