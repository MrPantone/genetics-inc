-----------------------------------------------------------------------
--  GeneticsInc.Logic
--
--  Genetics Inc. only READS the game: the park animals for the market's best
--  match (with their habitat), species facts, family, and the memory
--  beacon / mailbox the optional helper uses for colour genes. It never
--  moves, sells or changes an animal; the only memory written from outside
--  is its own mailbox string (by the helper).
--
--  The park read functions come from BreedLab (geneticsinc.parkread.lua is
--  generated from breedlab.logic.lua at build time, tools/extract_lua.py).
-----------------------------------------------------------------------
local global   = _G
local api      = global.api
local pcall    = global.pcall
local pairs    = global.pairs
local ipairs   = global.ipairs
local type     = global.type
local tostring = global.tostring
local math     = global.math
local string   = global.string
local table    = global.table

local GeneticsIncLogic = module(...)
-- the park read module IS the logic object (its call() checks
-- Logic.bParkLive on that table); this file adds Genetics Inc.'s own functions
local Logic = global.require("GeneticsInc.ParkRead")
GeneticsIncLogic.oLogic = Logic
local call, animalsAPI, toJSON = Logic._call, Logic._animalsAPI, Logic._toJSON

local Core = nil
Logic.Init = function(self, oCore)
	Core = oCore
	-- an (empty) beacon from boot, so the helper finds it before the
	-- trade hub is first opened instead of running full memory searches
	pcall(self.BuildBeacon, self)
end

-- the park world is live (DarwinWorld activate / deactivate, see core)
Logic.bParkLive = false
Logic.SetParkLive = function(self, bLive)
	self.bParkLive = bLive == true
	if not self.bParkLive then
		self.tFactsNow = nil
	end
end

Logic.sMine = ""
Logic.tLastSpeciesInfo = {}
Logic.tHabNames = {}
Logic.tAnimalCache = {}
Logic.tSpCache = {}
Logic.nScans = 0
Logic.nMine = 0
Logic.nMineSpecies = 0
Logic.sScanState = "not yet"

local function clean(s)
	s = string.gsub(tostring(s or ""), "%[STRING_LITERAL:Value=|(.-)|%]", "%1")
	return (string.gsub(s, "[\t\n|]", " "))
end

-- every park animal as one line for the market page (same format as
-- BreedLab: name, species, sex, stage, genes, guid, parents, morph, age,
-- habitat name), and the species facts; only while the park is live
Logic.Scan = function(self)
	if not self.bParkLive then
		return false
	end
	self.nScans = self.nScans + 1
	-- names of habitats on every scan (a rename shows), genes and names once per animal
	self.tHabNames = {}
	if self.nScans % 20 == 0 then
		self.tAnimalCache = {}
		self.tSpCache = {}
	end
	local tZoo = self:_RefreshMembers()
	local tMine, tInfo = {}, {}
	for _, nID in ipairs(tZoo.tAnimals or {}) do
		if not tZoo.tExhibit[nID] then
			local f = self:_Facts(nID, false)
			if not f.bShoal then
				local tGroup = self.tMembers and self.tMembers[nID]
				local nHab = tGroup and tGroup.nID or nil
				local sHab = ""
				if nHab ~= nil then
					if self.tHabNames[nHab] == nil then
						self.tHabNames[nHab] = clean(self:_HabitatName(nHab))
					end
					sHab = self.tHabNames[nHab]
				end
				local sKey = tostring(f.sKey or nID)
				local tC = self.tAnimalCache[sKey]
				if tC == nil then
					local tG = {}
					for sGene, tP in pairs(self:_GenePairs(nID) or {}) do
						tG[#tG + 1] = string.lower(sGene) .. "=" .. table.concat(tP, ",")
					end
					table.sort(tG)
					tC = { genes = table.concat(tG, ";"), name = clean(self:_Name(nID)), morph = self:_HasMorph(nID, false) }
					if #tG > 0 then
						self.tAnimalCache[sKey] = tC
					end
				end
				local sSp = tostring(f.sSpecies or Logic._SpeciesDirect(animalsAPI(), nID))
				if tInfo[sSp] == nil then
					if self.tSpCache[sSp] == nil then
						self.tSpCache[sSp] = self:_SpeciesInfo(sSp, nID) or {}
					end
					tInfo[sSp] = self.tSpCache[sSp]
				end
				local tPK = {}
				for k in pairs(f.tParentKeys or {}) do
					tPK[#tPK + 1] = k
				end
				local bAge, rAge = call(animalsAPI(), "GetAge", nID)
				local nAge = (bAge and type(rAge[1]) == "number") and (math.floor(rAge[1] * 20 + 0.5) / 20) or nil
				tMine[#tMine + 1] = table.concat({ tC.name, sSp, tostring(f.sGender or ""), tostring(f.sStage or ""), tC.genes,
					tostring(f.sKey or ""), table.concat(tPK, ","), tC.morph and "morph" or "",
					nAge and string.format("%.3f", nAge) or "", sHab }, "\t")
			end
		end
	end
	self.sMine = table.concat(tMine, "\n")
	self.tLastSpeciesInfo = tInfo
	self.sScanState = string.format("scan %d: %d animals", self.nScans, #tMine)
	self.nMine = #tMine
	local nSp = 0
	for _ in pairs(tInfo) do
		nSp = nSp + 1
	end
	self.nMineSpecies = nSp
	return true
end

-- the market page asks (the park is usually not live then: the last scan)
Logic.MineText = function(self)
	if self.bParkLive then
		pcall(self.Scan, self)
	end
	return self.sMine or ""
end

Logic.SpeciesInfoJSON = function(self)
	local tOut = {}
	for k, v in pairs(self.tLastSpeciesInfo or {}) do
		tOut[k] = { maturity = v.maturity, infertile = v.infertile, longevity = v.longevity }
	end
	return toJSON(tOut)
end

-----------------------------------------------------------------------
-- memory beacon + mailbox for the optional helper (colour genes).
-- Same layout as BreedLab's, own markers ("GENETICS_" has the length of
-- "BREEDLAB_", so the helper reads both the same way). The beacon holds
-- only the storage / market pool the market page sends; park animals'
-- colours are not shown by Genetics Inc.
-----------------------------------------------------------------------
Logic.sBeacon = ""
Logic.nBeaconSeq = 0
Logic.sPoolBeacon = ""
Logic.sLogBlock = ""
Logic.sBeaconState = "not built yet"
Logic.nMailboxCap = 131072
Logic.sMailbox = "GENETICS_" .. "MAILBOX_v1|CAP=" .. string.format("%08d", Logic.nMailboxCap) .. "|"
	.. string.rep(".", Logic.nMailboxCap) .. "|GENETICS_" .. "MAILBOX_END"
Logic.nMailboxSeq = 0
Logic.sMailboxState = "empty"

Logic.BuildBeacon = function(self)
	local tPool, nBytes = {}, 0
	for sLine in string.gmatch(self.sPoolBeacon or "", "[^\n]+") do
		nBytes = nBytes + #sLine + 1
		if nBytes > 190000 then
			break
		end
		tPool[#tPool + 1] = sLine
	end
	self.nBeaconSeq = self.nBeaconSeq + 1
	self.sBeacon = "GENETICS_" .. "BEACON_v1|" .. self.nBeaconSeq .. "|0|0\n"
		.. "POOL|" .. #tPool .. "\n" .. table.concat(tPool, "\n") .. (#tPool > 0 and "\n" or "")
		.. "GENETICS_" .. "BEACON_END\n"
	-- 15.12.: the log behind the end marker, as BreedLab's (helper: gi.log)
	local sLog = string.gsub(string.sub(tostring(self.sLogBlock or ""), 1, 120000), "[^\n\t\032-\126]", "?")
	if sLog ~= "" then
		local _, nLines = string.gsub(sLog, "\n", "")
		self.sBeacon = self.sBeacon .. "GENETICS_" .. "LOG|" .. (nLines + 1) .. "\n" .. sLog .. "\nGENETICS_" .. "LOG_END\n"
	end
	self.sBeaconState = string.format("seq %d, %d pool, %d bytes", self.nBeaconSeq, #tPool, #self.sBeacon)
end

-- rebuild the beacon and look into the mailbox; returns new colour genes or nil
Logic.BeaconNow = function(self)
	local bOk, sErr = pcall(self.BuildBeacon, self)
	if not bOk then
		self.sBeaconState = "error: " .. tostring(sErr)
	end
	self:MailNow()
	return self.sColourGenes
end

-- 06.12. (MrPantone: colours into the badge sooner): the page asks every 0.5 s; ReadMailbox looks only at the header and returns nil until the helper wrote a new SEQ; returns the colour genes only when new
Logic.MailNow = function(self)
	local bM, tMail = pcall(self.ReadMailbox, self)
	if bM and tMail and tMail.colourgenes and tMail.colourgenes ~= "" then
		self.sColourGenes = tMail.colourgenes
		return self.sColourGenes
	elseif not bM then
		self.sMailboxState = "error: " .. tostring(tMail)
	end
	return nil
end
