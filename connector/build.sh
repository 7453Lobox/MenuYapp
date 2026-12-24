#!/usr/bin/env bash
# Builds MenuyAppPrint.exe (Windows x64) and the ZIP the panel offers for download.
set -euo pipefail
cd "$(dirname "$0")"
npx -y @yao-pkg/pkg@6 menuyapp-print.cjs -t node22-win-x64 -o dist/MenuyAppPrint.exe
cp Instalar.cmd Desinstalar.cmd config.json LEEME.txt dist/
mkdir -p ../public/downloads
(cd dist && rm -f ../../public/downloads/Conector-Impresoras-MenuyApp.zip && zip -q -9 ../../public/downloads/Conector-Impresoras-MenuyApp.zip MenuyAppPrint.exe Instalar.cmd Desinstalar.cmd config.json LEEME.txt)
echo "Listo: public/downloads/Conector-Impresoras-MenuyApp.zip"
