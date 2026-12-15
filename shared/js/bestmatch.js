// Shared "best match" (BreedLab and Genetics Inc.): for an offer or storage
// animal the best partner among the park and storage animals, by the
// expected genes of the young (or, with scoreOpts.rank 'max', the best
// young the pair can have), weighted by the fertile time both have left.
// Family facts (Lua asks the game like "Compare mates") keep parent/child
// and siblings apart. Moved out of market.js 06.12.
//
// The page wires the events itself: setSpeciesFacts(text) on the species
// facts, takeFamilyData(text) on the family answer, and gives requestFamily
// a function that sends the family question to Lua.
import { pairing, littermates, GENES } from './genetics.js';
import { norm, sameSpecies } from './gameui.js';
import { tx } from './i18n.js';

// ------------------------------------------------------------ age (fertile time left)
// Species facts from the park scan (JSON { species: { maturity, infertile,
// longevity } }). Same rule as the park window: the share of fertile years
// still ahead; species fertile until death use their life expectancy and
// never drop to 0 while alive.
let speciesFacts = {};
export function setSpeciesFacts(text) {
    try {
        speciesFacts = JSON.parse(String(text || '{}')) || {};
    }
    catch (e) {
        speciesFacts = {};
    }
}

export function factsOf(sp) {
    const k = norm(sp);
    for (const [id, f] of Object.entries(speciesFacts)) if (norm(id) == k || sameSpecies(id, sp)) return f;
    return null;
}

export function fertileShare(x) {
    const f = factsOf(x.species);
    if (!f) return 1;
    const mat = Number(f.maturity) || 0;
    const inf = Number(f.infertile);
    const lifelong = !(inf > 0) || inf > 1000;
    const end = lifelong ? (Number(f.longevity) || 0) : inf;
    const age = x.ageYears != null ? Number(x.ageYears) : NaN;
    if (!end || !isFinite(age) || end <= mat) return 1;
    const r = Math.max(0, Math.min(1, (end - Math.max(age, mat)) / (end - mat)));
    return lifelong ? Math.max(0.05, r) : r;
}

// 1 for two young animals, up to 4 near the end of the fertile time, Infinity when one is infertile
export function ageFactor(a, b) {
    const r = Math.min(fertileShare(a), fertileShare(b));
    return r <= 0 ? Infinity : 1 + 3 * (1 - r);
}

// ------------------------------------------------------------ family
export const family = {};   // id -> { guid, parents: [], name }
const nameById = {};        // "storage:id" / "market:id" -> name now at that list slot
const famName = id => nameById[`storage:${id}`] || nameById[`market:${id}`] || '';
// which animal a list ID belongs to right now (IDs are list slots: a
// cached family entry is only valid for the same animal)
export function noteListName(source, id, name) {
    if (id) nameById[`${source}:${id}`] = name;
}
// unknown parents come as empty or zero ids: never a shared parent
const realParents = list => (list || []).filter(p => p && !/^[0\-]+$/.test(String(p)));
// every caller gets its answer (11.11.: a second request replaced the first
// one's waiter, the first never resolved and the storage cleaner hung for
// the whole session, "buyBusy" blocked every trade job)
const familyWaiters = new Set();
let familyHowText = '';
export const familyHow = () => familyHowText;

// ask is called with "id,id,..." and must send it to Lua
export function requestFamily(ids, ask) {
    // asked again when the slot now holds another animal
    const want = ids.filter(id => id && (!(id in family) || (family[id].name && family[id].name != famName(id))));
    if (!want.length) return Promise.resolve();
    return new Promise(resolve => {
        familyWaiters.add(resolve);
        ask(want.join(','));
        setTimeout(() => { if (familyWaiters.delete(resolve)) resolve(); }, 2500);
    });
}

// Lua's answer: lines "id<TAB>guid<TAB>parent,parent<TAB>how", or "!why"
export function takeFamilyData(text) {
    text = String(text || '');
    if (text.startsWith('!')) {
        familyHowText = text.slice(1);
    }
    else {
        for (const line of text.split('\n')) {
            const [id, guid, parents, how] = line.split('\t');
            if (!id) continue;
            family[id] = { guid: guid || '', parents: realParents((parents || '').split(',')), name: famName(id) };
            if (how) familyHowText = how;
        }
    }
    for (const f of [...familyWaiters]) { familyWaiters.delete(f); f(); }
}

// family facts of a pool entry: park animals carry them, others come from the cache
export function famOf(x) {
    if (x.where == 'park') return { guid: x.guid, parents: x.parents || [], known: true };
    const f = family[x.id];
    // an entry of another animal (the list slot changed): unknown
    if (f && f.name && x.name && f.name != x.name) return { guid: '', parents: [], known: false };
    return f ? { guid: f.guid, parents: f.parents, known: !!(f.guid || f.parents.length) } : { guid: '', parents: [], known: false };
}

// a manual scan asks again for animals the game gave no family for
export function forgetUnknownFamily() {
    for (const id of Object.keys(family)) if (!famOf({ id }).known) delete family[id];
}

// parent/child or a shared parent; null = unknown
export function related(a, b) {
    const fa = famOf(a), fb = famOf(b);
    // 06.12.: one litter (GUID creation time), also without parents
    if (fa.guid && fb.guid && littermates(fa.guid, fb.guid)) return true;
    if (!fa.known || !fb.known) return null;
    if (fa.guid && fb.parents.includes(fa.guid)) return true;
    if (fb.guid && fa.parents.includes(fb.guid)) return true;
    return fa.parents.some(p => fb.parents.includes(p));
}

// ------------------------------------------------------------ seller zoos
// 06.12. (MrPantone: note the seller when an animal is bought): every market
// offer's seller zoo is kept by its genome (48 letters, it stays with the
// animal after the purchase) for 60 days. A storage or park animal bought
// from zoo X and an offer from zoo X are probably related (another litter of
// the same parents): such partners rank behind the unrelated ones.
const SELL_KEY = 'GL.offerSellers', SELL_DAYS = 60, SELL_MAX = 6000;
let sellers = null;
const genomeKey = x => GENES.map(g => ((x && x.genes && x.genes[g]) || []).join('')).join('|');
function sellerMap() {
    if (!sellers) {
        try { sellers = JSON.parse(localStorage.getItem(SELL_KEY) || '{}') || {}; } catch (e) { sellers = {}; }
    }
    return sellers;
}
export function noteSellers(listings) {
    const m = sellerMap(), now = Date.now();
    let changed = false;
    for (const l of listings || []) {
        if (l.source != 'market' || !l.seller) continue;
        const k = genomeKey(l);
        if (k.length < 40) continue;
        if (!m[k] || m[k][0] != l.seller || now - m[k][1] > 86400000) { m[k] = [String(l.seller), now]; changed = true; }
    }
    if (!changed) return;
    const keep = Object.entries(m).filter(([, v]) => now - v[1] < SELL_DAYS * 86400000)
        .sort((a, b) => b[1][1] - a[1][1]).slice(0, SELL_MAX);
    sellers = Object.fromEntries(keep);
    try { localStorage.setItem(SELL_KEY, JSON.stringify(sellers)); } catch (e) { /* this session only */ }
}
// the zoo an animal came from: an offer's own seller, else the one noted
// when it was on the market
export function sellerZoo(x) {
    if (!x) return '';
    if (x.source == 'market' && x.seller) return String(x.seller);
    const v = sellerMap()[genomeKey(x)];
    return v ? v[0] : '';
}

// ------------------------------------------------------------ partners
// the partner pool: park animals ({ where: 'park' }) and storage animals
export function partnerPool(mine, storage) {
    return mine.map(m => Object.assign({ where: 'park' }, m))
        .concat(storage.map(s => Object.assign({ where: 'storage' }, s)));
}

// every possible partner of l in the pool, best first: known unrelated
// partners first (an unknown family may hide siblings; 10.11.: Tekla x
// Spyro suggested, the game's Compare mates says inbred), then by the
// young's genes divided by the age factor
export function partnersFor(l, pool) {
    const cands = [];
    for (const m of pool) {
        if (m.name == l.name && m.where == l.source) continue; // itself
        if (!sameSpecies(m.species, l.species) || !m.gender || m.gender == l.gender) continue;
        const rel = related(l, m);
        if (rel === true) continue;
        const p = pairing(l, m);
        const af = ageFactor(l, m);
        const zl = sellerZoo(l), sameZoo = !!zl && zl == sellerZoo(m);
        if (p && isFinite(af)) cands.push(Object.assign({ m, famUnknown: rel === null, sameZoo, w: p.score / af }, p));
    }
    // unrelated first, then unknown family, last the same seller zoo (06.12.)
    const rank = c => (c.sameZoo ? 2 : 0) + (c.famUnknown ? 1 : 0);
    cands.sort((x, y) => rank(x) - rank(y) || y.w - x.w);
    return cands;
}

// where a partner lives, for the badge: the park habitat or "Lager"
// (06.12., MrPantone: park animals with their habitat)
export function placeOf(m) {
    if (!m) return '';
    if (m.where == 'storage') return tx('Lager');
    if (m.where == 'park') return m.habitat || '';
    return '';
}
