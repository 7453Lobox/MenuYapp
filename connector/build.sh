#!/usr/bin/env bash
# Builds HappyWokPrint.exe (Windows x64) and the ZIP the panel offers for download.
set -euo pipefail
cd "$(dirname "$0")"
npx -y @yao-pkg/pkg@6 happywok-print.cjs -t node22-win-x64 -o dist/HappyWokPrint.exe
cp Instalar.cmd Desinstalar.cmd config.json LEEME.txt dist/
mkdir -p ../public/downloads
(cd dist && rm -f ../../public/downloads/Conector-Impresoras-HappyWok.zip && zip -q -9 ../../public/downloads/Conector-Impresoras-HappyWok.zip HappyWokPrint.exe Instalar.cmd Desinstalar.cmd config.json LEEME.txt)
echo "Listo: public/downloads/Conector-Impresoras-HappyWok.zip"
