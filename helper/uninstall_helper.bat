@echo off
rem Beendet BreedLab-Helper und entfernt den Autostart. Die Dateien in Dokumente\BreedLab bleiben.
setlocal
cd /d "%~dp0"
taskkill /IM BreedLab-Helper.exe /F >nul 2>nul
timeout /t 2 /nobreak >nul
if exist "dist\BreedLab-Helper.exe" (
    "dist\BreedLab-Helper.exe" --uninstall
) else (
    reg delete "HKCU\Software\Microsoft\Windows\CurrentVersion\Run" /v BreedLab-Helper /f
)
pause
