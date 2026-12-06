// Shared colour reading (BreedLab and Genetics Inc.): the colour an animal shows
// (the game's own list data, at once) and, once the helper has found its
// hidden colour gene in memory, which colours it carries.
// Moved out of market.js 06.12.
//
// Colour gene (6 loci, recessive switches): AA at locus N shows colour N,
// a single A means carrier. The helper sends lines
// "S|<48 gene letters>|<12 colour letters>" through the mod's mailbox; the
// page hands them to setColourGenes. Without a helper only the shown colour
// is known.
import { GENES } from './genetics.js';
import { plain, translateText } from './gameui.js';
import { tx, txl } from './i18n.js';

const NL = String.fromCharCode(10);
let fromLua = null;              // Map from the mailbox (via Lua)
let cache = null, cacheAt = 0;   // fallback: what the park window stored
let storageKey = '';

// fallback source: a localStorage key the park window fills (BreedLab only)
export function setColourStorageKey(key) {
    storageKey = key || '';
}

function parse(text) {
    const m = new Map();
    for (const line of String(text || '').replace(/\s*(P\||S\||END\b)/g, NL + '$1').split(/\r?\n/)) {
        const p = line.trim().split('|');
        if (p[0] == 'S' && /^[A-Z]{48}$/.test(p[1] || '') && /^[A-Z]{12}$/.test(p[2] || '')) m.set(p[1], p[2]);
    }
    return m;
}

// new colour genes from the mailbox; true when their number changed
export function setColourGenes(text) {
    const m = parse(text);
    if (!m.size) return false;
    const was = fromLua ? fromLua.size : 0;
    fromLua = m;
    cache = null;
    return m.size != was;
}

export const colourGeneCount = () => (fromLua ? fromLua.size : 0);

function map() {
    if (fromLua) return fromLua;
    if (!cache || Date.now() - cacheAt > 10000) {
        cacheAt = Date.now();
        cache = new Map();
        if (storageKey) {
            try {
                for (const [k, v] of parse(window.localStorage.getItem(storageKey) || '')) cache.set(k, v);
            }
            catch (e) {
                // no colour genes
            }
        }
    }
    return cache;
}

// { shows: [colour numbers], carries: [...] } or null when not found yet
export function colourOfListing(l) {
    let key = '';
    for (const g of GENES) {
        const pairs = l.genes[g] || [];
        if (pairs.length != 6) return null;
        key += pairs.map(p => p[0]).join('') + pairs.map(p => p[1]).join('');
    }
    const L = map().get(key);
    if (!L) return null;
    const shows = [], carries = [];
    for (let i = 0; i < 6; i++) {
        const n = (L[i] == 'A' ? 1 : 0) + (L[i + 6] == 'A' ? 1 : 0);
        if (n == 2) shows.push(i + 1);
        else if (n == 1) carries.push(i + 1);
    }
    return { shows, carries };
}

// the colour an offer shows, as the game names it (its own list data, at
// once); e.g. "[Warthog_Common_Variation_Rare_Value123]"
export function morphName(l) {
    const raw = String(l.morph || '').replace(/^colour morph /, '').trim();
    if (!raw) return '';
    let t = '';
    try { t = /^\[.*\]$/.test(raw) ? plain(translateText(raw)) : raw; } catch (e) { t = ''; }
    if (!t || /^\[/.test(t) || t == raw) t = raw.replace(/^\[|\]$/g, '').replace(/^.*?_Variation_/, '').replace(/_?Value\d*$/, '').replace(/_/g, ' ').trim();
    return t;
}

// 15.11. (MrPantone): the shown colour at once from the game, carrier / no
// colour once the helper has found the offer's colour gene in memory
// 06.12. (MrPantone): the explanation of a colour morph (e.g. "Leuzistisch:
// weisse zottelige Borsten") only while the row is hovered or selected; the
// badge shows the text between these marks in a span of its own
export const MORPH_ON = '\u0001', MORPH_OFF = '\u0002';

// a market / storage row whose game morph field says plain colours
const noVisibleMorph = l => l && typeof l.morph == 'string' && (l.source == 'market' || l.source == 'storage') && !morphName(l);

// 06.12. (MrPantone: only real colour variants): which gene positions give a
// visible variant, learned per species from market / storage rows where the
// game shows a morph (the lowest double position is the one shown). Once a
// species has learned positions, other positions are left out (shows and
// carriers); before that everything is shown. Kept in localStorage.
const REAL_KEY = 'BreedLab.colourLoci';
let realLoci = null;
const spKey = sp => String(sp || '').toLowerCase();
function realMap() {
    if (!realLoci) {
        try { realLoci = JSON.parse(window.localStorage.getItem(REAL_KEY) || '{}') || {}; } catch (e) { realLoci = {}; }
    }
    return realLoci;
}
function learnLoci(l, c) {
    if (!c || !c.shows.length || !morphName(l) || !(l.source == 'market' || l.source == 'storage')) return;
    const n = Math.min(...c.shows), m = realMap(), k = spKey(l.species);
    const arr = m[k] || [];
    if (arr.includes(n)) return;
    m[k] = arr.concat(n).sort();
    try { window.localStorage.setItem(REAL_KEY, JSON.stringify(m)); } catch (e) { /* memory only */ }
}
function onlyReal(c, sp) {
    const arr = c && realMap()[spKey(sp)];
    if (!arr || !arr.length) return c;
    return { shows: c.shows.filter(n => arr.includes(n)), carries: c.carries.filter(n => arr.includes(n)) };
}

export function colourTag(l) {
    const c0 = colourOfListing(l);
    learnLoci(l, c0);
    const c = onlyReal(c0, l.species);
    const vis = morphName(l);
    // 06.12. (MrPantone's cheetahs): AA at a position the species has no colour
    // variant for shows nothing; the game's own morph field (market and
    // storage rows have it, '' when plain) is the proof of a visible colour
    // (MrPantone: only real colour variants, so nothing is said about it)
    if (c && c.shows.length && noVisibleMorph(l)) return c.carries.length ? txl` | Träger ${c.carries.join(',')}` : '';
    if (c && c.shows.length) return txl` | zeigt Farbe ${c.shows.join(',')}` + (vis ? MORPH_ON + ` (${vis})` + MORPH_OFF : '');
    const carry = c && c.carries.length ? txl` | Träger ${c.carries.join(',')}` : '';
    if (vis) return txl` | Farbvariante${MORPH_ON + ': ' + vis + MORPH_OFF}` + carry;
    if (!c) return '';
    // 06.12. (MrPantone): no "keine Farbe", it confused more than it told
    return carry;
}

// 06.12. (MrPantone): the partner's colours too (park animals since helper
// 1.7, storage animals as before): " (Träger 2)" behind its name
export function partnerColourTag(m) {
    const c = m && m.genes ? onlyReal(colourOfListing(m), m.species) : null;
    if (!c) return '';
    if (c.shows.length) return txl` (zeigt Farbe ${c.shows.join(',')})`;
    return c.carries.length ? txl` (Träger ${c.carries.join(',')})` : '';
}

// the best chance of a colour in the young of l and m (recessive: shows x
// shows 100 %, shows x carrier 50 %, carrier x carrier 25 %), '' when none
export function youngColourTag(l, m) {
    let a = onlyReal(colourOfListing(l), l.species), b = m && m.genes ? onlyReal(colourOfListing(m), m.species) : null;
    if (!a || !b) return '';
    // a double gene without a visible variant is no colour for the young
    if (noVisibleMorph(l)) a = { shows: [], carries: a.carries };
    if (noVisibleMorph(m)) b = { shows: [], carries: b.carries };
    const state = (c, n) => (c.shows.includes(n) ? 2 : (c.carries.includes(n) ? 1 : 0));
    let best = 0, col = 0;
    for (let n = 1; n <= 6; n++) {
        const p = state(a, n) * state(b, n) * 25;
        if (p > best) { best = p; col = n; }
    }
    return best ? txl` | Farbe ${col} bei ${best} % der Jungen` : '';
}

// the storage / market animals as plain lines for the read-only memory
// beacon (the helper finds their colour genes by these values): genes as 12
// letters, strand A (first letters, 6) then strand B (second letters, 6).
// entries: { where: 'storage'|'market', id, guid, species, gender, ageYears,
// morph, price, seen (epoch s), genes, name }
export function poolBeaconText(entries) {
    const asc = v => String(v == undefined ? '' : plain(v)).replace(/[^A-Za-z0-9._+-]/g, '_');
    const strands = pairs => (pairs || []).map(p => p[0]).join('') + (pairs || []).map(p => p[1]).join('');
    return entries.map(x => [
        `src=${x.where}`, `key=${asc(x.id)}`, `guid=${asc(x.guid)}`, `species=${asc(x.species)}`, `gender=${asc(x.gender)}`,
        `age=${x.ageYears != null ? x.ageYears : ''}`, `morph=${asc(String(x.morph || '').replace(/^colour morph /, ''))}`,
        `price=${x.where == 'market' ? asc(x.price) : ''}`, `seen=${x.seen || ''}`,
        ...GENES.map(g => `${g}=${strands(x.genes[g])}`), `name=${asc(x.name)}`,
    ].join(String.fromCharCode(9))).join(NL);
}
