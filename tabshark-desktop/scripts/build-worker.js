'use strict';
/* Builds worker/worker.js (single file to paste into the Cloudflare dashboard) from worker/src.js plus the email templates. */
const fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..');
require('./build-emails').build();
const T = {}; for (const l of ['en', 'ar']) T['otp.' + l] = fs.readFileSync(path.join(root, 'emails', 'otp.' + l + '.html'), 'utf8');
const S = JSON.parse(fs.readFileSync(path.join(root, 'emails', 'subjects.json'), 'utf8'));
let src = fs.readFileSync(path.join(root, 'worker', 'src.js'), 'utf8');
src = src.replace('/*TEMPLATES*/ {}', JSON.stringify(T)).replace('/*SUBJECTS*/ {}', JSON.stringify({ otp: S.otp }));
fs.writeFileSync(path.join(root, 'worker', 'worker.js'), src);
