// Shared badges in the game's market / storage list (BreedLab and Gene Lab).
// Each row of the game's list gets a small badge in the game's style:
// "Zucht 82% - Rufus, Wolf Nord | Seller | zeigt Farbe 1" or, without a
// partner, the gene average. Moved out of market.js 06.12.
import { GENES, geneValue } from './genetics.js';
import { speciesLabel, isCash, onMarketScreen, onStorageScreen } from './gameui.js';
import { fertileShare, placeOf } from './bestmatch.js';
import { colourTag, partnerColourTag, youngColourTag } from './colour.js';
import { tx, txl } from './i18n.js';

export const BADGE_CLASS = 'BL_marketBadge';
export const ROW_SELECTOR = '.MarketAnimalListItem_root';

// the badge of a listing with l.best = its best partner (see partnersFor)
export function badgeFor(l) {
    if (l.best) {
        const s = Math.round(l.best.score);
        const tone = s >= 75 ? '#589690' : (s >= 60 ? '#F09000' : '#725B4A');
        const old = fertileShare(l) < 0.25 ? tx(' | alt') : '';
        // 12.11. (MrPantone): the market has no family data, "Verwandtschaft ?" said
        // nothing; the seller zoo shows which offers may be siblings
        const zoo = l.seller ? ` | ${l.seller}` : (isCash(l) ? ' | Frontier' : '');
        // 06.12. (MrPantone): where the partner lives (habitat or storage)
        const pl = placeOf(l.best.m);
        const place = pl ? `, ${pl}` : '';
        // 06.12. (MrPantone): the partner's colours and the colour chance of the young
        const pc = partnerColourTag(l.best.m);
        return { text: txl`Zucht ${s}% - ${l.best.m.name}${pc}${place}${zoo}${old}${colourTag(l)}${youngColourTag(l, l.best.m)}`, tone };
    }
    const vals = GENES.map(g => l.genes[g] ? geneValue(l.genes[g], g) : null).filter(v => v != null);
    if (!vals.length) return null;
    const avg = Math.round(vals.reduce((a, b) => a + b, 0) / vals.length);
    return { text: `Gene avg ${avg}%${colourTag(l)}`, tone: '#546A8C' };
}

const rowText = row => (row.textContent || '').replace((row.querySelector('.' + BADGE_CLASS) || {}).textContent || '\u0000', '');

// the listing a row of the game's list shows, or null
// names repeat across species (a hyena and a penguin both called Bogosi):
// the row must also show the listing's species, and come from the same
// list (market rows: offers, storage rows: storage animals)
export function listingOfRow(row, byName) {
    const text = rowText(row);
    const fromList = onMarketScreen() ? 'market' : (onStorageScreen() ? 'storage' : '');
    return byName.find(x => text.includes(x.name)
        && (!fromList || x.source == fromList)
        && text.toLowerCase().includes(String(speciesLabel(x.species)).toLowerCase())) || null;
}

// badge every row; pick(l) returns { text, tone } or null (no change)
export function decorate(listings, pick = badgeFor) {
    if (!listings.length) return;
    // longest names first, so "Ali" does not match the row of "Alina"
    const byName = listings.filter(x => x.name).sort((a, b) => b.name.length - a.name.length);
    document.querySelectorAll(ROW_SELECTOR).forEach(row => {
        const l = listingOfRow(row, byName);
        let badge = row.querySelector('.' + BADGE_CLASS);
        if (!l) {
            if (badge) badge.remove();
            return;
        }
        const b = pick(l);
        if (!b) return;
        // The game positions its rows itself (virtualised list): never change
        // the row's own style (that broke the list once). The badge floats at
        // the top of the row, above the name column, as in the first version.
        if (!badge) {
            badge = document.createElement('div');
            badge.style.cssText = 'position:absolute;top:-2px;left:86px;z-index:5;padding:0 7px;border-radius:8px;'
                + 'font-size:11px;font-weight:bold;color:#fff;pointer-events:none;white-space:nowrap;';
            badge.className = BADGE_CLASS;
            row.appendChild(badge);
        }
        if (badge.textContent != b.text) badge.textContent = b.text;
        badge.style.background = b.tone;
    });
}

// the list's text without our badges: a new signature = new rows to read
export function rowSignature() {
    return [...document.querySelectorAll(ROW_SELECTOR)].map(rowText).join('|');
}
