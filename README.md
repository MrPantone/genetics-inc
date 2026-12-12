<img src="geneticsinc/ui/UIGameface/GeneticsInc/logo.svg" width="72" align="left" alt="">

# Genetics Inc.

**The best breeding partner for every animal in the Planet Zoo 2 market.**

Every offer in the Animal Market and every animal in your Animal Storage gets
a small badge: the breeding score with the best partner in your zoo, who that
partner is and where it lives, and the colour morphs of both and of their
young. An optional Windows helper also reveals hidden colour carriers.
Read-only: Genetics Inc. never buys, sells, moves or changes an animal.

![Genetics Inc.](docs/media/nexus_cover_v2.png)

![Badges in the Animal Market](docs/screenshots/01_market_badges.png)

Players: download it from Nexus Mods or from this repo's Releases and follow
[geneticsinc/README.md](geneticsinc/README.md).

How colour morphs and carriers work: [interactive genetics sheet](https://mrpantone.github.io/genetics-inc/genetics/)

## What's in here

| Path | What |
|---|---|
| `geneticsinc/` | the mod: `Manifest.xml`, game-side Lua (`lua/`), the trade hub and park pages (`ui/`), tests (`tests/`), player README |
| `shared/js/` | badge, genetics, colour and i18n modules; the build copies them into the mod's UI pack |
| `helper/` | `GeneticsInc-Helper.exe` source: reads the colour genes from the game's memory (read-only) and writes them into the mod's own mailbox; tkinter window `helper_gui.py` |
| `tools/` | `check_mod.sh` (offline checks), `build_mod.sh` (packs the `.ovl` files with cobra-tools), `ppuipkg.py`, `package_geneticsinc.py` |
| `release/` | Nexus page text, helper README for the zip |

## Build

See [CONTRIBUTING.md](CONTRIBUTING.md). In short, on Windows with Git Bash,
Python 3.12 and Node 22:

```
test_all.bat                 offline checks (Lua/JS syntax, versions, lupa tests, helper syntax)
build_geneticsinc.bat        builds geneticsinc\dist\Win64 and copies it into the game
helper\build_helper.bat      builds helper\dist\GeneticsInc-Helper.exe (PyInstaller)
package_geneticsinc.bat      release\GeneticsInc-<v>.zip and GeneticsInc-Helper-<v>.zip
```

Release builds of the helper come from GitHub Actions (`.github/workflows/helper.yml`:
Actions > helper > Run workflow, or a `helper-v<version>` tag), so the exe can be
traced to this code. See [PRIVACY.md](PRIVACY.md).

## How it works

* The mod takes over the game's trade hub and park pages (Coherent UI) the
  way other Planet Zoo 2 UI mods do, reads the park through the game's Lua
  API and draws the badges. Settings live in the player save.
* The game does not give mods the colour genes. The helper finds them in the
  game's memory (pointer chains, then a content search), matches them to the
  animals Genetics Inc. lists in a text "beacon", and writes them back into a
  text "mailbox" that the mod reserves for it. It never writes anything else.

## Origin

Genetics Inc. is the standalone part of BreedLab, a larger breeding mod by the
same author. The history before December 2026 is the helper's history inside
BreedLab. Made with AI assistance (Claude); the commits carry a
`Co-Authored-By: Claude` line.

## License

MIT, see [LICENSE](LICENSE). Not affiliated with Frontier Developments.
Planet Zoo 2 is a trademark of Frontier Developments plc.
