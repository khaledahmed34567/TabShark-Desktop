# Windows setup (direct download)

Builds `TabShark-Setup-<version>-x64.exe` from the source at a release tag and attaches it to
that tag's GitHub release. The website's download button points at that asset, so a release no
longer needs a manual upload.

## Where the files go

| File in this package | Path in the repo |
| --- | --- |
| `windows-setup.yml` | `.github/workflows/windows-setup.yml` |
| `installer.nsi` | `tabshark-desktop/installer/installer.nsi` |
| `version.nsi` | `tabshark-desktop/installer/version.nsi` |
| `gen_assets.py` | `tabshark-desktop/installer/gen_assets.py` |
| `README.md` | `tabshark-desktop/installer/README.md` |

Add these to `tabshark-desktop/.gitignore` (they are build output):

```
installer/assets/
installer/payload/
installer/out/
```

## What the workflow does

Runs on `windows-latest` when a `v*` tag is pushed, or by hand (`workflow_dispatch` with a tag).

1. Reads the version from the tag: `v1.1.32.0` gives `APPVER=1.1.32` and `APPVER4=1.1.32.0`.
2. `npm install` in `tabshark-desktop`.
3. `npx electron-builder --win --x64 --dir` builds `dist/win-unpacked` (the app, no installer),
   with `-c.extraMetadata.version=<full version>` so the app and its exe report the tag version.
4. `python installer/gen_assets.py` draws the wizard artwork (welcome panel, header strip, icon)
   from the app's own brand files: `build/icon.ico`, `gate/wordmark.png`, `gate/fonts/RB-*.ttf`.
5. Copies `dist/win-unpacked` to `installer/payload` and removes `resources/store-gate.json` and
   `resources/native`. Those belong to the Microsoft Store build only; with them present the app
   waits for the Store to confirm its version and will not open.
6. Writes `installer/version.nsi` and compiles `installer.nsi` with NSIS 3 (installed by Chocolatey).
7. Fails if the exe is missing or under 60 MB (a payload that did not get in), prints its sha256.
8. Uploads the exe to the workflow run and attaches the exe plus its `.sha256` to the release for
   the tag, creating the release if it does not exist yet.

Asset URL it produces:

```
https://github.com/khaledahmed34567/TabShark-Desktop/releases/download/<tag>/TabShark-Setup-<short>-x64.exe
```

## Reproducing a build locally

From `tabshark-desktop/`, in Git Bash or on Linux (Windows makensis also works):

```bash
npm install --no-audit --no-fund
npx electron-builder --win --x64 --dir --publish never -c.extraMetadata.version=1.1.31.0
python installer/gen_assets.py
rm -rf installer/payload && cp -r dist/win-unpacked installer/payload
rm -f installer/payload/resources/store-gate.json && rm -rf installer/payload/resources/native
cd installer && mkdir -p out && makensis installer.nsi
```

Output: `installer/out/TabShark-Setup-1.1.31-x64.exe`.

## What the installer does

- Per-user install to `%LOCALAPPDATA%\Programs\TabShark`, no administrator prompt, no UAC.
- Start menu entry, optional desktop shortcut, optional `.pcap` / `.pcapng` / `.cap` association
  (all under HKCU), uninstaller listed in Apps and features.
- English and Arabic wizard, language chosen on the first screen and remembered.
- The wizard artwork, colours and fonts come from the app: `src/styles.css` `:root` palette,
  `RB` from `gate/fonts`, the wordmark and its red rule from `gate/wordmark.png`.

## Things to know

- The exe is unsigned. Windows shows "Windows protected your PC" on first run: More info, then
  Run anyway. A code-signing certificate would remove that.
- This build has no Store update check, by design. Every release needs its own setup file, which
  is what this workflow produces.
- `version.nsi` is rewritten by the workflow; the copy in the repo is only the default.
