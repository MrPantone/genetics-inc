#!/usr/bin/env bash
# Builds a content-pack mod from a source folder.
#
#   tools/build_mod.sh <src_dir> [out_dir]
#
# <src_dir> must contain:
#   Manifest.xml   <ContentPack><Name>PACK</Name>...  (PACK = folder/pack name)
#   lua/           *.lua files, named <module.name.lowercase>.lua
#                  (database.<pack>luadatabase.lua is the entry point)
#   ui/            optional; files as served, e.g. ui/UIGameface/PACKHUD.html
#   README.md      optional (or README.txt), copied next to Win64/
# Output: <out_dir>/Win64/ovldata/PACK/{Manifest.xml, Main.ovl, UI/PACKUI.ovl}
# (default out_dir: <src_dir>/dist)
set -euo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"
TC="$(dirname "$HERE")/toolchain"
PY="$TC/venv/Scripts/python.exe"
COBRA="$TC/cobra-tools"
SRC="$(cd "$1" && pwd)"
DIST="${2:-$SRC/dist}"
PACK="$(sed -n 's:.*<Name>\(.*\)</Name>.*:\1:p' "$SRC/Manifest.xml" | head -1)"
[ -n "$PACK" ] || { echo "no <Name> in $SRC/Manifest.xml"; exit 1; }
[ -x "$PY" ] || { echo "toolchain missing: run tools/setup_toolchain.sh"; exit 1; }

WORK="$SRC/.build"
OUT="$DIST/Win64/ovldata/$PACK"
rm -rf "$WORK" "$DIST"
mkdir -p "$WORK/lua" "$OUT"

cp "$SRC"/lua/*.lua "$WORK/lua/"
# Genetics Inc.: BreedLab's read-only park functions, generated from
# breedlab.logic.lua at every build (tools/extract_lua.py). The file
# EXTRACT_LUA holds "<path from the repo root> <module name>".
if [ -f "$SRC/EXTRACT_LUA" ]; then
	read -r XFROM XMOD < "$SRC/EXTRACT_LUA"
	"$PY" -I "$HERE/extract_lua.py" "$(dirname "$SRC")/$XFROM" "$WORK/lua/$(echo "$XMOD" | tr '[:upper:]' '[:lower:]').lua" "$XMOD"
fi
# build stamp: date + short hash of all sources, replaces __BL_BUILD__ in the
# built Lua and JS (the game log and the BreedLab window show it; the same
# line goes to dist/BUILD.txt, so Claude can see which build was made last)
HASH="$( (cat "$SRC"/lua/*.lua; find $(for d in "$SRC/ui" "$SRC/shared" "$(dirname "$SRC")/shared"; do [ -d "$d" ] && echo "$d"; done) -type f -name '*.js' -o -type f -name '*.css' -o -type f -name '*.html' | sort | xargs cat) 2>/dev/null | sha1sum | cut -c1-7)"
BUILD="$(date '+%Y-%m-%d %H:%M') #$HASH"
sed -i "s|__BL_BUILD__|$BUILD|g" "$WORK"/lua/*.lua
(cd "$COBRA" && "$PY" ovl_tool_cmd.py new -i "$WORK/lua" -g "Planet Coaster 2" -c ZLIB -o "$OUT/Main.ovl" -f 2>&1 | grep -E "ERROR|Traceback" || true)
FILES=("$OUT/Main.ovl")

if [ -d "$SRC/ui" ]; then
	mkdir -p "$WORK/ui" "$OUT/UI"
	PKG="$(echo "$PACK" | tr '[:upper:]' '[:lower:]')ui.ppuipkg"
	mkdir -p "$WORK/uisrc"
	cp -r "$SRC/ui/." "$WORK/uisrc/"
	# shared modules (genetics, market badges, ...) used by BreedLab and Gene
	# Lab: shared/js next to the pack or one folder up, copied into the pack's
	# own js folder (the modules import each other with ./ paths)
	SHARED="$SRC/shared/js"; [ -d "$SHARED" ] || SHARED="$(dirname "$SRC")/shared/js"
	if [ -d "$SHARED" ]; then
		JSDIR="$WORK/uisrc/UIGameface/js/mods/$(echo "$PACK" | tr '[:upper:]' '[:lower:]')"
		mkdir -p "$JSDIR"
		cp "$SHARED"/*.js "$JSDIR/"
	fi
	find "$WORK/uisrc" -type f -name '*.js' -exec sed -i "s|__BL_BUILD__|$BUILD|g" {} +
	"$PY" -I "$HERE/ppuipkg.py" pack "$WORK/uisrc" "$PACK/UI" "$WORK/ui/$PKG" > /dev/null
	(cd "$COBRA" && "$PY" ovl_tool_cmd.py new -i "$WORK/ui" -g "Planet Coaster 2" -c ZLIB -o "$OUT/UI/${PACK}UI.ovl" -f 2>&1 | grep -E "ERROR|Traceback" || true)
	FILES+=("$OUT/UI/${PACK}UI.ovl")
fi

# Header byte 4 is the platform flag: the game and working PZ2 mods use 0x01,
# cobra-tools writes 0x00.
for f in "${FILES[@]}"; do
	[ -f "$f" ] || { echo "build failed: $f missing"; exit 1; }
	printf '\x01' | dd of="$f" bs=1 seek=4 count=1 conv=notrunc 2>/dev/null
done

cp "$SRC/Manifest.xml" "$OUT/"
for r in README.md README.txt; do [ -f "$SRC/$r" ] && { cp "$SRC/$r" "$DIST/"; break; }; done
echo "$BUILD" > "$DIST/BUILD.txt"
rm -rf "$WORK"
echo "built $PACK, build $BUILD:"
find "$DIST" -type f -printf '  %8s  %P\n'
