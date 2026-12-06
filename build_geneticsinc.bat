@echo off
rem Prueft, baut und installiert Genetics Inc. (die Markt-Abzeichen allein).
rem Doppelklick genuegt. Spiel vorher beenden.
setlocal
cd /d "%~dp0"
set "BASH=C:\Program Files\Git\bin\bash.exe"
set "GAME=C:\Program Files (x86)\Steam\steamapps\common\Planet Zoo 2"

if not exist "%BASH%" (
    echo Git Bash nicht gefunden: %BASH%
    pause
    exit /b 1
)

echo === Pruefen ===
"%BASH%" tools/check_mod.sh geneticsinc
if errorlevel 1 (
    echo.
    echo Pruefung fehlgeschlagen - nichts gebaut. Bitte Ausgabe an Claude schicken.
    pause
    exit /b 1
)

echo.
echo === Bauen ===
"%BASH%" tools/build_mod.sh geneticsinc
if errorlevel 1 (
    echo.
    echo Build fehlgeschlagen. Bitte Ausgabe an Claude schicken.
    pause
    exit /b 1
)

echo.
tasklist /FI "IMAGENAME eq PlanetZoo2.exe" | find /I "PlanetZoo2.exe" >nul
if not errorlevel 1 (
    echo Planet Zoo 2 laeuft noch - bitte beenden und dann eine Taste druecken.
    pause
)

choice /C JN /M "Mod jetzt ins Spiel kopieren"
if errorlevel 2 (
    echo Nicht kopiert. Die Mod liegt in geneticsinc\dist\Win64.
    pause
    exit /b 0
)

rem 06.12.: switched off in the Testpult (folder in _mods_aus)? Then the new
rem build goes there and stays off instead of switching the mod back on
if not exist "%GAME%\Win64\ovldata\GeneticsInc" if exist "%GAME%\_mods_aus\GeneticsInc" goto parked
xcopy /E /I /Y "geneticsinc\dist\Win64" "%GAME%\Win64" >nul
goto copied
:parked
echo GeneticsInc ist im Testpult ausgeschaltet: die neue Version kommt nach _mods_aus und bleibt aus.
rmdir /S /Q "%GAME%\_mods_aus\GeneticsInc"
xcopy /E /I /Y "geneticsinc\dist\Win64\ovldata\GeneticsInc" "%GAME%\_mods_aus\GeneticsInc\" >nul
:copied
if errorlevel 1 (
    echo Kopieren fehlgeschlagen. Evtl. die .bat per Rechtsklick "Als Administrator ausfuehren".
    pause
    exit /b 1
)
rem Gene Lab was the working name until 06.12.: its old copy would load twice
if exist "%GAME%\Win64\ovldata\GeneLab" rmdir /S /Q "%GAME%\Win64\ovldata\GeneLab"
if exist "%GAME%\_mods_aus\GeneLab" rmdir /S /Q "%GAME%\_mods_aus\GeneLab"
if exist "%GAME%\Win64\ovldata\BreedLab" (
    echo.
    echo Hinweis: BreedLab ist auch installiert. Genetics Inc. tritt dann zurueck, BreedLab zeigt die Abzeichen.
)
echo Fertig: Mod installiert.
echo.
choice /C JN /M "Planet Zoo 2 jetzt starten"
if errorlevel 2 exit /b 0
rem ueber Steam starten (App-ID 3219030 = Planet Zoo 2)
start "" "steam://rungameid/3219030"
