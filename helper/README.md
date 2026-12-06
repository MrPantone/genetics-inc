# Genetics Inc. Helper

Optional Windows add-on for the Genetics Inc. mod. It runs in the background
(no window, starts with Windows), waits for `PlanetZoo2.exe` and, while the
game runs:

- **reads** the Genetics Inc. beacon (the storage and market animals the mod
  lists) and finds each animal's hidden colour gene in the game's memory
  (`pz2_table.py`, pointer chains first, content search as fallback),
- writes **only** into Genetics Inc.'s own memory mailbox (`mailbox.py`,
  channel `colourgenes`), never game values,
- optionally closes the game's crash report window after a crash
  (`crash_reporter.exe` from the Planet Zoo 2 folder) once the dump is
  written; the dumps stay.

When the game closes it lets go and waits for the next start.

## Build and install

`helper\build_helper.bat` installs `pymem numpy pyinstaller`, builds
`helper\dist\GeneticsInc-Helper.exe` and offers to install it. From source:
`python breedlab_helper.py --gui` (window) or `python breedlab_helper.py`
(background).

A double-click on the exe opens its window: outside `Documents\GeneticsInc`
**Install** (copy, autostart, desktop and Start menu shortcut) or run once;
installed: connection state (`status.json`), Start / Stop, settings
(`settings.json`: start with Windows, shortcut, close the crash window),
open folder / log, **Uninstall**. The autostart entry runs it with
`--autostart`. Windows SmartScreen warns once: the exe is not signed.

## Files (in `Documents\GeneticsInc`)

| file | what |
|---|---|
| `helper.log` | what the helper did |
| `status.json` | connection state for the window |
| `settings.json` | the window's settings |
| `hints.json` | where it found the table and mailbox last time (faster next start) |
| `colourgenes.txt`, `pool_colourgenes.json` | last colour genes found |

The same program also builds BreedLab's helper (`build_helper.bat breedlab`);
`FLAVOUR` in `breedlab_helper.py` switches markers, folder and duties.
