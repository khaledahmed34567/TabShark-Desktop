#!/bin/bash
# The setup files are built with NSIS 3.12. With the 3.04 that electron-builder uses by itself, the finished setup
# stopped with an access violation in System.dll on about one start in three on Windows Server 2025.
# electron-builder can fetch 3.12, but calls it through a .cmd that breaks quoted arguments, so it is pointed at
# the program itself. The checksum is the one electron-builder pins for this bundle.
set -euo pipefail
D="$RUNNER_TEMP/nsis-3.12"; mkdir -p "$D"; cd "$D"
curl -fsSL --retry 3 -o b.tgz "https://github.com/electron-userland/electron-builder-binaries/releases/download/nsis%401.2.1/nsis-bundle-3.12.tar.gz"
echo "56997fdefe25e7928a1a68b4583d08b240b66cf660234053b20131a74cc082f4 *b.tgz" | sha256sum -c -
tar xzf b.tgz
W=$(dirname "$(find "$D" -path '*/windows/Bin' -type d | head -1)")
test -f "$W/Bin/makensis.exe"; cp "$(dirname "$W")/elevate.exe" "$W/"
# One copy of the plugins, the one beside the compiler: build/installer-branding.nsh is read before electron-builder
# adds a folder of its own, and a second System.dll stops the build. So the folder it adds is an empty one.
test -f "$W/Plugins/x86-unicode/System.dll"; mkdir -p "$D/res/plugins/x86-unicode" "$D/res/plugins/x86-ansi"
{ echo "ELECTRON_BUILDER_NSIS_DIR=$(cygpath -w "$W")"; echo "ELECTRON_BUILDER_NSIS_RESOURCES_DIR=$(cygpath -w "$D/res")"; } >> "$GITHUB_ENV"
