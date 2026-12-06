// Shared badges in the game's market / storage list (BreedLab and Genetics Inc.).
// Each row of the game's list gets a small badge in the game's style:
// "Zucht 82% - Rufus, Wolf Nord | Seller | zeigt Farbe 1" or, without a
// partner, the gene average. Moved out of market.js 06.12.
import { GENES, geneValue, locusValue } from './genetics.js';
import { speciesLabel, isCash, onMarketScreen, onStorageScreen } from './gameui.js';
import { fertileShare, placeOf } from './bestmatch.js';
import { colourTag, partnerColourTag, youngColourTag, MORPH_ON, MORPH_OFF } from './colour.js';
import { tx, txl } from './i18n.js';

export const BADGE_CLASS = 'BL_marketBadge';

// what the badge shows. BreedLab keeps these defaults; Genetics Inc. sets
// them from its settings menu (06.12., MrPantone: "Anzeigen tweaken").
//   market / storage: badges in that list; partner: the partner's name
//   (and its habitat when place is on); seller: the selling zoo; colour:
//   colour morphs and carriers; minScore: no badge below this %; good / ok:
//   green from, orange from (%); size: font size in px
export const badgeOpts = { market: true, storage: true, partner: true, place: true, seller: true, colour: true, minScore: 0, good: 75, ok: 60, size: 11 };
export const ROW_SELECTOR = '.MarketAnimalListItem_root';

// the badge of a listing with l.best = its best partner (see partnersFor)
export function badgeFor(l) {
    if (l.best) {
        const s = Math.round(l.best.score);
        const o = badgeOpts;
        if (s < o.minScore) return { hide: true };
        const tone = s >= o.good ? '#589690' : (s >= o.ok ? '#F09000' : '#725B4A');
        const old = fertileShare(l) < 0.25 ? tx(' | alt') : '';
        // 12.11. (MrPantone): the market has no family data, "Verwandtschaft ?" said
        // nothing; the seller zoo shows which offers may be siblings
        const zoo = !o.seller ? '' : (l.seller ? ` | ${l.seller}` : (isCash(l) ? ' | Frontier' : ''));
        // 06.12. (MrPantone): where the partner lives (habitat or storage)
        const pl = o.place ? placeOf(l.best.m) : '';
        const place = pl ? `, ${pl}` : '';
        // 06.12. (MrPantone): the partner's colours and the colour chance of the young
        const pc = o.colour ? partnerColourTag(l.best.m) : '';
        const ct = o.colour ? colourTag(l) : '', yt = o.colour ? youngColourTag(l, l.best.m) : '';
        if (!o.partner) return { text: txl`Zucht ${s}%${zoo}${old}${ct + yt}`, tone };
        return { text: txl`Zucht ${s}% - ${l.best.m.name}${pc}${place}${zoo}${old}${ct}${yt}`, tone };
    }
    const vals = GENES.map(g => l.genes[g] ? geneValue(l.genes[g], g) : null).filter(v => v != null);
    if (!vals.length) return null;
    const avg = Math.round(vals.reduce((a, b) => a + b, 0) / vals.length);
    if (avg < badgeOpts.minScore) return { hide: true };
    return { text: `Gene avg ${avg}%${badgeOpts.colour ? colourTag(l) : ''}`, tone: '#546A8C' };
}

// 06.12. (MrPantone: the badge vanished on hover): hovering a row turns the
// animal's name into an input field, whose text is not in textContent; take
// the inputs' values too, so the row still matches its listing
const rowText = row => (row.textContent || '').replace((row.querySelector('.' + BADGE_CLASS) || {}).textContent || '\u0000', '')
    + [...row.querySelectorAll('input')].map(i => ' ' + (i.value || '')).join('');

// hovered and selected rows show the long line. Inline styles only (no
// style sheet, no :hover): the game's UI engine is picky with both.
let hoverRow = null;
const rowOf = n => {
    for (; n && n != document.body; n = n.parentElement) if (n.classList && n.classList.contains(ROW_SELECTOR.slice(1))) return n;
    return null;
};
function showLong(badge, on) {
    const t = on && badge.dataset.long ? badge.dataset.long : (badge.dataset.short || '');
    if (badge.textContent != t) badge.textContent = t;
}
function refreshRow(row) {
    const badge = row && row.querySelector('.' + BADGE_CLASS);
    if (badge) showLong(badge, row == hoverRow || badge.dataset.sel == '1');
}
let listening = false;
function ensureStyle() {
    if (listening) return;
    listening = true;
    const onMove = e => {
        const row = rowOf(e.target);
        if (row == hoverRow) return;
        const old = hoverRow;
        hoverRow = row;
        refreshRow(old);
        refreshRow(row);
    };
    // the game's UI engine: mouseover is not sure to come, mousemove is
    document.addEventListener('mouseover', onMove, true);
    document.addEventListener('mousemove', onMove, true);
    // a click selects or deselects rows: mark the badges a moment later
    document.addEventListener('click', () => { setTimeout(markSelected, 60); setTimeout(markSelected, 300); }, true);
}

export function markSelected() {
    document.querySelectorAll(ROW_SELECTOR).forEach(row => {
        const badge = row.querySelector('.' + BADGE_CLASS);
        if (!badge) return;
        const sel = !!row.querySelector('.MarketAnimalListItem_label.white') || !!row.querySelector('input[type=checkbox]:checked');
        badge.dataset.sel = sel ? '1' : '';
        refreshRow(row);
    });
}

// the badge's text, short (without the morph explanations) and long (with
// them), kept on the badge; showLong puts one of them in as plain text.
// 06.12.: hidden spans or block lines inside the badge broke the game's UI
// (empty badge, wrapped lines), so the badge holds one text node only.
function fill(badge, text) {
    const t = String(text);
    badge.dataset.short = t.replace(new RegExp(MORPH_ON + '[^' + MORPH_OFF + ']*' + MORPH_OFF, 'g'), '');
    const long = t.split(MORPH_ON).join('').split(MORPH_OFF).join('');
    badge.dataset.long = long != badge.dataset.short ? long : '';
    showLong(badge, false);
}

// 06.12. (MrPantone: the first row's badge was cut off): the list clips at its
// top edge; a row right below that edge keeps its badge inside the row
function clipTop(row) {
    for (let n = row.parentElement; n && n != document.body; n = n.parentElement) {
        const ov = getComputedStyle(n).overflowY;
        if (ov && ov != 'visible') return n.getBoundingClientRect().top;
    }
    return -1e9;
}

// the listing a row of the game's list shows, or null
// names repeat across species (a hyena and a penguin both called Bogosi):
// the row must also show the listing's species, and come from the same
// list (market rows: offers, storage rows: storage animals)
export function listingOfRow(row, byName) {
    const text = rowText(row);
    const fromList = onMarketScreen() ? 'market' : (onStorageScreen() ? 'storage' : '');
    const cands = byName.filter(x => text.includes(x.name)
        && (!fromList || x.source == fromList)
        && text.toLowerCase().includes(String(speciesLabel(x.species)).toLowerCase()));
    if (!cands.length) return null;
    // 06.12. (MrPantone: three flamingos all called "MEOW <3" showed the same
    // badge; Brielle showed 48 % next to 75/75/50/100): the listing must fit
    // the gene values the row shows (the game rounds down). Several listings
    // with the same name -> the one that fits; none fits (an older offer with
    // that name, this one not read yet) -> no badge rather than a wrong one.
    // numbers per text node (cells sit side by side without spaces); a plain
    // walk: the game's UI engine has no TreeWalker (the call threw and left
    // every row below without a badge)
    const nums = [];
    const walk = el => {
        for (const n of el.childNodes || []) {
            if (n.nodeType == 3) (String(n.nodeValue || '').match(/\d+/g) || []).forEach(d => nums.push(Number(d)));
            else if (n.nodeType == 1 && n.tagName == 'INPUT') (String(n.value || '').match(/\d+/g) || []).forEach(d => nums.push(Number(d)));
            else if (n.nodeType == 1 && !(n.classList && n.classList.contains(BADGE_CLASS))) walk(n);
        }
    };
    walk(row);
    // a row that shows no gene percentages (other list layout): old rule
    if (nums.filter(v => v <= 100).length < 4) return cands[0];
    let known = 0;
    const fit = x => GENES.reduce((n, g) => {
        const v = x.genes && x.genes[g] && x.genes[g].length
            ? Math.floor(x.genes[g].reduce((s, p) => s + locusValue(p, g), 0) / x.genes[g].length * 100 + 1e-9) : null;
        if (v != null) known++;
        return n + (v != null && nums.includes(v) ? 1 : 0);
    }, 0);
    // longest name first stays the first rule ("Ali" vs "Alina")
    const top = cands.filter(x => x.name.length == cands[0].name.length);
    let best = null, bestFit = -1;
    for (const x of top) {
        known = 0;
        const f = fit(x);
        if (f > bestFit) { best = x; bestFit = f; }
        // a listing without gene data (or a row without numbers) keeps the old rule
        if (known < 4) return top.length < 2 ? x : best;
    }
    return bestFit >= 3 ? best : null;
}

// badge every row; pick(l) returns { text, tone } or null (no change)
export function decorate(listings, pick = badgeFor) {
    if (!listings.length) return;
    ensureStyle();
    // longest names first, so "Ali" does not match the row of "Alina"
    const byName = listings.filter(x => x.name).sort((a, b) => b.name.length - a.name.length);
    document.querySelectorAll(ROW_SELECTOR).forEach(row => {
        let l = null;
        try { l = listingOfRow(row, byName); } catch (e) { l = null; }
        let badge = row.querySelector('.' + BADGE_CLASS);
        const off = l && badgeOpts[l.source] === false;
        if (!l || off) {
            if (badge) badge.remove();
            return;
        }
        const b = pick(l);
        if (!b) return;
        if (b.hide) {
            if (badge) badge.remove();
            return;
        }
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
        if (badge.dataset.t != b.text) { badge.dataset.t = b.text; fill(badge, b.text); }
        const fs = `${badgeOpts.size || 11}px`;
        if (badge.style.fontSize != fs) badge.style.fontSize = fs;
        badge.style.background = b.tone;
        badge.style.top = row.getBoundingClientRect().top - 3 < clipTop(row) ? '1px' : '-2px';
    });
    markSelected();
}

// the list's text without our badges: a new signature = new rows to read
export function rowSignature() {
    return [...document.querySelectorAll(ROW_SELECTOR)].map(rowText).join('|');
}
