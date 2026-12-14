// The game's colour variants per species as switch positions (Zoopedia
// ColourmorphK = switch K+1), a fixed list so badges know them before the
// Zoopedia is read. Made by tools/make_colourlist.py from the
// "Zoopedia-Farben | ..." lines a Farb-Inventur start writes to the BreedLab
// log; the market inventory only checks it. Species ID (lower case, without
// "Animal_") -> { switch: name }. Empty until made.
export const COLOUR_SWITCHES = {};
