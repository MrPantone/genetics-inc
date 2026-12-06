@echo off
rem All offline checks: mod (Lua/JS syntax, version, lupa tests) and helper (Python syntax).
setlocal
cd /d "%~dp0"
set "BASH=C:\Program Files\Git\bin\bash.exe"
set FAIL=0
echo === Genetics Inc. mod ===
"%BASH%" tools/check_mod.sh geneticsinc || set FAIL=1
echo.
echo === Helper ===
for %%f in (helper\breedlab_helper.py helper\helper_gui.py helper\beacon.py helper\mailbox.py helper\pz2_table.py) do (
    python -m py_compile %%f && echo py ok   %%f || set FAIL=1
)
echo.
if "%FAIL%"=="0" (echo ALL TESTS PASSED) else (echo TESTS FAILED)
pause
