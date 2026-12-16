// Shared reader for the trade screen's animal lists (BreedLab and Genetics Inc.):
// market offers and Animal Storage have the same row data
// (hubAnimalsData > animalMarketData|animalStorageData > list > n >
// geneticIdentities > size|longevity|fertility|immunity > genes > gene0..5).
// Moved out of market.js 06.12.
import { GENES } from './genetics.js';
import { childrenOf, val, plain, translateText, rankOf, priceNumber } from './gameui.js';

export const MARKET_LIST = ['hubAnimalsData', 'animalMarketData', 'list'];
export const STORAGE_LIST = ['hubAnimalsData', 'animalStorageData', 'list'];
export const MARKET_DATA = ['hubAnimalsData', 'animalMarketData'];
export const STORAGE_DATA = ['hubAnimalsData', 'animalStorageData'];
export const GENDER = { 0: 'male', 1: 'female', 2: 'unisex' };
// an offer / storage animal by its content (row IDs are reused page after page)
export const listingKey = l => [l.name, l.species, l.gender, l.age, l.morph, String(l.price == undefined ? '' : l.price)].join('|');

let rawSample = '';     // first raw gene value seen, shown for troubleshooting
export const rawGeneSample = () => rawSample;

// name of the player who sells an offer, '' for the Frontier zoo / unknown
export function sellerOf(ctx) {
    // 16.11. (MrPantone: Monti showed "SneakyMillie" while the game says
    // Frontier-Zoo): list rows are reused slots and an offer of the Frontier
    // zoo can still carry the player link of the row's last offer. The
    // offer's own source wins, as in the game's info panel.
    const src = String(val(ctx, 'auctionSource') || val(ctx, 'source') || '');
    if (/frontier/i.test(src) || /frontier/i.test(String(translateText(src) || ''))) return '';
    const pc = val(ctx, 'auctionSourcePlayerContext');
    if (!Array.isArray(pc) || !pc.length) return '';
    return plain(val(pc, 'name') || val(pc, 'nameAlt') || '');
}

// every row of a list as a plain object; sSource: 'market' or 'storage'.
// Rows without name and genes are left out.
export async function readRows(path = MARKET_LIST, sSource = 'market') {
    const out = [];
    for (const ctx of await childrenOf(path, 1500)) {
        const genes = {};
        for (const g of GENES) {
            const gctx = ctx.concat('geneticIdentities', g, 'genes');
            const pairs = [];
            for (let i = 0; i < 6; i++) {
                // the value is a loc string like "[STRING_LITERAL:Value=|DC|]": take the two letters
                const raw = val(gctx, 'gene' + i);
                if (raw != undefined && !rawSample) rawSample = String(raw);
                const m = plain(raw).match(/(?:^|[^A-Za-z])([A-F]{2})(?:[^A-Za-z]|$)/);
                if (m) pairs.push(m[1]);
            }
            if (pairs.length) genes[g] = pairs;
        }
        const morphRaw = plain(val(ctx, 'colormorphLabel'));
        const ageM = plain(val(ctx, 'age')).match(/([0-9]+(\.[0-9]+)?)/);
        out.push({
            id: String(val(ctx, 'id') ?? ''),
            key: String(ctx[ctx.length - 1]),   // list key = the ID the game's storage calls take
            ageYears: ageM ? Number(ageM[1]) : 0,
            name: plain(val(ctx, 'name')),
            species: plain(val(ctx, 'species')).replace(/^\[Animal_|\]$/g, ''),
            gender: GENDER[val(ctx, 'gender')] || String(val(ctx, 'gender')),
            age: ageM ? `${Number(ageM[1]).toFixed(1)} y` : plain(val(ctx, 'age')),
            // "[Warthog_Common_Variation_Default_Value333]" = normal colouring
            morph: /Default/i.test(morphRaw) ? '' : 'colour morph ' + morphRaw,
            // 16.12. (MrPantone's warthogs Alake, Juma: genes AA at 1, the game says
            // the normal coat): the game's explicit 'normal' is kept
            // 16.12. 01:48 (Alake showed filled again): any 'Default' label counts,
            // as for 'morph' above; the raw label goes along for the log
            morphDefault: /Default/i.test(morphRaw),
            morphLabel: morphRaw,
            price: sSource == 'market' ? val(ctx, 'auctionPrice') : undefined,
            priceNum: sSource == 'market' ? priceNumber(val(ctx, 'auctionPrice')) : null,
            // seller zoo and currency of an offer (the game's list item fields)
            // the selling player (the info panel's "Herkunft"): auctionSourcePlayerContext
            // points to hubAnimalsData > marketListPlayers > n with its name. Offers
            // without a player (cash offers of the Frontier zoo) are never related.
            seller: sSource == 'market' ? sellerOf(ctx) : '',
            credits: sSource == 'market' ? val(ctx, 'auctionIsConservationCredits') : undefined,
            page: sSource == 'market' ? (Number(val(MARKET_DATA, 'pageIndex')) || 0) : null,
            // 16.11.: when the offer was last read from a loaded page; the
            // helper finds an offer's colour gene only while its page is in
            // the game's memory, so it searches right after this
            seenAt: Date.now(),
            rank: rankOf(val(ctx, 'ratings')),
            // the player's label in storage (GameTypes EAnimalStorageTag:
            // 0 none, 1 Sell, 2 Release, 3 Move, 4 Keep)
            storageTag: sSource == 'storage' ? (Number(val(ctx, 'storageTag')) || 0) : undefined,
            // age group of the row (the game: child / young adult / adult ...)
            maturity: String(val(ctx, 'maturity') ?? ''),
            // where the animal came from: a loc key the row translates (e.g. "Frontier-Zoo")
            // (10.11.: own field; "source" below is market / storage and
            // overwrote it, so bought animals were never recognised)
            origin: String(val(ctx, 'source') || ''),
            listed: sSource == 'storage' ? Number(val(ctx, 'auctionTimerSeconds')) > 0 : false,
            source: sSource,
            // 06.12. (MrPantone: shoals showed "Gene avg 0%"): a shoal offer has
            // no single animal's genes; the game's info panel shows its size
            isShoal: [true, 1, 'true'].includes(val(ctx, 'isShoal')),
            shoalSize: Number(val(ctx, 'numberOfIndividuals')) || 0,
            genes,
        });
    }
    return out;
}

// the park animals the mod's Lua sends (one line per animal, TAB separated:
// name, species, sex, stage, genes "size=AB,..;longevity=..", guid,
// parents "a,b", "morph" or "", age in years, habitat name)
export function parseMine(text) {
    const mine = [];
    for (const line of String(text || '').split('\n')) {
        const p = line.split('\t');
        if (p.length < 5) continue;
        const genes = {};
        for (const part of p[4].split(';')) {
            const [k, v] = part.split('=');
            if (k && v) genes[k.toLowerCase()] = v.split(',').filter(Boolean);
        }
        mine.push({ name: plain(p[0]), species: p[1], gender: String(p[2]).toLowerCase(), stage: p[3], genes,
            guid: p[5] || '', parents: (p[6] || '').split(',').filter(Boolean), morph: p[7] == 'morph' ? 'colour morph' : '', ageYears: p[8] ? Number(p[8]) : null,
            habitat: plain(p[9] || '') });
    }
    return mine;
}
