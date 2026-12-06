-----------------------------------------------------------------------
--  GeneticsInc.Core
--
--  Genetics Inc.: the market and storage lists of the trade hub get a badge per
--  animal with its best breeding partner in your zoo (park and storage,
--  with the habitat) and its colour (shown colour; carriers with the
--  optional Genetics Inc. helper). Read only: Genetics Inc. never moves, sells or
--  changes an animal.
--
--  Boot: a require hook patches game modules when they load (chains with
--  other mods' hooks); the UI overlay (Win64/ovldata/GeneticsInc/UI) is loaded
--  and a hidden probe page proves it serves files; then the trade hub's
--  page (Frontend.html) is swapped for GeneticsIncFrontend.html, the game's
--  page plus js/mods/geneticsinc/geneticsinc.js. If BreedLab is installed it
--  already shows the same badges: Genetics Inc. then leaves the page alone.
--  If any UI step fails the vanilla page is used, so the game always works.
--
--  Most of this file follows BreedLab's core (breedlab.core.lua).
-----------------------------------------------------------------------
local global    = _G
local api       = global.api
local pcall     = global.pcall
local tostring  = global.tostring
local type      = global.type
local ipairs    = global.ipairs
local string    = global.string
local table     = global.table
local coroutine = global.coroutine
local tonumber  = global.tonumber

local Core = module(...)

Core.sVersion = "0.1.0"
Core.sBuild = "__BL_BUILD__"   -- replaced by tools/build_mod.sh (date + source hash)
Core.bBooted = false

Core.sOverlayName = "GeneticsIncUI"
Core.sOverlayPath = "GeneticsInc/UI/GeneticsIncUI"
Core.sProbeAddress = "coui://UIGameface/GeneticsInc/probe.html"
Core.sFrontendPage = "coui://UIGameface/Frontend.html"
Core.sModFrontend = "coui://UIGameface/GeneticsIncFrontend.html"
Core.sOverlayState = "not loaded" -- "loading" | "mapped" | "failed" | "unloaded"
Core.bProbeOk = false
Core.oFEUI = nil
Core.sFEState = "not seen"
-- park scans: every nScanEvery seconds (real time) while the park is live
Core.nScanEvery = 20
Core.nLastScan = nil
Core.sTickState = "no park tick yet"

Core.tPatches = {}
Core.tPatched = {}

local function trace(sMsg)
	pcall(function() api.debug.Trace("[GeneticsInc] " .. sMsg) end)
end
Core.Trace = trace

local function logic()
	return Core.oLogic
end

local function now()
	local n = 0
	pcall(function() n = api.time.GetTotalTimeUnscaled() end)
	return tonumber(n) or 0
end

-----------------------------------------------------------------------
-- module patching
-----------------------------------------------------------------------
Core.AddModulePatch = function(self, sModuleName, fnPatch)
	local sKey = string.lower(sModuleName)
	local tList = self.tPatches[sKey]
	if not tList then
		tList = {}
		self.tPatches[sKey] = tList
	end
	tList[#tList + 1] = fnPatch
	local tLoaded = self:_FindLoaded(sKey)
	if type(tLoaded) == "table" then
		self:_ApplyPatches(sKey, tLoaded)
	end
end

-- 06.12. (game update of 03.12.): the game's database C0GlobeAreaPinData
-- now requires "UI.Controllers.FrontEndUI" at boot, before this mod is
-- loaded. package.loaded keeps the name as written (capital E), so a
-- lookup by the lower-cased name missed it, the market page was never
-- swapped and the trade screen showed no BreedLab button or badges.
-- Compare the names case-insensitively.
-- 06.12.: patches for game modules that were loaded without passing our
-- require hook (e.g. by a script that kept the original require). Runs on
-- the startup coroutine once all databases are in, and again on demand.
Core._ApplyPending = function(self)
	for sKey in global.pairs(self.tPatches) do
		local tLoaded = self:_FindLoaded(sKey)
		if type(tLoaded) == "table" then
			self:_ApplyPatches(sKey, tLoaded)
		end
	end
end

Core._FindLoaded = function(self, sKey)
	local tLoaded = global.package and global.package.loaded
	if type(tLoaded) ~= "table" then
		return nil
	end
	if tLoaded[sKey] ~= nil then
		return tLoaded[sKey]
	end
	for k, v in global.pairs(tLoaded) do
		if type(k) == "string" and string.lower(k) == sKey then
			return v
		end
	end
	return nil
end

Core._ApplyPatches = function(self, sKey, tModule)
	local tList = self.tPatches[sKey]
	if not tList or type(tModule) ~= "table" then
		return
	end
	self.tPatched[sKey] = self.tPatched[sKey] or {}
	for i, fnPatch in ipairs(tList) do
		if not self.tPatched[sKey][i] then
			self.tPatched[sKey][i] = true
			local bOk, sErr = pcall(fnPatch, tModule)
			if not bOk then
				trace("patch for " .. sKey .. " failed: " .. tostring(sErr))
			end
		end
	end
end

Core._InstallRequireHook = function(self)
	local fnRequire = global.require
	local fnTryRequire = global.tryrequire
	local function after(sName, tModule)
		if type(sName) == "string" and type(tModule) == "table" then
			local sKey = string.lower(sName)
			if self.tPatches[sKey] then
				self:_ApplyPatches(sKey, tModule)
			end
		end
		return tModule
	end
	global.require = function(sName, ...)
		return after(sName, fnRequire(sName, ...))
	end
	if fnTryRequire then
		global.tryrequire = function(sName, ...)
			return after(sName, fnTryRequire(sName, ...))
		end
	end
end

-----------------------------------------------------------------------
-- UI overlay (as BreedLab)
-----------------------------------------------------------------------
Core._CanYield = function(self)
	local co, bMain = coroutine.running()
	return co ~= nil and not bMain
end

Core._LoadOverlay = function(self)
	local bOk, sErr = pcall(function()
		api.ui2.LoadOverlay(self.sOverlayName, self.sOverlayPath)
	end)
	if not bOk then
		self.sOverlayState = "failed"
		trace("LoadOverlay failed: " .. tostring(sErr))
		return
	end
	self.sOverlayState = "loading"
	self:_TryMap()
end

-- Called from the database's AddContentToCall, which the game runs on its
-- startup coroutine. Bounded, so a broken overlay costs a few seconds once.
Core.WaitUntilReady = function(self)
	self:_ApplyPending()
	if self.bWaited or not self:_CanYield() then
		return
	end
	self.bWaited = true
	local nFrames = 0
	while self.sOverlayState == "loading" and nFrames < 300 do
		if self:_TryMap() then
			break
		end
		nFrames = nFrames + 1
		coroutine.yield()
	end
	nFrames = 0
	while self.sOverlayState == "mapped" and not self.bProbeOk and nFrames < 180 do
		nFrames = nFrames + 1
		coroutine.yield()
	end
	-- Destroy the probe here, on the startup coroutine. Never from a UI
	-- callback: DestroyView inside a view callback deadlocks the UI engine.
	if self.bProbeOk then
		self:_ShutdownProbe()
	end
	trace("overlay " .. self.sOverlayState .. ", probe " .. tostring(self.bProbeOk))
end

Core._TryMap = function(self)
	if self.sOverlayState ~= "loading" then
		return self.sOverlayState == "mapped"
	end
	local bOk, bLoaded = pcall(api.ui2.IsOverlayLoaded, self.sOverlayName)
	if not bOk or not bLoaded then
		return false
	end
	local bMapped, sErr = pcall(api.ui2.MapResources, self.sOverlayName)
	if not bMapped then
		self.sOverlayState = "failed"
		trace("MapResources failed: " .. tostring(sErr))
		return false
	end
	self.sOverlayState = "mapped"
	self:_StartProbe()
	return true
end

Core._StartProbe = function(self)
	local bOk, sErr = pcall(function()
		local ViewWrapper = global.require("UI2.ViewWrapper")
		local oProbe = ViewWrapper:new()
		oProbe:Init({
			sViewName = "GeneticsIncProbe",
			sViewAddress = self.sProbeAddress,
			bRenderToScreen = false,
			bRenderToFullScreen = false,
			nViewWidth = 16,
			nViewHeight = 16,
			fnOnReadyCallback = function()
				self.bProbeOk = true
			end,
		})
		self.oProbe = oProbe
	end)
	if not bOk then
		trace("probe failed to start: " .. tostring(sErr))
	end
end

Core._ShutdownProbe = function(self)
	if self.oProbe ~= nil then
		pcall(function() self.oProbe:Shutdown() end)
		self.oProbe = nil
	end
end

-- On exit the game unmaps and unloads its own UI overlays; ours must go
-- the same way, or the UI system shuts down with an overlay still mapped.
Core.UnloadOverlay = function(self)
	if self.sOverlayState ~= "mapped" and self.sOverlayState ~= "loading" then
		return
	end
	pcall(api.ui2.UnmapResources, self.sOverlayName)
	if self:_CanYield() then
		local nFrames = 0
		while nFrames < 300 do
			local bOk, bDone = pcall(api.ui2.AreResourcesUnmapped, self.sOverlayName)
			if not bOk or bDone then
				break
			end
			nFrames = nFrames + 1
			coroutine.yield()
		end
	end
	pcall(api.ui2.UnloadOverlay, self.sOverlayName)
	self.sOverlayState = "unloaded"
end

Core._PatchGameScript = function(self, GameScript)
	local fnPrepare = GameScript.OnPrepareToShutdown
	if type(fnPrepare) ~= "function" then
		return
	end
	GameScript.OnPrepareToShutdown = function(oGame, ...)
		local bOk, sErr = pcall(self.UnloadOverlay, self)
		if not bOk then
			trace("overlay unload failed: " .. tostring(sErr))
		end
		return fnPrepare(oGame, ...)
	end
end

-----------------------------------------------------------------------
-- the park world: live flag, and the park scan on the world's own advance
-- (Genetics Inc. has no page in the park; every nScanEvery seconds it reads the
-- park animals for the market page)
-----------------------------------------------------------------------
Core._Tick = function(self)
	local Logic = logic()
	if Logic == nil or not Logic.bParkLive then
		return
	end
	local nNow = now()
	if nNow == 0 or (self.nLastScan ~= nil and nNow - self.nLastScan < self.nScanEvery) then
		return
	end
	self.nLastScan = nNow
	local bOk, sErr = pcall(Logic.Scan, Logic)
	self.sTickState = bOk and tostring(Logic.sScanState) or ("scan failed: " .. tostring(sErr))
	if not bOk then
		trace(self.sTickState)
	end
end

Core._PatchDarwinWorld = function(self, DarwinWorld)
	local function setLive(bLive)
		local Logic = logic()
		if Logic and Logic.SetParkLive then
			pcall(Logic.SetParkLive, Logic, bLive)
		end
		if bLive then
			self.nLastScan = nil
		end
	end
	local function wrap(sName, bLive)
		local fn = DarwinWorld[sName]
		if type(fn) ~= "function" then
			return
		end
		DarwinWorld[sName] = function(...)
			if not bLive then
				setLive(false)
			end
			local tRes = table.pack(fn(...))
			if bLive then
				setLive(true)
			end
			return table.unpack(tRes, 1, tRes.n)
		end
	end
	wrap("OnActivate", true)
	wrap("OnDeactivate", false)
	wrap("OnQuitRequested", false)
	wrap("OnUnload", false)
	wrap("OnShutdown", false)
	-- the world's per-frame advance drives the scan timer (after the game's own work)
	for _, sName in ipairs({ "Advance", "OnAdvance" }) do
		local fn = DarwinWorld[sName]
		if type(fn) == "function" then
			DarwinWorld[sName] = function(...)
				local tRes = table.pack(fn(...))
				pcall(self._Tick, self)
				return table.unpack(tRes, 1, tRes.n)
			end
			self.sTickState = "ticks on DarwinWorld." .. sName
			break
		end
	end
end

-----------------------------------------------------------------------
-- the trade hub page (Frontend.html, UI.Controllers.FrontendUI)
-----------------------------------------------------------------------
Core.SendToFE = function(self, sEvent, ...)
	local oUI = self.oFEUI
	if oUI == nil then
		return false
	end
	local tArgs = table.pack(...)
	return (pcall(function()
		oUI:TriggerEventAtNextAdvance(sEvent, table.unpack(tArgs, 1, tArgs.n))
	end))
end

-- ViewWrapper:AddEventListener(sEventName, nArgCount, fnCallback, callbackArgument):
-- nArgCount must match the number of arguments the page sends.
local function listen(oUI, sEvent, nArgCount, fn)
	oUI:AddEventListener(sEvent, nArgCount, function(a, ...)
		if a == Core then
			return fn(...)
		end
		return fn(a, ...)
	end, Core)
end

-- BreedLab shows the same badges (and more): with BreedLab installed and
-- working, Genetics Inc. stays out of the way
Core._BreedLabActive = function(self)
	local B = global.package and global.package.loaded and global.package.loaded["breedlab.core"]
	return type(B) == "table" and B.sOverlayState == "mapped" and B.bProbeOk == true
end

Core._PatchFrontendUI = function(self, FrontendUI)
	local fnLoad = FrontendUI.Load
	if type(fnLoad) ~= "function" then
		self.sFEState = "no Load to wrap"
		return
	end
	FrontendUI.Load = function(oUI, ...)
		if oUI ~= self.oFEUI then
			local bOk, sErr = pcall(self._TakeOverFrontend, self, oUI)
			if not bOk then
				self.sFEState = "take-over failed: " .. tostring(sErr)
				trace(self.sFEState)
			end
		end
		return fnLoad(oUI, ...)
	end
end

-- 06.12. (game update of 03.12.): the game now loads UI.Controllers.FrontEndUI
-- through a require that does not pass our hook, and builds the trade page
-- before any hooked require patches it, so the Load above never ran and the
-- page was never swapped. The base class's Load sees every view: take the
-- trade page over there too (FrontEndUI copies or inherits it either way,
-- as it is loaded after this mod boots).
Core._PatchViewWrapper = function(self, ViewWrapper)
	local fnLoad = ViewWrapper.Load
	if type(fnLoad) ~= "function" then
		return
	end
	ViewWrapper.Load = function(oUI, ...)
		if type(oUI) == "table" and oUI ~= self.oFEUI and oUI.sViewAddress == self.sFrontendPage then
			local bOk, sErr = pcall(self._TakeOverFrontend, self, oUI)
			if not bOk then
				self.sFEState = "take-over failed: " .. tostring(sErr)
				trace(self.sFEState)
			elseif self.oFEUI == oUI then
				self.sFEState = self.sFEState .. " (base class)"
			end
		end
		return fnLoad(oUI, ...)
	end
end

Core._TakeOverFrontend = function(self, oUI)
	local sAddress = type(oUI) == "table" and oUI.sViewAddress or nil
	if sAddress ~= self.sFrontendPage then
		self.sFEState = "left " .. tostring(sAddress)
		return
	end
	if self:_BreedLabActive() then
		self.sFEState = "left to BreedLab"
		return
	end
	self:_TryMap()
	if self.sOverlayState ~= "mapped" or not self.bProbeOk then
		self.sFEState = "left (overlay " .. self.sOverlayState .. ", probe " .. tostring(self.bProbeOk) .. ")"
		return
	end
	oUI.sViewAddress = self.sModFrontend
	self.oFEUI = oUI
	self.sFEState = "took over " .. sAddress
	local fnReady = function()
		local bOk, sErr = pcall(self._OnFrontendReady, self, oUI)
		if not bOk then
			trace("front end ready failed: " .. tostring(sErr))
		end
	end
	if type(oUI.tOnReadyCallbacks) == "table" then
		table.insert(oUI.tOnReadyCallbacks, fnReady)
	elseif type(oUI.tInitSettings) == "table" then
		local fnOld = oUI.tInitSettings.fnOnReadyCallback
		oUI.tInitSettings.fnOnReadyCallback = function(...)
			fnReady()
			if fnOld then
				return fnOld(...)
			end
		end
	end
end

-- argument counts must match the engine.trigger calls in geneticsinc.js
Core._OnFrontendReady = function(self, oUI)
	-- park animals + species facts for the best match
	listen(oUI, "GeneticsInc_FE_Mine", 1, function()
		local Logic = logic()
		local bM, sText = pcall(function() return Logic and Logic:MineText() or "" end)
		self:SendToFE("GeneticsInc_FE_MineData", bM and sText or "")
		local bJ, sJ = pcall(function() return Logic and Logic:SpeciesInfoJSON() or "{}" end)
		self:SendToFE("GeneticsInc_FE_SpeciesInfo", bJ and sJ or "{}")
	end)
	-- parents of storage / market animals (like the game's Compare mates)
	listen(oUI, "GeneticsInc_FE_Family", 1, function(sIDs)
		local Logic = logic()
		local bOk, sText = pcall(function() return Logic and Logic:FamilyOf(sIDs) or "" end)
		self:SendToFE("GeneticsInc_FE_FamilyData", bOk and sText or ("!error: " .. tostring(sText)))
	end)
	-- the offers the helper should look for (beacon pool), and the page's
	-- 5 s beat: beacon rebuilt, mailbox read, colour genes to the page
	local function beat()
		local Logic = logic()
		if Logic == nil then
			return
		end
		local bOk, sColour = pcall(Logic.BeaconNow, Logic)
		if bOk and sColour ~= nil and sColour ~= "" then
			self.nColourFE = (self.nColourFE or 0) + 1
			if sColour ~= self.sColourFE or self.nColourFE >= 12 then
				self.sColourFE = sColour
				self.nColourFE = 0
				self:SendToFE("GeneticsInc_FE_ColourGenes", sColour)
			end
		end
	end
	listen(oUI, "GeneticsInc_FE_PoolBeacon", 1, function(sText)
		local Logic = logic()
		if Logic then
			Logic.sPoolBeacon = string.sub(tostring(sText or ""), 1, 150000)
		end
		beat()
	end)
	listen(oUI, "GeneticsInc_FE_BeaconTick", 1, function()
		beat()
	end)
	-- 06.12.: the mailbox alone, every 0.5 s (cheap: header only until a new SEQ)
	listen(oUI, "GeneticsInc_FE_MailPeek", 1, function()
		local Logic = logic()
		if Logic == nil or Logic.MailNow == nil then
			return
		end
		local bOk, sColour = pcall(Logic.MailNow, Logic)
		if bOk and sColour ~= nil and sColour ~= self.sColourFE then
			self.sColourFE = sColour
			self.nColourFE = 0
			self:SendToFE("GeneticsInc_FE_ColourGenes", sColour)
		end
	end)
	-- the page's status line (no game calls)
	listen(oUI, "GeneticsInc_FE_Status", 1, function()
		local Logic = logic()
		self:SendToFE("GeneticsInc_FE_StatusData", "Genetics Inc. " .. self.sVersion .. " (" .. self.sBuild .. ") | park: " .. tostring(self.sTickState)
			.. " | beacon: " .. tostring(Logic and Logic.sBeaconState) .. " | mailbox: " .. tostring(Logic and Logic.sMailboxState))
	end)
	-- the next page asks for the colour genes again at once
	self.sColourFE = nil
end

-----------------------------------------------------------------------
-- boot
-----------------------------------------------------------------------
Core.Boot = function(self)
	if self.bBooted then
		return
	end
	self.bBooted = true
	self:_InstallRequireHook()
	local bOk, sErr = pcall(function()
		self.oLogic = global.require("GeneticsInc.Logic").oLogic
		self.oLogic:Init(self)
	end)
	if not bOk then
		trace("logic failed to init: " .. tostring(sErr))
	end
	self:AddModulePatch("UI.Controllers.FrontendUI", function(t) self:_PatchFrontendUI(t) end)
	self:AddModulePatch("UI2.ViewWrapper", function(t) self:_PatchViewWrapper(t) end)
	self:AddModulePatch("Game.GameScript", function(t) self:_PatchGameScript(t) end)
	self:AddModulePatch("Worlds.DarwinWorld", function(t) self:_PatchDarwinWorld(t) end)
	self:_LoadOverlay()
	trace("booted v" .. self.sVersion)
end
