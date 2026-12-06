@echo off
rem Packs Genetics Inc. for Nexus: release\GeneticsInc-<v>.zip and
rem release\GeneticsInc-Helper-<v>.zip. Build mod and helper first.
cd /d "%~dp0"
python tools\package_geneticsinc.py
explorer release
pause
