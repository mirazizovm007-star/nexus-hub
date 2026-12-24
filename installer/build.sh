#!/bin/bash
# Собирает выпуск в папку out: установщик, файл обновления и version.json.
# Нужны: node, nsis, zip, unzip, curl. Запуск: installer/build.sh
set -euo pipefail
cd "$(dirname "$0")"
ELECTRON=45.8.2
ELECTRON_SHA=995589212d0daceb6e37e828dcc565765c343aba9bf2b7acbc4f912c8b1be3b3
REPO=${GITHUB_REPOSITORY:-mirazizovm007-star/nexus-hub}
V=$(node -p "require('../app/package.json').version")
O=$PWD/../out; rm -rf stage "$O" pack; mkdir -p "$O" stage
[ -f electron.zip ] || curl -fsSL -o electron.zip "https://github.com/electron/electron/releases/download/v$ELECTRON/electron-v$ELECTRON-win32-x64.zip"
echo "$ELECTRON_SHA  electron.zip" | sha256sum -c -
unzip -q electron.zip -d stage; mv stage/electron.exe "stage/NEXUS HUB.exe"; rm -f stage/resources/default_app.asar
find stage/locales -type f ! -name ru.pak ! -name en-US.pak -delete
mkdir -p stage/resources/app; cp -r ../app/. stage/resources/app/; cp -r ../modules stage/resources/app/node_modules
npm ci --silent --ignore-scripts; node brand.mjs "stage/NEXUS HUB.exe" "$V"
(cd stage; find . -maxdepth 1 -type f -printf '%f\n' | sort | while read -r f; do echo "Delete \"\$INSTDIR\\$f\""; done) > files.nsh
L="/usr/share/nsis/Contrib/Language files"
if [ -w "$L" ]; then cp UzbekCyr.nl[f] UzbekCyr.nsh "$L/"; else sudo cp UzbekCyr.nlf UzbekCyr.nsh "$L/"; fi
makensis -V2 -DVER="$V" "-DOUT=$O/NEXUS-HUB-$V-Setup.exe" setup.nsi
cp -r stage/resources/app pack; (cd pack; zip -qr "$O/nexus-hub-$V-update.zip" .); rm -rf pack
node - "$O" "$V" "$ELECTRON" "$REPO" <<'J'
const fs = require('fs'), c = require('crypto'), [, , o, v, electron, repo] = process.argv, p = require(process.cwd() + '/../app/package.json');
const f = (n) => { const b = fs.readFileSync(o + '/' + n); return { file: `https://github.com/${repo}/releases/download/v${v}/${n}`, size: b.length, sha256: c.createHash('sha256').update(b).digest('hex') }; };
fs.writeFileSync(o + '/version.json', JSON.stringify({ version: v, date: new Date().toISOString().slice(0, 10), electron, news: p.news, setup: f(`NEXUS-HUB-${v}-Setup.exe`), update: f(`nexus-hub-${v}-update.zip`) }, null, 1));
J
ls -la "$O"
