# BreedLab-Helper

Small Windows add-on for BreedLab (successor of `zoo-auto-mover/colourgenes.py --serve`).
It runs in the background without a window, starts with Windows, waits for
`PlanetZoo2.exe` and, while the game runs, every 15 s:

- **reads** the animal table and the BreedLab beacon (read-only) and finds the
  hidden colour gene of every park, storage and market animal,
- writes **only** into BreedLab's own memory mailbox (`mailbox.py`): channel
  `colourgenes` and the pause switch `control` from `breedlab-control.txt`,
- writes `breedlab-log.txt`, `breedlab-log-archive.txt` and `colourgenes.txt`.

Both helpers (BreedLab and Genetics Inc.) also close the game's crash window
(Frontier `crash_reporter.exe` from the Planet Zoo 2 folder) like a click on X,
once the dump in `%TEMP%\Frontier Developments\Planet Zoo 2\CrashDumps` is
written. Dumps stay; `helper.log` names each closed window
("Absturzfenster geschlossen").

When the game closes, the helper lets go of it and waits for the next start
(it uses almost no CPU while waiting). No web server any more.

## Build and install

Double-click `helper\build_helper.bat`. It installs `pymem numpy pyinstaller`,
builds `helper\dist\BreedLab-Helper.exe` and, after a J/N question, installs it:

- copies the exe to `Documents\BreedLab\`,
- takes over `breedlab-control.txt`, the logs, `colourgenes.txt` and the pool
  cache from `zoo-auto-mover` (only if not there yet),
- adds the autostart entry `HKCU\...\Run\BreedLab-Helper` and starts it.

## Genetics Inc. flavour

`helper\build_helper.bat geneticsinc` builds `GeneticsInc-Helper.exe` (logo
icon). It reads only Genetics Inc.'s beacon and writes only Genetics Inc.'s
mailbox (`GENETICS_` markers). A double-click opens its English window
(`helper_gui.py`, tkinter): outside `Documents\GeneticsInc` Install (copy,
autostart, desktop + Start menu shortcut) or Run once; installed: the
connection state from `status.json` (written by the background helper every
round), Start / Stop, settings (`settings.json`: start with Windows, shortcut,
close the crash window), open folder / log, Uninstall. The autostart entry
runs it with `--autostart` (no window). `--gui` opens the window from source.

## Passing it on

Give others only `helper\dist\BreedLab-Helper.exe`. A double-click outside
`Documents\BreedLab` asks: Yes = install (copy, autostart, start), No = run
once without autostart. The BreedLab mod must be installed in the game. Expect
the SmartScreen warning "unknown publisher" (the exe is not signed).

Uninstall: `BreedLab-Helper.exe --uninstall` or `helper\uninstall_helper.bat` (stops it, removes autostart, keeps the files).

## Files (all in `Documents\BreedLab\`)

| file | what |
|---|---|
| `breedlab-control.txt` | pause switch: `pause` or `weiter` |
| `breedlab-log.txt` | BreedLab's current log (last 400 lines) |
| `breedlab-log-archive.txt` | every log line ever seen |
| `colourgenes.txt` | last colour gene export |
| `helper.log` | what the helper itself did (attach, mailbox writes, errors) |

## Windows Defender

A self-built PyInstaller exe that reads and writes another process's memory
can be flagged as suspicious ("Trojan:Win32/Wacatac" and similar false
positives). If that happens: Windows Security -> Virus & threat protection ->
Protection history -> allow the file, or add `Documents\BreedLab` and
`breedlab\helper\dist` as exclusions.

## Testing without building

    cd helper
    python breedlab_helper.py --console --data C:\temp\bl-test
