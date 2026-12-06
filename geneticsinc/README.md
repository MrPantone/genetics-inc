# Genetics Inc. for Planet Zoo 2 (version 0.2.0)

Breeding badges in the trade hub. Every animal in the Animal Market and in
your Animal Storage gets a small badge:

    Breeding 82% - Rufus, Wolf North | SneakyZoo | carrier 2

(German game: "Zucht 82% - ...")

* **82%**: the genes you can expect in the young of this animal and its
  best partner in your zoo (vitality and longevity count twice).
* **Rufus, Wolf North**: that partner and where it lives (a habitat, or
  "storage"). Parents, children and siblings are never suggested; partners
  near the end of their fertile years count less.
* **SneakyZoo**: the selling zoo (two offers from one zoo may be siblings).
* **colour**: the colour morph the animal shows. With the optional Genetics Inc.
  helper running, also the colours it carries but does not show
  ("carrier 2") or "no colour".

Genetics Inc. only reads. It never buys, sells, moves or changes an animal.

## Install

1. In Steam: right-click Planet Zoo 2 > Manage > Browse local files.
2. Copy the "Win64" folder from the zip into that game folder and choose
   "Replace" / merge. Nothing of the game is overwritten.
3. Check: `Planet Zoo 2\Win64\ovldata\GeneticsInc\Main.ovl` exists.
4. Start the game. Its one-time "modifications detected" notice is expected.

Uninstall: delete `Planet Zoo 2\Win64\ovldata\GeneticsInc`.

## Colour carriers (optional helper)

The game keeps the colour genes hidden from mods. `GeneticsInc-Helper.exe`
(separate download, Windows) reads them from the game's memory while you
play and hands them to Genetics Inc. It reads only; the one thing it writes is a
text block Genetics Inc. reserves for it (its "mailbox"), never game values.
Without the helper the badges show the visible colour only.

With the helper, the badge also names the partner's colours ("Rufus
(carrier 2)") and the chance of a colour in the young ("colour 2 in 25 % of
young"). (BreedLab also marks every colour carrier in the game's own park
animal list; that list lives in the park's HUD page, which Genetics Inc. leaves
alone.)

## With BreedLab

BreedLab shows the same badges (and much more). With BreedLab installed,
Genetics Inc. steps aside; you need only one of the two.

---

**Deutsch, kurz:** Genetics Inc. zeigt im Tiermarkt und im Tierlager an jedem Tier
den besten Zuchtpartner aus deinem Zoo (Park und Lager, mit Gehege), den
erwarteten Genwert der Jungen und die Farbe. Mit dem optionalen Helper auch,
welche Farben ein Tier verdeckt traegt. Genetics Inc. liest nur, es kauft, verkauft
und bewegt nichts.
