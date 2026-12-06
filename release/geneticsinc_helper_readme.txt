Genetics Inc. Helper (optional add-on for the Genetics Inc. mod, Windows)
========================================================================

Planet Zoo 2 keeps the colour genes hidden from mods. The helper reads them
from the game's memory while you play and hands them to Genetics Inc., so the
badges also show colour carriers ("carrier 2") and the chance of a colour in
the young.

What it does and does not do
- It READS game memory only. The one thing it writes is a text block that the
  Genetics Inc. mod reserves for it (its "mailbox"). It never changes animals,
  money or any other game value.
- It does not go online.
- Optional: it closes the game's crash report window after a crash (the dump
  files stay). You can turn this off in its window.

Install
1. Install the Genetics Inc. mod first (separate main file).
2. Double-click GeneticsInc-Helper.exe and press "Install".
   It copies itself to Documents\GeneticsInc, starts with Windows (it waits
   quietly until Planet Zoo 2 runs) and adds a desktop and Start menu shortcut.
3. Windows SmartScreen may warn about an unknown publisher, because the exe is
   not signed: "More info" > "Run anyway".

The window (desktop shortcut "Genetics Inc. Helper")
- Connection: Planet Zoo 2 running, Genetics Inc. mod found, mailbox
  connected, how many colour genes it knows.
- Start / Stop, settings (start with Windows, shortcut, crash window),
  open folder, helper log.

Uninstall
Open the window from the desktop shortcut and press "Uninstall" (stops the
helper, removes autostart and shortcuts). Then delete Documents\GeneticsInc.

Files in Documents\GeneticsInc: helper.log, status.json, settings.json,
hints.json (where it found things last time, makes the next start faster),
colourgenes.txt.
