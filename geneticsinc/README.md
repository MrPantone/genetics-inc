# Genetics Inc. for Planet Zoo 2 (version 0.3.0)

Your zoo's DNA testing lab. Every animal in the Animal Market and in your
Animal Storage gets a breeding badge and a Colour column:

    Breeding 82% - Dahiru, Aquarium 2 -> (2) 25 %


* **82%**: the genes you can expect in the young of this animal and its best
  partner in your zoo. Vitality and longevity count twice, fertility and
  immunity once. Green and orange show at a glance which offers are worth a look.
* **Dahiru, Aquarium 2**: that partner and where it lives (a habitat, or
  "storage"). Partners come from your park and your storage. Parents, children
  and siblings are never suggested; partners near the end of their fertile
  years count less.
* **-> (2) 25 %**: the colour the young can get with that partner, and the chance.
* **Colour column** (next to Maturity): the animal's colour genes as numbered
  chips. A full chip means the animal shows that colour, a ring means it
  carries it hidden, a faded chip is a second colour the animal carries
  twice but that is hidden behind the first (masked). The number is the colour switch (1-6), the chip colour is
  the species' own variant (white, black, gold, blue ...). Click the column
  header to sort by colour. Piebald counts as normal coat, not
  as a colour.
* **Info card**: hover a row and the breeding badge opens into the full result: partner and its colours, every colour
  chance of the young, and what each number means for this species.

New to colour morphs and carriers? The interactive explainer sheet shows
how they are inherited, with a live Punnett square:
https://mrpantone.github.io/genetics-inc/genetics/

Genetics Inc. only reads. It never buys, sells, moves or changes an animal.

## Best possible young (optional)

By default the score is the *average* young. Switch "Breeding % by" to
**Best possible** to rank by the best young a pair can have instead; the badge
then reads "Breeding 74% · max 100%". Useful when you breed towards 100 % and
can wait a few generations.

## Install

1. In Steam: right-click Planet Zoo 2 > Manage > Browse local files.
2. Copy the "Win64" folder from the zip into that game folder and choose
   "Replace" / merge. Nothing of the game is overwritten.
3. Check: `Planet Zoo 2\Win64\ovldata\GeneticsInc\Main.ovl` exists.
4. Start the game. Its one-time "modifications detected" notice is expected.

Updating: copy the new Win64 folder over the old one. Your settings stay.
Uninstall: delete `Planet Zoo 2\Win64\ovldata\GeneticsInc`.

## Colour carriers (optional helper)

The game keeps the colour genes hidden from mods. `GeneticsInc-Helper.exe`
(separate download, Windows) reads them from the game's memory while you play
and hands them to Genetics Inc. It reads only; the one thing it writes is a
text block Genetics Inc. reserves for it (its "mailbox"), never game values.
Without the helper the Colour column shows the visible colour only.

With the helper you also see carriers (ring chips), the partner's colours, the
colour chances of the young, and colour marks in the game's own park animal
list (Management > Animals). Colours usually appear about a second after a
market page or your storage opens.

Install: double-click `GeneticsInc-Helper.exe` and press **Install**. It copies
itself to `Documents\GeneticsInc`, starts with Windows (it waits quietly for
Planet Zoo 2) and adds a desktop and Start menu shortcut. The shortcut opens
its window: connection, colour genes known, Start / Stop, settings, helper log
and Uninstall. After a small game patch the helper finds its way again by
itself; after a big update it may need a new version.

## The Genetics Inc. button

A small logo button at the top right, in the park and in the trade hub:

* **Display**: badges in the market / in storage, partner name, partner's
  habitat, selling zoo, colour morphs; partners from park and storage, park
  only or storage only; Breeding % by average or best possible young; hide
  badges below a score; the scores for green and orange; text size; language
  (game, English, Deutsch); colour marks in the park animal list.
  Kept with your player profile across game starts.
* **Log**: what Genetics Inc. did, in English. "Copy" puts it on the clipboard.
* **Status**: helper connection, park scan, version.

## Bug reports

Menu > Log > Copy, paste it into your post. With the helper, also attach
`Documents\GeneticsInc\helper.log` and `gi.log`.

## Technical notes, for modders

The game keeps a table of park animals with 400 bytes per animal. The four
visible genes sit at offset `+0x1e`, one byte per letter (A=0, B=1, C=2,
D=3). The hidden colour gene is a fifth block of 12 bytes at `+0x5f`: bytes
1 to 6 are the copy from the mother, bytes 7 to 12 the copy from the father,
switch 1 first. A child's first letter comes from the mother and the second
from the father.

The visible genes follow the same layout: fertility and immunity count mixed
pairs, size and longevity count A and B letters out of 12, and the game rounds
down. Switch N corresponds to the game's morph index N - 1 (wolf: morph 0
white, morph 2 red). Checked on wolves, warthogs and turtles, with no
exceptions found. Interactive sheet:
https://mrpantone.github.io/genetics-inc/genetics/

## With BreedLab

BreedLab shows the same badges (and much more). With BreedLab installed,
Genetics Inc. steps aside; you need only one of the two.
