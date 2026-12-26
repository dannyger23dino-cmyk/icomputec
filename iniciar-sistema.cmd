@echo off
chcp 65001 >nul
cd /d "%~dp0"
set "PATH=%~dp0.tools\bin;%PATH%"
set "ELECTRON_RUN_AS_NODE=1"
set "DEMO=1"
echo.
echo   ICOMPUTEC - Sistema de gestion de servicio tecnico
echo   Abre en el navegador:  http://127.0.0.1:5173/
echo.
echo   Deja esta ventana abierta mientras usas el sistema.
echo   Para detenerlo, cierra esta ventana.
echo.
"D:\Qoder\Qoder.exe" ".tools\package\bin\npm-cli.js" run dev
pause
