@echo off
chcp 65001 >nul
title Conector de impresoras Happy Wok - Instalar
set "DEST=%LOCALAPPDATA%\HappyWokPrint"
echo Instalando el Conector de impresoras Happy Wok...
taskkill /IM HappyWokPrint.exe /F >nul 2>&1
if not exist "%DEST%" mkdir "%DEST%"
copy /Y "%~dp0HappyWokPrint.exe" "%DEST%\HappyWokPrint.exe" >nul || goto :error
copy /Y "%~dp0config.json" "%DEST%\config.json" >nul
set "STARTUP=%APPDATA%\Microsoft\Windows\Start Menu\Programs\Startup"
> "%STARTUP%\HappyWokPrint.vbs" echo CreateObject("WScript.Shell").Run """%DEST%\HappyWokPrint.exe""", 0, False
wscript "%STARTUP%\HappyWokPrint.vbs"
echo.
echo Listo. El conector queda funcionando en segundo plano y arranca solo con Windows.
echo Vuelve al panel de Happy Wok: Ajustes de caja ^> Impresoras ^> Buscar impresoras.
echo.
pause
exit /b 0
:error
echo No se pudo copiar el programa. Ejecuta este archivo de nuevo.
pause
exit /b 1
