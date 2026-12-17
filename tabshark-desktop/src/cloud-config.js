'use strict';
/* Public settings for TabShark accounts. These values are meant to be public: security comes from the
   account service's own auth and rules, not from hiding them.

   ONE PLACE FOR THE API HOST. The app talks to the account service at TS_API_BASE. It is a custom
   domain on the account worker, not the workers.dev host, because workers.dev is unreliable and
   sometimes blocked in Egypt, where the users are. Switching hosts is this one line. */
var TS_API_BASE = 'https://api.tabshark.cv';

/* A native window cannot solve a captcha: it loads its page over file://, where Turnstile has nothing
   to render into. The service therefore accepts this client header instead of a token on the paths
   listed below, and applies its own rate limits (40 requests an hour per IP, 8 per email address).
   The desktop shell ships no Turnstile script at all. */
var TS_CLIENT_HEADER = { name: 'X-TS-Client', value: 'desktop' };
var TS_CLIENT_PATHS = {
  '/v1/accounts:signUp': 1,
  '/v1/accounts:sendOobCode': 1,
  '/verify/send': 1,
  '/verify/code': 1,
  '/device/send': 1,
  '/device/check': 1,
  '/reset/send': 1,
  '/login': 1
};

window.TABSHARK_CLOUD = {
  apiKey: 'AIzaSyA7BnDl8Vo_S4Mduvlf0o7H_yfzsDAY3Z8',
  projectId: 'tabshark-c535b',
  otpUrl: TS_API_BASE,
  requireAccount: true,
  emailChange: true,
  clientHeader: TS_CLIENT_HEADER,
  clientPaths: TS_CLIENT_PATHS
};
