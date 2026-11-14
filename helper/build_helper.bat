@echo off
rem Baut BreedLab-Helper.exe und installiert ihn (Autostart, Dokumente\BreedLab).
rem Doppelklick genuegt. Das Spiel darf dabei laufen.
setlocal
cd /d "%~dp0"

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
python -m PyInstaller --noconfirm --clean --onefile --noconsole --name BreedLab-Helper ^
    --distpath dist --workpath .build --specpath .build breedlab_helper.py
if errorlevel 1 (
    echo.
    echo Build fehlgeschlagen. Bitte Ausgabe an Claude schicken.
    pause
    exit /b 1
)
echo Gebaut: %~dp0dist\BreedLab-Helper.exe

echo.
choice /C JN /M "Jetzt installieren (Autostart, Ordner Dokumente\BreedLab)"
if errorlevel 2 (
    echo Nicht installiert.
    pause
    exit /b 0
)
rem a running old helper would block replacing the exe
taskkill /IM BreedLab-Helper.exe /F >nul 2>nul
timeout /t 2 /nobreak >nul
"dist\BreedLab-Helper.exe" --install
if errorlevel 1 (
    echo Installation fehlgeschlagen. Evtl. hat Defender die exe blockiert ^(siehe README^).
    pause
    exit /b 1
)
echo Fertig. Das Git-Bash-Fenster mit colourgenes.py --serve bitte schliessen.
pause
