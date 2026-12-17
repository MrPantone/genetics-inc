// Genetics Inc.: badges in the trade hub's market and storage lists.
//
// Each animal in the game's list gets a small badge: its best breeding
// partner among your park and storage animals with the expected genes of
// the young ("Zucht 82% - Rufus, Wolf Nord"), and its colour (the colour it
// shows at once; with the Genetics Inc. helper running also the colours it
// carries). Genetics Inc. only reads: it never buys, sells or moves an animal.
//
// The genetics, list reading, best match, colour and badges are BreedLab's
// own shared modules (shared/js), copied next to this file at build time.
import { GENES } from './genetics.js';
import { onMarketScreen, onStorageScreen } from './gameui.js';
import { MARKET_LIST, STORAGE_LIST, STORAGE_DATA, listingKey, readRows, parseMine } from './listings.js';
import { val } from './gameui.js';
import { setSpeciesFacts, noteListName, requestFamily, takeFamilyData, famOf, partnerPool, partnersFor, noteSellers } from './bestmatch.js';
import { setColourGenes, poolBeaconText } from './colour.js';
import { decorate, rowSignature, BADGE_CLASS, ROW_SELECTOR, isOurNode, setBadgeErrorLog } from './badges.js';

const VERSION = '0.3.0';
// settings menu + English log (06.12.)
import { mountPanel, onSettings, settings, log } from './panel.js';
// 15.12.: the colour column's and sort's notes (once each) into this log
setBadgeErrorLog(t => log(t));
const P = 'GeneticsInc';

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

let mineLogged = -1;
engine.on(P + '_FE_MineData', text => {
    mine = parseMine(text);
    if (mine.length != mineLogged) {
        mineLogged = mine.length;
        log(`Own animals for the best match: ${mine.length} in the park`);
    }
    lastSig = '';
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
    window.GeneticsIncStatus = String(text || '');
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
    // settings: partners from the park, storage or both
    noteSellers(market.filter(l => l.onPage));
    const pool = partnerPool(settings.pool == 'storage' ? [] : mine, settings.pool == 'park' ? [] : storage);
    for (const l of all) l.best = partnersFor(l, pool)[0];
    listings = all;
    decorateNow();
    logPage(onStorageScreen() ? storagePage : market.filter(l => l.onPage), onStorageScreen() ? 'Animal Storage' : 'Market page');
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

// one English log line per new page of the list (not per refresh)
let lastLogged = '';
function logPage(page, what) {
    if (!page.length) return;
    const sig = what + page.map(listingKey).sort().join('|');
    if (sig == lastLogged) return;
    lastLogged = sig;
    const rated = page.filter(l => l.best);
    const top = rated.sort((a, b) => b.best.score - a.best.score)[0];
    log(`${what}: ${page.length} animals, ${rated.length} with a partner in your zoo`
        + (top ? `, best ${Math.round(top.best.avg)}% (max ${Math.round(top.best.max)}%, ${top.name} with ${top.best.m.name})` : ''));
}

function decorateNow() {
    try {
        decorate(listings);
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
    // 06.12. (MrPantone: badges faster after turning a page): 600 -> 150 ms;
    // a scan still running is waited for (the new rows were lost before)
    const fire = async () => {
        if (scanning) { scanTimer = setTimeout(fire, 150); return; }
        scanTimer = null;
        if (!document.querySelector(ROW_SELECTOR)) return;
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
    };
    scanTimer = setTimeout(fire, 150);
}

function watchList() {
    const onChange = () => {
        if (!document.querySelector(ROW_SELECTOR)) return;
        decorateNow();
        scheduleScan();
    };
    if (typeof MutationObserver == 'undefined') {
        setInterval(onChange, 2000);
        return;
    }
    const ours = n => isOurNode(n);
    new MutationObserver(muts => {
        // our own badges never trigger a rescan
        // 16.12. 02:25 (MrPantone: after the colour sort the chips and the card
        // stayed where they were): the game reuses its row elements and only
        // changes their text, so text changes count too, except the offers'
        // clocks ticking
        const tick = m => m.type == 'characterData' && /^\s*[\d:.,]*\s*$/.test(String(m.target.nodeValue || ''));
        if (muts.every(m => tick(m) || ours(m.target) || [...m.addedNodes, ...m.removedNodes].every(ours))) return;
        onChange();
    }).observe(document.body, { childList: true, subtree: true, characterData: true });
}

// BreedLab's page does all this itself: never both
if (!window.BreedLabMarketTest && !window.GeneticsIncLoaded) {
    window.GeneticsIncLoaded = VERSION;
    watchList();
    // the logo button with the settings menu, while the market or storage is up
    mountPanel({ where: 'market', shown: () => {
        const root = document.querySelector('.AnimalMarketModule_root');
        return !!root && root.offsetWidth > 0 && (onMarketScreen() || onStorageScreen());
    } });
    // a changed setting: badges again, partners again (pool choice)
    onSettings(() => {
        lastSig = '';
        decorateNow();
        scheduleScan();
    });
    send(P + '_FE_Mine', 1);
    mineAt = Date.now();
    setInterval(() => {
        const up = onMarketScreen() || onStorageScreen();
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
    // 06.12. (MrPantone): colours found by the helper reach the badges within ~0.5 s
    setInterval(() => {
        if (onMarketScreen() || onStorageScreen()) send(P + '_FE_MailPeek', 1);
    }, 250);    // 06.12. (MrPantone): 500 -> 250 ms
}
