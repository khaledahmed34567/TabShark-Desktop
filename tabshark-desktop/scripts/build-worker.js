'use strict';
/* Builds worker/worker.js (single file to paste into the Cloudflare dashboard) from worker/src.js plus the email templates. */
const fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..');
require('./build-emails').build();
/* every email kind that the Worker sends is inlined; the Raqeem reply and the action-link reset mail are not used here */
const S = JSON.parse(fs.readFileSync(path.join(root, 'emails', 'subjects.json'), 'utf8'));
const SKIP = new Set(['autoreply_raqeem', 'reset']);
const KINDS = Object.keys(S).filter(k => !SKIP.has(k));
const T = {}; for (const k of KINDS) T[k] = fs.readFileSync(path.join(root, 'emails', k + '.html'), 'utf8');
let src = fs.readFileSync(path.join(root, 'worker', 'src.js'), 'utf8');
src = src.replace('/*TEMPLATES*/ {}', JSON.stringify(T)).replace('/*SUBJECTS*/ {}', JSON.stringify(Object.fromEntries(KINDS.map(k => [k, S[k]]))));
fs.writeFileSync(path.join(root, 'worker', 'worker.js'), src);
