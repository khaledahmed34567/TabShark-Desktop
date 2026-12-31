/* Runs one Orca program away from the page. The page ends this worker when a program takes too long. */
import { run, lint, format, errorReport } from './lang.js';
self.onmessage = (e) => {
  const { id, act, src, lang } = e.data;
  try {
    if (act === 'format') return self.postMessage({ id, src: format(src) });
    if (act === 'check') return self.postMessage({ id, findings: (lint(src).findings || []).slice(0, 40) });
    const r = run(src, { maxSteps: 3e6 }), out = (r.out || []).join('\n');
    const x = r.error ? errorReport(r.error, src, { lang }) : null;
    self.postMessage({ id, ok: !r.error, out: out.length > 60000 ? out.slice(0, 60000) + '\n...' : out, error: x && { code: x.code || '', message: x.message, line: x.line || 0, what: x.what || '', fix: x.fix || '' } });
  } catch (err) { self.postMessage({ id, ok: false, out: '', error: { code: '', message: String((err && err.message) || err), line: (err && err.line) || 0, what: '', fix: '' } }); }
};
self.postMessage({ ready: true });
