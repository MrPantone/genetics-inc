-----------------------------------------------------------------------
--  Database.GeneLabLuaDatabase
--
--  Entry point. Database.Main calls tryrequire("Database.<Pack>LuaDatabase")
--  for every loaded content pack; this module boots Gene Lab once.
-----------------------------------------------------------------------
local global  = _G
local api     = global.api
local pcall   = global.pcall
local require = global.require

local GeneLabLuaDatabase = module(...)

local bOk, sErr = pcall(function()
	require("GeneLab.Core"):Boot()
end)
if not bOk then
	pcall(function() api.debug.Trace("[GeneLab] boot failed: " .. global.tostring(sErr)) end)
end

-- Runs on the game's startup coroutine, so the UI overlay can be awaited here.
GeneLabLuaDatabase.AddContentToCall = function(_tContentToCall)
	local Core = global.package.loaded["genelab.core"]
	if Core then
		local bOk, sErr = pcall(Core.WaitUntilReady, Core)
		if not bOk then
			pcall(function() api.debug.Trace("[GeneLab] WaitUntilReady failed: " .. global.tostring(sErr)) end)
		end
	end
end
