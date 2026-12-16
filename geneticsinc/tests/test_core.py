"""Genetics Inc.'s core against a tiny fake game (lupa).

    python geneticsinc/tests/test_core.py geneticsinc/lua

Checks the park page take-over (and stepping aside for BreedLab), the
settings kept in the fake player save, the English log, and the page
events both pages share.
"""
import os
import sys
from lupa import LuaRuntime

LUA_DIR = os.path.abspath(sys.argv[1])
fails = 0


def check(label, got, want):
    global fails
    ok = got == want
    fails += 0 if ok else 1
    print(("PASS " if ok else "FAIL ") + label + ": got " + repr(got) + ("" if ok else ", want " + repr(want)))


lua = LuaRuntime(unpack_returned_tuples=True)
lua.execute(r"""
function module(name) local t = {} package.loaded[string.lower(name)] = t return t end
T = 100
saved = {}
api = {
  debug = { Trace = function() end },
  time = { GetTotalTimeUnscaled = function() return T end },
  ui2 = { LoadOverlay = function() end, IsOverlayLoaded = function() return true end, MapResources = function() end },
  player = { GetGameOwner = function() return 1 end },
  save = { RequestSaveMainPlayer = function() end },
  input = { CopyToClipboard = function(s) copied = s end },
}
player = { data = {} }
function player:GetData(k) return self.data[k] end
function player:SetData(t, k) self.data[k] = t end
package.loaded["database.gamedatabase"] = { GetPlayerKey = function() return 7 end, GetPlayer = function() return player end }
fakeLogic = { sColourGenes = "", sMailboxState = "empty", sBeaconState = "seq 1", nMine = 0, nMineSpecies = 0,
  Init = function() end, BeaconNow = function(self) return self.sColourGenes end,
  _toJSON = function(t) local o = {} for k, v in pairs(t) do o[#o + 1] = k .. "=" .. tostring(v) end table.sort(o) return table.concat(o, ";") end }
package.loaded["geneticsinc.logic"] = { oLogic = fakeLogic }
function newUI(addr)
  local o = { sViewAddress = addr, tOnReadyCallbacks = {}, L = {}, sent = {} }
  function o:AddEventListener(ev, n, fn, arg) self.L[ev] = function(...) return fn(arg, ...) end end
  function o:TriggerEventAtNextAdvance(ev, ...) self.sent[#self.sent + 1] = { ev, ... } end
  return o
end
function lastSent(o, ev) for i = #o.sent, 1, -1 do if o.sent[i][1] == ev then return o.sent[i][2] end end end
""")
code = open(os.path.join(LUA_DIR, "geneticsinc.core.lua"), encoding="utf-8").read()
lua.execute(code.replace("module(...)", 'module("GeneticsInc.Core")'))
lua.execute('Core = package.loaded["geneticsinc.core"]; Core.oLogic = fakeLogic; Core:_LoadOverlay(); Core.bProbeOk = true')

lua.execute('hud = newUI("coui://UIGameface/HUD.html"); Core:_TakeOverHUD(hud)')
check("park page swapped", lua.eval("hud.sViewAddress"), "coui://UIGameface/GeneticsIncHUD.html")
check("ready hook added", lua.eval("#hud.tOnReadyCallbacks"), 1)
lua.execute("hud.tOnReadyCallbacks[1]()")
check("park events listened", all(lua.eval("hud.L['%s'] ~= nil" % e) for e in ("GeneticsInc_UI_Hello", "GeneticsInc_UI_SetSettings", "GeneticsInc_UI_GetLog", "GeneticsInc_UI_Mine", "GeneticsInc_UI_Beat")), True)

lua.execute('other = newUI("coui://UIGameface/OtherModHUD.html"); Core:_TakeOverHUD(other)')
check("another mod's page left alone", lua.eval("other.sViewAddress"), "coui://UIGameface/OtherModHUD.html")

lua.execute('package.loaded["breedlab.core"] = { sOverlayState = "mapped", bProbeOk = true }; h2 = newUI("coui://UIGameface/HUD.html"); Core:_TakeOverHUD(h2); package.loaded["breedlab.core"] = nil')
check("steps aside for BreedLab", lua.eval("h2.sViewAddress"), "coui://UIGameface/HUD.html")

# 16.12.: no player profile yet (trade page at game start) -> "!wait", nothing cached
lua.execute('local G = package.loaded["database.gamedatabase"]; G.GetPlayerKey = function() return 0 end; hud.L.GeneticsInc_UI_Hello(1)')
check("no profile yet: page waits", lua.eval('lastSent(hud, "GeneticsInc_UI_Settings")'), "!wait")
check("no profile yet: nothing cached", lua.eval('Core.sSettings == nil'), True)
lua.execute('package.loaded["database.gamedatabase"].GetPlayerKey = function() return 7 end')
lua.execute('hud.L.GeneticsInc_UI_Hello(1)')
check("no settings yet", lua.eval('lastSent(hud, "GeneticsInc_UI_Settings")'), "")
lua.execute('fe = newUI("x"); Core.oFEUI = fe; hud.L.GeneticsInc_UI_SetSettings(\'{"minScore":20}\')')
check("settings in the player save", lua.eval('player.data.GeneticsInc.P1'), '{"minScore":20}')
check("other page gets them", lua.eval('lastSent(fe, "GeneticsInc_UI_Settings")'), '{"minScore":20}')
lua.execute('hud.L.GeneticsInc_UI_SetSettings("not json")')
check("bad settings refused", lua.eval('player.data.GeneticsInc.P1'), '{"minScore":20}')
lua.execute('Core.sSettings = nil; hud.L.GeneticsInc_UI_Hello(1)')
check("kept settings read back", lua.eval('lastSent(hud, "GeneticsInc_UI_Settings")'), '{"minScore":20}')
# 16.12.: the trade page's tick writes the player save too (30 s apart)
lua.execute('saves = 0; api.save = api.save or {}; api.save.RequestSaveMainPlayer = function() saves = saves + 1 end')
lua.execute('Core.nStoreSavedAt = nil; Core.bStorePending = true; T = 100; Core:FlushStore(); Core.bStorePending = true; T = 110; Core:FlushStore()')
check("player save requested once in 30 s", lua.eval('saves'), 1)

lua.execute('T = 130; hud.L.GeneticsInc_UI_Log("Market page: 20 animals"); hud.L.GeneticsInc_UI_Log("Market page: 20 animals"); hud.L.GeneticsInc_UI_GetLog(1)')
text = lua.eval('lastSent(hud, "GeneticsInc_UI_LogData")')
check("log starts with NOW", text.split("\n")[0], "NOW\t130.0")
check("repeated line counted", text.split("\n")[-1], "130.0\tMarket page: 20 animals (x2)")
check("settings write logged", "Settings kept" in text, True)

lua.execute('fakeLogic.sColourGenes = "a\\nb\\nc"; hud.L.GeneticsInc_UI_Beat(1)')
check("colour genes to the park page", lua.eval('lastSent(hud, "GeneticsInc_UI_ColourGenes")'), "a\nb\nc")
lua.execute('hud.L.GeneticsInc_UI_GetLog(1)')
check("colour genes logged", "Colour genes from the helper: 3 animals" in lua.eval('lastSent(hud, "GeneticsInc_UI_LogData")'), True)
lua.execute('hud.L.GeneticsInc_UI_Status(1)')
check("status has the colour count", "colourGenes=3" in lua.eval('lastSent(hud, "GeneticsInc_UI_StatusData")'), True)
lua.execute('hud.L.GeneticsInc_UI_Copy("hello")')
check("copy", (lua.eval("copied"), lua.eval('lastSent(hud, "GeneticsInc_UI_Copied")')), ("hello", "api.input.CopyToClipboard"))

# 06.12. (crash after toggling badges): a mod file sees no Lua globals, every
# library it uses must be a local taken from global. Static check.
import re as _re
for _f in ("geneticsinc.core.lua", "geneticsinc.logic.lua"):
    _s = open(os.path.join(LUA_DIR, _f), encoding="utf-8").read()
    _locs = set(_re.findall(r"^local\s+(\w+)\s*=\s*global\.", _s, _re.M))
    _c = _re.sub(r"--[^\n]*", "", _s)
    _c = _re.sub(r'"(\\.|[^"\\])*"', '""', _c)
    _miss = sorted(g for g in ("math", "os", "pairs", "next", "select", "setmetatable", "error", "string", "table",
                               "tostring", "tonumber", "type", "ipairs", "pcall", "coroutine")
                   if _re.search(r"(?<![\w.:])" + g + r"\b\s*[.(]", _c) and g not in _locs)
    check("globals as locals in " + _f, _miss, [])

print("ALL CORE TESTS PASSED" if fails == 0 else f"{fails} FAILED")
sys.exit(1 if fails else 0)
