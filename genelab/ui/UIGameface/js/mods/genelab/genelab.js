// Gene Lab: badges in the trade hub's market and storage lists.
//
// Each animal in the game's list gets a small badge: its best breeding
// partner among your park and storage animals with the expected genes of
// the young ("Zucht 82% - Rufus, Wolf Nord"), and its colour (the colour it
// shows at once; with the Gene Lab helper running also the colours it
// carries). Gene Lab only reads: it never buys, sells or moves an animal.
//
// The genetics, list reading, best match, colour and badges are BreedLab's
// own shared modules (shared/js), copied next to this file at build time.
import { GENES } from './genetics.js';
import { onMarketScreen, onStorageScreen } from './gameui.js';
import { MARKET_LIST, STORAGE_LIST, STORAGE_DATA, listingKey, readRows, parseMine } from './listings.js';
import { val } from './gameui.js';
import { setSpeciesFacts, noteListName, requestFamily, takeFamilyData, famOf, partnerPool, partnersFor } from './bestmatch.js';
import { setColourGenes, poolBeaconText } from './colour.js';
import { decorate, rowSignature, BADGE_CLASS, ROW_SELECTOR } from './badges.js';
import { markParkList, PARK_ROW, PARK_MARK } from './parklist.js';

const VERSION = '0.2.0';
const P = 'GeneLab';

function send(name, ...args) {
    try {
        engine.trigger(name, ...args);
    }
    catch (e) {
        // no engine (yet)
    }
}

let mine = [];
let mineAt = 0;
let listings = [];
const marketSeen = new Map();   // offers seen on any page this session (key: content)
const storageSeen = new Map();  // storage animals seen

engine.on(P + '_FE_MineData', text => {
    mine = parseMine(text);
    lastSig = '';
    decorateNow();
});
engine.on(P + '_FE_SpeciesInfo', text => {
    setSpeciesFacts(text);
    lastSig = '';
});
engine.on(P + '_FE_FamilyData', takeFamilyData);
engine.on(P + '_FE_ColourGenes', text => {
    if (setColourGenes(text)) decorateNow();
});
engine.on(P + '_FE_StatusData', text => {
    window.GeneLabStatus = String(text || '');
});

async function readList(path, source) {
    const out = (await readRows(path, source)).filter(x => x.name || GENES.some(g => x.genes[g]));
    for (const x of out) noteListName(source, x.id, x.name);
    return out;
}

// what the page shows now, plus what was seen on other pages (the game
// holds only the page on screen)
function remember(seen, page, keepSeenStamp) {
    for (const x of seen.values()) x.onPage = false;
    for (const l of page) {
        const old = seen.get(listingKey(l));
        // a storage animal's genome is in memory only while the storage
        // screen is up: its "seen" stamp moves only there
        if (keepSeenStamp) l.seenAt = old ? old.seenAt : 0;
        seen.set(listingKey(l), Object.assign(l, { onPage: true }));
    }
    return [...seen.values()];
}

let lastPool = '';
async function scan() {
    const market = remember(marketSeen, await readList(MARKET_LIST, 'market'), false);
    const storagePage = await readList(STORAGE_LIST, 'storage');
    // the storage page shows every animal at once: when it is complete,
    // animals no longer there are forgotten
    const n = Number(val(STORAGE_DATA, 'animalsInStorage'));
    if (onStorageScreen() && isFinite(n) && n > 0 && storagePage.length >= n) {
        const keep = new Set(storagePage.map(listingKey));
        for (const k of [...storageSeen.keys()]) if (!keep.has(k)) storageSeen.delete(k);
    }
    const storage = remember(storageSeen, storagePage, !onStorageScreen());
    const all = market.concat(storage);
    all.forEach(l => { l.where = l.source; });
    await requestFamily(all.map(l => l.id), t => send(P + '_FE_Family', t));
    const pool = partnerPool(mine, storage);
    for (const l of all) l.best = partnersFor(l, pool)[0];
    listings = all;
    decorateNow();
    // the offers for the helper's colour search
    const species = s => String(s || '').replace(/^\[?Animal_/, '').replace(/\]$/, '');
    const entries = all.filter(x => GENES.some(g => x.genes[g])).map(x => {
        const f = famOf(x);
        return { where: x.source, id: x.id, guid: f.guid || '', species: species(x.species), gender: x.gender, ageYears: x.ageYears,
            morph: x.morph, price: x.price, seen: Math.floor((x.seenAt || 0) / 1000) || undefined, genes: x.genes, name: x.name };
    });
    const text = poolBeaconText(entries);
    if (text != lastPool) {
        lastPool = text;
        send(P + '_FE_PoolBeacon', text);
    }
}

function decorateNow() {
    try {
        decorate(listings);
    }
    catch (e) {
        // next refresh
    }
    try {
        markParkList(mine);    // 06.12.: colour marks in the game's park animal list
    }
    catch (e) {
        // next refresh
    }
}

// new rows appear when the list loads, scrolls or is filtered: rescan shortly after
let lastSig = '';
let scanTimer = null, scanning = false;
function scheduleScan() {
    const sig = rowSignature();
    if (sig == lastSig) return;
    lastSig = sig;
    if (scanTimer) return;
    scanTimer = setTimeout(async () => {
        scanTimer = null;
        if (scanning || !document.querySelector(ROW_SELECTOR)) return;
        scanning = true;
        try {
            await scan();
        }
        catch (e) {
            // next change
        }
        finally {
            scanning = false;
        }
    }, 600);
}

function watchList() {
    const onChange = () => {
        if (document.querySelector(PARK_ROW)) decorateNow();
        if (!document.querySelector(ROW_SELECTOR)) return;
        decorateNow();
        scheduleScan();
    };
    if (typeof MutationObserver == 'undefined') {
        setInterval(onChange, 2000);
        return;
    }
    const ours = n => n && n.classList && (n.classList.contains(BADGE_CLASS) || n.classList.contains(PARK_MARK));
    new MutationObserver(muts => {
        // our own badges never trigger a rescan
        if (muts.every(m => ours(m.target) || [...m.addedNodes, ...m.removedNodes].every(ours))) return;
        onChange();
    }).observe(document.body, { childList: true, subtree: true });
}

// BreedLab's page does all this itself: never both
if (!window.BreedLabMarketTest && !window.GeneLabLoaded) {
    window.GeneLabLoaded = VERSION;
    watchList();
    send(P + '_FE_Mine', 1);
    mineAt = Date.now();
    setInterval(() => {
        // 06.12.: the game's park animal list also wants colours (helper 1.7+)
        const up = onMarketScreen() || onStorageScreen() || !!document.querySelector(PARK_ROW);
        if (!up) return;
        // the beat for the helper: beacon rebuilt, mailbox read (Lua)
        send(P + '_FE_BeaconTick', 1);
        // own animals again now and then (new young, moves; at game start the
        // park was not loaded yet)
        if (Date.now() - mineAt > (mine.length ? 60000 : 5000)) {
            mineAt = Date.now();
            send(P + '_FE_Mine', 1);
        }
    }, 5000);
}
