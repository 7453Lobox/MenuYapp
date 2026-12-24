@echo off
chcp 65001 >nul
title Conector de impresoras MenuyApp - Instalar
set "DEST=%LOCALAPPDATA%\MenuyAppPrint"
echo Instalando el Conector de impresoras MenuyApp...
taskkill /IM MenuyAppPrint.exe /F >nul 2>&1
if not exist "%DEST%" mkdir "%DEST%"
copy /Y "%~dp0MenuyAppPrint.exe" "%DEST%\MenuyAppPrint.exe" >nul || goto :error
copy /Y "%~dp0config.json" "%DEST%\config.json" >nul
set "STARTUP=%APPDATA%\Microsoft\Windows\Start Menu\Programs\Startup"
> "%STARTUP%\MenuyAppPrint.vbs" echo CreateObject("WScript.Shell").Run """%DEST%\MenuyAppPrint.exe""", 0, False
wscript "%STARTUP%\MenuyAppPrint.vbs"
echo.
echo Listo. El conector queda funcionando en segundo plano y arranca solo con Windows.
echo Vuelve al panel de MenuyApp: Ajustes de caja ^> Impresoras ^> Buscar impresoras.
echo.
pause
exit /b 0
:error
echo No se pudo copiar el programa. Ejecuta este archivo de nuevo.
pause
exit /b 1
