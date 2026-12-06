-----------------------------------------------------------------------
--  Database.GeneticsIncLuaDatabase
--
--  Entry point. Database.Main calls tryrequire("Database.<Pack>LuaDatabase")
--  for every loaded content pack; this module boots Genetics Inc. once.
-----------------------------------------------------------------------
local global  = _G
local api     = global.api
local pcall   = global.pcall
local require = global.require

local GeneticsIncLuaDatabase = module(...)

local bOk, sErr = pcall(function()
	require("GeneticsInc.Core"):Boot()
end)
if not bOk then
	pcall(function() api.debug.Trace("[GeneticsInc] boot failed: " .. global.tostring(sErr)) end)
end

-- Runs on the game's startup coroutine, so the UI overlay can be awaited here.
GeneticsIncLuaDatabase.AddContentToCall = function(_tContentToCall)
	local Core = global.package.loaded["geneticsinc.core"]
	if Core then
		local bOk, sErr = pcall(Core.WaitUntilReady, Core)
		if not bOk then
			pcall(function() api.debug.Trace("[GeneticsInc] WaitUntilReady failed: " .. global.tostring(sErr)) end)
		end
	end
end
