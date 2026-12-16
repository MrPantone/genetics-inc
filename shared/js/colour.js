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
import { plain, translateText, childrenOf, val } from './gameui.js';
import { tx, txl, isEnglish } from './i18n.js';
import { COLOUR_SWITCHES } from './colourlist.js';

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
// 06.12. (badge variant 6): the game's name of the variant at a position,
// per species, so the colour badge can colour its chips ("Leuzistisch: ..." -> white)
const NAME_KEY = 'BreedLab.colourNames';
let realNames = null;
function nameMap() {
    if (!realNames) {
        try { realNames = JSON.parse(window.localStorage.getItem(NAME_KEY) || '{}') || {}; } catch (e) { realNames = {}; }
    }
    return realNames;
}
// 14.12. (MrPantone: "?" instead of the switch number): the game's morph field
// is not always a colour variant. Nyala rows name their plain coat there
// ("Tan coat with white stripes"; read genes: no AA), beaver rows name the
// variant by its coat ("Black-brown thick fur": AA at 1, "Darker
// Variation"), springbok rows say "Black springbok" for the Zoopedia's
// "Black Morph". So it is learned per species and text from the offers whose
// genes the helper read: AA somewhere = variant (and at which position),
// no AA = plain coat. Kept in localStorage.
// { species: { text: { aa, plain, pos: { n: count } } } }
const TEXT_KEY = 'BreedLab.colourTexts';
let texts = null, textsDirty = false;
const seenText = new Set();
// 14.12. (user report: no badges at all once colour genes came in): gene pairs
// are strings ("DC"), p.join threw for every offer with read genes and
// stopped the whole badge loop
const geneKeyOf = l => GENES.map(g => ((l.genes || {})[g] || []).map(p => (Array.isArray(p) ? p.join('') : String(p))).join('')).join('');
function textMap() {
    if (!texts) {
        try { texts = JSON.parse(window.localStorage.getItem(TEXT_KEY) || '{}') || {}; } catch (e) { texts = {}; }
    }
    return texts;
}
function saveTexts() {
    if (textsDirty) return;
    textsDirty = true;
    setTimeout(() => {
        textsDirty = false;
        try { window.localStorage.setItem(TEXT_KEY, JSON.stringify(textMap())); } catch (e) { /* memory only */ }
    }, 2000);
}
const textOf = t => short(t).toLowerCase();
// one offer with read genes and a morph text: count it once per load
function noteText(l, c0, key) {
    if (!c0 || !(l.source == 'market' || l.source == 'storage')) return;
    const vis = morphName(l);
    if (!vis) return;
    const t = textOf(vis), k = spKey(l.species);
    if (!t || seenText.has(key + '|' + t)) return;
    seenText.add(key + '|' + t);
    const all = textMap();
    const was = textVerdict(k, t);
    const e = ((all[k] = all[k] || {})[t] = all[k][t] || { aa: 0, plain: 0, pos: {} });
    if (c0.shows.length) {
        e.aa++;
        const n = Math.min(...c0.shows);
        e.pos[n] = (e.pos[n] || 0) + 1;
    }
    else e.plain++;
    saveTexts();
    // a text found to be plain coat: what was learned from it goes
    if (was !== false && textVerdict(k, t) === false) dropName(k, t);
}
// 14.12. (wolf Fabio "x 2", the wolf has variants at 1 and 3 only): AA at a
// position the Zoopedia lists no variant for is no visible colour; counted
// as plain coat (also for what was stored before this check)
// a text that names a colour morph (melanistic, albino, ...) is a variant
// wherever its AA sits, in case the Zoopedia's list of a species is short
// 14.12. (MrPantone): Piebald / gescheckt is the standard coat, no morph
const MORPH_WORD = /albin|leu[cz]is|melanis|erythris|xanthi|isabell|spotless|king/i;
// 14.12. (MrPantone): the Zoopedia lists "Piebald" for puffer, nyala, bactrian
// camel, Indian elephant and blacktip reef shark (switch 6); it is their plain
// coat, so AA there shows no colour variant
const PLAIN_COAT = /piebald|gescheckt/i;
const switchName = (sp, n) => (zooMap()[zooKey(sp)] || {})[n] || (COLOUR_SWITCHES[zooKey(sp)] || {})[n] || '';
const plainSwitch = (sp, n) => !!n && PLAIN_COAT.test(short(switchName(sp, n)));
function textCounts(k, t) {
    const e = (textMap()[k] || {})[t];
    if (!e) return null;
    const zp = zooPositions(k);
    if (!zp || MORPH_WORD.test(t)) return e;
    const pos = {};
    let aa = 0;
    for (const n of Object.keys(e.pos || {})) if (zp.includes(Number(n))) { pos[n] = e.pos[n]; aa += e.pos[n]; }
    return { aa, plain: e.plain + (e.aa - aa), pos };
}
// true = colour variant, false = plain coat, null = no read genes yet
function textVerdict(k, t) {
    const e = textCounts(k, t);
    if (!e || !(e.aa + e.plain)) return null;
    return e.aa > e.plain;
}
// the position most offers with this text show (0 = unknown)
function textPosition(k, t) {
    const e = textCounts(k, t);
    if (!e || !(e.aa > e.plain)) return 0;
    let best = 0, bn = 0;
    for (const n of Object.keys(e.pos || {})) if (e.pos[n] > bn) { bn = e.pos[n]; best = Number(n); }
    return best;
}
// names and positions learned from a plain coat text (before 14.12.)
let tidiedCount = 0;
function dropName(k, t) {
    const nm = nameMap(), loci = realMap();
    let hit = false;
    for (const n of Object.keys(nm[k] || {})) {
        if (textOf(nm[k][n]) != t) continue;
        delete nm[k][n];
        if (loci[k]) loci[k] = loci[k].filter(x => String(x) != String(n));
        tidiedCount++;
        hit = true;
    }
    if (!hit) return;
    if (nm[k] && !Object.keys(nm[k]).length) delete nm[k];
    if (loci[k] && !loci[k].length) delete loci[k];
    try {
        window.localStorage.setItem(NAME_KEY, JSON.stringify(nm));
        window.localStorage.setItem(REAL_KEY, JSON.stringify(loci));
    }
    catch (e) { /* memory only */ }
}
let tidied = false;
function tidyLearned() {
    if (tidied) return;
    tidied = true;
    const all = textMap();
    for (const k of Object.keys(all)) for (const t of Object.keys(all[k])) if (textVerdict(k, t) === false) dropName(k, t);
}
// the colour variant the game shows for a row, '' for plain colours (a text
// the read genes showed to be plain coat). Unknown texts count as shown, as
// before. Rows outside the market / storage (park) as they come.
export function visibleMorph(l) {
    const vis = morphName(l);
    if (!vis || !(l.source == 'market' || l.source == 'storage')) return vis;
    const k = morphKey(l);
    if (k) return k.switchNo ? vis : '';
    return textVerdict(spKey(l.species), textOf(vis)) === false ? '' : vis;
}
// 14.12. (user report: one inventory per language?): the game's morph field is a
// language-free key before BreedLab translates it, e.g.
// "[Wolf_Grey_Variation_ColourMorph1_Value333]": ColourMorphK is switch K+1
// (checked against the inventory: boar and red deer ColourMorph2 = 3,
// warthog and beaver ColourMorph0 = 1); "_Variation_Male_" / "_Female_" are
// the coats of the sexes (nyala, parakeet, sable antelope): plain coat.
// { switchNo: n } or { switchNo: 0 } (plain coat), null when no such key
export function morphKey(l) {
    const raw = String((l && l.morph) || '').replace(/^colour morph\s*/, '');
    const m = raw.match(/_Variation_ColourMorph(\d+)(?:_|\]|$)/i);
    if (m) return { switchNo: plainSwitch(l.species, Number(m[1]) + 1) ? 0 : Number(m[1]) + 1 };
    if (/_Variation_(Male|Female)(?:_|\]|$)/i.test(raw)) return { switchNo: 0 };
    return null;
}
function learnLoci(l, c) {
    tidyLearned();
    if (c) noteText(l, c, geneKeyOf(l));
    if (!c || !c.shows.length || !visibleMorph(l) || !(l.source == 'market' || l.source == 'storage')) return;
    const key = morphKey(l);
    const n = key && key.switchNo ? key.switchNo : Math.min(...c.shows), m = realMap(), k = spKey(l.species);
    const nm = nameMap(), vis = visibleMorph(l);
    if (!nm[k]) nm[k] = {};
    if (nm[k][n] != vis) {
        nm[k][n] = vis;
        try { window.localStorage.setItem(NAME_KEY, JSON.stringify(nm)); } catch (e) { /* memory only */ }
    }
    const arr = m[k] || [];
    if (arr.includes(n)) return;
    m[k] = arr.concat(n).sort();
    try { window.localStorage.setItem(REAL_KEY, JSON.stringify(m)); } catch (e) { /* memory only */ }
}
// 06.12. (MrPantone, diagnosis confirmed 5 of 5 learned colours): the game's
// own Zoopedia lists every species' colour variants, loaded on every page
// (Zoopedia > Animals > Animal_<species> > Colourmorphs > Colourmorph<K>:
// label). Colourmorph K is our colour K+1. Species listed with no variants
// have none. Read once (again after 30 s while empty), kept in localStorage
// for a quick start.
const ZOO_KEY = 'BreedLab.zooColours';
let zoo = null, zooAt = 0, zooBusy = false;
function zooMap() {
    if (!zoo) {
        try { zoo = JSON.parse(window.localStorage.getItem(ZOO_KEY) || 'null'); } catch (e) { zoo = null; }
    }
    if (!zooBusy && Date.now() - zooAt > (zoo && Object.keys(zoo).length ? 3600000 : 30000)) {
        zooBusy = true;
        zooAt = Date.now();
        readZoopediaColours().then(m => {
            if (m && Object.keys(m).length) {
                zoo = m;
                try { window.localStorage.setItem(ZOO_KEY, JSON.stringify(m)); } catch (e) { /* memory only */ }
            }
        }).catch(() => {}).then(() => { zooBusy = false; });
    }
    return zoo || {};
}
const zooKey = id => String(id || '').replace(/^\[?animal_/i, '').replace(/\]$/, '').toLowerCase();
async function readZoopediaColours() {
    const out = {};
    for (const ctx of await childrenOf(['Zoopedia', 'Animals'], 2000)) {
        const k = zooKey(ctx[ctx.length - 1]);
        const names = {};
        for (const m of await childrenOf(ctx.concat('Colourmorphs'), 500)) {
            const d = String(m[m.length - 1]).match(/(\d+)$/);
            if (!d) continue;
            names[Number(d[1]) + 1] = plain(translateText(String(val(m, 'label') || ''))) || `Farbe ${Number(d[1]) + 1}`;
            // the market's morph field may carry the description instead
            // ("Blasses, sandfarbenes Fell und rote Mähne" for a lion)
            names['d' + (Number(d[1]) + 1)] = plain(translateText(String(val(m, 'description') || '')));
        }
        out[k] = names;
    }
    return out;
}
const short = t => String(t || '').split(':')[0].trim();
// 06.12. (MrPantone: badge language English, but "4 = Melanistisch"): variant
// names come from the game in the game's language; with English badges on a
// German game the usual words are put into English (unknown words stay)
const MORPH_EN = [
    [/hypomelanisti?sch/gi, 'Hypomelanistic'], [/amelanisti?sch/gi, 'Amelanistic'], [/melanisti?sch/gi, 'Melanistic'],
    [/leuzisti?sch|leucisti?sch/gi, 'Leucistic'], [/erythristi?sch/gi, 'Erythristic'], [/xanthisti?sch|xanthisch/gi, 'Xanthic'],
    [/isabellfarben|isabellinisch/gi, 'Isabelline'], [/gescheckt|geschecktes?/gi, 'Piebald'], [/gestreift/gi, 'Striped'],
    [/gefleckt/gi, 'Spotted'], [/wei(ß|ss)e?s?/gi, 'White'], [/schwarze?s?/gi, 'Black'], [/goldene?s?/gi, 'Golden'],
    [/gelbe?s?/gi, 'Yellow'], [/Farbvariante/g, 'colour variant'], [/Farbe\b/g, 'colour'], [/rote?s?\b/gi, 'Red'], [/blaue?s?/gi, 'Blue'], [/graue?s?/gi, 'Grey'], [/braune?s?/gi, 'Brown'],
    [/blasse?s?/gi, 'Pale'], [/dunkle?s?/gi, 'Dark'], [/helle?s?\b/gi, 'Light'], [/k(ö|oe)nigs/gi, 'King '],
    [/\bFell\b/g, 'coat'], [/M(ä|ae)hne/g, 'mane'], [/Gefieder/g, 'plumage'], [/Schuppen/g, 'scales'], [/\bund\b/g, 'and'], [/\bmit\b/g, 'with'],
];
export function morphLabel(name) {
    let t = String(name || '');
    if (!t || !isEnglish()) return t;
    for (const [re, en] of MORPH_EN) t = t.replace(re, en);
    return t;
}
// 16.12. 12:25 (MrPantone's wolf card: 'carries Red-brown fur coat with black
// mottling'): a name learned off the game's coat text only where the
// Zoopedia has none; its variant name ('Darker Variation') first
export const colourName = (sp, n) => ((zooMap()[zooKey(sp)] || {})[n] || (nameMap()[spKey(sp)] || {})[n] || '');
// the colour positions that are real variants for a species, or null (unknown)
// 14.12.: the Zoopedia's variant positions of a species, null when it does
// not list the species (yet). Where it lists one, only its positions count
// (wolf Fabio showed "2" from a position learned off a plain coat text).
function zooPositions(sp) {
    // the Zoopedia as read in this game, else the fixed list (colourlist.js)
    const z = zooMap()[zooKey(sp)] || COLOUR_SWITCHES[zooKey(sp)];
    return z ? Object.keys(z).filter(i => /^\d+$/.test(i) && !PLAIN_COAT.test(short(z[i]))).map(Number) : null;
}
function realPositions(sp) {
    const zp = zooPositions(sp);
    const learned = realMap()[spKey(sp)] || [];
    if (zp) {
        // learned from a morph-word name: kept even outside the Zoopedia's list
        const nm = nameMap()[spKey(sp)] || {};
        return [...new Set(zp.concat(learned.filter(n => MORPH_WORD.test(short(nm[n] || '')))))];
    }
    return learned.length ? learned : null;
}
// the position of a variant the game shows by name ("Leuzistisch: ...")
function positionOfName(sp, vis) {
    const v = short(vis);
    if (!v) return 0;
    // 14.12.: what the read genes of offers with this text showed
    const tp = textPosition(spKey(sp), textOf(vis));
    if (tp) return tp;
    const zp = zooPositions(sp);
    const ok = n => n && (!zp || zp.includes(n) || MORPH_WORD.test(v));
    const low = t => String(t || '').trim().toLowerCase();
    for (const src of [nameMap()[spKey(sp)] || {}, zooMap()[zooKey(sp)] || {}]) {
        const n = Object.keys(src).find(i => src[i] && (short(src[i]) == v || low(src[i]) == low(vis) || low(src[i]) == low(v)));
        if (n && ok(Number(String(n).replace(/^d/, '')))) return Number(String(n).replace(/^d/, ''));
    }
    return 0;
}
export const realOnly = (c, sp) => onlyReal(c, sp);
function onlyReal(c, sp) {
    const arr = c && realPositions(sp);
    if (!arr) return c;
    return { shows: c.shows.filter(n => arr.includes(n)), carries: c.carries.filter(n => arr.includes(n)) };
}

export function colourTag(l) {
    const c0 = colourOfListing(l);
    learnLoci(l, c0);
    const c = onlyReal(c0, l.species);
    const vis = visibleMorph(l);
    // 06.12. (MrPantone's cheetahs): AA at a position the species has no colour
    // variant for shows nothing; the game's own morph field (market and
    // storage rows have it, '' when plain) is the proof of a visible colour
    // (MrPantone: only real colour variants, so nothing is said about it)
    // 15.12. 18:31 (MrPantone's warthog Jahi: AA at 1, plain row text, the
    // game's info panel says Leucistic): the genes decide "shows"; a plain
    // row text never takes it away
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

// 06.12. (MrPantone, badge variant 6): colour badge data for a row: what the
// animal shows / carries, what its partner shows / carries, the best colour
// chance of the young. null when there is nothing to show.
// { me: {shows, carries, unknown, vis}, partner: {...}|null, young: [{col, pct}]|null, species }
// young: null = not known (a side unknown), [] = no colour
const checks = [];
const labelSeen = new Set();
export const takeColourChecks = () => checks.splice(0);
function sideOf(x) {
    if (!x || !x.genes) return null;
    const c0 = colourOfListing(x);
    learnLoci(x, c0);
    let c = onlyReal(c0, x.species);
    const vis = visibleMorph(x);
    // 15.12. 18:31 (MrPantone's warthog Jahi: AA at 1, plain row text, the
    // game's info panel says Leucistic): the genes decide "shows"; a plain
    // row text never takes it away
    // 14.12.: the game's key names the switch: shown at once, genes or not
    const key = vis ? morphKey(x) : null;
    // 16.12. 00:59 (MrPantone's warthogs Alake and Juma: genes AA at 1, the
    // info panel 'Dark-brown coarse hairs'): when the game says plainly that
    // the coat is the normal one (Default key, or a sex coat), an AA does not
    // show: it is drawn as carried, and logged for the rule check
    const plainKey = x.morphDefault || (!vis && morphKey(x) && !morphKey(x).switchNo);
    if (c && c.shows.length && (x.source == 'market' || x.source == 'storage') && !labelSeen.has(x.key) && labelSeen.size < 60) {
        labelSeen.add(x.key);
        if (checks.length < 100) checks.push(`Colour label: ${x.source} ${x.species} ${x.name} - genes AA at ${c.shows.join(',')}, game label '${x.morphLabel ?? ''}' -> ${plainKey ? 'normal coat, drawn as carried' : 'shown'}`);
    }
    if (c && c.shows.length && plainKey && (x.source == 'market' || x.source == 'storage')) {
        if (checks.length < 100) checks.push(`Colour check: ${x.species} ${x.name} - genes AA at ${c.shows.join(',')}, game says ${x.morphDefault ? 'Default' : String(x.morph || '').replace(/^colour morph\s*/, '')}`);
        return { shows: [], carries: c.shows.concat(c.carries).sort((p, q) => p - q), unknown: false, vis: '' };
    }
    if (key && key.switchNo) {
        const n = key.switchNo;
        if (!c) return { shows: [n], carries: [], unknown: false, vis };
        return { shows: c.shows.includes(n) ? c.shows : [n].concat(c.shows), carries: c.carries.filter(x2 => x2 != n), unknown: false, vis };
    }
    if (!c) {
        // helper has not found it yet: the game's shown variant only
        if (!vis) return { shows: [], carries: [], unknown: true, vis: '' };
        const n = positionOfName(x.species, vis);
        return { shows: n ? [n] : [], carries: [], unknown: !n, vis };
    }
    return { shows: c.shows, carries: c.carries, unknown: false, vis };
}
// 16.12. 01:24 (MrPantone's Iyapo AA x Olaniyi Aa: half the young carry 1,
// they were shown as 'no colour'): the young that show nothing but carry a
// switch, by their lowest carried switch, with their share
export function youngCarries(me, pa) {
    const pass = (c, n) => (c.shows.includes(n) ? 1 : (c.carries.includes(n) ? 0.5 : 0));
    const AA = [], Aa = [], aa = [];
    for (let n = 1; n <= 6; n++) {
        const a = pass(me, n), b = pass(pa, n);
        AA[n] = a * b; Aa[n] = a * (1 - b) + (1 - a) * b; aa[n] = (1 - a) * (1 - b);
    }
    const out = [];
    let q = 1;
    for (let n = 1; n <= 6; n++) {
        let rest = 1;
        for (let m = n + 1; m <= 6; m++) rest *= 1 - AA[m];
        const p = q * Aa[n] * rest;
        if (p > 0.004) out.push({ col: n, pct: Math.max(1, Math.round(p * 100)), carry: true });
        q *= aa[n];
    }
    return out;
}
// 14.12. (MrPantone, colour display variant B): every colour the young can
// show, with its share. Per switch a parent passes A with 1 (shows), 1/2
// (carries) or 0; the young shows the lowest switch where it got AA, so a
// switch counts only where no lower one is AA. Sorted by share, largest first.
export function youngShares(me, pa) {
    const pass = (c, n) => (c.shows.includes(n) ? 1 : (c.carries.includes(n) ? 0.5 : 0));
    const out = [];
    let none = 1;
    for (let n = 1; n <= 6; n++) {
        const p = pass(me, n) * pass(pa, n);
        // 14.12.: a lower switch that is AA for sure leaves nothing (was "1 %")
        if (p && none > 0) out.push({ col: n, pct: Math.max(1, Math.round(p * none * 100)) });
        none *= 1 - p;
    }
    return out.sort((a, b) => b.pct - a.pct || a.col - b.col);
}
export function colourBadgeData(l, m) {
    const me = sideOf(l), pa = m ? sideOf(m) : null;
    if (!me) return null;
    const young = pa && !me.unknown && !pa.unknown ? youngShares(me, pa) : null;
    const youngCarry = young ? youngCarries(me, pa) : null;
    const has = x => x && (x.shows.length || x.carries.length || x.vis);
    const some = young && young.length;
    if (!has(me) && !has(pa) && !some) return null;
    // 06.12. (MrPantone): this animal has no colour and the young get none:
    // no colour badge at all (the partner's colours alone say nothing here)
    if (!me.unknown && !has(me) && !some) return null;
    return { me, partner: pa, young, youngCarry, species: l.species };
}

// 14.12. (MrPantone, colour display variant B): a short colour word for the
// hover text, from the variant's name (Zoopedia, else the fixed list):
// "Blue Morph" -> "Blau" on a German UI, "Blue" on an English one. 14.12.:
// only a name made of these words alone is put into German; a proper variant
// name (cichlid "Nkonde 'Yellow Rainbow'") stays as the game names it
const WORD_DE = [
    [/\bPart-/g, 'Teil-'], [/Pseudomelanistic/g, 'Pseudomelanistisch'], [/Hypomelanistic/g, 'Hypomelanistisch'], [/Amelanistic/g, 'Amelanistisch'],
    [/Melanistic/g, 'Melanistisch'], [/Leucistic/g, 'Leuzistisch'], [/Erythristic/g, 'Erythristisch'], [/Xanthic/g, 'Xanthisch'],
    [/Spotless/g, 'Ungefleckt'], [/Yellow/g, 'Gelb'], [/Blue/g, 'Blau'], [/White/g, 'Weiß'], [/Black/g, 'Schwarz'], [/Brown/g, 'Braun'],
    [/Red/g, 'Rot'], [/Golden/g, 'Golden'], [/Copper/g, 'Kupfer'], [/Coffee/g, 'Kaffee'], [/Ivory/g, 'Elfenbein'], [/Olive/g, 'Oliv'],
    [/King/g, 'König'], [/Darker/g, 'Dunkler'], [/Lighter/g, 'Heller'],
];
const PLAIN_WORDS = /^(Part|Pseudomelanistic|Hypomelanistic|Amelanistic|Melanistic|Leucistic|Erythristic|Xanthic|Albino|Spotless|Yellow|Blue|White|Black|Brown|Red|Golden|Copper|Coffee|Ivory|Olive|King|Darker|Lighter)$/;
export function colourWord(sp, n, vis = '') {
    const name = short((n && (colourName(sp, n) || (COLOUR_SWITCHES[zooKey(sp)] || {})[n])) || vis);
    let t = name.replace(/[\s-]*(Morph|Morphe|Variation|Variante|Farbvariante)$/i, '').trim() || name;
    if (isEnglish()) return morphLabel(t);
    if (!t.split(/[\s-]+/).every(w => PLAIN_WORDS.test(w))) return t;
    for (const [re, de] of WORD_DE) t = t.replace(re, de);
    return t;
}

// chip colour from the variant's name (game text, German or English), else
// one colour per position. [background, text]
const NAMED = [
    // 14.12. (the zebras seen in game: "Amelanistic" came out black): lack of
    // melanin is light, so a-/hypo-melanistic before melanistic
    // 14.12. (MrPantone: springbok White and Ivory looked alike): ivory is cream
    [/ivory|elfenbein/i, '#EADBB0', '#3B3226'],
    [/albin|leuz|leuc|amelan|hypomelan|wei(ß|ss)|white|pale|blass|hell|light/i, '#F4F1EA', '#3B3226'],
    // 14.12.: "Darker Variation" is a darker coat, not a black one
    [/darker|dunkler/i, '#5A3A22', '#FFFFFF'],
    [/melan|schwarz|black|dunkel|dark/i, '#2B2B2B', '#FFFFFF'],
    // 14.12. (user report: cheetah King = darker, black spots): patterns get the
    // colour they look like, too
    [/piebald|gescheckt|scheck/i, '#F4F1EA', '#3B3226'],
    [/king/i, '#2B2B2B', '#FFFFFF'],
    [/spotless|ungefleckt|fleckenlos/i, '#D9B26F', '#3B2C00'],
    [/kupfer|copper/i, '#B8652F', '#FFFFFF'],
    [/coffee|kaffee/i, '#6F4A2F', '#FFFFFF'],
    [/oliv/i, '#7C7F3A', '#FFFFFF'],
    [/gold|gelb|yellow|xanth|blond|cream|creme/i, '#F2C230', '#3B2C00'],
    [/rot|red|eryth|rost|rust|orange|zimt|cinnamon/i, '#D2552E', '#FFFFFF'],
    [/blau|blue/i, '#3E95D6', '#FFFFFF'],
    [/grau|grey|gray|silber|silver/i, '#9AA3A8', '#1E2428'],
    [/braun|brown|schoko|choc/i, '#7A4E2D', '#FFFFFF'],
    [/gr(ü|ue)n|green/i, '#4E9A4E', '#FFFFFF'],
];
// 14.12. (user report: the wolves' red variant): where the game's coat differs from
// the Zoopedia name, the colour the animal really has, species -> switch -> colour
const COAT = {
    wolf_grey: { 3: ['#D2552E', '#FFFFFF'] },   // "Darker Variation" is the red wolf
    // 15.12. 18:32 (MrPantone: leucistic warthogs are grey, "White-grey coarse hairs")
    warthog_common: { 1: ['#B9B5AE', '#2B2B2B'] },
    // koi varieties by their look: Karasu black, Tancho white (red cap),
    // Orenji Ogon orange, Asagi blue-grey, Aka Matsuba red, Bekko white
    carp_koi: { 1: ['#2B2B2B', '#FFFFFF'], 2: ['#F4F1EA', '#3B3226'], 3: ['#E8892B', '#FFFFFF'],
                4: ['#6F8FA8', '#FFFFFF'], 5: ['#D2552E', '#FFFFFF'], 6: ['#F4F1EA', '#3B3226'] },
};
const BY_POS = ['#B07CC6', '#E58FB0', '#6FB3A8', '#C9A06B', '#8C9BD9', '#D98C5F'];
// 14.12. (MrPantone: springbok Black and King looked alike): two variants of
// one species never share a chip colour; the later switch gets its own shade
// (black -> dark chocolate, else noticeably lighter or darker)
const hexRgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
const rgbHex = c => '#' + c.map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('').toUpperCase();
const lum = h => { const [r, g, b] = hexRgb(h); return (0.299 * r + 0.587 * g + 0.114 * b) / 255; };
function shade(bg, k) {
    if (bg.toUpperCase() == '#2B2B2B' && k == 1) return '#3A2A1E';
    const c = hexRgb(bg), up = lum(bg) < 0.5;
    return rgbHex(c.map(v => (up ? v + (255 - v) * 0.3 * k : v * (1 - 0.25 * k))));
}
export function chipColour(sp, n, vis = '') {
    const base = baseChipColour(sp, n, vis);
    const zp = n ? zooPositions(sp) : null;
    if (!zp || !zp.includes(n)) return base;
    const used = [];
    let out = base;
    for (const m of zp.slice().sort((a, b) => a - b)) {
        if (m > n) break;
        let [bg, fg] = baseChipColour(sp, m, '');
        for (let k = 1; used.includes(bg.toUpperCase()) && k < 4; k++) {
            bg = shade(baseChipColour(sp, m, '')[0], k);
            fg = lum(bg) < 0.55 ? '#FFFFFF' : '#3B3226';
        }
        used.push(bg.toUpperCase());
        if (m == n) out = [bg, fg];
    }
    return out;
}
function baseChipColour(sp, n, vis = '') {
    // 14.12. (user report: the colours came later than the genes): until this
    // game's Zoopedia is read (~40 s), the fixed list's names give the colour
    const coat = n && (COAT[zooKey(sp)] || {})[n];
    if (coat) return coat;
    const name = (n ? colourName(sp, n) || (COLOUR_SWITCHES[zooKey(sp)] || {})[n] : '') || vis;
    // 06.12. (MrPantone: pufferfish chips black, "Gelbe Farbvariante: ... schwarze
    // Flecken"): the variant's name before ':' first, the explanation after it
    // only when the name says nothing
    for (const t of [short(name), name]) for (const [re, bg, fg] of NAMED) if (t && re.test(t)) return [bg, fg];
    // the label says nothing about the colour: try the Zoopedia's description
    const desc = n ? (zooMap()[zooKey(sp)] || {})['d' + n] || '' : '';
    for (const [re, bg, fg] of NAMED) if (desc && re.test(desc)) return [bg, fg];
    return [BY_POS[((n || 1) - 1) % 6], '#FFFFFF'];
}

// 06.12. (MrPantone: do we know every colour variant?): the game's own Zoopedia
// lists each species' colour variants (Zoopedia > Animals > <species> >
// Colourmorphs > Variation_N: label, description, sortField, isLocked).
// Diagnosis first: is it loaded outside the Zoopedia, and does Variation_N
// match our colour N (compared with the names learned from visible animals)?
// Returns one log line (German, the log is German).
export async function zoopediaColourDiagnosis() {
    const species = await childrenOf(['Zoopedia', 'Animals'], 2000);
    if (!species.length) return 'Zoopedia (Diagnose): keine Daten (Zoopedia > Animals leer).';
    let withMorphs = 0;
    const samples = [], checks = [];
    const learned = nameMap();
    for (const ctx of species) {
        const id = String(ctx[ctx.length - 1]);
        const morphs = await childrenOf(ctx.concat('Colourmorphs'), 500);
        if (!morphs.length) continue;
        withMorphs++;
        const list = morphs.map(m => ({
            key: String(m[m.length - 1]),
            label: plain(translateText(String(val(m, 'label') || ''))),
            sort: val(m, 'sortField'),
            locked: val(m, 'isLocked'),
        }));
        if (samples.length < 6) samples.push(`${id}: ` + list.map(x => `${x.key}(${x.sort})=${x.label}${x.locked ? ' [gesperrt]' : ''}`).join(', '));
        // compare with what was learned for this species (keys: lower-case species text)
        for (const [sp, names] of Object.entries(learned)) {
            if (!sp.includes(id.toLowerCase().replace(/^animal_/, '')) && !id.toLowerCase().includes(sp)) continue;
            for (const [n, nm] of Object.entries(names)) {
                const hit = list.find(x => x.label && String(nm).split(':')[0].trim() == x.label.split(':')[0].trim());
                checks.push(`${id} Farbe ${n} "${String(nm).split(':')[0]}" = ${hit ? hit.key + ' (sort ' + hit.sort + ')' : 'nicht gefunden'}`);
            }
        }
    }
    const known = Object.keys(learned).join(',') || '-';
    return `Zoopedia (Diagnose): ${species.length} Arten, ${withMorphs} mit Farbvarianten | Beispiele: ${samples.join(' ; ') || '-'} | Abgleich mit gelernten Farben: ${checks.slice(0, 12).join(' ; ') || '-'} | gelernt fuer: ${known}`;
}
