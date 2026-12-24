@echo off
chcp 65001 >nul
title Conector de impresoras MenuyApp - Desinstalar
taskkill /IM MenuyAppPrint.exe /F >nul 2>&1
del "%APPDATA%\Microsoft\Windows\Start Menu\Programs\Startup\MenuyAppPrint.vbs" >nul 2>&1
rmdir /S /Q "%LOCALAPPDATA%\MenuyAppPrint" >nul 2>&1
echo El conector fue desinstalado.
pause
