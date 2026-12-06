@echo off
rem Checks, builds and installs Genetics Inc. Close the game first.
rem Needs Git Bash and the toolchain (see CONTRIBUTING.md).
setlocal
cd /d "%~dp0"
set "BASH=C:\Program Files\Git\bin\bash.exe"
set "GAME=C:\Program Files (x86)\Steam\steamapps\common\Planet Zoo 2"

if not exist "%BASH%" (
    echo Git Bash not found: %BASH%
    pause
    exit /b 1
)

echo === Checks ===
"%BASH%" tools/check_mod.sh geneticsinc
if errorlevel 1 (
    echo.
    echo Checks failed - nothing built.
    pause
    exit /b 1
)

echo.
echo === Build ===
"%BASH%" tools/build_mod.sh geneticsinc
if errorlevel 1 (
    echo.
    echo Build failed.
    pause
    exit /b 1
)

echo.
tasklist /FI "IMAGENAME eq PlanetZoo2.exe" | find /I "PlanetZoo2.exe" >nul
if not errorlevel 1 (
    echo Planet Zoo 2 is still running - close it, then press a key.
    pause
)

choice /C YN /M "Copy the mod into the game now"
if errorlevel 2 (
    echo Not copied. The mod is in geneticsinc\dist\Win64.
    pause
    exit /b 0
)
rem switched off (folder parked in _mods_aus by a test tool)? Keep it off.
if not exist "%GAME%\Win64\ovldata\GeneticsInc" if exist "%GAME%\_mods_aus\GeneticsInc" goto parked
xcopy /E /I /Y "geneticsinc\dist\Win64" "%GAME%\Win64" >nul
goto copied
:parked
echo GeneticsInc is switched off: the new build goes to _mods_aus and stays off.
rmdir /S /Q "%GAME%\_mods_aus\GeneticsInc"
xcopy /E /I /Y "geneticsinc\dist\Win64\ovldata\GeneticsInc" "%GAME%\_mods_aus\GeneticsInc\" >nul
:copied
if errorlevel 1 (
    echo Copy failed. Try right-click "Run as administrator".
    pause
    exit /b 1
)
if exist "%GAME%\Win64\ovldata\BreedLab" (
    echo.
    echo Note: BreedLab is installed too. Genetics Inc. steps aside, BreedLab shows the badges.
)
echo Done: mod installed.
echo.
choice /C YN /M "Start Planet Zoo 2 now"
if errorlevel 2 exit /b 0
rem via Steam (app id 3219030 = Planet Zoo 2)
start "" "steam://rungameid/3219030"
