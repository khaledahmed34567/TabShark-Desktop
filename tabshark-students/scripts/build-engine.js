'use strict';
/* The analyzer in this app is the TabShark desktop app's own, copied here before every build and never edited by
   hand: src/engine is made by this script and is not in git. It gets one more stylesheet and one more script. */
const fs = require('fs'), path = require('path');
const from = path.resolve(__dirname, '../../tabshark-desktop/src'), to = path.resolve(__dirname, '../src/engine'), add = path.resolve(__dirname, '../engine-extra');
fs.rmSync(to, { recursive: true, force: true });
fs.cpSync(from, to, { recursive: true, filter: (f) => !/welcome\.html$/.test(f) });
for (const f of ['students.css', 'students.js']) fs.copyFileSync(path.join(add, f), path.join(to, f));
let html = fs.readFileSync(path.join(to, 'index.html'), 'utf8');
const once = (a, b) => { const n = html.split(a).length - 1; if (n !== 1) throw new Error(`"${a.slice(0, 60)}" is in the analyzer's page ${n} times, not once`); html = html.replace(a, () => b); };
once('</head>', '<link rel="stylesheet" href="students.css">\n</head>');
once('</body>', '<script src="students.js"></script>\n</body>');
fs.writeFileSync(path.join(to, 'index.html'), html);
console.log('analyzer copied:', fs.readdirSync(to).length, 'files');
