@echo off
rem Builds GeneticsInc-Helper.exe and installs it (autostart, Documents\GeneticsInc).
rem The game may keep running.
setlocal
cd /d "%~dp0"

rem "build_helper.bat breedlab" builds BreedLab's flavour of the same program
set FLAV=GeneticsInc
if /I "%~1"=="breedlab" set FLAV=BreedLab
> flavour_build.py echo NAME = "%FLAV%"
set ICON=
if "%FLAV%"=="GeneticsInc" set ICON=--icon "%~dp0geneticsinc.ico"

where python >nul 2>nul
if errorlevel 1 (
    echo Python not found. Install Python 3 from python.org with "Add to PATH".
    pause
    exit /b 1
)

echo === Packages ^(pymem, numpy, pyinstaller^) ===
python -m pip install --upgrade --quiet pymem numpy pyinstaller
if errorlevel 1 (
    echo pip failed.
    pause
    exit /b 1
)

echo.
echo === Build ===
python ..\tools\make_version_file.py auto "%~dp0.build\version.txt"
python -m PyInstaller --noconfirm --clean --onefile --noconsole --noupx --version-file "%~dp0.build\version.txt" --name %FLAV%-Helper %ICON% --hidden-import helper_gui ^
    --distpath dist --workpath .build --specpath .build breedlab_helper.py
if errorlevel 1 (
    echo.
    echo Build failed.
    pause
    exit /b 1
)
echo Built: %~dp0dist\%FLAV%-Helper.exe

echo.
choice /C YN /M "Install now (autostart, folder Documents\%FLAV%)"
if errorlevel 2 (
    echo Not installed.
    pause
    exit /b 0
)
rem a running old helper would block replacing the exe
taskkill /IM %FLAV%-Helper.exe /F >nul 2>nul
timeout /t 2 /nobreak >nul
"dist\%FLAV%-Helper.exe" --install
if errorlevel 1 (
    echo Install failed. Windows Defender may have blocked the exe ^(see helper\README.md^).
    pause
    exit /b 1
)
echo Done.
pause
