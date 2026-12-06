"""Runs Genetics Inc.'s Lua against BreedLab's fake game API (lupa).

    python geneticsinc/tests/test_geneticsinc.py geneticsinc/lua

The fake zoo and API are the ones of tests/test_logic.py (its first Lua
block), plus genes, habitat names and colour morphs. geneticsinc.parkread.lua is
generated from breedlab.logic.lua first, as the build does. Checks: the park
scan lines (habitat names, genes, parents), species facts JSON, the beacon
pool, the mailbox (GENETICS_ marker, colour genes channel) and that Genetics Inc.
makes no game call that changes anything.
"""
import os
import re
import subprocess
import sys
import tempfile
from lupa import LuaRuntime

LUA_DIR = os.path.abspath(sys.argv[1])
PACK = os.path.dirname(LUA_DIR)
REPO = os.path.dirname(PACK)
fails = 0


def check(label, got, want):
    global fails
    ok = got == want
    fails += 0 if ok else 1
    print(("PASS " if ok else "FAIL ") + label + ": got " + repr(got) + ("" if ok else ", want " + repr(want)))


# the fake game: first Lua block of BreedLab's logic test
src = open(os.path.join(REPO, "tests", "test_logic.py"), encoding="utf-8").read()
prelude = re.search(r'lua\.execute\(r"""(.*?)"""\)', src, re.S).group(1)

tmp = tempfile.mkdtemp()
parkread = os.path.join(tmp, "geneticsinc.parkread.lua")
subprocess.run([sys.executable, "-I", os.path.join(REPO, "tools", "extract_lua.py"),
                os.path.join(REPO, "lua", "breedlab.logic.lua"), parkread, "GeneticsInc.ParkRead"], check=True)

lua = LuaRuntime(unpack_returned_tuples=True)
lua.execute(prelude)
# the game's require finds modules by their lower-case name (as module() stores them)
lua.execute('''local r = require; require = function(n) return package.loaded[string.lower(n)] or r(n) end''')
lua.execute(r"""
-- what Genetics Inc. may call on the animals API: everything that changes the game counts
writes = {}
for _, k in ipairs({ "AttemptToSendToTradeCentre", "SetUsingContraceptive", "InstantlySellAnimal", "ReleaseAnimalIntoWild", "RemoveAnimal" }) do
  local A = api.world.GetWorldAPIs().animals
  local fn = A[k]
  A[k] = function(...) writes[#writes + 1] = k return fn(...) end
end
local A = api.world.GetWorldAPIs().animals
local H = api.world.GetWorldAPIs().habitat
function A:GetGenes(id)
  if animals[id].ex then error("not a habitat animal") end
  local s = { "A", "B", "C", "D", "A", "B" }
  local t = {}
  for i = 1, 12 do t[i] = s[((id + i) % 6) + 1] end
  return { tSize = t, tLongevity = t, tFertility = t, tImmunity = t }
end
function A:GetColourMorphInt(id) return id == 3 and 2 or 0 end
function H:GetHabitatName(h) return "[STRING_LITERAL:Value=|Gehege " .. h .. "|]" end
""")
for name in ("geneticsinc.parkread.lua", "geneticsinc.logic.lua"):
    path = parkread if name == "geneticsinc.parkread.lua" else os.path.join(LUA_DIR, name)
    code = open(path, encoding="utf-8").read()
    mod = "GeneticsInc.ParkRead" if "parkread" in name else "GeneticsInc.Logic"
    lua.execute(code.replace("module(...)", 'module("' + mod + '")'))
lua.execute('Logic = package.loaded["geneticsinc.logic"].oLogic')

check("no scan while the park is not live", lua.eval("Logic:Scan()"), False)
lua.execute("Logic:SetParkLive(true)")
check("scan runs in the park", lua.eval("Logic:Scan()"), True)
lines = lua.eval("Logic.sMine").split("\n")
byname = {l.split("\t")[0]: l.split("\t") for l in lines}
check("habitat animals listed, shoals and vivarium left out", sorted(byname), sorted("Animal%d" % i for i in (1, 2, 3, 4, 5, 6, 8, 9, 10, 11, 12, 20, 21)))
a3 = byname["Animal3"]
check("ten fields per line", len(a3), 10)
check("habitat name (10th field)", a3[9], "Gehege 100")
check("genes as gene=pairs, sorted", [g.split("=")[0] for g in a3[4].split(";")], ["fertility", "immunity", "longevity", "size"])
check("gene pairs: 6 per gene", len(a3[4].split(";")[0].split("=")[1].split(",")), 6)
check("parents by GUID", sorted(a3[6].split(",")), ["1001", "1002"])
check("colour morph flag", (a3[7], byname["Animal1"][7]), ("morph", ""))
check("age in years", a3[8], "4.000")
check("mine text = last scan", lua.eval("Logic:MineText()").count("\n") + 1, len(lines))
lua.execute("Logic:SetParkLive(false)")
check("mine text kept outside the park", lua.eval("Logic:MineText()").count("\n") + 1, len(lines))

check("species facts JSON", lua.eval("Logic:SpeciesInfoJSON()").startswith("{"), True)

lua.execute(r'Logic.sPoolBeacon = "src=market\tkey=a1\tname=Aaron\nsrc=storage\tkey=s1\tname=Lilo"')
lua.execute("Logic:BuildBeacon()")
beacon = lua.eval("Logic.sBeacon")
check("beacon marker", beacon.split("|")[0], "GENETICS_BEACON_v1")
check("beacon pool", "POOL|2\n" in beacon and beacon.endswith("GENETICS_BEACON_END\n"), True)

mb = lua.eval("Logic.sMailbox")
check("mailbox marker of BREEDLAB_'s length", (mb[:19], len("GENETICS_") == len("BREEDLAB_")), ("GENETICS_MAILBOX_v1", True))
check("mailbox payload at byte 34 (as BreedLab's)", mb[33], ".")
# write like the helper (mailbox.py): SEQ/LEN/ADLER header, channels
body = "@@colourgenes|2\nBREEDLAB_COLOURGENES_v1\nS|" + "A" * 48 + "|" + "B" * 12 + "\n@@END"
def adler(s):
    a, b = 1, 0
    for ch in s.encode():
        a = (a + ch) % 65521
        b = (b + a) % 65521
    return b * 65536 + a
payload = "SEQ=%08d|LEN=%08d|ADLER=%08x|" % (1, len(body), adler(body)) + body
lua.execute('local p = ...; Logic.sMailbox = string.sub(Logic.sMailbox, 1, 33) .. p .. string.sub(Logic.sMailbox, 34 + #p)'.replace("...", repr(payload)))
got = lua.eval("Logic:BeaconNow()")
check("colour genes from the mailbox", got is not None and ("S|" + "A" * 48) in got, True)

check("no game call that changes anything", len(lua.eval("writes")), 0)
print(("%d failed" % fails) if fails else "ALL Genetics Inc. TESTS PASSED")
sys.exit(1 if fails else 0)
