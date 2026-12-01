// Writes tabshark-desktop/electron-builder.unix.json for the macOS and Linux builds.
// Same files and settings as package.json "build", except the file associations are
// split one extension per entry (AppImage/dmg builders reject an "ext" array).
const fs = require('fs');
const path = require('path');
const dir = path.join(process.cwd(), 'tabshark-desktop');
const pkg = JSON.parse(fs.readFileSync(path.join(dir, 'package.json'), 'utf8'));
const cfg = JSON.parse(JSON.stringify(pkg.build));
cfg.fileAssociations = [];
for (const a of pkg.build.fileAssociations || []) {
  for (const ext of [].concat(a.ext)) cfg.fileAssociations.push({ ...a, ext });
}
delete cfg.win; delete cfg.nsis; delete cfg.appx;
cfg.extraMetadata = { homepage: 'https://tabshark.qd.je' };
cfg.artifactName = 'TabShark-${version}-${os}-${arch}.${ext}';
cfg.linux = { ...cfg.linux, maintainer: 'TabShark <contact@tabshark.qd.je>', synopsis: 'Packet capture viewer' };
cfg.mac = { ...cfg.mac, identity: null };
fs.writeFileSync(path.join(dir, 'electron-builder.unix.json'), JSON.stringify(cfg, null, 2));
console.log('version', pkg.version);
