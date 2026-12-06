-----------------------------------------------------------------------
--  GeneticsInc.ParkRead
--
--  Read-only park functions (animals, genes, names, habitats, family),
--  taken from BreedLab's breedlab.logic.lua. Nothing here changes the game.
-----------------------------------------------------------------------
local global   = _G
local api      = global.api
local pcall    = global.pcall
local pairs    = global.pairs
local ipairs   = global.ipairs
local next     = global.next
local type     = global.type
local tostring = global.tostring
local tonumber = global.tonumber
local math     = global.math
local string   = global.string
local table    = global.table

local Logic = module(...)
local Core = nil

Logic.nCalls = 0                -- game calls made (Diagnose: per check)

Logic.tStatic = {}

Logic.nStaticSeconds = 120

Logic.tFactsNow = nil

Logic.tCallMode = {}           -- api function name -> "method" | "plain"

Logic.bParkLive = true

local function worldAPIs()
	local bOk, t = pcall(function() return api.world.GetWorldAPIs() end)
	return bOk and t or nil
end

local function animalsAPI()
	local t = worldAPIs()
	return t and t.animals or nil
end

local tExhibitGuard = {
	GetAnimalsInExhibit = "EntityIsExhibit",
	ExhibitAnimalEntityIDToUID = "EntityIsExhibitAnimal",
	GetExhibitAnimalData = "EntityIsExhibitAnimal",
	GetExhibitAnimalName = "EntityIsExhibitAnimal",
	GetExhibitAnimalAgeQuadrant = "EntityIsExhibitAnimal",
	SetExhibitAnimalUsingContraceptive = "EntityIsExhibitAnimal",
	SellAnimalFromExhibit = "EntityIsExhibitAnimal",
}

local function exhibitConfirms(sCheck, v)
	if type(v) ~= "number" or not Logic.bParkLive then
		return false
	end
	local bOk, bYes = pcall(function()
		local X = api.world.GetWorldAPIs().exhibits
		return X[sCheck](X, v)
	end)
	return bOk and bYes == true
end

local function call(t, sName, ...)
	if t == nil then
		return false, "API missing"
	end
	if not Logic.bParkLive then
		return false, sName .. " skipped: the park is closing"
	end
	local sCheck = tExhibitGuard[sName]
	if sCheck ~= nil and not exhibitConfirms(sCheck, (...)) then
		return false, sName .. " skipped: not a live exhibit entity"
	end
	local bGot, fn = pcall(function() return t[sName] end)
	if not bGot or fn == nil then
		return false, sName .. " missing"
	end
	Logic.nCalls = Logic.nCalls + 1
	local tArgs = table.pack(...)
	local sMode = Logic.tCallMode[sName]
	local function try(bMethod)
		if bMethod then
			return table.pack(pcall(fn, t, table.unpack(tArgs, 1, tArgs.n)))
		end
		return table.pack(pcall(fn, table.unpack(tArgs, 1, tArgs.n)))
	end
	local tRes
	if sMode ~= "plain" then
		tRes = try(true)
		if tRes[1] then
			Logic.tCallMode[sName] = "method"
		end
	end
	if (tRes == nil or not tRes[1]) and sMode ~= "method" then
		local tPlain = try(false)
		if tPlain[1] then
			Logic.tCallMode[sName] = "plain"
		end
		if tPlain[1] or tRes == nil then
			tRes = tPlain
		end
	end
	if not tRes[1] then
		return false, tostring(tRes[2])
	end
	return true, table.pack(table.unpack(tRes, 2, tRes.n))
end

Logic._SpeciesDirect = function(A, nID)
	local tWorld = (function()
		local bOk, t = pcall(function() return api.world.GetWorldAPIs() end)
		return bOk and t or {}
	end)()
	for _, t in ipairs({ A, tWorld.animalsDataHelpers }) do
		local bGot, fn = pcall(function() return t and t.GetSpecies end)
		if bGot and type(fn) == "function" then
			for _, bMethod in ipairs({ true, false }) do
				local bOk, v
				if bMethod then
					bOk, v = pcall(fn, t, nID)
				else
					bOk, v = pcall(fn, nID)
				end
				if bOk and type(v) == "string" and v ~= "" then
					return v
				end
			end
		end
	end
	return nil
end

local function nullEntity()
	local bOk, v = pcall(function() return api.entity.NullEntityID end)
	return bOk and v or nil
end

local function validEntity(v)
	return v ~= nil and v ~= false and v ~= 0 and v ~= -1 and v ~= nullEntity()
end

local function idList(v)
	local tOut = {}
	if type(v) == "number" then
		tOut[1] = v
	elseif type(v) == "table" then
		for k, x in pairs(v) do
			if type(x) == "number" then
				tOut[#tOut + 1] = x
			elseif type(x) == "table" then
				local n = x.nEntityID or x.entityID or x.nAnimalID or x.nID or x.id
				if type(n) == "number" then
					tOut[#tOut + 1] = n
				elseif type(k) == "number" then
					tOut[#tOut + 1] = k
				end
			elseif type(k) == "number" and x == true then
				tOut[#tOut + 1] = k
			end
		end
	end
	return tOut
end

local function collectIDs(tOut, v, nDepth)
	if type(v) == "number" or (type(v) == "string" and v ~= "") then
		tOut[#tOut + 1] = v
	elseif type(v) == "table" and nDepth < 3 then
		for _, x in pairs(v) do
			collectIDs(tOut, x, nDepth + 1)
		end
	end
end

local function dumpDeep(v, nDepth)
	nDepth = nDepth or 0
	if type(v) ~= "table" then
		return tostring(v)
	end
	if nDepth >= 5 then
		return "{...}"
	end
	local tParts = {}
	local n = 0
	for k, x in pairs(v) do
		n = n + 1
		if n > 60 then
			tParts[#tParts + 1] = "..."
			break
		end
		tParts[#tParts + 1] = tostring(k) .. "=" .. dumpDeep(x, nDepth + 1)
	end
	return "{" .. table.concat(tParts, ",") .. "}"
end

local tAPINames = { "animals", "habitat", "exhibits", "facilities", "park", "animalsDataHelpers" }

local function callAny(sName, ...)
	local tWorld = worldAPIs() or {}
	local sLastErr = sName .. " missing"
	for _, sAPI in ipairs(tAPINames) do
		local t = tWorld[sAPI]
		if t ~= nil then
			local bGot, fn = pcall(function() return t[sName] end)
			if bGot and fn ~= nil then
				local bOk, r = call(t, sName, ...)
				if bOk then
					return true, r, sAPI
				end
				sLastErr = r
			end
		end
	end
	return false, sLastErr
end

Logic._Habitat = function(self, nID)
	local bOk, r = call(animalsAPI(), "GetAssignedHabitatEntityID", nID)
	if bOk and validEntity(r[1]) then
		return r[1]
	end
	return nil
end

Logic._ResolveAgeEnums = function(self)
	if self.tAgeEnum then
		return self.tAgeEnum
	end
	local tEnum = {}
	local tWorld = worldAPIs() or {}
	local tSources = { tWorld.animals, tWorld.animalsDataHelpers }
	local tNames = {
		juvenile = { "Juvenile", "AgeStatus_Juvenile", "AGE_JUVENILE" },
		adult = { "Adult", "AgeStatus_Adult", "AGE_ADULT" },
		elderly = { "Elderly", "AgeStatus_Elderly", "AGE_ELDERLY" },
	}
	for _, tSource in ipairs(tSources) do
		for sStage, tKeys in pairs(tNames) do
			for _, sKey in ipairs(tKeys) do
				local bOk, v = pcall(function() return tSource[sKey] end)
				if bOk and v ~= nil and type(v) ~= "function" and tEnum[v] == nil then
					tEnum[v] = sStage
				end
			end
			local bOk, tSub = pcall(function() return tSource.AgeStatus end)
			if bOk and type(tSub) == "table" then
				for _, sKey in ipairs(tKeys) do
					local v = tSub[sKey]
					if v ~= nil and tEnum[v] == nil then
						tEnum[v] = sStage
					end
				end
			end
		end
	end
	self.tAgeEnum = tEnum
	return tEnum
end

Logic._Stage = function(self, nID)
	local A = animalsAPI()
	local bOk, r = call(A, "GetAgeStatus", nID)
	if bOk then
		local v = r[1]
		if type(v) == "string" then
			local s = string.lower(v)
			if string.find(s, "juvenile") or string.find(s, "infant") then
				return "juvenile"
			elseif string.find(s, "elder") then
				return "elderly"
			elseif string.find(s, "adult") then
				return "adult"
			end
		end
		local sStage = self:_ResolveAgeEnums()[v]
		if sStage then
			return sStage
		end
	end
	-- last resort: a juvenile flag
	for _, sName in ipairs({ "IsJuvenile", "GetIsJuvenile" }) do
		local bOk2, r2 = call(A, sName, nID)
		if bOk2 and type(r2[1]) == "boolean" then
			return r2[1] and "juvenile" or nil
		end
	end
	return nil
end

Logic._ParentsRaw = function(self, nID)
	local A = animalsAPI()
	local tRaw = {}
	local bOk, r = call(A, "GetParents", nID)
	if bOk then
		for i = 1, r.n do
			collectIDs(tRaw, r[i], 0)
		end
		if #tRaw > 0 then
			return tRaw, "by id"
		end
	end
	local bGUID, rGUID = call(A, "EntityIDToAnimalGUID", nID)
	if not (bGUID and validEntity(rGUID[1])) then
		-- exhibit (vivarium) animals: their UID is the GUID
		bGUID, rGUID = callAny("ExhibitAnimalEntityIDToUID", nID)
	end
	if bGUID and rGUID[1] ~= nil then
		local bOk2, r2 = call(A, "GetParents", rGUID[1])
		if bOk2 then
			for i = 1, r2.n do
				collectIDs(tRaw, r2[i], 0)
			end
			return tRaw, "by guid " .. tostring(rGUID[1])
		end
		if not bOk then
			return nil, r2
		end
	end
	if not bOk then
		return nil, r
	end
	return tRaw, "by id"
end

Logic._Parents = function(self, nID)
	local A = animalsAPI()
	local tRaw, sErr = self:_ParentsRaw(nID)
	if tRaw == nil then
		return nil, sErr
	end
	local tOut, tSeen = {}, {}
	for _, v in ipairs(tRaw) do
		-- GetParents returns GUIDs. A GUID whose animal is gone (dead, left
		-- the zoo) has no entity: it must NOT be reused as an entity ID, or a
		-- number that happens to match a sibling's entity ID makes that
		-- sibling look like a parent. Only without a converter at all are the
		-- values taken as entity IDs.
		local nEntity = nil
		local bConv, rConv = call(A, "AnimalGUIDToEntityID", v)
		if bConv then
			if validEntity(rConv[1]) then
				nEntity = rConv[1]
			end
		elseif string.find(tostring(rConv), "missing", 1, true) then
			local n = tonumber(v)
			if validEntity(n) then
				nEntity = n
			end
		end
		if nEntity ~= nil and nEntity ~= nID and not tSeen[nEntity] then
			tSeen[nEntity] = true
			tOut[#tOut + 1] = nEntity
		end
	end
	return tOut
end

Logic._BrainID = function(self, nID)
	local bUID, rUID = callAny("ExhibitAnimalEntityIDToUID", nID)
	local vUID = bUID and rUID[1] or nil
	if vUID == nil or vUID == 0 or vUID == "" or vUID == "0" then
		return nil
	end
	local bE, rE = call(animalsAPI(), "AnimalGUIDToEntityID", vUID)
	if bE and validEntity(rE[1]) then
		return rE[1]
	end
	return nil
end

local function usableName(v)
	return type(v) == "string" and v ~= "" and not string.find(v, "HAS NO NAME", 1, true)
		and string.sub(v, 1, 5) ~= "ERROR"
end

Logic._Name = function(self, nID)
	local tWorld = worldAPIs() or {}
	for _, t in ipairs({ tWorld.animals, tWorld.animalsDataHelpers }) do
		local bOk, r = call(t, "GetName", nID)
		if bOk and usableName(r[1]) then
			return r[1]
		end
	end
	local bEx, rEx = callAny("GetExhibitAnimalName", nID)
	if bEx and usableName(rEx[1]) then
		return rEx[1]
	end
	local nBrain = self:_BrainID(nID)
	if nBrain ~= nil and nBrain ~= nID then
		local bOk, r = call(tWorld.animals, "GetName", nBrain)
		if bOk and usableName(r[1]) then
			return r[1]
		end
	end
	return "animal #" .. tostring(nID)
end

local function now()
	local n = 0
	pcall(function() n = api.time.GetTotalTimeUnscaled() end)
	return type(n) == "number" and n or 0
end

Logic._ParkAnimals = function(self)
	local A = animalsAPI()
	local tTypes = {}
	for _, sKey in ipairs({ "AnimalsListType_Habitat", "AnimalsListType_All" }) do
		local bOk, v = pcall(function() return A[sKey] end)
		if bOk and v ~= nil then
			tTypes[#tTypes + 1] = v
		end
	end
	for _, v in ipairs(tTypes) do
		local bOk, r = call(A, "GetAnimalsInPark", v)
		if bOk then
			local tIDs = idList(r[1])
			if #tIDs > 0 then
				return tIDs
			end
		end
	end
	return {}
end

Logic._AllHabitats = function(self)
	local tOut, tSeen = {}, {}
	local function add(n)
		if validEntity(n) and not tSeen[n] then
			tSeen[n] = true
			tOut[#tOut + 1] = n
		end
	end
	local bOk, r = callAny("GetAllHabitatsEntityIDs")
	if bOk then
		for _, n in ipairs(idList(r[1])) do
			add(n)
		end
	end
	for _, nID in ipairs(self:_ParkAnimals()) do
		add(self:_Habitat(nID))
	end
	return tOut
end

Logic._HabitatAnimals = function(self, nHabitat)
	local bOk, r = callAny("GetAnimalsInHabitat", nHabitat)
	if bOk then
		local tIDs = idList(r[1])
		if #tIDs > 0 then
			return tIDs
		end
	end
	local tOut = {}
	for _, nID in ipairs(self:_ParkAnimals()) do
		if self:_Habitat(nID) == nHabitat then
			tOut[#tOut + 1] = nID
		end
	end
	return tOut
end

Logic._ResolveGenderEnums = function(self)
	if self.tGenderEnum then
		return self.tGenderEnum
	end
	local tEnum = {}
	local A = animalsAPI()
	local function get(sKey)
		local bOk, v = pcall(function() return A[sKey] end)
		if bOk and v ~= nil and type(v) ~= "function" then
			return v
		end
		return nil
	end
	for _, tPair in ipairs({ { "Gender_Male", "Gender_Female" }, { "Male", "Female" } }) do
		local vMale, vFemale = get(tPair[1]), get(tPair[2])
		if vMale ~= nil and vFemale ~= nil and vMale ~= vFemale then
			tEnum[vMale] = "male"
			tEnum[vFemale] = "female"
			break
		end
	end
	self.tGenderEnum = tEnum
	return tEnum
end

Logic._Gender = function(self, nID)
	local bOk, r = call(animalsAPI(), "GetGender", nID)
	if not bOk then
		return nil
	end
	return self:_GenderName(r[1])
end

Logic._GenderName = function(self, v)
	if type(v) == "string" then
		local s = string.lower(v)
		if string.find(s, "female") then
			return "female"
		elseif string.find(s, "male") then
			return "male"
		end
		return nil
	end
	local tEnum = self:_ResolveGenderEnums()
	if tEnum[v] then
		return tEnum[v]
	end
	if next(tEnum) == nil then
		-- no named constants: the UI's order (0 male, 1 female, 2 unisex)
		if v == 0 then
			return "male"
		elseif v == 1 then
			return "female"
		end
	end
	return nil
end

local function usableKey(v)
	if type(v) == "number" then
		return validEntity(v)
	end
	return type(v) == "string" and v ~= "" and v ~= "0"
end

local function keyOf(v)
	if math.type and math.type(v) == "float" and v == math.floor(v) and math.abs(v) < 2 ^ 53 then
		return string.format("%d", math.floor(v))
	end
	return tostring(v)
end

Logic.nTreeRetry = 20 -- seconds before asking the game again for a tree

Logic._TreeAsked = {}

Logic._ExhibitTreeParents = function(self, vUID)
	local F = (worldAPIs() or {}).franchise
	if F == nil then
		return {}, "no franchise API"
	end
	local function read()
		local bOk, r = call(F, "GetAnimalFamilyTreeData", vUID)
		if not bOk then
			return nil, r
		end
		return type(r[1]) == "table" and r[1] or nil
	end
	local tTree, sErr = read()
	if tTree == nil and sErr == nil then
		local sKey = keyOf(vUID)
		local nNow = 0
		pcall(function() nNow = api.time.GetTotalTimeUnscaled() end)
		local nAsked = self._TreeAsked[sKey]
		if nAsked == nil or nNow - nAsked >= self.nTreeRetry or nNow < nAsked then
			self._TreeAsked[sKey] = nNow
			call(F, "RequestFamilyTreeData", vUID)
			-- the answer may already be there
			tTree, sErr = read()
		end
	end
	if tTree == nil then
		return {}, sErr and ("tree: " .. tostring(sErr)) or "loading"
	end
	local tOut = {}
	for _, sWho in ipairs({ "mother", "father" }) do
		local t = tTree[sWho]
		local v = type(t) == "table" and t.id or nil
		if usableKey(v) then
			tOut[#tOut + 1] = v
		end
	end
	return tOut, "ok"
end

Logic._AllExhibits = function(self)
	local bOk, r = callAny("GetAllExhibits")
	local tOut = {}
	if bOk then
		for _, n in ipairs(idList(r[1])) do
			if validEntity(n) and exhibitConfirms("EntityIsExhibit", n) then
				tOut[#tOut + 1] = n
			end
		end
	end
	return tOut
end

Logic._ExhibitAnimals = function(self, nExhibit)
	local bOk, r = call((worldAPIs() or {}).exhibits, "GetAnimalsInExhibit", nExhibit)
	local tOut, tSeen = {}, {}
	if not bOk then
		return tOut
	end
	for _, n in ipairs(idList(r[1])) do
		if validEntity(n) and not tSeen[n] and exhibitConfirms("EntityIsExhibitAnimal", n) then
			tSeen[n] = true
			tOut[#tOut + 1] = n
		end
	end
	return tOut
end

Logic._IsAquarium = function(self, nHabitat)
	local bOk, r = call((worldAPIs() or {}).habitat, "IsAquarium", nHabitat)
	if not bOk then
		bOk, r = callAny("IsAquarium", nHabitat)
	end
	return bOk and r[1] == true
end

Logic._AllGroups = function(self)
	local tOut = {}
	for _, n in ipairs(self:_AllHabitats()) do
		tOut[#tOut + 1] = { sKind = "habitat", nID = n, bAquarium = self:_IsAquarium(n) }
	end
	for _, n in ipairs(self:_AllExhibits()) do
		tOut[#tOut + 1] = { sKind = "exhibit", nID = n }
	end
	return tOut
end

Logic._GroupAnimals = function(self, tGroup)
	if tGroup.sKind == "exhibit" then
		return self:_ExhibitAnimals(tGroup.nID)
	end
	return self:_HabitatAnimals(tGroup.nID) or {}
end

Logic._StageOf = function(self, nID, bExhibit)
	if bExhibit then
		local bOk, r = callAny("GetExhibitAnimalAgeQuadrant", nID)
		if bOk and type(r[1]) == "number" then
			local v = r[1]
			if v == 0 then
				return "juvenile"
			elseif v == 3 then
				return "elderly"
			elseif v == 1 or v == 2 or v == 4 then
				return "adult"
			end
		end
	end
	return self:_Stage(nID)
end

Logic._GenderOf = function(self, nID, bExhibit)
	if not bExhibit then
		return self:_Gender(nID)
	end
	local bUID, rUID = callAny("ExhibitAnimalEntityIDToUID", nID)
	if bUID and rUID[1] ~= nil then
		local bOk, r = callAny("GetAnimalUIDGender", rUID[1])
		if bOk then
			return self:_GenderName(r[1])
		end
	end
	return nil
end

Logic._ShoalInfo = function(self, nID, bExhibit)
	local A = animalsAPI()
	local sSpecies, nAge
	if bExhibit then
		local bData, rData = callAny("GetExhibitAnimalData", nID)
		if bData and type(rData[1]) == "table" then
			sSpecies = rData[1].Species
			nAge = rData[1].AgeInYears
		end
	end
	if sSpecies == nil then
		local bSp, rSp = call(A, "GetSpecies", nID)
		sSpecies = bSp and rSp[1] or nil
	end
	if sSpecies == nil then
		-- the cached call style can be the wrong one for GetSpecies (it then
		-- answers nil): ask both ways directly
		sSpecies = Logic._SpeciesDirect(A, nID)
	end
	if sSpecies == nil then
		return false, nil, nil
	end
	local bOk, r = callAny("IsSpeciesABoid", sSpecies)
	if not (bOk and r[1] == true) then
		return false, sSpecies, nil
	end
	if type(nAge) ~= "number" then
		local bAge, rAge = call(A, "GetAge", nID)
		nAge = (bAge and type(rAge[1]) == "number") and rAge[1] or nil
	end
	return true, sSpecies, nAge
end

Logic._Facts = function(self, nID, bExhibit)
	local tNow = self.tFactsNow
	local sMemo = (bExhibit and "x" or "h") .. tostring(nID)
	local t = tNow and tNow[sMemo]
	if t == nil then
		t = self:_ReadFacts(nID, bExhibit)
		if tNow then
			tNow[sMemo] = t
		end
	elseif t.sTree == "loading" then
		self.nTreesLoading = (self.nTreesLoading or 0) + 1
	end
	return t
end

Logic._ReadFacts = function(self, nID, bExhibit)
	local A = animalsAPI()
	local t = { nID = nID, sStage = self:_StageOf(nID, bExhibit), tParentKeys = {} }
	local bG, rG = call(A, "EntityIDToAnimalGUID", nID)
	if not (bG and usableKey(rG[1])) then
		bG, rG = callAny("ExhibitAnimalEntityIDToUID", nID)
	end
	if bG and usableKey(rG[1]) then
		t.sKey = keyOf(rG[1])
	end
	local tC = t.sKey and not self.bNoCache and self.tStatic[t.sKey]
	local nNow = now()
	if tC and nNow >= tC.nAt and nNow < tC.nUntil then
		tC.nSeen = nNow
		t.sGender, t.tParentKeys, t.bParentsKnown, t.sTree = tC.sGender, tC.tParentKeys, tC.bParentsKnown, tC.sTree
		return t
	end
	t.sGender = self:_GenderOf(nID, bExhibit)
	t.bShoal, t.sSpecies, t.nAge = self:_ShoalInfo(nID, bExhibit)
	if t.bShoal then
		return t
	end
	local tRaw = self:_ParentsRaw(nID)
	-- whether "no parent here" can be trusted (contraception is only taken
	-- off when it can)
	t.bParentsKnown = tRaw ~= nil and not bExhibit
	for _, v in ipairs(tRaw or {}) do
		if usableKey(v) and keyOf(v) ~= t.sKey then
			t.tParentKeys[keyOf(v)] = true
		end
	end
	-- vivarium animals: parents from the family tree (keys are UIDs, the
	-- same kind as sKey above)
	if bExhibit and t.sKey ~= nil then
		local tTreeParents, sTree = self:_ExhibitTreeParents(rG[1])
		t.sTree = sTree
		t.bParentsKnown = sTree == "ok"
		if sTree == "loading" then
			self.nTreesLoading = (self.nTreesLoading or 0) + 1
		end
		for _, v in ipairs(tTreeParents) do
			if keyOf(v) ~= t.sKey then
				t.tParentKeys[keyOf(v)] = true
			end
		end
	end
	-- a living parent by GUID; by entity ID only when it has none
	local bByEntity = false
	for _, nParent in ipairs(self:_Parents(nID) or {}) do
		local bP, rP = call(A, "EntityIDToAnimalGUID", nParent)
		if bP and usableKey(rP[1]) then
			t.tParentKeys[keyOf(rP[1])] = true
		else
			t.tParentKeys["e" .. tostring(nParent)] = true
			bByEntity = true
		end
	end
	-- vivarium parents only once the family tree is there
	if t.sKey ~= nil and t.sGender ~= nil and tRaw ~= nil and (not bExhibit or t.sTree == "ok") then
		-- entity-ID parents: spread out, so they are not all read again in one check
		local nNow = now()
		local nUntil = bByEntity and (nNow + self.nStaticSeconds * (1 + math.random())) or math.huge
		self.tStatic[t.sKey] = { nAt = nNow, nSeen = nNow, nUntil = nUntil, sGender = t.sGender,
			tParentKeys = t.tParentKeys, bParentsKnown = t.bParentsKnown, sTree = t.sTree }
	end
	return t
end

Logic.tNormalMorphs = { [0] = true, [99] = true }

Logic._Morph = function(self, nID, bExhibit)
	if bExhibit then
		return nil
	end
	local bOk, r = call(animalsAPI(), "GetColourMorphInt", nID)
	if bOk and type(r[1]) == "number" then
		return r[1]
	end
	return nil
end

Logic._HasMorph = function(self, nID, bExhibit)
	local n = self:_Morph(nID, bExhibit)
	return n ~= nil and not self.tNormalMorphs[n]
end

Logic.tGeneKeys = { Size = "tSize", Longevity = "tLongevity", Fertility = "tFertility", Immunity = "tImmunity" }

Logic._GenePairs = function(self, nID)
	local bOk, r = call(animalsAPI(), "GetGenes", nID)
	if not bOk or type(r[1]) ~= "table" then
		return nil
	end
	local tOut = {}
	for sGene, sKey in pairs(self.tGeneKeys) do
		local t = r[1][sKey]
		if type(t) == "table" then
			local n = math.floor(#t / 2)
			local tPairs = {}
			for i = 1, n do
				tPairs[i] = tostring(t[i]) .. tostring(t[n + i])
			end
			tOut[sGene] = tPairs
		end
	end
	return tOut
end

Logic._RefreshMembers = function(self)
	local tAnimals, tGroups, tExhibit, tMember = self:_ZooAnimals()
	self.tZoo = { tAnimals = tAnimals, tGroups = tGroups, tExhibit = tExhibit }
	self.tMembers = tMember
	return self.tZoo
end

Logic._ZooAnimals = function(self)
	local tOut, tExhibit, tMember = {}, {}, {}
	local tGroups = self:_AllGroups()
	for _, tGroup in ipairs(tGroups) do
		for _, nID in ipairs(self:_GroupAnimals(tGroup)) do
			if tExhibit[nID] == nil then
				tExhibit[nID] = tGroup.sKind == "exhibit"
				tMember[nID] = tGroup
				tOut[#tOut + 1] = nID
			end
		end
	end
	return tOut, tGroups, tExhibit, tMember
end

Logic.nMailboxCap = 131072

Logic.nMailboxSeq = 0

Logic.sMailboxState = "empty"

Logic.tMailboxChannels = {}

local function adler32(s)
	local a, b = 1, 0
	for i = 1, #s do
		a = (a + string.byte(s, i)) % 65521
		b = (b + a) % 65521
	end
	return b * 65536 + a
end

Logic.ReadMailbox = function(self)
	local s = self.sMailbox
	if string.sub(s, 34, 34) == "." then
		self.sMailboxState = "empty (nothing written yet)"
		return nil
	end
	local sHead = string.sub(s, 34, 74)
	local sSeq, sLen, sAdler = string.match(sHead, "^SEQ=(%d+)|LEN=(%d+)|ADLER=(%x+)|")
	local nSeq, nLen = tonumber(sSeq), tonumber(sLen)
	if nSeq == nil or nLen == nil then
		self.sMailboxState = "header not (yet) readable"
		return nil
	end
	if nSeq == self.nMailboxSeq then
		return nil
	end
	if nLen <= 0 or nLen > self.nMailboxCap - 41 then
		self.sMailboxState = "SEQ " .. nSeq .. ": bad length"
		return nil
	end
	local sBody = string.sub(s, 75, 74 + nLen)
	if string.format("%08x", adler32(sBody)) ~= string.lower(sAdler) then
		-- the tool may still be writing: try again next time
		self.sMailboxState = "SEQ " .. nSeq .. ": checksum not (yet) right"
		return nil
	end
	-- walk the channels; unknown ones are skipped by their line count
	local tLines = {}
	for sLine in string.gmatch(sBody .. "\n", "([^\n]*)\n") do
		tLines[#tLines + 1] = (string.gsub(sLine, "\r$", ""))
	end
	local tOut, nCh = {}, 0
	local i = 1
	while i <= #tLines do
		local sName, sN = string.match(tLines[i], "^@@([a-z0-9_]+)|(%d+)$")
		if tLines[i] == "@@END" then
			break
		elseif sName then
			local n = tonumber(sN) or 0
			local tPart = {}
			for k = i + 1, math.min(#tLines, i + n) do
				tPart[#tPart + 1] = tLines[k]
			end
			tOut[sName] = table.concat(tPart, "\n")
			nCh = nCh + 1
			i = i + n + 1
		else
			i = i + 1
		end
	end
	self.nMailboxSeq = nSeq
	self.tMailboxChannels = tOut
	local tNames = {}
	for k in pairs(tOut) do
		tNames[#tNames + 1] = k
	end
	table.sort(tNames)
	self.sMailboxState = string.format("SEQ %d, %d bytes, channels: %s", nSeq, nLen, table.concat(tNames, ", "))
	return tOut
end

Logic.FamilyOf = function(self, sIDs)
	local bOk, U = pcall(global.require, "Helpers.CompareMatesUIUtils")
	if not bOk or type(U) ~= "table" then
		return "!no CompareMatesUIUtils: " .. tostring(U)
	end
	local tTypes = {}
	for k, v in pairs(U) do
		if type(k) == "string" and type(v) == "number" and (string.find(k, "ID$") or string.find(k, "GUID$")) then
			tTypes[#tTypes + 1] = { k, v }
		end
	end
	table.sort(tTypes, function(a, b) return a[1] < b[1] end)
	local function try(fn, ...)
		if type(fn) ~= "function" then
			return nil
		end
		local b1, r1 = pcall(fn, ...)
		if b1 and r1 ~= nil then
			return r1
		end
		local b2, r2 = pcall(fn, U, ...) -- method style
		if b2 then
			return r2
		end
		return nil
	end
	local tOut = {}
	for sID in string.gmatch(tostring(sIDs or ""), "[^,]+") do
		local vID = tonumber(sID) or sID
		local sGuid, tPar, sHow = "", {}, ""
		for _, t in ipairs(tTypes) do
			local r = try(U.GetParents, vID, t[2])
			if type(r) == "table" then
				for _, p in pairs(r) do
					if usableKey(p) then
						tPar[#tPar + 1] = keyOf(p)
					end
				end
				local g = try(U.GetGUID, vID, t[2])
				if g ~= nil then
					sGuid = keyOf(g)
				end
				sHow = t[1]
				if #tPar > 0 or sGuid ~= "" then
					break
				end
			end
		end
		tOut[#tOut + 1] = table.concat({ sID, sGuid, table.concat(tPar, ","), sHow }, "\t")
	end
	return table.concat(tOut, "\n")
end

local function toJSON(v)
	local t = type(v)
	if t == "nil" then
		return "null"
	elseif t == "boolean" then
		return v and "true" or "false"
	elseif t == "number" then
		if v ~= v or v == math.huge or v == -math.huge then
			return "null"
		end
		return keyOf(v)
	elseif t == "string" then
		return '"' .. string.gsub(v, '[%c"\\]', function(c)
			local m = { ['"'] = '\\"', ['\\'] = '\\\\', ['\n'] = '\\n', ['\r'] = '\\r', ['\t'] = '\\t' }
			return m[c] or string.format("\\u%04x", string.byte(c))
		end) .. '"'
	elseif t == "table" then
		local tOut = {}
		if v[1] ~= nil or next(v) == nil then
			for _, x in ipairs(v) do
				tOut[#tOut + 1] = toJSON(x)
			end
			return "[" .. table.concat(tOut, ",") .. "]"
		end
		for k, x in pairs(v) do
			tOut[#tOut + 1] = toJSON(tostring(k)) .. ":" .. toJSON(x)
		end
		return "{" .. table.concat(tOut, ",") .. "}"
	end
	return toJSON(tostring(v))
end

Logic._HabitatName = function(self, nHab)
	for _, sName in ipairs({ "GetEntityName", "GetHabitatName", "GetName" }) do
		local bOk, r = callAny(sName, nHab)
		if bOk and type(r[1]) == "string" and r[1] ~= "" then
			return r[1]
		end
	end
	return "Habitat " .. tostring(nHab)
end

Logic._SpeciesInfo = function(self, sSp, nID)
	local tOut, tRaw = {}, {}
	local function ask(sName)
		for _, v in ipairs({ sSp, nID }) do
			local bOk, r = callAny(sName, v)
			if bOk and r.n ~= nil and r.n > 0 and r[1] ~= nil then
				return r
			end
		end
		return nil
	end
	local r = ask("GetSocialRequirements")
	if r then
		tRaw.social = dumpDeep(r[1])
		if type(r[1]) == "table" then
			tOut.groupMin = tonumber(r[1].nMin)
			tOut.groupMax = tonumber(r[1].nMax)
		end
	end
	r = ask("GetSpeciesFertilityBounds")
	if r then
		tRaw.fertility = dumpDeep(r[1]) .. (r.n > 1 and (" | " .. dumpDeep(r[2])) or "")
		if type(r[1]) == "table" then
			tOut.maturity = tonumber(r[1].nMaturityAge or r[1].nMin or r[1].nMinAge or r[1][1])
			tOut.infertile = tonumber(r[1].nInfertilityAge or r[1].nMax or r[1].nMaxAge or r[1][2])
		elseif type(r[1]) == "number" then
			tOut.maturity = r[1]
			tOut.infertile = tonumber(r[2])
		end
	end
	r = ask("GetSpeciesLongevity")
	if r then
		tRaw.longevity = dumpDeep(r[1])
		tOut.longevity = tonumber(r[1])
	end
	r = ask("GetSpeciesBreedingSeasons")
	if r then
		tRaw.seasons = dumpDeep(r[1])
		-- how many mating seasons a year, and (if the game lists months or
		-- month flags) how many months they cover; unknown format = left out
		if type(r[1]) == "table" then
			local nEntries, nMonthsOn, nNumbers = 0, 0, 0
			for _, v in pairs(r[1]) do
				nEntries = nEntries + 1
				if type(v) == "number" then
					nNumbers = nNumbers + 1
				elseif v == true then
					nMonthsOn = nMonthsOn + 1
				end
			end
			tOut.seasonEntries = nEntries
			if nMonthsOn > 0 then
				tOut.seasonMonths = nMonthsOn
			elseif nNumbers == nEntries and nEntries > 0 then
				tOut.seasonNumbers = nNumbers
			end
		elseif r[1] == true or r[1] == false then
			tOut.seasonal = r[1]
		end
	end
	tOut.raw = tRaw
	return tOut
end

-- local helpers for the module that builds on this one
Logic._call = call
Logic._callAny = callAny
Logic._animalsAPI = animalsAPI
Logic._toJSON = toJSON
Logic._now = now
