'use strict';
/* Turns package.json into the Microsoft Store (APPX) build. The identity must match the name reserved for this app
   in Partner Center; STORE_IDENTITY replaces the expected one when Partner Center shows another. */
const fs = require('fs'), path = require('path');
function prepareStore(pkg, identity) {
  if (!/^\d+\.\d+\.\d+$/.test(pkg.version)) throw new Error('package.json must carry an x.y.z version');
  const name = identity || 'sarmad.eg.TabSharkStudents';
  if (!/^[A-Za-z0-9.-]{3,50}$/.test(name)) throw new Error('That is not a package identity: ' + name);
  const out = structuredClone(pkg);
  out.build.win = { target: [{ target: 'appx', arch: ['x64'] }], icon: 'build/icon.ico', artifactName: 'TabShark-Students-Store.${ext}' };
  out.build.appx = { applicationId: 'TabSharkStudents', identityName: name, publisher: 'CN=CDF97DF2-E0EE-4A3C-A2C7-45354751C35D', publisherDisplayName: 'sarmad.eg', displayName: 'TabShark Students', backgroundColor: '#F1ECE6', languages: ['en-US', 'ar'] };
  out.build.publish = null;
  return out;
}
if (require.main === module) { const f = path.resolve(__dirname, '../package.json'); fs.writeFileSync(f, JSON.stringify(prepareStore(JSON.parse(fs.readFileSync(f, 'utf8')), process.env.STORE_IDENTITY), null, 2) + '\n'); }
module.exports = { prepareStore };
