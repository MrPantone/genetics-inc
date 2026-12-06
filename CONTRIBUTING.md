# Working on Genetics Inc.

## Toolchain (once)

Needs Windows, Python 3.12, Node 22, git and Git Bash. `tools/build_mod.sh`
expects `toolchain/` next to `tools/` (never committed):

```bash
python -m venv toolchain/venv
toolchain/venv/Scripts/python.exe -m pip install "imageio>=2.26.0" "numpy>=1.26.4,<2.0.0" "pillow>=10.0.1" "bitarray~=2.9.2" "lupa==2.8" "luaparser==4.2.0"
git -c core.longpaths=true clone https://github.com/OpenNaja/cobra-tools.git toolchain/cobra-tools
git -C toolchain/cobra-tools checkout f1d5dbaedfcef6d71ac38e972c7590c9fb57bcb3
```

A local build also wants the game's `oo2core_9_win64.dll` copied to
`toolchain/cobra-tools/modules/formats/utils/oodle/oo2core_8_win64.dll`
(never commit it).

## Day to day

```bash
bash tools/check_mod.sh geneticsinc   # Lua/JS syntax, version numbers, lupa tests
bash tools/build_mod.sh geneticsinc   # -> geneticsinc/dist/Win64/ovldata/GeneticsInc/
bash geneticsinc/tests/smoke/run_smoke.sh   # optional: badges and menu in headless Chromium (playwright)
```

Copy `geneticsinc/dist/Win64` into the game folder and try it in game.

## Rules

* Read-only. The mod and the helper never change animals, money or any game
  value. The only thing the helper writes is the mod's own mailbox
  (`helper/mailbox.py`, `GENETICS_MAILBOX_v1` marker).
* One version everywhere: `Core.sVersion` in `geneticsinc.core.lua`,
  `VERSION` in the JS and the first line of `geneticsinc/README.md`
  (`check_mod.sh` checks it).
* Never commit game files, `dist/`, `.ovl`, zips or `toolchain/`.
