# Genetics Inc. for Planet Zoo 2 (version 0.3.0)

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
  ("carrier 2").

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
young"), and the game's own park animal list (Management > Animals) marks
every colour carrier.

Install the helper: double-click `GeneticsInc-Helper.exe` and press
**Install**. It copies itself to `Documents\GeneticsInc`, starts with Windows
(it waits quietly for Planet Zoo 2) and puts a shortcut on the desktop and in
the Start menu. The shortcut opens its window: whether the helper, the game,
the mod and the mailbox are connected, how many colour genes it knows,
Start / Stop, a few settings, the helper log and Uninstall.

## The Genetics Inc. button

A small logo button at the top right, in the park and in the trade hub,
opens the settings menu:

* **Display**: badges in the market / in storage, partner name, partner's
  habitat, selling zoo, colour morphs; partners from park and storage, park
  only or storage only; hide badges below a score; the scores for green and
  orange; text size; badge language (game, English, Deutsch); colour marks
  in the park animal list. Kept across game starts.
* **Log**: what Genetics Inc. did, in English (park scans, market pages,
  helper colour genes, settings). "Copy" puts it on the clipboard.
* **Status**: the helper connection and the park scan.

## Changes in 0.3.0

* **Colour column** in the market and the storage, right after Maturity:
  round chips per colour morph (filled = shows, cream disc with ring =
  carries, struck number = shown but hidden behind a lower colour), laid out
  as a figure when there are several. Names and colours from the game's
  Zoopedia. Piebald (puffer, nyala, camel, elephant, reef shark) is their
  normal coat and gets no chip.
* **Sort and filter by colour**: click the Colour header (shows first,
  then carriers, then none; again for the other way, a third time off). The
  funnel filters the page by colour. The sort holds when you click a row.
* **Info card** on the badge: the animal, its best partner and the young
  (colour shares per cross), opening out of the badge.
* **Park animal list** (Management > Animals): the same colour chips. A
  renamed animal keeps its chips.
* Rows are matched to animals by the game's own list ID: two animals of one
  name, or a filtered storage list, no longer mix up badges and chips.
* Settings are kept across game starts.
* No park reading while the game changes between park and trade hub.
* Helper 1.11.0: finds the park animals within seconds after loading (fixed
  memory paths for the current game version, beacon searched near its last
  place first), and keeps working after a game update by learning new paths.

## With BreedLab

BreedLab shows the same badges (and much more). With BreedLab installed,
Genetics Inc. steps aside; you need only one of the two.

---

**Deutsch, kurz:** Genetics Inc. zeigt im Tiermarkt und im Tierlager an jedem Tier
den besten Zuchtpartner aus deinem Zoo (Park und Lager, mit Gehege), den
erwarteten Genwert der Jungen und die Farbe. Mit dem optionalen Helper auch,
welche Farben ein Tier verdeckt traegt. Genetics Inc. liest nur, es kauft, verkauft
und bewegt nichts.
