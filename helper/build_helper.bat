@echo off
rem Baut BreedLab-Helper.exe und installiert ihn (Autostart, Dokumente\BreedLab).
rem Doppelklick genuegt. Das Spiel darf dabei laufen.
setlocal
cd /d "%~dp0"

rem "build_helper.bat geneticsinc" baut stattdessen GeneticsInc-Helper.exe (Dokumente\GeneticsInc)
set FLAV=BreedLab
if /I "%~1"=="geneticsinc" set FLAV=GeneticsInc
> flavour_build.py echo NAME = "%FLAV%"
set ICON=
if "%FLAV%"=="GeneticsInc" set ICON=--icon "%~dp0geneticsinc.ico"
rem the old Gene Lab helper (working name until 06.12.) leaves: process and autostart
if "%FLAV%"=="GeneticsInc" (
    taskkill /IM GeneLab-Helper.exe /F >nul 2>nul
    reg delete "HKCU\Software\Microsoft\Windows\CurrentVersion\Run" /v GeneLab-Helper /f >nul 2>nul
)

where python >nul 2>nul
if errorlevel 1 (
    echo Python nicht gefunden. Bitte Python 3 installieren ^(python.org, "Add to PATH"^).
    pause
    exit /b 1
)

echo === Pakete pruefen ^(pymem, numpy, pyinstaller^) ===
python -m pip install --upgrade --quiet pymem numpy pyinstaller
if errorlevel 1 (
    echo pip fehlgeschlagen. Bitte Ausgabe an Claude schicken.
    pause
    exit /b 1
)

echo.
echo === Bauen ===
python -m PyInstaller --noconfirm --clean --onefile --noconsole --name %FLAV%-Helper %ICON% --hidden-import helper_gui ^
    --distpath dist --workpath .build --specpath .build breedlab_helper.py
if errorlevel 1 (
    echo.
    echo Build fehlgeschlagen. Bitte Ausgabe an Claude schicken.
    pause
    exit /b 1
)
echo Gebaut: %~dp0dist\%FLAV%-Helper.exe

echo.
choice /C JN /M "Jetzt installieren (Autostart, Ordner Dokumente\%FLAV%)"
if errorlevel 2 (
    echo Nicht installiert.
    pause
    exit /b 0
)
rem a running old helper would block replacing the exe
taskkill /IM %FLAV%-Helper.exe /F >nul 2>nul
timeout /t 2 /nobreak >nul
"dist\%FLAV%-Helper.exe" --install
if errorlevel 1 (
    echo Installation fehlgeschlagen. Evtl. hat Defender die exe blockiert ^(siehe README^).
    pause
    exit /b 1
)
echo Fertig.
pause
