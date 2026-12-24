@echo off
chcp 65001 >nul
title Conector de impresoras Happy Wok - Desinstalar
taskkill /IM HappyWokPrint.exe /F >nul 2>&1
del "%APPDATA%\Microsoft\Windows\Start Menu\Programs\Startup\HappyWokPrint.vbs" >nul 2>&1
rmdir /S /Q "%LOCALAPPDATA%\HappyWokPrint" >nul 2>&1
echo El conector fue desinstalado.
pause
