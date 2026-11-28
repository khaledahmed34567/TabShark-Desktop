'use strict';
const fs = require('fs');
const path = require('path');
/* Turns package.json into the Microsoft Store (APPX) build config.
   Store package identity comes from Partner Center for the TabShark listing. */
function prepareStore(pkg, runNumber, policy) {
  if (!Number.isSafeInteger(Number(runNumber)) || Number(runNumber) < 1) throw new Error('Invalid Store build number');
  if (!policy || policy.errorPolicy !== 'block') throw new Error('Store gate policy must be block: the app stays closed when the Store check fails');
  const result = structuredClone(pkg);
  result.version = '1.1.' + Number(runNumber);
  const files = [...(result.build.files || [])];
  for (const f of ['store-update.js', 'store-startup.js', 'gate/**/*']) if (!files.includes(f)) files.push(f);
  result.build = { ...result.build,
    files,
    win: { target: [{ target: 'appx', arch: ['x64'] }], icon: 'build/icon.ico', artifactName: 'TabShark-Store.${ext}' },
    appx: {
      applicationId: 'TabShark',
      identityName: 'sarmad.eg.TabShark',
      publisher: 'CN=CDF97DF2-E0EE-4A3C-A2C7-45354751C35D',
      publisherDisplayName: 'sarmad.eg',
      displayName: 'TabShark',
      backgroundColor: '#000000',
      languages: ['en-US', 'ar']
    },
    extraResources: [...(result.build.extraResources || []),
      { from: 'build/native/store-update-check.exe', to: 'native/store-update-check.exe' },
      { from: 'build/store-gate.json', to: 'store-gate.json' }],
    publish: null
  };
  return result;
}
if (require.main === module) {
  const root = path.resolve(__dirname, '..');
  const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
  const policy = JSON.parse(fs.readFileSync(path.join(root, 'build', 'store-gate.json'), 'utf8'));
  fs.writeFileSync(path.join(root, 'package.json'), JSON.stringify(prepareStore(pkg, process.env.STORE_BUILD_NUMBER || process.env.GITHUB_RUN_NUMBER, policy), null, 2) + '\n');
}
module.exports = { prepareStore };
