'use strict';
/* Builds worker/worker.js (single file to paste into the Cloudflare dashboard) from worker/src.js plus the email templates. */
const fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..');
require('./build-emails').build();
const T = { support: fs.readFileSync(path.join(root, 'emails', 'support.html'), 'utf8'), activation: fs.readFileSync(path.join(root, 'emails', 'activation.html'), 'utf8'), otp: fs.readFileSync(path.join(root, 'emails', 'otp.html'), 'utf8'), welcome: fs.readFileSync(path.join(root, 'emails', 'welcome.html'), 'utf8'), newdevice: fs.readFileSync(path.join(root, 'emails', 'newdevice.html'), 'utf8'), signin: fs.readFileSync(path.join(root, 'emails', 'signin.html'), 'utf8'), resetcode: fs.readFileSync(path.join(root, 'emails', 'resetcode.html'), 'utf8'), autoreply: fs.readFileSync(path.join(root, 'emails', 'autoreply.html'), 'utf8'), sharecode: fs.readFileSync(path.join(root, 'emails', 'sharecode.html'), 'utf8'), shareinvite: fs.readFileSync(path.join(root, 'emails', 'shareinvite.html'), 'utf8'), sharelink: fs.readFileSync(path.join(root, 'emails', 'sharelink.html'), 'utf8') };
const S = JSON.parse(fs.readFileSync(path.join(root, 'emails', 'subjects.json'), 'utf8'));
let src = fs.readFileSync(path.join(root, 'worker', 'src.js'), 'utf8');
src = src.replace('/*TEMPLATES*/ {}', JSON.stringify(T)).replace('/*SUBJECTS*/ {}', JSON.stringify({ support: S.support, activation: S.activation, otp: S.otp, welcome: S.welcome, newdevice: S.newdevice, signin: S.signin, resetcode: S.resetcode, autoreply: S.autoreply, sharecode: S.sharecode, shareinvite: S.shareinvite, sharelink: S.sharelink }));
fs.writeFileSync(path.join(root, 'worker', 'worker.js'), src);
