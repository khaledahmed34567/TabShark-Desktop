import io, re, subprocess, json, os

SRC = '/downloads/tabshark-otp-patched.js'
s = io.open(SRC, encoding='utf-8').read()
# expose sendMail for the probe
s = s.replace('export default', 'export { sendMail };\nexport default', 1) if 'export default' in s else s
io.open('/tmp/probe.mjs', 'w', encoding='utf-8', newline='').write(s)

harness = r'''
import { sendMail } from '/tmp/probe.mjs';
const captured = [];
const env = {
  BREVO_KEY: 'b', RESEND_KEY: '', MAIL_FROM: 'contact@tabshark.cv', MAIL_FROM_FALLBACK: 'contact@tabshark.qd.je',
  LOGO_URL: 'https://tabshark.cv/logo.png', SITE_URL: 'https://tabshark.cv/',
  OTP: { get: async () => null, put: async () => {}, delete: async () => {} },
};
globalThis.fetch = async (url, o = {}) => { captured.push({ url: String(url), body: o.body }); return { ok: true, status: 200, clone: () => ({ text: async () => '' }) }; };
const cases = [
  ['security', { device: 'Chrome on Android', time: '2026-12-17 21:59' }],
  ['signin', { device: 'Chrome on Android', time: '2026-12-17 21:59' }],
  ['tgon', {}],
  ['newdevice', { device: 'Chrome on Android', time: '2026-12-17 21:59' }],
  ['xfer', {}],
  ['shareopened', { who: 's***@corp.test', time: '2026-12-17 21:59' }],
  ['cmreq', { who: 's***@corp.test', fhandle: '@sara' }],
];
for (const [kind, extra] of cases) {
  captured.length = 0;
  let ok = 'ok', err = '';
  try { ok = await sendMail(env, 'x@example.com', '', kind, extra); } catch (e) { ok = 'THREW'; err = String(e && e.message || e); }
  const c = captured[0];
  let html = '', text = '', subj = '';
  if (c && c.body) { try { const b = JSON.parse(c.body); html = b.htmlContent || ''; text = b.textContent || b.text || ''; subj = b.subject || ''; } catch (e) { /* not json */ } }
  const visible = html.replace(/<(script|style)[\s\S]*?<\/\1>/gi, ' ').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim();
  console.log(JSON.stringify({ kind, ok, err, htmlLen: html.length, textLen: text.length, subject: subj.slice(0, 60), visibleLen: visible.length, visibleHead: visible.slice(0, 90) }));
}
'''
io.open('/tmp/harness.mjs', 'w', encoding='utf-8').write(harness)
print(subprocess.run(['node', '/tmp/harness.mjs'], capture_output=True, text=True).stdout)
