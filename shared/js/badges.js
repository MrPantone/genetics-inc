// Shared badges in the game's market / storage list (BreedLab and Genetics Inc.).
// Each row of the game's list gets a small badge in the game's style:
// "Zucht 82% - Rufus, Wolf Nord | Seller | zeigt Farbe 1" or, without a
// partner, the gene average. Moved out of market.js 06.12.
import { GENES, geneValue, locusValue } from './genetics.js';
import { speciesLabel, isCash, onMarketScreen, onStorageScreen } from './gameui.js';
import { fertileShare, placeOf } from './bestmatch.js';
import { colourBadgeData, chipColour, colourName, morphLabel, MORPH_ON, MORPH_OFF } from './colour.js';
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
    // 06.12. (MrPantone): a shoal has no genes worth an average, its size instead
    if (l.isShoal) return { text: l.shoalSize ? txl`Schwarm: ${l.shoalSize} Tiere` : tx('Schwarm'), tone: '#546A8C' };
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
        // 06.12. (MrPantone, badge variant 6): colours in a badge of their own
        // (round chips: this animal x partner -> young), see colourBadge
        const colour = o.colour ? colourBadgeData(l, l.best.m) : null;
        if (colour) colour.partnerName = l.best.m.name;
        if (!o.partner) return { text: txl`Zucht ${s}%${zoo}${old}`, tone, colour };
        return { text: txl`Zucht ${s}% - ${l.best.m.name}${place}${zoo}${old}`, tone, colour };
    }
    const vals = GENES.map(g => l.genes[g] ? geneValue(l.genes[g], g) : null).filter(v => v != null);
    if (!vals.length) return null;
    const avg = Math.round(vals.reduce((a, b) => a + b, 0) / vals.length);
    if (avg < badgeOpts.minScore) return { hide: true };
    return { text: `Gene avg ${avg}%`, tone: '#546A8C', colour: badgeOpts.colour ? colourBadgeData(l, null) : null };
}

// 06.12. (MrPantone: the badge vanished on hover): hovering a row turns the
// animal's name into an input field, whose text is not in textContent; take
// the inputs' values too, so the row still matches its listing
const rowText = row => (row.textContent || '').replace((row.querySelector('.' + BADGE_CLASS) || {}).textContent || '\u0000', '')
    .replace((row.querySelector('.BL_colourBadge') || {}).textContent || '\u0000', '')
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
    if (!badge) return;
    const sel = badge.dataset.sel == '1', on = row == hoverRow || sel;
    showLong(badge, on);
    // 06.12. (MrPantone): like the row's rim: pink while hovered, white when selected
    colourBadge(row, badge, on, sel ? 'sel' : (on ? 'hover' : ''));
}

// 06.12. (MrPantone, badge variant 6): a second badge right of the breeding
// badge with round colour chips: filled = shows the colour, ring = carries
// it; this animal x partner -> young. Hovered or selected rows add the
// legend words and the variants' names. Plain divs with inline styles.
export const COLOUR_CLASS = 'BL_colourBadge';
// 06.12. (MrPantone: the market page froze): our own nodes, for the pages'
// MutationObservers: the breeding badge, the colour badge and everything in
// it (chips, legend words). Before, colour badge changes counted as list
// changes and set off the next decorate.
export function isOurNode(n) {
    for (let i = 0; n && i < 4; i++, n = n.parentElement) {
        if (n.classList && (n.classList.contains(BADGE_CLASS) || n.classList.contains(COLOUR_CLASS))) return true;
    }
    return false;
}
const CHIP = 15;
// rim colours of the game's rows (read from screenshots): plain, hovered, selected
const THEMES = {
    // 06.12. (MrPantone): the background in the row outline's colour
    '': { bg: '#CDBBA9', edge: '#B8A48F', ink: '#3B2E20', dim: '#5E4D3A' },
    hover: { bg: '#E77C98', edge: '#E77C98', ink: '#FFFFFF', dim: '#FFE6EE' },
    sel: { bg: '#FFFFFF', edge: '#E77C98', ink: '#5B4A35', dim: '#8A7660' },
};
let theme = THEMES[''];
function chipEl(sp, n, filled, vis) {
    const [bg, fg] = chipColour(sp, n, vis);
    const light = /^#F/i.test(bg);
    const d = document.createElement('div');
    d.style.cssText = `display:flex;align-items:center;justify-content:center;width:${CHIP}px;height:${CHIP}px;margin:0 1px;border-radius:${CHIP}px;`
        + `font-size:10px;font-weight:bold;line-height:${CHIP}px;box-sizing:border-box;`;
    // 06.12. (MrPantone: chips stayed uncoloured in the game): colours set one
    // property at a time, as the breeding badge does (style.background works
    // there); the game's UI engine dropped them from the cssText string
    d.style.borderStyle = 'solid';
    // 06.12. (MrPantone: white 'shows' and 'carries' looked alike): a light
    // colour shows as white with a dark rim, carries as a faint pale ring
    if (filled) {
        d.style.backgroundColor = light ? '#FFFFFF' : bg;
        d.style.color = fg;
        d.style.borderWidth = light ? '2px' : '0px';
        d.style.borderColor = light ? '#6B5A45' : bg;
    }
    else {
        d.style.backgroundColor = 'transparent';
        d.style.color = light ? theme.dim : theme.ink;
        d.style.borderWidth = '2px';
        d.style.borderColor = light ? '#EEE7DC' : bg;
    }
    // 06.12. (MrPantone: the 4 sat off centre): the line height must fit inside
    // the rim (box-sizing border-box), or the digit is pushed down
    d.style.lineHeight = `${CHIP - 2 * (parseFloat(d.style.borderWidth) || 0)}px`;
    d.textContent = n ? String(n) : '?';
    return d;
}
function wordEl(t, dim) {
    const d = document.createElement('div');
    d.style.cssText = 'padding:0 3px;font-size:10px;font-weight:bold;white-space:nowrap;';
    d.style.color = dim ? theme.dim : theme.ink;
    d.textContent = t;
    return d;
}
function sideEls(sp, x, out, on) {
    if (!x || x.unknown && !x.vis) { out.push(wordEl('?', true)); return; }
    if (!x.shows.length && !x.carries.length) {
        if (x.vis) out.push(chipEl(sp, 0, true, x.vis));
        // 06.12. (MrPantone: "Tier -" read oddly): the legend says "ohne Farbe"
        else if (!on) out.push(wordEl('–', true));
        return;
    }
    x.shows.forEach(n => out.push(chipEl(sp, n, true, x.vis)));
    x.carries.forEach(n => out.push(chipEl(sp, n, false, '')));
}
const sideWord = x => (!x || x.unknown && !x.vis ? '' : (x.shows.length || x.vis ? tx('zeigt') : (x.carries.length ? tx('trägt') : tx('ohne Farbe'))));
function colourBadge(row, badge, on, look = '') {
    theme = THEMES[look] || THEMES[''];
    let cb = row.querySelector('.' + COLOUR_CLASS);
    const c = badge._colour;
    if (!c) { if (cb) cb.remove(); return; }
    if (!cb) {
        cb = document.createElement('div');
        cb.className = COLOUR_CLASS;
        cb.style.cssText = 'position:absolute;z-index:5;display:flex;flex-direction:row;align-items:center;height:19px;padding:0 3px;'
            + 'border-radius:10px;box-sizing:border-box;pointer-events:none;white-space:nowrap;';
        row.appendChild(cb);
    }
    cb.style.background = theme.bg;
    // 06.12. (MrPantone): no outline, only a thin line along the top in the
    // colour of the row above's field, so the part above the row stands out
    cb.style.borderStyle = 'solid';
    cb.style.borderWidth = '0px';
    cb.style.borderTopWidth = '1px';
    cb.style.borderTopColor = '#FFF2DD';
    const key = JSON.stringify(c) + (on ? '|L' : '|S') + '|' + look;
    if (cb.dataset.k != key) {
        cb.dataset.k = key;
        while (cb.firstChild) cb.removeChild(cb.firstChild);
        const sp = c.species, els = [];
        if (on) els.push(wordEl(txl`Tier ${sideWord(c.me)}`.trim(), true));
        sideEls(sp, c.me, els, on);
        if (c.partner) {
            els.push(wordEl('×'));
            if (on) els.push(wordEl(`${c.partnerName || ''} ${sideWord(c.partner)}`.trim(), true));
            sideEls(sp, c.partner, els, on);
            els.push(wordEl('→'));
            if (on) els.push(wordEl(tx('Junge'), true));
            if (c.young) { els.push(chipEl(sp, c.young.col, true, '')); els.push(wordEl(`${c.young.pct} %`)); }
            else els.push(wordEl(on ? tx('keine Farbe') : '–', true));
        }
        if (on) {
            // the variants' names: "2 = Leuzistisch"
            const ns = [...new Set([...c.me.shows, ...c.me.carries, ...(c.partner ? c.partner.shows.concat(c.partner.carries) : []), ...(c.young ? [c.young.col] : [])])].sort();
            const named = ns.map(n => [n, morphLabel(String(colourName(sp, n)).split(':')[0].trim())]).filter(x => x[1]);
            if (named.length) els.push(wordEl('| ' + named.map(x => `${x[0]} = ${x[1]}`).join(', '), true));
            else if (c.me.vis && !c.me.shows.length) els.push(wordEl('| ' + morphLabel(String(c.me.vis).split(':')[0].trim()), true));
        }
        els.forEach(e => cb.appendChild(e));
    }
    cb.style.top = `${(parseFloat(badge.style.top) || 0) - 2}px`;
    cb.style.fontSize = badge.style.fontSize;
    placeColour(cb, badge, 0);
}
// 06.12. (MrPantone: on a new page the colour badge first lay over the
// breeding badge): right after a text change the breeding badge has no width
// yet; stay invisible until it has, then sit right of it (and again a moment
// later, when the game's layout has settled)
function placeColour(cb, badge, n) {
    const w = badge.offsetWidth || 0;
    if (w > 0) {
        cb.style.left = `${(badge.offsetLeft || 86) + w + 4}px`;
        cb.style.opacity = '1';
    }
    else cb.style.opacity = '0';
    if (n < 6 && (w <= 0 || n < 2)) setTimeout(() => { if (cb.parentElement) placeColour(cb, badge, n + 1); }, w <= 0 ? 40 : 120);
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
        const sel = !!row.querySelector('.MarketAnimalListItem_label.white') || [...row.querySelectorAll('input[type=checkbox]')].some(i => i.checked);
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

// -2px, or 1px for a row right below the list's clipped top edge; keeps
// the current value while the row or list has no layout yet
function badgeTop(row, badge) {
    const r = row.getBoundingClientRect();
    const keep = badge.style.top || '-2px';
    if (!(r.height > 0)) return keep;
    const c = clipTop(row);
    if (c <= -1e9) return '-2px';
    return r.top - 3 < c ? '1px' : '-2px';
}

// the listing a row of the game's list shows, or null
// names repeat across species (a hyena and a penguin both called Bogosi):
// the row must also show the listing's species, and come from the same
// list (market rows: offers, storage rows: storage animals)
export function listingOfRow(row, byName, taken = null) {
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
    const nums = [], pcts = [];
    const walk = el => {
        for (const n of el.childNodes || []) {
            if (n.nodeType == 3) {
                (String(n.nodeValue || '').match(/\d+/g) || []).forEach(d => nums.push(Number(d)));
                (String(n.nodeValue || '').match(/\d+(?=\s*%)/g) || []).forEach(d => pcts.push(Number(d)));
            }
            else if (n.nodeType == 1 && n.tagName == 'INPUT') (String(n.value || '').match(/\d+/g) || []).forEach(d => nums.push(Number(d)));
            else if (n.nodeType == 1 && !(n.classList && (n.classList.contains(BADGE_CLASS) || n.classList.contains(COLOUR_CLASS)))) walk(n);
        }
    };
    walk(row);
    // shoals (no gene cells): the price tells two shoals of the same name apart
    // 06.12. (MrPantone: two storage shoals both showed 13 animals, one has 20):
    // storage rows show no price, so same-named shoals go to the rows in list
    // order, each listing to one row per pass
    if (cands[0].isShoal) {
        const free = cands.filter(x => x.isShoal && !(taken && taken.has(x)));
        const pick = free.find(x => x.priceNum != null && nums.includes(x.priceNum)) || free[0] || cands[0];
        if (taken) taken.add(pick);
        return pick;
    }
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
    // 06.12. (MrPantone: desert horned vipers had no badge): some species show
    // only two gene cells (the others "-"), so at most two values can fit;
    // need as many fits as the row shows gene percentages (at most 3)
    // (no '%' found in the row's text: one candidate needs 2, several need 3)
    const need = pcts.length ? Math.max(1, Math.min(3, pcts.length)) : (top.length < 2 ? 2 : 3);
    return bestFit >= need ? best : null;
}

// badge every row; pick(l) returns { text, tone } or null (no change)
// errors while building a badge: logged once per message (setBadgeErrorLog
// gives the page's log, else the console)
let errLog = null;
const errSeen = new Set();
export function setBadgeErrorLog(fn) { errLog = fn; }
function badgeError(e, l) {
    const msg = String((e && e.message) || e);
    if (errSeen.has(msg)) return;
    errSeen.add(msg);
    const line = `Badge-Fehler (${(l && l.species) || '?'} ${(l && l.name) || ''}): ${msg} | ${String((e && e.stack) || '').split(String.fromCharCode(10)).slice(0, 3).join(' < ')}`;
    try { if (errLog) errLog(line); else console.error(line); } catch (x) { /* nothing more to do */ }
}
export function decorate(listings, pick = badgeFor) {
    if (!listings.length) return;
    ensureStyle();
    // longest names first, so "Ali" does not match the row of "Alina"
    const byName = listings.filter(x => x.name).sort((a, b) => b.name.length - a.name.length);
    const taken = new Set();
    document.querySelectorAll(ROW_SELECTOR).forEach(row => {
        let l = null;
        try { l = listingOfRow(row, byName, taken); } catch (e) { l = null; }
        let badge = row.querySelector('.' + BADGE_CLASS);
        const off = l && badgeOpts[l.source] === false;
        const dropColour = () => { const cb = row.querySelector('.' + COLOUR_CLASS); if (cb) cb.remove(); };
        if (!l || off) {
            if (badge) badge.remove();
            dropColour();
            return;
        }
        // 14.12. (Patrick: no badges at all): one row's error no longer
        // stops the others; logged once per message
        let b = null;
        try { b = pick(l); }
        catch (e) { badgeError(e, l); return; }
        if (!b) return;
        if (b.hide) {
            if (badge) badge.remove();
            dropColour();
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
        // 06.12. (MrPantone: badges jumped ~2 px up after a while, the top badge
        // sometimes stayed empty): the top is set BEFORE the text, only from a
        // laid-out row (before that every row read as 'at the edge' and got
        // 1px, later -2px), and a changed top repaints text and colour badge
        // (the game's UI engine kept the clipped, empty paint otherwise)
        const top = badgeTop(row, badge);
        let moved = false;
        if (badge.style.top != top) { badge.style.top = top; moved = true; }
        if (badge.dataset.t != b.text) { badge.dataset.t = b.text; fill(badge, b.text); }
        else if (moved) { badge.textContent = ''; showLong(badge, false); }
        if (moved) { const cb = row.querySelector('.' + COLOUR_CLASS); if (cb) cb.dataset.k = ''; }
        // 06.12. (MrPantone: the top row's badge still came up empty): the game's
        // UI engine sometimes skips painting the text of a badge right at the
        // list's top edge; write it again a moment later, once per text
        if (top == '1px' && badge._kicked != badge.dataset.t) {
            badge._kicked = badge.dataset.t;
            setTimeout(() => { if (badge.parentElement) { badge.textContent = ''; refreshRow(row); } }, 80);
            setTimeout(() => { if (badge.parentElement) { badge.textContent = ''; refreshRow(row); } }, 400);
        }
        const fs = `${badgeOpts.size || 11}px`;
        if (badge.style.fontSize != fs) badge.style.fontSize = fs;
        badge.style.background = b.tone;
        badge._colour = b.colour || null;
        try { refreshRow(row); } catch (e) { badgeError(e, l); }
    });
    try { markSelected(); } catch (e) { badgeError(e, null); }
}

// the list's text without our badges: a new signature = new rows to read
export function rowSignature() {
    return [...document.querySelectorAll(ROW_SELECTOR)].map(rowText).join('|');
}
