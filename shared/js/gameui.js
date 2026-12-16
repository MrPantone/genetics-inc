// Shared helpers for the game's UI data (BreedLab and Genetics Inc.): DataStore
// reads, loc strings, species names, prices. Moved out of market.js 06.12.
import * as DS from '/js/common/core/DataStore.js';
import { DataStoreCollection } from '/js/common/data/DataStoreCollection.js';
import { translate } from '/js/common/core/Localisation.js';

// children of a DataStore context (async in release builds, see main.js)
export function childrenOf(context, timeoutMs = 700) {
    try {
        const list = DS.__getChildrenOfContext(context);
        if (Array.isArray(list) && list.length) return Promise.resolve(list);
    }
    catch (e) {
        // not available
    }
    return new Promise(resolve => {
        let col = null;
        let done = false;
        const finish = () => {
            if (done) return;
            done = true;
            const list = col ? col._source.slice() : [];
            try { if (col) col.dispose(); } catch (e) { /* gone */ }
            resolve(list);
        };
        try {
            col = new DataStoreCollection(context);
        }
        catch (e) {
            resolve([]);
            return;
        }
        if (col._source.length) { finish(); return; }
        const signal = col.onChange || col._onChange;
        if (signal && signal.add) signal.add(() => { if (col._source.length) setTimeout(finish, 50); });
        setTimeout(finish, timeoutMs);
    });
}

// 16.12. (colour sort): a value of the game's data store, e.g. a list
// item's 'sortField'
export function setVal(ctx, key, v) {
    DS.setValue(ctx, key, v);
}

export function val(ctx, key) {
    try {
        return DS.getValue(ctx, key);
    }
    catch (e) {
        return undefined;
    }
}

export function plain(s) {
    return String(s == undefined ? '' : s).replace(/\[STRING_LITERAL:Value=\|(.*?)\|\]/g, '$1');
}

export function norm(s) {
    return plain(s).toLowerCase().replace(/[^a-z]/g, '');
}

// a loc string like "[AnimalExchange_...]" in the player's language
export function translateText(s) {
    s = String(s);
    if (!/^\[.*\]$/.test(s)) return s;
    let t = s;
    try {
        t = translate(s) || s;
    }
    catch (e) {
        t = s;
    }
    // composed texts ("[AnimalExchange_Conditions_Concatenate:first=[...]|second=[...]]")
    // the game could not resolve as a whole: translate each inner key on its own
    if (t == s || /\[[A-Za-z0-9_]+[\]:]/.test(t)) {
        const keys = [...s.matchAll(/\[([A-Za-z0-9_]+)(?=[\]:|])/g)].map(m => m[1])
            .filter(k => !/Concatenate$/.test(k));
        const parts = keys.map(k => {
            try {
                const r = translate(`[${k}]`);
                return r && r != `[${k}]` && r != k ? r : k;
            }
            catch (e) {
                return k;
            }
        });
        if (parts.length) t = parts.join('; ');
    }
    return t;
}

// "Warthog_Common" / "[Animal_Warthog_Common]" -> the game's own name
// ("Warzenschwein"); falls back to "Warthog Common"
export function speciesLabel(s) {
    const id = String(s || '').replace(/^\[?Animal_/, '').replace(/\]$/, '');
    if (!id) return 'all species';
    try {
        const t = translate(`[Animal_${id}]`);
        if (t && !/^\[/.test(t) && t != `Animal_${id}`) return t;
    }
    catch (e) {
        // no localisation here
    }
    return id.replace(/_/g, ' ');
}

// same species? park id "Warthog_Common" vs. the listing's species text
export function sameSpecies(park, listing) {
    const a = norm(park), b = norm(listing);
    return !!a && !!b && (a == b || a.includes(b) || b.includes(a));
}

// the game's genetics rating (GameTypes.GeneticsRank): none / bronze / silver / gold -> 0..3
export const RANKS = ['none', 'bronze', 'silver', 'gold'];
export function rankOf(v) {
    const t = String(plain(v)).toLowerCase();
    return RANKS.find(r => r != 'none' && t.includes(r)) || 'none';
}

// "$1.808,43" / "$216,00" (cash, with cents) or "200" (conservation credits)
export function priceNumber(v) {
    let t = String(plain(v)).replace(/[^0-9.,]/g, '');
    const dec = t.match(/[.,](\d{1,2})$/);
    if (dec) t = t.slice(0, -dec[0].length).replace(/[.,]/g, '') + '.' + dec[1];
    else t = t.replace(/[.,]/g, '');
    const n = parseFloat(t);
    return isFinite(n) && n > 0 ? n : null;
}

// cash offers show a currency sign, credit offers only a number
export const isCash = l => (l.credits === true ? false : (l.credits === false ? true : /[$€£]/.test(String(plain(l.price == undefined ? '' : l.price)))));

export function screenShown(cls) {
    const r = document.querySelector('.' + cls);
    return !!r && !r.classList.contains('hidden');
}
export const onMarketScreen = () => screenShown('AnimalMarketMarket_root');
export const onStorageScreen = () => screenShown('AnimalMarketStorage_root');
