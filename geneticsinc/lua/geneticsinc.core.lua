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
local math      = global.math   -- 06.12.: missing, StoreWrite crashed the game ('global math' nil)
local error     = global.error

local Core = module(...)

Core.sVersion = "0.3.0"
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
-- 17.12.: seconds the park must run before the first scan (world changes)
PARK_CALM = 10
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
	self:Log("UI files " .. (self.bProbeOk and "ready" or ("NOT ready (overlay " .. self.sOverlayState .. ")")))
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
		self:Log("Park scan failed: " .. tostring(sErr))
	elseif Logic.nMine ~= self.nMineLogged then
		self.nMineLogged = Logic.nMine
		self:Log("Park scan: " .. tostring(Logic.nMine) .. " animals of " .. tostring(Logic.nMineSpecies) .. " species")
	end
end

Core._PatchDarwinWorld = function(self, DarwinWorld)
	local function setLive(bLive)
		local Logic = logic()
		if Logic and Logic.SetParkLive then
			pcall(Logic.SetParkLive, Logic, bLive)
		end
		-- 17.12. (MrPantone: the game crashed three times opening the
		-- market, PlanetZoo2.exe+25cf46f): no park scan in the world change;
		-- leaving the park stops it at once, back in the park the first scan
		-- waits PARK_CALM seconds
		if bLive then
			self.nLastScan = now() - self.nScanEvery + PARK_CALM
		else
			self.nAdvanceSince = nil
		end
		if bLive ~= self.bLiveLogged then
			self.bLiveLogged = bLive
			self:Log(bLive and ("Park opened (first scan in " .. PARK_CALM .. " s)") or "Park closed: park scan stopped (world change)")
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
				-- 16.12. 14:50 (MrPantone: no colour chips in the park's animal
				-- list): back from the trade hub the world advances again
				-- without a new OnActivate, so it stayed "closed" and was
				-- never scanned; a world that advances is live
				-- 17.12.: only after PARK_CALM seconds of advancing (not the
				-- last frames of a park being taken down)
				if not self.bLiveLogged then
					local n = now()
					if self.nAdvanceSince == nil then
						self.nAdvanceSince = n
					elseif n - self.nAdvanceSince >= PARK_CALM then
						setLive(true)
					end
				end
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
		self:Log("BreedLab is installed: it shows the badges, Genetics Inc. stays out of the way")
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
	self:Log("Trade hub page taken over")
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
	-- settings, log, status (shared with the park page)
	self:_OnPageReady(oUI, "market")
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
		local sColour = self:_Beat()
		if sColour ~= nil and sColour ~= "" then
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
		-- 16.12.: settings changed in the trade hub reach the player save
		-- without a trip back to the park (at most every 30 s)
		pcall(self.FlushStore, self)
	end)
	-- 06.12.: the mailbox alone, every 0.5 s (cheap: header only until a new SEQ)
	listen(oUI, "GeneticsInc_FE_MailPeek", 1, function()
		local Logic = logic()
		if Logic == nil or Logic.MailNow == nil then
			return
		end
		local bOk, sColour = pcall(Logic.MailNow, Logic)
		if bOk then
			self:_NoteColour(sColour)
		end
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
-- the English log (MrPantone 06.12.): Lua and both pages write here; the
-- settings menu shows it and can copy it. Times are the game's unscaled
-- seconds; the page turns them into clock times.
-----------------------------------------------------------------------
Core.tLog = {}
Core.nLogMax = 300

Core.Log = function(self, sText)
	sText = string.gsub(tostring(sText or ""), "[%c]", " ")
	if sText == "" then
		return
	end
	local tLast = self.tLog[#self.tLog]
	if tLast and tLast.s == sText then
		tLast.n = tLast.n + 1
		tLast.t = now()
		return
	end
	self.tLog[#self.tLog + 1] = { t = now(), s = string.sub(sText, 1, 400), n = 1 }
	if #self.tLog > self.nLogMax then
		table.remove(self.tLog, 1)
	end
end

-- "NOW\t<seconds>" then one "<seconds>\t<text>" line per entry
Core.LogText = function(self)
	local tOut = { "NOW\t" .. string.format("%.1f", now()) }
	for _, e in ipairs(self.tLog) do
		tOut[#tOut + 1] = string.format("%.1f", e.t) .. "\t" .. e.s .. (e.n > 1 and (" (x" .. e.n .. ")") or "")
	end
	return table.concat(tOut, "\n")
end

-----------------------------------------------------------------------
-- settings that outlast the game (as BreedLab): the game's UI keeps
-- localStorage in memory only, so the settings menu's JSON goes into the
-- game's player save, our own "GeneticsInc" entry only (GetData / SetData,
-- the way Mike's QoL Toolbox and BreedLab keep theirs). Nothing else in
-- that save is touched, nothing goes into park or online saves.
-----------------------------------------------------------------------
Core.sStoreRoot = "GeneticsInc"
Core.nStoreChunk = 4000
Core.nStoreCap = 16000
Core.sStoreLast = "not used yet"
Core.sSettings = nil

Core._Player = function(self)
	local bOk, tPlayer = pcall(function()
		local GDB = global.package.loaded["database.gamedatabase"] or global.require("Database.GameDatabase")
		local nKey = GDB.GetPlayerKey(api.player.GetGameOwner())
		if nKey == nil or nKey == 0 then
			return nil
		end
		return GDB.GetPlayer(nKey)
	end)
	if bOk and type(tPlayer) == "table" and type(tPlayer.GetData) == "function" and type(tPlayer.SetData) == "function" then
		return tPlayer
	end
	return nil
end

local function validStoreText(s)
	return type(s) == "string" and string.sub(s, 1, 1) == "{" and not string.find(s, "[^\32-\126]")
end

-- asks the game to write the player save once, after settings changed;
-- only from the park page and at most every 30 s
Core.FlushStore = function(self)
	if not self.bStorePending then
		return
	end
	local nNow = now()
	if nNow == 0 or (self.nStoreSavedAt ~= nil and nNow - self.nStoreSavedAt < 30) then
		return
	end
	self.bStorePending = false
	self.nStoreSavedAt = nNow
	local bOk = pcall(function() api.save.RequestSaveMainPlayer() end)
	self.sStoreLast = "player save " .. (bOk and "requested" or "request failed")
	self:Log("Settings written to the player save" .. (bOk and "" or " (request failed)"))
end

Core.StoreRead = function(self)
	local tPlayer = self:_Player()
	if tPlayer == nil then
		self.sStoreLast = "read: no player profile"
		return "", "noplayer"
	end
	local bOk, t = pcall(tPlayer.GetData, tPlayer, self.sStoreRoot)
	if not bOk or t == nil then
		self.sStoreLast = "read: nothing kept yet"
		return "", "ok"
	end
	local n = type(t) == "table" and tonumber(t.N) or nil
	local tParts = {}
	if n ~= nil and n >= 1 and n <= 10 then
		for i = 1, n do
			local s = t["P" .. i]
			if type(s) ~= "string" then
				break
			end
			tParts[i] = s
		end
	end
	local sText = table.concat(tParts)
	if n == nil or #tParts ~= n or not validStoreText(sText) then
		self.sStoreLast = "read: unreadable entry"
		return "", "unreadable"
	end
	self.sStoreLast = "read " .. #sText .. " chars"
	return sText, "ok"
end

Core.StoreWrite = function(self, sText)
	local sResult
	if not validStoreText(sText) then
		sResult = "bad"
	elseif #sText > self.nStoreCap then
		sResult = "toobig"
	else
		local tPlayer = self:_Player()
		if tPlayer == nil then
			sResult = "noplayer"
		else
			local nParts = math.max(1, math.ceil(#sText / self.nStoreChunk))
			local tEntry = { V = "1", N = tostring(math.floor(nParts)) }
			for i = 1, nParts do
				tEntry["P" .. i] = string.sub(sText, (i - 1) * self.nStoreChunk + 1, i * self.nStoreChunk)
			end
			if not pcall(tPlayer.SetData, tPlayer, tEntry, self.sStoreRoot) then
				sResult = "failed"
			else
				-- 06.12. (MrPantone: crash after toggling the market badges twice):
				-- no save request from here; the park page's beat asks the game
				-- to write the player save, at most every 30 s (FlushStore)
				self.bStorePending = true
				sResult = "kept"
			end
		end
	end
	self.sStoreLast = "write " .. (type(sText) == "string" and #sText or 0) .. " chars: " .. sResult
	return sResult
end

-- the settings JSON for a page: the kept one, read once per game start
Core.Settings = function(self)
	if self.sSettings == nil then
		local bOk, sText, sStatus = pcall(self.StoreRead, self)
		if bOk and sStatus ~= "noplayer" then
			self.sSettings = sText or ""
			self:Log("Settings " .. (sText ~= "" and ("loaded: " .. sText) or "not saved yet, using defaults"))
		end
		return bOk and sText or ""
	end
	return self.sSettings
end

-- fork of BreedLab's: tries the clipboard calls the game's own scripts use
Core.CopyToClipboard = function(self, sText)
	sText = tostring(sText or "")
	local tTries = {
		{ "input", "CopyToClipboard" }, { "input", "SetClipboardText" },
		{ "ui2", "CopyToClipboard" }, { "ui", "CopyToClipboard" },
		{ "platform", "CopyToClipboard" }, { "game", "CopyToClipboard" },
	}
	for _, t in ipairs(tTries) do
		local bOk = pcall(function()
			local oAPI = api[t[1]]
			local fn = oAPI and oAPI[t[2]]
			if type(fn) ~= "function" then
				error("missing")
			end
			fn(sText)
		end)
		if bOk then
			return "api." .. t[1] .. "." .. t[2]
		end
	end
	return "none"
end

-----------------------------------------------------------------------
-- the park page (HUD.html): Genetics Inc.'s button with the settings menu
-- and log, and colour marks in the game's park animal list. The game's
-- HUD.html is swapped for GeneticsIncHUD.html (the game's HUDApp.js plus
-- js/mods/geneticsinc/park.js); a page of the shared HUD registry of
-- PZ2Essentials-style mods is joined instead. With BreedLab working,
-- Genetics Inc. stays out of the park too.
-----------------------------------------------------------------------
Core.sHUDPage = "coui://UIGameface/HUD.html"
Core.sModHUD = "coui://UIGameface/GeneticsIncHUD.html"
Core.oHUDUI = nil
Core.sHUDState = "not seen"
Core.tSharedScripts = { HUD = { "/js/mods/geneticsinc/park.js" } }
Core.tSharedUIs = global.setmetatable({}, { __mode = "k" })

local function sendTo(oUI, sEvent, ...)
	if oUI == nil then
		return false
	end
	local tArgs = table.pack(...)
	return (pcall(function()
		oUI:TriggerEventAtNextAdvance(sEvent, table.unpack(tArgs, 1, tArgs.n))
	end))
end

Core._PatchHUDUI = function(self, HUDUI)
	local fnLoad = HUDUI.Load
	if type(fnLoad) ~= "function" then
		self.sHUDState = "no Load to wrap"
		return
	end
	HUDUI.Load = function(oUI, ...)
		local bOk, sErr = pcall(self._TakeOverHUD, self, oUI)
		if not bOk then
			self.sHUDState = "take-over failed: " .. tostring(sErr)
			self:Log("Park page: " .. self.sHUDState)
		end
		return fnLoad(oUI, ...)
	end
	local fnShutdown = HUDUI.Shutdown
	if type(fnShutdown) == "function" then
		HUDUI.Shutdown = function(oUI, ...)
			if self.oHUDUI == oUI then
				self.oHUDUI = nil
			end
			return fnShutdown(oUI, ...)
		end
	end
end

Core._SharedRegistry = function(self)
	local R = global.rawget(global, "PZ2HUDMods")
	if type(R) ~= "table" or R.nVersion ~= 2 then
		R = { nVersion = 2, tMods = {}, tPages = {}, tWrapped = global.setmetatable({}, { __mode = "k" }), tUIs = {} }
		global.rawset(global, "PZ2HUDMods", R)
	end
	return R
end

Core._JoinShared = function(self)
	local R = self:_SharedRegistry()
	if self.tSharedEntry == nil then
		self.tSharedEntry = {
			tScripts = self.tSharedScripts,
			IsReady = function()
				return self.sOverlayState == "mapped" and self.bProbeOk and not self:_BreedLabActive()
			end,
			OnReady = function(sView, oUI)
				if sView ~= "HUD" or not self.tSharedUIs[oUI] then
					return
				end
				local bOk, sErr = pcall(self._OnPageReady, self, oUI, "park")
				if not bOk then
					trace("park page ready failed: " .. tostring(sErr))
				end
			end,
		}
	end
	R.tMods["GeneticsInc"] = self.tSharedEntry
	return R
end

Core._TakeOverHUD = function(self, oUI)
	local sAddress = type(oUI) == "table" and oUI.sViewAddress or nil
	if self:_BreedLabActive() then
		self.sHUDState = "left to BreedLab"
		return
	end
	local R = self:_JoinShared()
	if R.tPages[sAddress] == "HUD" and R.tWrapped[oUI] then
		self:_TryMap()
		if self.sOverlayState == "mapped" and self.bProbeOk then
			self.tSharedUIs[oUI] = true
			self.oHUDUI = oUI
			self.sHUDState = "joined " .. tostring(sAddress)
			self:Log("Park page: joined the shared HUD of other mods")
		end
		return
	end
	if sAddress ~= self.sHUDPage then
		if sAddress ~= nil and string.find(tostring(sAddress), "HUD", 1, true) then
			self.sHUDState = "left " .. tostring(sAddress) .. " (another mod's page)"
			self:Log("Park page: another mod replaced the park page (" .. tostring(sAddress) .. "), no Genetics Inc. button in the park")
		end
		return
	end
	self:_TryMap()
	if self.sOverlayState ~= "mapped" or not self.bProbeOk then
		self.sHUDState = "left (overlay " .. self.sOverlayState .. ", probe " .. tostring(self.bProbeOk) .. ")"
		self:Log("Park page: not taken over (" .. self.sHUDState .. ")")
		return
	end
	oUI.sViewAddress = self.sModHUD
	self.oHUDUI = oUI
	self.sHUDState = "took over " .. sAddress
	local fnReady = function()
		local bOk, sErr = pcall(self._OnPageReady, self, oUI, "park")
		if not bOk then
			trace("park page ready failed: " .. tostring(sErr))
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

-- state for the settings menu's status part (JSON, no game calls)
Core.StatusJSON = function(self, sWhere)
	local Logic = logic()
	local nColour = 0
	for _ in string.gmatch(Logic and Logic.sColourGenes or "", "[^\n]+") do
		nColour = nColour + 1
	end
	local nAge = (self.nColourAt ~= nil) and math.floor(now() - self.nColourAt) or -1
	local toJSON = Logic and Logic._toJSON
	local t = {
		version = self.sVersion, build = self.sBuild, page = sWhere,
		park = tostring(self.sTickState), parkAnimals = Logic and Logic.nMine or 0, parkSpecies = Logic and Logic.nMineSpecies or 0,
		beacon = tostring(Logic and Logic.sBeaconState), mailbox = tostring(Logic and Logic.sMailboxState),
		colourGenes = nColour, colourAge = nAge, hud = self.sHUDState, market = self.sFEState, store = self.sStoreLast,
	}
	return toJSON and toJSON(t) or "{}"
end

-- page events both pages share (argument counts must match park.js / geneticsinc.js)
Core._OnPageReady = function(self, oUI, sWhere)
	self:Log((sWhere == "park" and "Park page" or "Trade hub page") .. " ready")
	-- 16.12. (MrPantone: settings not kept): before the player profile is
	-- loaded (the trade page starts with the game) the answer is "!wait" and
	-- the page asks again; it used to get "" and kept the defaults for the
	-- whole session, and a change there saved over the kept settings
	listen(oUI, "GeneticsInc_UI_Hello", 1, function()
		local sText = self:Settings()
		sendTo(oUI, "GeneticsInc_UI_Settings", self.sSettings ~= nil and sText or "!wait")
	end)
	listen(oUI, "GeneticsInc_UI_SetSettings", 1, function(sJSON)
		sJSON = tostring(sJSON or "")
		local sResult = self:StoreWrite(sJSON)
		if sResult == "saved" or sResult == "kept" then
			self.sSettings = sJSON
		end
		self:Log("Settings " .. sResult)
		-- the other page takes them over at once
		for _, o in ipairs({ self.oHUDUI, self.oFEUI }) do
			if o ~= nil and o ~= oUI then
				sendTo(o, "GeneticsInc_UI_Settings", sJSON)
			end
		end
	end)
	listen(oUI, "GeneticsInc_UI_Log", 1, function(sText)
		self:Log(sText)
	end)
	listen(oUI, "GeneticsInc_UI_GetLog", 1, function()
		sendTo(oUI, "GeneticsInc_UI_LogData", self:LogText())
	end)
	listen(oUI, "GeneticsInc_UI_Copy", 1, function(sText)
		local bOk, sHow = pcall(self.CopyToClipboard, self, sText)
		sendTo(oUI, "GeneticsInc_UI_Copied", bOk and sHow or "none")
	end)
	listen(oUI, "GeneticsInc_UI_Status", 1, function()
		local bOk, s = pcall(self.StatusJSON, self, sWhere)
		sendTo(oUI, "GeneticsInc_UI_StatusData", bOk and s or "{}")
	end)
	if sWhere ~= "park" then
		return
	end
	-- the park page: own animals and colour genes for the park list marks
	listen(oUI, "GeneticsInc_UI_Mine", 1, function(nWhy)
		-- 16.12. (a renamed animal): 2 = the page saw a name the scan does
		-- not know: the next world advance scans again
		if tonumber(nWhy) == 2 and self.bLiveLogged and self.nLastScan ~= nil and now() - self.nLastScan > 5 then
			self.nLastScan = now() - self.nScanEvery   -- next advance; never in a world change
		end
		local Logic = logic()
		local bM, sText = pcall(function() return Logic and Logic:MineText() or "" end)
		sendTo(oUI, "GeneticsInc_UI_MineData", bM and sText or "")
	end)
	listen(oUI, "GeneticsInc_UI_Beat", 1, function()
		pcall(self.FlushStore, self)
		local sColour = self:_Beat()
		if sColour ~= nil and sColour ~= "" and sColour ~= self.sColourHUD then
			self.sColourHUD = sColour
			sendTo(oUI, "GeneticsInc_UI_ColourGenes", sColour)
		end
	end)
	self.sColourHUD = nil
end

-- beacon rebuilt, mailbox read; returns the colour genes text (or nil)
Core._Beat = function(self)
	local Logic = logic()
	if Logic == nil then
		return nil
	end
	-- 15.12.: the log rides along behind the beacon; the helper copies it
	-- to Documents\GeneticsInc\gi.log (read-only, as BreedLab's log)
	pcall(function() Logic.sLogBlock = (string.gsub(self:LogText(), "^NOW[^\n]*\n?", "")) end)
	local bOk, sColour = pcall(Logic.BeaconNow, Logic)
	if not bOk then
		return nil
	end
	local sMail = tostring(Logic.sMailboxState)
	if sMail ~= self.sMailLogged then
		self.sMailLogged = sMail
		self:Log("Helper mailbox: " .. sMail)
	end
	self:_NoteColour(sColour)
	return sColour
end

-- log + status when the helper sent new colour genes
Core._NoteColour = function(self, sColour)
	if sColour ~= nil and sColour ~= "" and sColour ~= self.sColourLogged then
		self.sColourLogged = sColour
		self.nColourAt = now()
		local n = 0
		for _ in string.gmatch(sColour, "[^\n]+") do
			n = n + 1
		end
		self:Log("Colour genes from the helper: " .. n .. " animals")
	end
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
	self:AddModulePatch("UI.Controllers.HUDUI", function(t) self:_PatchHUDUI(t) end)
	self:AddModulePatch("UI.Controllers.FrontendUI", function(t) self:_PatchFrontendUI(t) end)
	self:AddModulePatch("UI2.ViewWrapper", function(t) self:_PatchViewWrapper(t) end)
	self:AddModulePatch("Game.GameScript", function(t) self:_PatchGameScript(t) end)
	self:AddModulePatch("Worlds.DarwinWorld", function(t) self:_PatchDarwinWorld(t) end)
	self:_LoadOverlay()
	trace("booted v" .. self.sVersion)
	self:Log("Genetics Inc. " .. self.sVersion .. " started (build " .. self.sBuild .. ")")
end
