-- Fake Planet Zoo 2 game API for the tests (a small zoo, its animals and
-- habitats). Taken from BreedLab's tests/test_logic.py.
module = function(name)
  local t = {}
  package.loaded[string.lower(name)] = t
  return t
end
sent = {}
ui = {}
animals = {
  [1] = {hab=100, age="A", sex="f", parents={0, 0}},
  [2] = {hab=100, age="A", sex="m", parents={0, 0}},
  [3] = {hab=100, age="A", sex="m", parents={1, 2}},
  [4] = {hab=100, age="J", sex="f", parents={1, 2}},
  [5] = {hab=100, age="A", sex="m", parents={0, 0}},
  [6] = {hab=200, age="A", sex="m", parents={1, 2}},
  [8] = {hab=300, age="A", sex="f", parents={1, 2}},
  [9] = {hab=300, age="A", sex="m", parents={2, 50}},
  [10] = {hab=300, age="A", sex="m", parents={1, 2}},
  [11] = {hab=300, age="A", sex="f", parents={0, 0}},
  [12] = {hab=300, age="A", sex="m", parents={0, 0}},
  -- habitat 400: two sisters whose parents are gone. GetParents returns raw
  -- GUIDs; the dead mother's GUID (21) happens to equal sister 21's entity ID.
  [20] = {hab=400, age="A", sex="f", rawParents={21, 9999}},
  [21] = {hab=400, age="A", sex="f", rawParents={21, 9999}},
  -- vivarium (exhibit) 500: not in any habitat; age via quadrant
  -- (0 infant, 1 young adult, 2 adult, 3 elderly); only UID calls work
  [30] = {hab=0, ex=500, q=2, sex="f", parents={0, 0}},     -- mother
  [31] = {hab=0, ex=500, q=1, sex="m", parents={30, 0}},    -- young adult son -> leaves
  [32] = {hab=0, ex=500, q=0, sex="f", parents={30, 0}},    -- infant daughter -> stays
  [33] = {hab=0, ex=500, q=2, sex="m", parents={98, 99}},   -- brother (parents gone)
  [34] = {hab=0, ex=500, q=2, sex="f", parents={98, 99}},   -- sister -> both leave
  [35] = {hab=0, ex=500, q=3, sex="m", parents={98, 99}},   -- elderly brother -> stays
  -- aquarium 600 (a habitat): fish shoals; 41 split off 40 (game may link it as child)
  [40] = {hab=600, age="A", sex="u", species="Clownfish", boid=true, gameAge=5, parents={0, 0}},
  [41] = {hab=600, age="A", sex="u", species="Clownfish", boid=true, gameAge=1, parents={40, 0}},
  [42] = {hab=600, age="A", sex="u", species="Tang", boid=true, gameAge=3, parents={0, 0}},
  -- vivarium tank 510 with fish shoals: species/age only via GetExhibitAnimalData
  [50] = {hab=0, ex=510, q=2, sex="u", species="Guppy", years=4, parents={0, 0}},
  [51] = {hab=0, ex=510, q=2, sex="u", species="Guppy", years=1, parents={50, 0}},
  [52] = {hab=0, ex=510, q=2, sex="u", species="Neon", years=2, parents={0, 0}},
}
local A = {}
A.Juvenile = 0
A.Adult = 1
A.Gender_Male = 0
A.Gender_Female = 1
-- unrelated constants with confusing names must not change the sexes
A.Male = 1
A.Female = 0
A.AnimalsListType_All = 10
A.AnimalsListType_Habitat = 11
-- exhibit animals only answer the exhibit/UID calls
function A:GetAgeStatus(id) local a = animals[id]; if a.ex then error("not a habitat animal") end return a.age == "J" and 0 or 1 end
function A:GetGender(id)
  local a = animals[id]
  -- in the game it answers vivarium animals with the default: male (seen 2026-10-31)
  if a.ex then return 0 end
  if a.sex == "u" then return 2 end
  return a.sex == "m" and 0 or 1
end
function A:GetAssignedHabitatEntityID(id) local a = animals[id]; return a and a.hab or 0 end
function A:EntityIDToAnimalGUID(id) if animals[id] and animals[id].ex then return 0 end return id + 1000 end
function A:GetSpecies(id) if animals[id].ex then error("not a habitat animal") end return animals[id].species or "RedPanda" end
function A:IsSpeciesABoid(s) return s == "Clownfish" or s == "Tang" or s == "Guppy" or s == "Neon" end
function A:GetAge(id) if animals[id].ex then error("not a habitat animal") end return animals[id].gameAge or 4 end
function A:GetParents(guid)
  local a = animals[guid - 1000]
  if not a then return {} end
  -- as in the game (2026-10-18): nothing for vivarium animals; their
  -- parents come from franchise:GetAnimalFamilyTreeData
  if a.ex then return {} end
  if a.rawParents then return { a.rawParents[1], a.rawParents[2] } end
  local t = {}
  for i, p in ipairs(a.parents) do t[i] = (p == 0) and 0 or (p + 1000) end
  return t
end
-- exhibit animals: the exhibit lists one entity, the animal itself ("brain")
-- is another (id + 20000), which is what AnimalGUIDToEntityID returns
function A:AnimalGUIDToEntityID(g)
  g = tonumber(g)
  if g and g > 1000 and animals[g - 1000] then
    if animals[g - 1000].ex then return g - 1000 + 20000 end
    return g - 1000
  end
  return 0
end
parkListBroken = false
function A:GetAnimalsInPark(listType)
  if parkListBroken then return {} end
  if listType ~= A.AnimalsListType_Habitat and listType ~= A.AnimalsListType_All then return {} end
  local t = {} for id, a in pairs(animals) do if a.hab ~= 0 then t[#t+1] = id end end table.sort(t) return t
end
-- as in the game: CanSend answers false for exhibit animals (both entities)
-- refuseSend: the game refuses every habitat animal (storage full)
refuseSend = false
function A:CanSendAnimalToTradeCentre(id)
  if id > 20000 or refuseSend then return false end
  local a = animals[id]
  if a.ex then return false end
  return a.hab ~= 0
end
-- keeperSlow: the animal stays assigned to its habitat until picked up
keeperSlow = false
-- as in the game: the animals API refuses exhibit animals (send them with
-- exhibits:AttemptToSendToTradeCentre(uid), then RemoveAnimal(brain))
function A:AttemptToSendToTradeCentre(id)
  if id > 20000 then return false end
  if animals[id].ex then error("not an animal brain") end
  sent[#sent+1] = id
  if not keeperSlow then animals[id].hab = 0 end
  return true
end
function A:GetName(id)
  if animals[id] and animals[id].ex then return "ERROR, ANIMAL BRAIN HAS NO NAME" end
  return "[STRING_LITERAL:Value=|Animal" .. id .. "|]"
end
local H = {}
function H:IsAquarium(h) return h == 600 end
function H:GetAnimalsInHabitat(h) local t = {} for id, a in pairs(animals) do if a.hab == h then t[#t+1] = id end end table.sort(t) return t end
local F = {}
function F:GetAllHabitatsEntityIDs() return { 100, 200, 300, 600, 700 } end
-- contraception (the info panel toggle); flags live on the animal
function A:IsUsingContraceptive(id) if animals[id].ex then error("not a habitat animal") end return animals[id].contra == true end
function A:SetUsingContraceptive(id, b) if animals[id].ex then error("not a habitat animal") end animals[id].contra = b end
-- exhibits API: as in the game (helpers.notificationtasks),
-- GetAnimalsInExhibit hands out records { nEntityID = id }.
-- 520 is listed by GetAllExhibits but not (yet) a live exhibit, like one
-- being built or demolished.
local X = {}
function X:GetAllExhibits() return { 500, 510, 520 } end
function X:EntityIsExhibit(id) return id == 500 or id == 510 end
function X:EntityIsExhibitAnimal(id) local a = animals[id] return a ~= nil and a.ex ~= nil and a.ex ~= 0 end
-- In the real game, exhibit calls on an ID that is not a live exhibit /
-- exhibit animal crash the engine (seen in crash dumps). Count them.
engineCrashes = 0
function X:GetAnimalsInExhibit(ex)
  if not X:EntityIsExhibit(ex) then engineCrashes = engineCrashes + 1 return nil end
  local t = {} for id, a in pairs(animals) do if a.ex == ex then t[#t+1] = { nEntityID = id } end end
  table.sort(t, function(a, b) return a.nEntityID < b.nEntityID end) return t
end
local function goneExhibitAnimal(id)
  if not X:EntityIsExhibitAnimal(id) then
    engineCrashes = engineCrashes + 1
    return true
  end
  return false
end
function X:ExhibitAnimalEntityIDToUID(id) if goneExhibitAnimal(id) then return 0 end if animals[id].ex then return id + 1000 end return 0 end
function X:GetExhibitAnimalData(id)
  if goneExhibitAnimal(id) then return nil end
  local a = animals[id]
  if a.ex and a.ex ~= 0 then return { ParentExhibitEntityID = a.ex, Species = a.species or "Gecko", AgeInYears = a.years or 3, UsingContraceptive = a.contra == true } end
  return nil
end
function X:GetExhibitAnimalAgeQuadrant(id) if goneExhibitAnimal(id) then return nil end return animals[id].q end
function X:GetExhibitAnimalName(id) if goneExhibitAnimal(id) then return nil end return "[STRING_LITERAL:Value=|Animal" .. id .. "|]" end
-- vivarium storage at the Trade Centre (separate capacity)
exhibitStorageUsed, exhibitStorageMax = 0, 50
F.ZooHasExhibitTradeCentre = function(self) return true end
local P = {}
function P:GetExhibitTradeCentreMaxCapacity() return exhibitStorageMax end
function P:GetNumberOfAnimalsInExhibitTradeCentre() return exhibitStorageUsed end
removedBrains = {}
function X:AttemptToSendToTradeCentre(uid)
  uid = tonumber(uid)
  local real = uid and uid - 1000
  if not (real and animals[real] and animals[real].ex and animals[real].ex ~= 0) then return false end
  sent[#sent+1] = real
  animals[real].ex = 0
  return true
end
function X:SetExhibitAnimalUsingContraceptive(id, b) if goneExhibitAnimal(id) then return end animals[id].contra = b end
function A:RemoveAnimal(id) removedBrains[#removedBrains+1] = id end
function X:GetAnimalUIDGender(uid) return animals[uid - 1000].sex == "m" and 0 or 1 end
-- franchise API: family trees of vivarium animals, keyed by UID (id + 1000).
-- The game loads a tree after RequestFamilyTreeData; treeDelay = true keeps
-- it loading until deliverTrees() (the next frames in the game).
local FR = {}
treeDelay = false
treeRequests = {}
treeReady = {}
function FR:RequestFamilyTreeData(uid)
  treeRequests[#treeRequests + 1] = uid
  if not treeDelay then treeReady[uid] = true end
  return #treeRequests
end
function deliverTrees() for _, uid in ipairs(treeRequests) do treeReady[uid] = true end end
function FR:GetAnimalFamilyTreeData(uid)
  if not treeReady[uid] then return nil end
  local a = animals[uid - 1000]
  if not a or not a.ex then return nil end
  local function member(p) return { id = (p == 0) and 0 or (p + 1000), name = "A" .. p, gender = false } end
  return { mother = member(a.parents[1]), father = member(a.parents[2]), siblings = {}, children = {} }
end
-- Quick Trade / Quick Release (RelocateAnimalsPopup): noTrade / noRelease
-- on an animal make the game's "Can..." answer false
sold, released = {}, {}
function A:CanSellAnimal(id) local a = animals[id] or animals[id - 20000]; return a ~= nil and not a.noTrade end
function A:InstantlySellAnimal(id) if animals[id].ex then error("not a habitat animal") end sold[#sold+1] = id; animals[id].hab = 0 end
function A:CanReleaseAnimal(id) local a = animals[id]; return a ~= nil and not a.ex and not a.noRelease end
function A:ReleaseAnimalIntoWild(id) if animals[id].ex then error("not a habitat animal") end released[#released+1] = id; animals[id].hab = 0 end
function X:CanReleaseAnimalUID(uid) local a = animals[uid - 1000]; return a ~= nil and a.ex ~= nil and a.ex ~= 0 and not a.noRelease end
function X:ReleaseAnimalIntoWild(uid) local a = animals[uid - 1000]; released[#released+1] = uid - 1000; a.ex = 0 end
function X:SellAnimalFromExhibit(id) if goneExhibitAnimal(id) then return end sold[#sold+1] = id; animals[id].ex = 0 end
-- what the relocate window shows (value = nil on an animal: the game gives nothing)
function A:GetAnimalSellValue(id) local a = animals[id]; if a.noValue then return nil end return a.sellValue or 1234.6 end
-- lazy = true: like aquarium animals in-game, the release value is 0 until
-- franchise:RequestAnimalData(guid) has loaded the animal's data
dataLoaded, dataRequests, dataDelay = {}, {}, false
function A:GetServerAnimalReleaseValue(id)
  local a = animals[id]
  if a.noValue then return nil end
  if a.lazy and not dataLoaded[id + 1000] then return 0 end
  return a.releaseValue or 200
end
function FR:GetAnimalData(guid) if dataLoaded[guid] then return { guid = guid } end return nil end
function FR:RequestAnimalData(guid) dataRequests[#dataRequests + 1] = guid; if not dataDelay then dataLoaded[guid] = true end return #dataRequests end
function deliverData() for _, g in ipairs(dataRequests) do dataLoaded[g] = true end end
function X:GetExhibitAnimalSellValueUID(uid) return 75 end
zeroExhibitValue = false
-- genes (GetGeneticGrades): animal.genes = { nSize, nLongevity, nFertility, nImmunity }
-- (0-1 like the game; noGenes = the game gives nothing); default 0.4 each
local function genesOf(a)
  if a.noGenes then return nil end
  return a.genes or { nSize = 0.4, nLongevity = 0.4, nFertility = 0.4, nImmunity = 0.4 }
end
function A:GetGeneticGrades(id) local a = animals[id]; if a.ex then error("not a habitat animal") end return genesOf(a) end
function X:GetExhibitAnimalUIDGeneticGrades(uid) local a = animals[uid - 1000]; return a and genesOf(a) end
function X:GetAnimalReleaseValue(uid) if zeroExhibitValue then return 0 end return 30 end
movesOn = true
api = { world = { GetWorldAPIs = function() return { animals = A, habitat = H, facilities = F, exhibits = X, park = P, franchise = FR } end },
  entity = { NullEntityID = 0 }, time = { GetTotalTimeUnscaled = function() return clock or 0 end },
  planetHub = { IsPlayerAnimalMovementEnabled = function() return movesOn end } }
