// Shared badges in the game's market / storage list (BreedLab and Genetics Inc.).
// Each row of the game's list gets a small badge in the game's style:
// "Zucht 82% - Rufus, Wolf Nord | Seller | zeigt Farbe 1" or, without a
// partner, the gene average. Moved out of market.js 06.12.
import { GENES, geneValue, locusValue, scoreOpts } from './genetics.js';
import { speciesLabel, isCash, onMarketScreen, onStorageScreen } from './gameui.js';
import { fertileShare, placeOf } from './bestmatch.js';
import { colourBadgeData, chipColour, colourWord, MORPH_ON, MORPH_OFF } from './colour.js';
import { tx, txl } from './i18n.js';

export const BADGE_CLASS = 'BL_marketBadge';

// what the badge shows. BreedLab keeps these defaults; Genetics Inc. sets
// them from its settings menu (06.12., MrPantone: "Anzeigen tweaken").
//   market / storage: badges in that list; partner: the partner's name
//   (and its habitat when place is on); seller: the selling zoo; colour:
//   colour morphs and carriers; minScore: no badge below this %; good / ok:
//   green from, orange from (%); size: font size in px
// 15.12. (MrPantone: light rings hard to see on light pictures): the animal's
// own colours as chips at the picture's bottom right ('chips', default) or
// as the ring around it ('ring'); 15.12. 18:00 (MrPantone: a column of our
// own?): default 'column', in the game's ratings column of the list (wide and
// mostly empty: a dash or the game's small icon), chips the portrait corner
// when that cell is not there
export const badgeOpts = { market: true, storage: true, partner: true, place: true, seller: true, colour: true, minScore: 0, good: 75, ok: 60, size: 11, colourStyle: 'column' };
export const ROW_SELECTOR = '.MarketAnimalListItem_root';

// the badge of a listing with l.best = its best partner (see partnersFor)
export function badgeFor(l) {
    // 06.12. (MrPantone): a shoal has no genes worth an average, its size instead
    if (l.isShoal) return { text: l.shoalSize ? txl`Schwarm: ${l.shoalSize} Tiere` : tx('Schwarm'), tone: '#546A8C' };
    if (l.best) {
        const o = badgeOpts;
        // 15.12. (community): ranked by the best possible young, the badge
        // shows both: "Zucht 74% · max 100%"; hide and colour go by max then
        const avg = Math.round(l.best.avg != null ? l.best.avg : l.best.score);
        const byMax = scoreOpts.rank == 'max' && l.best.max != null;
        const v = byMax ? Math.round(l.best.max) : avg;
        const s = byMax ? `${avg}% · max ${v}` : avg;
        if (v < o.minScore) return { hide: true };
        const tone = v >= o.good ? '#589690' : (v >= o.ok ? '#F09000' : '#725B4A');
        const old = fertileShare(l) < 0.25 ? tx(' | alt') : '';
        // 12.11. (MrPantone): the market has no family data, "Verwandtschaft ?" said
        // nothing; the seller zoo shows which offers may be siblings
        const zoo = !o.seller ? '' : (l.seller ? ` | ${l.seller}` : (isCash(l) ? ' | Frontier' : ''));
        // 06.12. (MrPantone): where the partner lives (habitat or storage)
        const pl = o.place ? placeOf(l.best.m) : '';
        const place = pl ? `, ${pl}` : '';
        // 14.12. (MrPantone, colour display variant B): colours at the animal's
        // picture, the partner's chips right after its name, see paintColour
        const colour = o.colour ? colourBadgeData(l, l.best.m) : null;
        if (colour) colour.partnerName = l.best.m.name;
        if (!o.partner) return { text: txl`Zucht ${s}%${zoo}${old}`, tone, colour };
        const text = txl`Zucht ${s}% - ${l.best.m.name}${place}${zoo}${old}`;
        const at = text.indexOf(' - ' + l.best.m.name);
        return { text, tone, colour, split: at >= 0 ? at + 3 + l.best.m.name.length : -1 };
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
// 14.12.: without the text of all our nodes (badge, young badge, hover badge;
// the young badge sits inside the game's list item, next to the picture)
const rowText = row => {
    let t = row.textContent || '';
    for (const cls of [BADGE_CLASS, YOUNG_CLASS, YOUNG_BACK_CLASS, HOVER_CLASS, COL_CLASS]) {
        for (const n of row.querySelectorAll('.' + cls)) {
            const s = n.textContent || '';
            if (s) t = t.replace(s, '');
        }
    }
    return t + [...row.querySelectorAll('input')].map(i => ' ' + (i.value || '')).join('');
};

// hovered and selected rows show the long line. Inline styles only (no
// style sheet, no :hover): the game's UI engine is picky with both.
let hoverRow = null;
const rowOf = n => {
    for (; n && n != document.body; n = n.parentElement) if (n.classList && n.classList.contains(ROW_SELECTOR.slice(1))) return n;
    return null;
};
function refreshRow(row) {
    const badge = row && row.querySelector('.' + BADGE_CLASS);
    if (!badge) return;
    // 15.12. 19:08 (MrPantone: the selected row's long line stayed while another
    // row was hovered): one long line at a time, the hovered row's; the
    // selected row shows it while no other row is under the mouse
    const on = row == hoverRow || (badge.dataset.sel == '1' && (!hoverRow || !document.body.contains(hoverRow)));
    paintBadge(badge, on);
    paintColour(row, badge, on);
}

// 14.12. (MrPantone, colour display variant B): the colours sit at the animal's
// picture: a ring around it (solid = shows the colour, dashes = carries it),
// a small badge at its bottom right with every colour the young can show,
// chips behind the partner's name in the breeding badge, and the long text
// in a pink badge of its own right of the breeding badge while the row is
// hovered or selected. Replaces the colour badge (variant 6, 06.12.).
export const RING_CLASS = 'BL_colourRing';
export const YOUNG_CLASS = 'BL_youngBadge';
export const YOUNG_BACK_CLASS = 'BL_youngBack';
export const HOVER_CLASS = 'BL_colourHover';
export const PCHIPS_CLASS = 'BL_partnerChips';
export const COL_CLASS = 'BL_colourColumn';
export const SORT_CLASS = 'BL_colourSort';
const CELL_CLASS = 'BL_colourCell';
const OUR_CLASSES = [BADGE_CLASS, RING_CLASS, YOUNG_CLASS, YOUNG_BACK_CLASS, HOVER_CLASS, PCHIPS_CLASS, COL_CLASS, SORT_CLASS, CELL_CLASS];
const isOurClass = n => !!(n && n.classList && OUR_CLASSES.some(c => n.classList.contains(c)));
// 06.12. (MrPantone: the market page froze): our own nodes, for the pages'
// MutationObservers: badges, ring, young badge, hover badge and everything in
// them (chips, the ring's SVG). Else our changes count as list changes and
// set off the next decorate.
export function isOurNode(n) {
    for (let i = 0; n && i < 6; i++, n = n.parentElement) if (isOurClass(n)) return true;
    return false;
}
const INK = '#1B1B1B', CREAM = '#FFFAF0';
// a round div of size px in one colour (colours one property at a time: the
// game's UI engine dropped them from cssText strings, 06.12.)
function disc(size, bg) {
    const d = document.createElement('div');
    d.style.cssText = `display:flex;align-items:center;justify-content:center;flex-shrink:0;width:${size}px;height:${size}px;border-radius:${size / 2}px;box-sizing:border-box;`;
    d.style.backgroundColor = bg;
    return d;
}
// the colours of one side for ring and chips: [[colour, shown]], shown colours
// first, then carried ones, each by switch number
function colourList(sp, x) {
    if (!x || x.unknown && !x.vis) return [];
    if (!x.shows.length && !x.carries.length) return x.vis ? [[chipColour(sp, 0, x.vis)[0], true, 0]] : [];
    const by = a => a.slice().sort((p, q) => p - q);
    // 15.12. 18:26 (MrPantone's springbok: shows 1 and 6): the lowest AA is the
    // colour seen, a higher AA is hidden behind it: drawn faded (4th = true)
    return by(x.shows).map((n, i) => [chipColour(sp, n, i ? '' : x.vis)[0], true, n, i > 0]).concat(by(x.carries).map(n => [chipColour(sp, n, '')[0], false, n]));
}

// ---- the ring: 24 fixed slots (1, 2, 3, 4 and 6 colours share them evenly;
// 30 for 5 colours, 14.12.), from
// top left (-45 deg) clockwise; 3 px between colours and between dashes; each
// piece 3.6 px of colour with a 0.9 px black rim all round, corners rounded
// (14.12., MrPantone's screenshot: light colours with a black rim read as two
// black circles at 1:1, so they get a mid grey rim)
const RING = { slots: 24, r: 28.5, w: 3.6, edge: 0.9, round: 1, gap: 3, start: -45, box: 66 };
// 14.12. (MrPantone: the ring covered the game's favourite heart): ring and
// young badge live inside the game's list item (ListItem_fill), right after
// the picture (AnimalPortrait, .MarketAnimalListItem_portrait) and before the
// game's "new" tag and favourite sticker, without a z-index: painted in DOM
// order, so above the picture's frame and below the game's badges on it.
// 14.12. (MrPantone's 2nd screenshot: ring a few px left/up of the picture):
// the round picture is not the portrait box (AnimalPortrait_root, medium =
// 4.44rem square) but its sticker (AnimalPortrait_stickerContainer, medium:
// top/left 0.944rem, 3.5rem round, so its centre sits 0.47rem right of and
// below the box centre). 14.12. (3rd screenshot: on the storage page the ring
// sat ~15 px right of the picture; offsets added up differently there): the
// sticker is measured on screen (getBoundingClientRect) against the box our
// nodes are positioned in (their own offsetParent), so the same on every
// page. Scale 1 = a 56 px picture (MrPantone's mock-up, ring r = 28.5).
// null while it has no layout.
const PIC_D = 56;
const portraitOf = row => row.querySelector('.MarketAnimalListItem_portrait');
function picCentre(row, p, ref) {
    if (!p || !ref) return null;
    const pr = p.getBoundingClientRect(), br = ref.getBoundingClientRect();
    if (!(pr.width > 0) || !(pr.height > 0)) return null;
    const bl = br.left + (ref.clientLeft || 0), bt = br.top + (ref.clientTop || 0);
    const st = p.querySelector('.AnimalPortrait_stickerContainer');
    const sr = st ? st.getBoundingClientRect() : null;
    let x, y, d, how;
    if (sr && sr.width > 0 && sr.height > 0) {
        d = sr.width;
        x = sr.left + sr.width / 2 - bl;
        y = sr.top + sr.height / 2 - bt;
        how = 'Sticker gemessen';
    }
    else {
        // no sticker (yet): the game's CSS, 3.5rem at 0.944rem in 4.44rem
        d = pr.width * 3.5 / 4.4444;
        x = pr.left + pr.width * 2.6944 / 4.4444 - bl;
        y = pr.top + pr.height * 2.6944 / 4.4444 - bt;
        how = 'Fallback CSS-Werte';
    }
    badgeNote(`Ring: ${how} (${onMarketScreen() ? 'market' : (onStorageScreen() ? 'storage' : 'andere Seite')})`);
    return { x, y, r: d / 2, k: d / PIC_D };
}
// our nodes right after the picture, in this order (only moved when out of place)
// 14.12. (MrPantone: rings only on expired market offers): live offers re-render
// every second (auction timer) and the game's UI library then moves its own
// nodes, so our ring ended up before the picture in DOM order and was painted
// under it. Now the order inside the item no longer matters: explicit
// z-indexes (young background 1, ring 2, young chips 3) and the game's
// "new" tag and favourite heart lifted to 4, so they stay on top. Our nodes
// are only put into the item when they are not in it yet.
// The item's "> div + div" rule gives every later div a left margin
// (0.556rem): ours get margin 0, else the ring sat right of the picture.
const Z = { back: '1', ring: '2', front: '3', game: '4' };
function afterPicture(p, nodes) {
    let ref = p;
    for (const n of nodes) {
        if (!n) continue;
        if (n.parentNode !== p.parentNode) p.parentNode.insertBefore(n, ref.nextSibling);
        if (n.style.margin != '0px') n.style.margin = '0px';
        ref = n;
    }
    for (const sel of ['.MarketAnimalListItem_favouriteSticker', '.MarketAnimalListItem_newTag']) {
        const g = p.parentNode.querySelector(sel);
        if (g && g.style.zIndex != Z.game) g.style.zIndex = Z.game;
    }
}
// 15.12.: light colours get a dark rim too (the grey one vanished on light
// pictures), a little wider so the ring reads as one band
const rimOf = col => (lumOf(col) > 0.62 ? '#2B2B2B' : INK);
const edgeOf = col => (lumOf(col) > 0.62 ? 1.3 : RING.edge);
const lumOf = h => {
    const c = [1, 3, 5].map(i => parseInt(String(h).slice(i, i + 2), 16) || 0);
    return (0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2]) / 255;
};
const f2 = v => v.toFixed(2);
function ringSvg(cols) {
    const R = RING, C = R.box / 2;
    const pt = (r, a) => `${f2(C + r * Math.sin(a * Math.PI / 180))} ${f2(C - r * Math.cos(a * Math.PI / 180))}`;
    const deg = px => px / (Math.PI * R.r / 180);
    let back = '', front = '';
    if (cols.length == 1 && cols[0][1]) {
        back = `<circle cx="${C}" cy="${C}" r="${R.r}" fill="none" stroke="${rimOf(cols[0][0])}" stroke-width="${R.w + 2 * edgeOf(cols[0][0])}"/>`;
        front = `<circle cx="${C}" cy="${C}" r="${R.r}" fill="none" stroke="${cols[0][0]}" stroke-width="${R.w}"/>`;
    }
    else {
        const slots = cols.length == 5 ? 30 : R.slots;
        const u = 360 / slots, per = slots / cols.length, half = deg(R.gap) / 2, c = deg(R.round);
        const r0 = R.r - R.w / 2 + R.round, r1 = R.r + R.w / 2 - R.round;
        const piece = (a0, a1, col) => {
            const b0 = a0 + c, b1 = a1 - c, L = b1 - b0 > 180 ? 1 : 0;
            const d = `M${pt(r1, b0)}A${r1} ${r1} 0 ${L} 1 ${pt(r1, b1)}L${pt(r0, b1)}A${r0} ${r0} 0 ${L} 0 ${pt(r0, b0)}Z`;
            const rim = rimOf(col);
            back += `<path d="${d}" fill="${rim}" stroke="${rim}" stroke-width="${2 * (R.round + edgeOf(col))}" stroke-linejoin="round"/>`;
            front += `<path d="${d}" fill="${col}" stroke="${col}" stroke-width="${2 * R.round}" stroke-linejoin="round"/>`;
        };
        cols.forEach(([col, shown], i) => {
            const first = i * per;
            if (shown) piece(R.start + first * u + half, R.start + (first + per) * u - half, col);
            else for (let j = 0; j < per; j++) piece(R.start + (first + j) * u + half, R.start + (first + j + 1) * u - half, col);
        });
    }
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${R.box} ${R.box}" width="100%" height="100%">${back}${front}</svg>`;
}

// ---- the young badge: grows out of its first chip (15 px, the badge's left
// round end), "NN %" behind each chip. Two layers: the sand background behind
// the ring, chips and numbers in front of it (the back layer holds the same
// content, invisible, so both have the same width)
// 15.12. (MrPantone: chips look very small): own chips and the young badge
// grow with the measured picture (k = sticker diameter / 56 px)
const YOUNG_H = 17;
function youngChip(col, ghost, n, h) {
    const q = h / 15;
    if (!ghost) return ownChip(h, col, true, n);
    const d = disc(h, 'transparent');
    d.appendChild(disc(11.8 * q, 'transparent'));
    return d;
}
function youngLayer(cls, sp, young, ghost, h) {
    const q = h / 15;
    const d = document.createElement('div');
    d.className = cls;
    d.style.cssText = `position:absolute;display:flex;flex-direction:row;align-items:center;height:${f2(h)}px;border-radius:${f2(h / 2)}px;`
        + `padding:0 ${f2(5 * q)}px 0 0;box-sizing:border-box;pointer-events:none;white-space:nowrap;`;
    d.style.backgroundColor = ghost ? '#CDBBA9' : 'transparent';
    young.forEach((y, i) => {
        d.appendChild(youngChip(chipColour(sp, y.col, '')[0], ghost, y.col, h));
        const t = document.createElement('div');
        t.style.cssText = `padding:0 ${f2((i < young.length - 1 ? 4 : 0) * q)}px 0 ${f2(2 * q)}px;font-size:${f2(10 * q)}px;font-weight:bold;line-height:${f2(h)}px;white-space:nowrap;`;
        t.style.color = ghost ? 'transparent' : '#2B2B2B';
        t.textContent = `${y.pct} %`;
        d.appendChild(t);
    });
    return d;
}

// ---- chips behind the partner's name in the breeding badge (12.6 px):
// shows = black ring with the colour; carries = the same with a light core
function partnerChip(col, shown, n, hid) {
    return ownChip(15, col, shown, n, hid);
}
// ---- 15.12. 18:00 the colour column: one box in the game's ratings cell,
// built again only when its content changed, put back when the game's
// re-render (live offers: every second) dropped it
// 15.12. 18:27 (MrPantone: no colour column in storage): market and storage
// may both be in the page, one hidden; only the visible list counts
const shown = e => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0; };
const visRows = () => [...document.querySelectorAll(ROW_SELECTOR)].filter(shown);
function listHead() {
    const hs = [...document.querySelectorAll('.ManagementListHeadingContainer_root')].filter(shown);
    if (hs.length < 2) return hs[0] || null;
    const r0 = visRows()[0];
    if (!r0) return hs[0];
    const top = r0.getBoundingClientRect().top;
    let best = hs[0], bd = 1e9;
    for (const h of hs) { const d = top - h.getBoundingClientRect().bottom; if (d >= -2 && d < bd) { bd = d; best = h; } }
    return best;
}
const pageName = () => (onMarketScreen() ? 'market' : (onStorageScreen() ? 'storage' : 'andere Seite'));
// the header cells of the list, left to right: [{ el, l, r, name }]
function headerCells() {
    const head = listHead();
    if (!head) return [];
    const all = [...head.querySelectorAll('[class*="_tab"]')].filter(e => !isOurNode(e));
    const top = all.filter(e => !all.some(o => o !== e && o.contains(e)));
    return top.map(el => { const r = el.getBoundingClientRect(); return { el, l: r.left, r: r.right, w: r.width, name: String(el.className || '').split(/\s+/).filter(c => /Tab$/.test(c))[0] || String(el.className || '').split(/\s+/)[0] || '?' }; })
        .filter(c => c.w > 0).sort((p, q) => p.l - q.l);
}
// x (screen) and width of our column: the widest gap between header cells;
// without a gap of 60 px the right part of the ratings column. Once per decorate.
let geoAt = 0, geoMemo = null;
function colGeometry() {
    const now = Date.now();
    if (now - geoAt < 100) return geoMemo;
    geoAt = now;
    const cells = headerCells();
    // 15.12. 18:21 (MrPantone: "there is no morph column"): the column after
    // maturity is the game's genetic rating (ratingsTab, AppealIndicator with
    // the GeneticsRank icon); colour goes between maturity and it: the right
    // part of the maturity column
    const ri = cells.findIndex(c => /ratings/i.test(c.name));
    if (ri > 0) {
        const mt = cells[ri - 1], x = mt.l + mt.w * 0.5, w = cells[ri].l - x;
        if (w >= 24) {
            geoMemo = { x, w, a: 'Reife', b: 'Rating' };
            badgeNote(`Colour column: overlay between maturity and rating, x=${Math.round(x)}, width=${Math.round(w)} (${pageName()})`);
            return geoMemo;
        }
    }
    let best = null;
    for (let i = 0; i + 1 < cells.length; i++) {
        const g = cells[i + 1].l - cells[i].r;
        if (!best || g > best.w) best = { x: cells[i].r, w: g, a: cells[i].name, b: cells[i + 1].name };
    }
    if (!best || best.w < 60) {
        const rt = cells.find(c => /ratings/i.test(c.name));
        best = rt ? { x: rt.l + rt.w * 0.55, w: rt.w * 0.45 + (best && best.a == rt.name ? best.w : 0), a: rt.name + ' (rechter Teil)', b: '' } : null;
    }
    geoMemo = best;
    if (best) badgeNote(`Colour column: overlay x=${Math.round(best.x)} width=${Math.round(best.w)} (gap ${best.a} / ${best.b || '-'}, ${pageName()})`);
    else badgeNote(`Colour column: no header found, chips at the portrait (${pageName()})`);
    return best;
}
const COL_D = 20, COL_YH = 24;
// ---- 15.12. 18:16 (MrPantone: a column of our own inside the table, if it
// can be done): the game's header tabs and row cells are flex items with the
// same bases (maturity 7.11rem, genetic rating 3rem, grow 1). Our cell
// (fixed 3.5rem) goes between maturity and the genetic rating (18:21: the
// column after maturity is the rating, not a morph column) in the header and
// in every row, and the maturity cell's basis gives up the same width, so
// the sum stays and both stay aligned. Checked once per page against the header; on any miss
// everything is taken back and the overlay is used.
let intOn = false, intTried = '', intWhy = '';
const INT_W = 5.5;   // 18:26 (MrPantone: springboks with 4 colours were cramped); 23:55 larger chips
function remPx() { return parseFloat(window.getComputedStyle(document.documentElement).fontSize) || 18; }
function nextGame(e) { let n = e && e.nextElementSibling; while (n && isOurNode(n)) n = n.nextElementSibling; return n; }
// 15.12. 18:47 (MrPantone: "Colour" still sat inside Maturity's header box):
// the header columns are the children of the one element that holds both the
// maturity and the rating column (each a box with label and filter button);
// ours goes between those two children, never inside one
function headPair(head) {
    const m = [...head.querySelectorAll('.maturityTab')].filter(e => !isOurNode(e));
    const r = [...head.querySelectorAll('.ratingsTab')].filter(e => !isOurNode(e));
    if (!m.length || !r.length) return null;
    let box = m[0].parentNode;
    while (box && box !== head.parentNode && !box.contains(r[0])) box = box.parentNode;
    if (!box || box === head.parentNode) return null;
    const kid = el => { let k = el; while (k && k.parentNode !== box) k = k.parentNode; return k; };
    const a = kid(m[0]), rr = kid(r[0]);
    return a && rr && a !== rr ? { a, r: rr } : null;
}
const domPath = e => { const out = []; for (let n = e, i = 0; n && i < 5; n = n.parentNode, i++) out.push(String(n.className || n.nodeName).split(/\s+/).slice(0, 3).join('.')); return out.join(' < '); };
const hasClass = (e, c) => !!(e && e.classList && e.classList.contains(c));
function intPairs() {
    const head = listHead();
    const out = [];
    const hp = head && headPair(head);
    if (hp) out.push({ r: hp.r, a: hp.a, head: true });
    visRows().forEach(row => {
        const r = row.querySelector('.MarketAnimalListItem_container.ratings');
        if (r) out.push({ r, a: prevGame(r), head: false });
    });
    return out;
}
function intApply(p, w) {
    let c = p.r.previousElementSibling;
    if (!(c && c.classList && c.classList.contains(CELL_CLASS))) {
        c = [...p.r.parentNode.children].find(e => e.classList && e.classList.contains(CELL_CLASS)) || document.createElement('div');
        c.className = CELL_CLASS;
        c.style.cssText = `display:flex;flex-direction:row;align-items:center;justify-content:flex-start;overflow:hidden;position:relative;`;
        c.style.flexGrow = '0';
        c.style.flexShrink = '0';
        c.style.flexBasis = `${f2(w)}px`;
        c.style.width = `${f2(w)}px`;
        c.style.minWidth = `${f2(w)}px`;
        c.style.height = '100%';
        p.r.parentNode.insertBefore(c, p.r);
        if (p.head) {
            c.style.alignSelf = 'stretch';
            c.style.justifyContent = 'center';
        }
    }
    if (p.a && !p.a._blBasis) {
        const b = parseFloat(window.getComputedStyle(p.a).flexBasis);
        const base = b > 0 ? b : 7.1111 * remPx();
        p.a._blBasis = p.a.style.flexBasis || '-';
        p.a.style.flexBasis = `${f2(Math.max(0, base - w))}px`;
    }
}
function colRevert(why) {
    for (const c of document.querySelectorAll('.' + CELL_CLASS)) {
        const box = c.querySelector('.' + COL_CLASS);
        if (box) box.remove();
        c.remove();
    }
    const h = listHead(), hp = h && headPair(h);
    if (hp) { unfixWidth(hp.a); unfixWidth(hp.r); }
    alignMemo = '';
    for (const p of intPairs()) if (p.a && p.a._blBasis) { p.a.style.flexBasis = p.a._blBasis == '-' ? '' : p.a._blBasis; p.a._blBasis = ''; }
    for (const b of document.querySelectorAll('.' + SORT_CLASS)) b.remove();
    if (intOn || why) { intOn = false; intWhy = why; badgeNote(`Colour column: overlay (${why})`); }
}
// 15.12. 23:55 (MrPantone's market: "Colour" sat left of the chips, the
// game's header columns are not above its row columns): the header's
// maturity, colour and rating boxes get fixed widths so each starts where
// its row cell starts; their sum stays, so the columns after them keep place
const ALIGN_PROPS = ['flexBasis', 'flexGrow', 'flexShrink', 'width', 'minWidth', 'maxWidth'];
function fixWidth(e, px) {
    if (!e._blAlign) e._blAlign = ALIGN_PROPS.map(k => e.style[k]);
    const v = `${f2(px)}px`;
    if (e.style.width == v && e.style.flexGrow == '0') return;
    e.style.flexGrow = '0'; e.style.flexShrink = '0';
    e.style.flexBasis = v; e.style.width = v; e.style.minWidth = v; e.style.maxWidth = v;
}
function unfixWidth(e) {
    if (!e || !e._blAlign) return;
    ALIGN_PROPS.forEach((k, i) => { e.style[k] = e._blAlign[i]; });
    e._blAlign = null;
}
let alignMemo = '';
function intAlign(hp, row) {
    const hc = hp.r.previousElementSibling, rc = row.r.previousElementSibling, next = nextGame(hp.r);
    if (!hasClass(hc, CELL_CLASS) || !hasClass(rc, CELL_CLASS) || !next) return;
    const R = e => e.getBoundingClientRect();
    const m0 = R(hp.a).left, end = R(next).left;
    const wm = R(rc).left - m0, wc = R(row.r).left - R(rc).left, wr = end - R(row.r).left;
    const memo = [wm, wc, wr].map(Math.round).join('/');
    if (wm < 30 || wc < 20 || wr < 24) {
        if (alignMemo != memo) { alignMemo = memo; badgeNote(`Colour header: not aligned (maturity ${Math.round(wm)}, colour ${Math.round(wc)}, rating ${Math.round(wr)} px)`); }
        return;
    }
    fixWidth(hp.a, wm); fixWidth(hc, wc); fixWidth(hp.r, wr);
    if (alignMemo != memo) { alignMemo = memo; badgeNote(`Colour header: aligned to the rows (maturity ${Math.round(wm)}, colour ${Math.round(wc)}, rating ${Math.round(wr)} px; header colour was at ${Math.round(R(hc).left)}, row at ${Math.round(R(rc).left)})`); }
}
// 15.12. 19:00 (MrPantone's log: storage measured with the market header and
// back): the page is the one the visible header belongs to
function headPage(head) {
    const t = head ? String(head.innerHTML.slice(0, 4000)) : '';
    return /AnimalMarketStorage_/.test(t) ? 'storage' : (/AnimalMarketMarket_/.test(t) ? 'market' : pageName());
}
function colIntegrate() {
    if (!(badgeOpts.colourStyle == 'column' || !badgeOpts.colourStyle)) return;
    const page = headPage(listHead());
    if (intTried == page && !intOn) return;   // failed (or being checked) on this page: overlay
    const pairs = intPairs();
    const hp = pairs.find(p => p.head);
    if (!hp || pairs.length < 2) { badgeNote(`Colour column: not yet (${page}: ${hp ? 'no rows' : 'no header pair'})`); return; }
    if (!hp.a || pairs.some(p => !p.a)) { intTried = page; colRevert('no maturity column before the rating'); return; }
    const w = INT_W * remPx();
    if (intOn && intTried == page) {
        for (const p of pairs) intApply(p, w);
        try { intAlign(hp, pairs.find(p => !p.head)); } catch (e) { badgeError(e, null); }
        return;
    }
    // first time on this page: measure, apply, check
    intTried = page;
    const row0 = pairs.find(p => !p.head);
    const rowEl = row0.r.parentNode;
    // 15.12. 18:52 (MrPantone: the header was still wrong; the check failed
    // every time and the overlay was shown): the game's header and row
    // columns are not equally offset (rating icon 66 px apart), so each
    // column is checked against itself: maturity and rating stay where they
    // were, header and row; our cells lie between them; widths unchanged
    const R = e => e.getBoundingClientRect();
    const at = () => ({ ha: R(hp.a).left, ra: R(row0.a).left, hr: R(hp.r).left, rr: R(row0.r).left, rw: R(rowEl).width, hw: R(hp.r.parentNode).width, hmw: R(hp.a).width, rmw: R(row0.a).width });
    const before = at();
    badgeNote(`Header DOM (${page}): ` + (() => { const box = hp.r.parentNode, cs = window.getComputedStyle(box); return `${cs.display} ${cs.flexDirection || ''} | ` + [...box.children].map(k => `${String(k.className || k.nodeName).split(/\s+/).slice(0, 3).join('.')}@${Math.round(R(k).left)}+${Math.round(R(k).width)}`).join(' '); })());
    for (const p of pairs) intApply(p, w);
    // 15.12. 19:00 (MrPantone's log: our cells measured 0-0 px, nothing had
    // moved yet): the engine lays out after this task, so the check runs a
    // moment later, on the layout it then has
    let tries = 0;
    const later = () => setTimeout(() => { try { intCheck(); } catch (e) { colRevert('error ' + String((e && e.message) || e)); } }, 200);
    later();
    function intCheck() {
    const hc0 = hp.r.previousElementSibling;
    if (tries++ < 3 && hc0 && hasClass(hc0, CELL_CLASS) && !R(hc0).width) { later(); return; }
    if (!document.body.contains(hp.r) || !document.body.contains(row0.r)) { intTried = ''; colRevert('rows rebuilt during the check'); return; }
    const now = at();
    const hc = hp.r.previousElementSibling, rc = row0.r.previousElementSibling;
    const miss = [];
    for (const k of ['rw', 'hw']) if (Math.abs(now[k] - before[k]) > 3) miss.push(`${k == 'rw' ? 'row width' : 'header width'} ${Math.round(now[k] - before[k])}`);
    for (const [k, n] of [['ha', 'maturity header'], ['ra', 'maturity row'], ['hr', 'rating header'], ['rr', 'rating row']])
        if (Math.abs(now[k] - before[k]) > 3) miss.push(`${n} moved ${Math.round(now[k] - before[k])}`);
    const between = (c, a, r, n) => {
        if (!c || !hasClass(c, CELL_CLASS)) { miss.push(n + ' missing'); return; }
        const cr = R(c), ar = Math.max(R(a).right, ...[...a.querySelectorAll('.ManagementListHeadingFilterButton_root')].map(e => R(e).right));
        if (cr.left < ar - 2 || cr.right > R(r).left + 2) miss.push(`${n} not between maturity and rating (${Math.round(cr.left)}-${Math.round(cr.right)}, maturity to ${Math.round(ar)}, rating from ${Math.round(R(r).left)})`);
        if (cr.width < w - 2) miss.push(`${n} only ${Math.round(cr.width)} px`);
    };
    between(hc, hp.a, hp.r, 'colour header');
    between(rc, row0.a, row0.r, 'colour row');
    if (miss.length) {
        const where = c => (c ? `${String(c.parentNode && c.parentNode.className || '?').split(/\s+/)[0]}[${[...c.parentNode.children].indexOf(c)}] ${Math.round(R(c).width)}x${Math.round(R(c).height)}` : 'none');
        const mw = e => `${e.style.flexBasis || '-'}/${Math.round(R(e).width)}px`;
        colRevert(miss.join(', ') + ` | tries ${tries} | header cell ${where(hc)} | row cell ${where(rc)} | maturity basis/width header ${mw(hp.a)} (was ${Math.round(before.hmw)}) row ${mw(row0.a)} (was ${Math.round(before.rmw)}) | header: ` + domPath(hp.a));
        return;
    }
    intOn = true;
    badgeNote(`Colour column: integrated (${page}, ${Math.round(w)} px)`);
    try { intAlign(hp, row0); } catch (e) { badgeError(e, null); }
    if (lastDecorate) try { decorate(...lastDecorate); } catch (e) { badgeError(e, null); }
    }
}
// 15.12. 18:14 (MrPantone's market: chips ran into the rating number): per row
// the free space from the end of the maturity text to the genetic rating icon
function prevGame(e) { let n = e && e.previousElementSibling; while (n && isOurNode(n)) n = n.previousElementSibling; return n; }
function rowSpan(row, geo) {
    // from the end of the maturity text to the genetic rating's icon
    const cell = row.querySelector('.MarketAnimalListItem_container.ratings');
    const mat = cell && prevGame(cell);
    if (cell && mat) {
        const icon = [...cell.children].filter(e => !isOurNode(e)).map(e => e.getBoundingClientRect()).filter(r => r.width > 0);
        const leaves = [...mat.querySelectorAll('*')].filter(e => !e.children.length && !isOurNode(e)).map(e => e.getBoundingClientRect()).filter(r => r.width > 0);
        const mr = mat.getBoundingClientRect();
        const x0 = (leaves.length ? Math.max(...leaves.map(r => r.right)) : mr.left + mr.width / 2) + 6;
        const x1 = (icon.length ? Math.min(...icon.map(r => r.left)) : cell.getBoundingClientRect().left) - 4;
        if (x1 - x0 >= 14) return { x: x0, w: x1 - x0 };
    }
    return geo ? { x: geo.x + 6, w: geo.w - 6 } : null;
}
// the figure of k chips in a w x h cell: chip size d, top-left of each chip,
// box size; 1 centred, 2 side by side, 3 a triangle, 4 a square, 5+ a circle
export function chipFigure(k, w, h) {
    // 15.12. 23:55 (MrPantone: could be larger): one 28 px, two 24 px side by
    // side, three and four overlap more (each up to 24 px), 5+ up to 22 px
    const at = [];
    let d;
    if (k <= 1) { d = Math.min(28, w, h); at.push([0, 0]); return { d, w: d, h: d, at }; }
    if (k == 2) {
        d = Math.min(24, h, (w - 2) / 2);
        at.push([0, 0], [d + 2, 0]);
        return { d, w: 2 * d + 2, h: d, at };
    }
    if (k == 3) {
        // the two below overlap the top one (rows 0.72 d apart, 0.86 d side by side)
        d = Math.min(24, h / 1.72, w / 1.86);
        at.push([d * 0.43, 0], [0, d * 0.72], [d * 0.86, d * 0.72]);
        return { d, w: d * 1.86, h: d * 1.72, at };
    }
    if (k == 4) {
        d = Math.min(24, h / 1.72, w / 1.72);
        const g = d * 0.72;
        at.push([0, 0], [g, 0], [0, g], [g, g]);
        return { d, w: d + g, h: d + g, at };
    }
    const S = Math.min(w, h), sn = Math.sin(Math.PI / k);
    d = Math.min(22, S * sn / (0.75 + sn));
    const R = (S - d) / 2;
    for (let i = 0; i < k; i++) {
        const a = -Math.PI / 2 + 2 * Math.PI * i / k;
        at.push([R + R * Math.cos(a), R + R * Math.sin(a)]);
    }
    return { d, w: S, h: S, at };
}
function paintColumn(row, geo, sp, cols, young) {
    let box = ourChild(row, COL_CLASS);
    if (!cols.length) { if (box) box.remove(); return; }
    const cell = intOn ? row.querySelector('.' + CELL_CLASS) : null;
    const span = cell ? { x: 0, w: cell.getBoundingClientRect().width - 4 } : rowSpan(row, geo);
    if (!span) { if (box) box.remove(); return; }
    // 15.12. 19:22 (MrPantone): the chips as a figure: 1 centred, 2 side by
    // side, 3 a triangle, 4 a square, 5+ on a circle; smaller (down to 10 px)
    // where the cell is too small, never clipped
    const li0 = row.querySelector('.MarketAnimalListItem_listRoot') || row;
    const H = Math.max(16, Math.min(56, li0.getBoundingClientRect().height * 0.85));
    const list = cols, fig = chipFigure(list.length, span.w, H);
    const key = JSON.stringify([list, fig]);
    if (!box) {
        box = document.createElement('div');
        box.className = COL_CLASS;
        box.style.cssText = 'position:absolute;z-index:4;pointer-events:none;';
    }
    if (box.dataset.k != key) {
        box.dataset.k = key;
        box.textContent = '';
        box.style.width = `${f2(fig.w)}px`;
        box.style.height = `${f2(fig.h)}px`;
        list.forEach(([col, shown, n, hid], i) => {
            const ch = ownChip(fig.d, col, shown, n, hid);
            ch.style.position = 'absolute';
            ch.style.left = `${f2(fig.at[i][0])}px`;
            ch.style.top = `${f2(fig.at[i][1])}px`;
            box.appendChild(ch);
        });
    }
    const d = fig.h;
    if (cell) {
        if (box.parentNode !== cell) { box.style.position = 'relative'; box.style.left = '0px'; box.style.top = '0px'; box.style.marginLeft = 'auto'; box.style.marginRight = 'auto'; box.style.flexShrink = '0'; cell.appendChild(box); }
        return;
    }
    if (box.style.position != 'absolute') box.style.position = 'absolute';
    if (box.parentNode !== row) row.appendChild(box);
    const ref = box.offsetParent || row, rr = ref.getBoundingClientRect();
    const li = row.querySelector('.MarketAnimalListItem_listRoot') || row, lr = li.getBoundingClientRect();
    const left = `${f2(span.x + Math.max(0, (span.w - fig.w) / 2) - rr.left - (ref.clientLeft || 0))}px`;
    const top = `${f2(lr.top + lr.height / 2 - d / 2 - rr.top - (ref.clientTop || 0))}px`;
    if (box.style.left != left) box.style.left = left;
    if (box.style.top != top) box.style.top = top;
}
// ---- 15.12. the animal's own chips (colourStyle 'chips'): ~1.05rem, dark
// 1 px outline for every colour; shows = filled, carries = donut with a
// light core
// 15.12. (MrPantone: white, cream and beige are not always told apart): the
// switch number in every chip; carried colours keep a wider light core for it
const CHIP_D = 19;   // 0.34 x the picture
// 15.12. (MrPantone: carrier numbers too small): carried colours are half
// chips, left half the colour, right half grey-brown (#857A6C, so a white
// carrier never looks like a full white chip); the number as large as on a
// full chip, dark with a light halo so it reads over both halves
const HALF = '#857A6C';
function chipNumber(box, n, bg, size, halo) {
    if (!(n > 0)) return;
    const t = document.createElement('div');
    t.style.cssText = `font-size:${f2(size)}px;font-weight:bold;line-height:${f2(size)}px;white-space:nowrap;`;
    if (halo) {
        const h = f2(halo);
        t.style.color = '#2B2B2B';
        t.style.textShadow = `${h}px 0 0 ${CREAM}, -${h}px 0 0 ${CREAM}, 0 ${h}px 0 ${CREAM}, 0 -${h}px 0 ${CREAM}`;
    }
    else t.style.color = lumOf(bg) > 0.55 ? '#2B2B2B' : '#FFFFFF';
    t.textContent = String(n);
    box.appendChild(t);
}
// 15.12. 18:04 (MrPantone's screenshot: the gradient half chip came out dark
// with a notch in the game): two half discs side by side, the number laid
// over both
function halfDisc(size, col) {
    const d = document.createElement('div');
    d.style.cssText = `position:relative;display:flex;flex-direction:row;flex-shrink:0;width:${f2(size)}px;height:${f2(size)}px;`;
    const r = size / 2;
    for (const [bg, rad] of [[col, `${f2(r)}px 0px 0px ${f2(r)}px`], [HALF, `0px ${f2(r)}px ${f2(r)}px 0px`]]) {
        const h = document.createElement('div');
        h.style.cssText = `width:${f2(r)}px;height:${f2(size)}px;`;
        h.style.borderRadius = rad;
        h.style.backgroundColor = bg;
        d.appendChild(h);
    }
    const o = document.createElement('div');
    o.style.cssText = `position:absolute;left:0px;top:0px;width:${f2(size)}px;height:${f2(size)}px;display:flex;align-items:center;justify-content:center;`;
    d.appendChild(o);
    d._num = o;
    return d;
}
// 15.12. 18:08 (MrPantone: chips look pixelated): every chip is an inline SVG
// (the engine draws SVG smoothly, small rounded divs jagged), drawn on a
// 40-unit grid and scaled down: soft shadow, the colour (carriers: left half
// colour, right half #857A6C), a dark outline at 70 %, a light highlight at
// the top left; the number is HTML laid over it
// 15.12. 18:14 (MrPantone's market screenshot: carriers came out as full
// chips): the engine drew no arc paths, so the left half is a polygon
const HALF_PTS = (() => { const a = []; for (let i = 0; i <= 24; i++) { const t = Math.PI / 2 + Math.PI * i / 24; a.push(`${(20 + 17 * Math.cos(t)).toFixed(2)},${(20 - 17 * Math.sin(t)).toFixed(2)}`); } return a.join(' '); })();
// 15.12. 19:19 (MrPantone: without the outline?): no dark outline; shows get
// a soft shadow of two plain circles (Coherent may ignore SVG filters).
// Very light colours (white, leucistic, cream) keep a very fine grey outline
// so they do not vanish on the beige rows. Carriers: a lighter disc without
// shadow, number at 60 % (ownChip). A hidden AA (a lower AA covers it)
// keeps a dashed outline (4 dashes), light dashes on dark colours. A gloss
// highlight (an ellipse, no arcs) on every chip, fainter on carriers
// 15.12. 19:27 (MrPantone chose spot and edge): a thin light crescent along
// the top edge, as a polygon (the game draws no SVG arcs)
const EDGE_PTS = (() => {
    const a = [];
    for (let i = 0; i <= 16; i++) { const t = (200 + 140 * i / 16) * Math.PI / 180; a.push(`${(20 + 16.9 * Math.cos(t)).toFixed(2)},${(20 + 16.9 * Math.sin(t)).toFixed(2)}`); }
    for (let i = 16; i >= 0; i--) { const t = (205 + 130 * i / 16) * Math.PI / 180; a.push(`${(20 + 15.2 * Math.cos(t)).toFixed(2)},${(21.9 + 15.2 * Math.sin(t)).toFixed(2)}`); }
    return a.join(' ');
})();
function chipSvg(col, shown, hid) {
    const L = lumOf(col);
    const dash = shown && hid ? `<circle cx="20" cy="20" r="17.3" fill="none" stroke="${L < 0.35 ? '#F4F1EA' : '#2B2B2B'}" stroke-dasharray="18 9.2" stroke-width="2.6"/>` : '';
    const fine = L > 0.7 && !dash ? '<circle cx="20" cy="20" r="17.7" fill="none" stroke="#8A8580" stroke-width="1.2"/>' : '';
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 40" width="100%" height="100%">'
        + (shown ? '<circle cx="20" cy="21" r="19.2" fill="#000000" fill-opacity="0.18"/><circle cx="20" cy="20.5" r="18.8" fill="#000000" fill-opacity="0.22"/>' : '')
        + `<circle cx="20" cy="20" r="18.3" fill="${col}"${shown ? '' : ' fill-opacity="0.75"'}/>` + fine + dash
        + `<ellipse cx="14" cy="12.5" rx="7.5" ry="4.6" fill="#FFFFFF" fill-opacity="${shown ? 0.35 : 0.2}" transform="rotate(-32 14 12.5)"/>`
        + `<polygon points="${EDGE_PTS}" fill="#FFFFFF" fill-opacity="${shown ? 0.55 : 0.35}"/></svg>`;
}
function mixHex(a, b) {
    const h = x => { const m = String(x).match(/^#?([0-9a-f]{6})$/i); return m ? [0, 2, 4].map(i => parseInt(m[1].substr(i, 2), 16)) : [128, 128, 128]; };
    const p = h(a), q = h(b);
    return '#' + p.map((v, i) => Math.round((v + q[i]) / 2).toString(16).padStart(2, '0')).join('');
}
function ownChip(d, col, shown, n, hid = false) {
    const o = document.createElement('div');
    o.style.cssText = `position:relative;flex-shrink:0;width:${f2(d)}px;height:${f2(d)}px;`;
    o.innerHTML = chipSvg(col, shown, hid);
    const t = document.createElement('div');
    t.style.cssText = `position:absolute;left:0px;top:0px;width:${f2(d)}px;height:${f2(d)}px;display:flex;align-items:center;justify-content:center;`;
    chipNumber(t, n, col, d * 0.58, 0);
    if (!shown) t.style.opacity = '0.6';
    o.appendChild(t);
    return o;
}
// the breeding badge: one text node, or (partner with colours) the text up
// to the partner's name, its chips and the rest, side by side
function paintBadge(badge, on) {
    const t = on && badge.dataset.long ? badge.dataset.long : (badge.dataset.short || '');
    const c = badge._colour, split = Number(badge.dataset.split || -1);
    const chips = c && c.partner && split > 0 && !(on && badge.dataset.long) ? colourList(c.species, c.partner) : [];
    // 15.12. 18:08 (MrPantone: the young back into the breeding badge): after
    // the badge's text an arrow and the young's chips with their shares
    const young = c && c.young && c.young.length && split > 0 && !(on && badge.dataset.long) ? c.young : [];
    if (!chips.length && !young.length) {
        if (badge._pk) { badge._pk = ''; badge.style.display = 'block'; badge.textContent = ''; }
        if (badge.textContent != t || badge.childNodes.length > 1) badge.textContent = t;
        return;
    }
    const key = t + '|' + JSON.stringify(chips) + '|' + JSON.stringify(young);
    if (badge._pk == key && badge.childNodes.length >= 3) return;
    badge._pk = key;
    badge.textContent = '';
    badge.style.display = 'flex';
    badge.style.flexDirection = 'row';
    badge.style.alignItems = 'center';
    const part = s => { const d = document.createElement('div'); d.style.whiteSpace = 'nowrap'; d.textContent = s; return d; };
    const box = document.createElement('div');
    box.className = PCHIPS_CLASS;
    box.style.cssText = 'display:flex;flex-direction:row;align-items:center;padding:0 0 0 3px;';
    chips.forEach(([col, shown, n, hid]) => { const ch = partnerChip(col, shown, n, hid); ch.style.marginRight = '1.4px'; box.appendChild(ch); });
    badge.appendChild(part(t.slice(0, split)));
    badge.appendChild(box);
    badge.appendChild(part(t.slice(split)));
    if (young.length) {
        const yb = document.createElement('div');
        yb.className = PCHIPS_CLASS;
        yb.style.cssText = 'display:flex;flex-direction:row;align-items:center;padding:0 0 0 4px;';
        yb.appendChild(part('\u2192 '));
        young.forEach((y, i) => {
            const ch = ownChip(15, chipColour(c.species, y.col, '')[0], true, y.col);
            ch.style.marginLeft = '2px';
            yb.appendChild(ch);
            yb.appendChild(part(` ${y.pct} %${i < young.length - 1 ? ' ' : ''}`));
        });
        badge.appendChild(yb);
    }
}

// ---- the long text for the hover badge:
// "Tier zeigt 2 Blau × Banalandju trägt 2 Blau → Junge: 50 % 2 Blau, 13 % 3 Gelb"
// (15.12., MrPantone: with the switch numbers)
function sideText(sp, x) {
    if (!x || x.unknown && !x.vis) return '?';
    const w = ns => ns.slice().sort((p, q) => p - q).map(n => `${n} ${colourWord(sp, n, x.vis)}`).join(', ');
    const parts = [];
    if (x.shows.length) {
        const sh = x.shows.slice().sort((p, q) => p - q);
        parts.push(`${tx('zeigt')} ${w(sh.slice(0, 1))}` + (sh.length > 1 ? `, ${w(sh.slice(1))} ${tx('verdeckt')}` : ''));
    }
    else if (x.vis) parts.push(`${tx('zeigt')} ${colourWord(sp, 0, x.vis)}`);
    if (x.carries.length) parts.push(`${tx('trägt')} ${w(x.carries)}`);
    return parts.join(` ${tx('und')} `) || tx('ohne Farbe');
}
function longText(c) {
    const sp = c.species;
    let t = txl`Tier ${sideText(sp, c.me)}`;
    if (!c.partner) return t;
    t += ` × ${c.partnerName || ''} ${sideText(sp, c.partner)}`;
    if (c.young) t += ` → ${tx('Junge')}: ` + (c.young.length ? c.young.map(y => `${y.pct} % ${y.col} ${colourWord(sp, y.col)}`).join(', ') : tx('keine Farbe'));
    return t;
}

const ourChild = (row, cls) => row.querySelector('.' + cls);
function dropColour(row) {
    for (const cls of [RING_CLASS, YOUNG_CLASS, YOUNG_BACK_CLASS, HOVER_CLASS, COL_CLASS]) { const n = ourChild(row, cls); if (n) n.remove(); }
}
// ring, young badge and hover badge of a row
function paintColour(row, badge, on) {
    const c = badge._colour;
    if (!c) { dropColour(row); return; }
    // 15.12. 18:06 (MrPantone: a column of our own instead of hanging on to
    // another): an overlay column, no cell in the game's layout: our box sits
    // in the row at the x of the widest free gap between the game's header
    // cells; the game's own cells stay untouched
    const geo = badgeOpts.colourStyle == 'column' || !badgeOpts.colourStyle ? (intOn ? { x: 0, w: 0 } : colGeometry()) : null;
    if (geo) {
        for (const cls of [RING_CLASS, YOUNG_CLASS, YOUNG_BACK_CLASS]) { const n = ourChild(row, cls); if (n) n.remove(); }
        paintColumn(row, geo, c.species, colourList(c.species, c.me), []);   // young: in the breeding badge
    }
    else {
        { const n = ourChild(row, COL_CLASS); if (n) n.remove(); }
    const p = portraitOf(row);
    const sp = c.species, cols = colourList(sp, c.me), young = [];   // 18:27: the young only in the breeding badge
    const style = badgeOpts.colourStyle == 'ring' ? 'ring' : 'chips';   // 'column' without its cell: chips
    let ring = ourChild(row, RING_CLASS), back = ourChild(row, YOUNG_BACK_CLASS), front = ourChild(row, YOUNG_CLASS);
    if (!cols.length && ring) { ring.remove(); ring = null; }
    if (cols.length && !ring) {
        ring = document.createElement('div');
        ring.className = RING_CLASS;
        ring.style.cssText = 'position:absolute;pointer-events:none;opacity:0;';
        ring.style.zIndex = Z.ring;
    }
    if (ring) {
        const key = JSON.stringify(cols);
        if (ring.dataset.k != key || ring.dataset.s != style) {
            ring.dataset.k = key;
            ring.dataset.s = style;
            // 15.12. (MrPantone: market chips only flashed on hover): a moved
            // badge (live offers re-render every second) clears the key to
            // repaint; the chips must then be built again, not left empty
            if (style == 'ring') ring.innerHTML = ringSvg(cols);
            else { ring.textContent = ''; ring.dataset.c = ''; ring.style.display = 'flex'; ring.style.flexDirection = 'row'; ring.style.alignItems = 'center'; }
        }
    }
    // the young badge: starts 14 px right of the picture's centre, its
    // middle 26 px below it; none when the young get no colour
    const kk = row._k || 1, yh = YOUNG_H * kk;
    const ykey = JSON.stringify(young) + '|' + f2(kk);
    if (!young.length || !back || !front || front.dataset.k != ykey) {
        if (back) back.remove();
        if (front) front.remove();
        back = front = null;
        if (young.length) {
            back = youngLayer(YOUNG_BACK_CLASS, sp, young, true, yh);
            front = youngLayer(YOUNG_CLASS, sp, young, false, yh);
            front.dataset.k = ykey;
            back.style.opacity = '0';
            front.style.opacity = '0';
            back.style.zIndex = Z.back;
            front.style.zIndex = Z.front;
        }
    }
    // young background, ring, young chips: behind the game's badges
    if (p && p.parentNode) afterPicture(p, [back, ring, front]);
    const mine = ring || front;
    const pc = mine && p ? picCentre(row, p, mine.offsetParent || p.offsetParent || p.parentNode) : null;
    if (mine && !pc) {
        // no layout yet (new page): try again in a moment
        if ((row._colTries = (row._colTries || 0) + 1) < 8) setTimeout(() => { if (badge.parentElement) refreshRow(row); }, 60);
    }
    else if (pc) {
        row._colTries = 0;
        // young badge built for another picture size: again at this size
        if (Math.abs(pc.k - kk) > 0.02) { row._k = pc.k; if (young.length) setTimeout(() => { if (badge.parentElement) refreshRow(row); }, 0); }
        // young badge: in ring style 14 px right of the picture's centre and
        // 26 px below it; with chips it grows out of the last chip
        let yx = pc.x + 14 * pc.k, ymid = pc.y + 26 * pc.k;
        if (ring && style == 'ring') {
            const size = RING.box * pc.k;
            ring.style.width = `${f2(size)}px`;
            ring.style.height = `${f2(size)}px`;
            ring.style.left = `${f2(pc.x - size / 2)}px`;
            ring.style.top = `${f2(pc.y - size / 2)}px`;
            ring.style.opacity = '1';
        }
        else if (ring) {
            // chips: the first one centred on the sticker's edge at its
            // bottom right (45 deg), more to the right, overlapping from 3 on
            const d = CHIP_D * pc.k, step = cols.length >= 3 ? d * 0.72 : d + 1;
            const key = `${f2(d)}|${ring.dataset.k}`;
            if (ring.dataset.c != key) {
                ring.dataset.c = key;
                ring.textContent = '';
                cols.forEach(([col, shown, n], i) => {
                    const ch = ownChip(d, col, shown, n);
                    if (i) ch.style.marginLeft = `${f2(step - d)}px`;
                    ring.appendChild(ch);
                });
            }
            const w = d + step * (cols.length - 1);
            const cx = pc.x + pc.r * Math.SQRT1_2, cy = pc.y + pc.r * Math.SQRT1_2;
            ring.style.width = `${f2(w)}px`;
            ring.style.height = `${f2(d)}px`;
            ring.style.left = `${f2(cx - d / 2)}px`;
            ring.style.top = `${f2(cy - d / 2)}px`;
            ring.style.opacity = '1';
            yx = cx - d / 2 + w + 2;
            ymid = cy;
        }
        for (const n of [back, front]) {
            if (!n) continue;
            n.style.left = `${f2(yx)}px`;
            n.style.top = `${f2(ymid - yh / 2)}px`;
            n.style.opacity = '1';
        }
    }
    }
    // the hover badge: right of the breeding badge, same height, font and
    // rounding, PZ2 pink with white text; one text node
    let hv = ourChild(row, HOVER_CLASS);
    if (!on || badge.style.display == 'none') { if (hv) hv.style.display = 'none'; return; }
    if (!hv) {
        hv = document.createElement('div');
        hv.className = HOVER_CLASS;
        hv.style.cssText = 'position:absolute;z-index:5;padding:0 7px;border-radius:8px;box-sizing:border-box;'
            + 'font-weight:bold;pointer-events:none;white-space:nowrap;';
        hv.style.backgroundColor = '#E77B98';
        hv.style.color = '#FFFFFF';
        row.appendChild(hv);
    }
    const t = longText(c);
    if (hv.textContent != t) hv.textContent = t;
    hv.style.display = 'block';
    hv.style.top = badge.style.top;
    hv.style.fontSize = badge.style.fontSize;
    placeHover(hv, badge, 0);
}
// 06.12. (MrPantone: on a new page the colour badge first lay over the
// breeding badge): right after a text change the breeding badge has no width
// yet; stay invisible until it has, then sit right of it (and again a moment
// later, when the game's layout has settled)
function placeHover(hv, badge, n) {
    const w = badge.offsetWidth || 0, h = badge.offsetHeight || 0;
    if (w > 0) {
        hv.style.left = `${(badge.offsetLeft || 86) + w + 4}px`;
        if (h > 0) { hv.style.height = `${h}px`; hv.style.lineHeight = `${h}px`; }
        hv.style.opacity = '1';
    }
    else hv.style.opacity = '0';
    if (n < 6 && (w <= 0 || n < 2)) setTimeout(() => { if (hv.parentElement && hv.style.display != 'none') placeHover(hv, badge, n + 1); }, w <= 0 ? 40 : 120);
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
        document.querySelectorAll('.' + BADGE_CLASS).forEach(b => { if (b.dataset.sel == '1') { const r = rowOf(b); if (r != old && r != row) refreshRow(r); } });
    };
    // the game's UI engine: mouseover is not sure to come, mousemove is
    document.addEventListener('mouseover', onMove, true);
    document.addEventListener('mousemove', onMove, true);
    // a click selects or deselects rows: mark the badges a moment later
    document.addEventListener('click', () => { setTimeout(markSelected, 60); setTimeout(markSelected, 300); }, true);
}

// 14.12.: Coherent rejects ':checked' in selectors (threw 'Invalid CSS selector')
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
// them), kept on the badge; paintBadge puts one of them in as plain text.
// 06.12.: hidden spans or block lines inside the badge broke the game's UI
// (empty badge, wrapped lines), so the badge holds one text node only (or,
// 14.12., three nowrap parts side by side: text, partner chips, text).
function fill(badge, text, split = -1) {
    const t = String(text);
    badge.dataset.short = t.replace(new RegExp(MORPH_ON + '[^' + MORPH_OFF + ']*' + MORPH_OFF, 'g'), '');
    const long = t.split(MORPH_ON).join('').split(MORPH_OFF).join('');
    badge.dataset.long = long != badge.dataset.short ? long : '';
    badge.dataset.split = String(split);
    badge._pk = '#';
    paintBadge(badge, false);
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
            else if (n.nodeType == 1 && !isOurClass(n)) walk(n);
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
// a note for the page's log, once per text
function badgeNote(msg) {
    if (errSeen.has(msg)) return;
    errSeen.add(msg);
    try { if (errLog) errLog(msg); else console.log(msg); } catch (x) { /* nothing more to do */ }
}
function badgeError(e, l) {
    const msg = String((e && e.message) || e);
    if (errSeen.has(msg)) return;
    errSeen.add(msg);
    const line = `Badge-Fehler (${(l && l.species) || '?'} ${(l && l.name) || ''}): ${msg} | ${String((e && e.stack) || '').split(String.fromCharCode(10)).slice(0, 3).join(' < ')}`;
    try { if (errLog) errLog(line); else console.error(line); } catch (x) { /* nothing more to do */ }
}
let lastDecorate = null;
export function decorate(listings, pick = badgeFor) {
    if (!listings.length) return;
    lastDecorate = [listings, pick];
    ensureStyle();
    try { colIntegrate(); } catch (e) { badgeError(e, null); colRevert('error ' + String((e && e.message) || e)); }
    // longest names first, so "Ali" does not match the row of "Alina"
    const byName = listings.filter(x => x.name).sort((a, b) => b.name.length - a.name.length);
    const taken = new Set();
    document.querySelectorAll(ROW_SELECTOR).forEach(row => {
        let l = null;
        try { l = listingOfRow(row, byName, taken); } catch (e) { l = null; }
        // 15.12. 19:09 (MrPantone: Pim's chip, earlier his badge, came and went
        // with the hover): a hovered or selected live offer briefly fails the
        // gene-value match; the row keeps its last listing while it still
        // shows that animal's name and species and the listing is still offered
        if (l) row._bl = l;
        else if (row._bl) {
            const p = row._bl, o = listings.find(x => x === p || (p.id != null && x.id === p.id && x.source == p.source && x.name == p.name));
            const t = o && !(taken && taken.has(o)) ? rowText(row).toLowerCase() : '';
            if (t && t.includes(String(o.name).toLowerCase()) && t.includes(String(speciesLabel(o.species)).toLowerCase())) { l = o; if (taken) taken.add(o); }
        }
        let badge = row.querySelector('.' + BADGE_CLASS);
        const off = l && badgeOpts[l.source] === false;
        if (!l || off) {
            if (badge) badge.remove();
            dropColour(row);
            return;
        }
        // 14.12. (MrPantone: no badges at all): one row's error no longer
        // stops the others; logged once per message
        let b = null;
        try { b = pick(l); }
        catch (e) { badgeError(e, l); return; }
        if (!b) return;
        if (b.hide) {
            if (badge) badge.remove();
            dropColour(row);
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
        badge._colour = b.colour || null;
        // 15.12. (MrPantone: warthogs with a full chip although the game shows no
        // morph): note every such row once, with what the game sent
        if (b.colour && b.colour.me && b.colour.me.shows.length && (!b.colour.me.vis || l.morph === undefined || !/_ColourMorph\d/i.test(String(l.morph))))
            badgeNote(`Colour: ${b.colour.me.vis ? 'shows by text' : 'genes say shows, row text plain'} | ${l.species || '?'} ${l.name || '?'} | shows ${b.colour.me.shows.join(',')} carries ${b.colour.me.carries.join(',') || '-'} | vis=${b.colour.me.vis || '-'} | morph=${l.morph === undefined ? 'unknown' : JSON.stringify(l.morph)}`);
        const tk = b.text + '|' + (b.split == null ? -1 : b.split);
        if (badge.dataset.t != tk) { badge.dataset.t = tk; fill(badge, b.text, b.split == null ? -1 : b.split); }
        else if (moved) { badge.textContent = ''; badge._pk = '#'; paintBadge(badge, false); }
        if (moved) { const ring = ourChild(row, RING_CLASS); if (ring) ring.dataset.k = ''; }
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
        try { refreshRow(row); } catch (e) { badgeError(e, l); }
    });
    try { markSelected(); } catch (e) { badgeError(e, null); }
    try { colourSort(); } catch (e) { badgeError(e, null); }
}

// the list's text without our badges: a new signature = new rows to read
export function rowSignature() {
    return [...document.querySelectorAll(ROW_SELECTOR)].map(rowText).join('|');
}

// ---- 15.12. 18:02 (MrPantone, decision card: a click on the colour column's
// header sorts the visible rows): opt-in, a small "Farbe" button in the
// ratings column header. On: each row's outer element gets only the style
// property 'order' (no DOM moves): shows a colour (by switch), then carries
// one, then none, else the game's order. Checked once: the rows' container
// must be flex and a row must really move, else everything is undone and
// logged. Off again on the next click, another header click, a new set of
// rows (page or filter) or when the check fails.
let sortOn = false, sortRows = '', sortLeft = [];
const rowsKey = rows => rows.map(r => { const b = r.querySelector('.' + BADGE_CLASS); return b ? b.dataset.t || '' : ''; }).sort().join('|');
function outerOf(row) {
    let el = row;
    while (el.parentElement && el.parentElement.querySelectorAll(ROW_SELECTOR).length == 1) el = el.parentElement;
    return el;
}
function sortRank(row) {
    const b = row.querySelector('.' + BADGE_CLASS), c = b && b._colour && b._colour.me;
    if (!c || c.unknown && !c.vis) return 300;
    if (c.shows && c.shows.length) return Math.min(...c.shows);
    if (c.carries && c.carries.length) return 100 + Math.min(...c.carries);
    return 200;
}
function sortOff(why) {
    for (const el of sortLeft) if (el.style.order) el.style.order = '';
    sortLeft = [];
    if (sortOn && why) badgeNote(`Colour sort: off (${why})`);
    sortOn = false;
    sortButtonState();
}
function sortButtonState() {
    const btn = document.querySelector('.' + SORT_CLASS);
    if (!btn) return;
    const t = tx('Farbe') + (sortOn ? ' \u25BC' : '');
    if (btn.textContent != t) btn.textContent = t;
    btn.style.color = sortOn ? '#E05A82' : '#5A5048';
}
function sortApply(rows, check) {
    const outs = rows.map(outerOf);
    const box = outs[0] && outs[0].parentElement;
    if (!box || outs.some(o => o.parentElement !== box)) return 'rows in different containers';
    const disp = (window.getComputedStyle(box).display || '');
    if (check && !/flex/.test(disp)) return `container is ${disp || 'unknown'}, not flex`;
    const want = rows.map((r, i) => [sortRank(r) * 1000 + i, i]).sort((a, b) => a[0] - b[0]);
    const before = check ? outs.map(o => o.getBoundingClientRect().top) : null;
    want.forEach(([, i], pos) => { const v = String(pos + 1); if (outs[i].style.order != v) outs[i].style.order = v; });
    sortLeft = outs;
    if (check) {
        const moved = want.some(([, i], pos) => pos != i);
        const after = outs.map(o => o.getBoundingClientRect().top);
        if (moved && after.every((t, i) => Math.abs(t - before[i]) < 0.5)) return 'order has no effect';
    }
    return '';
}
function colourSort() {
    const lh = listHead();
    const hcell = intOn && lh ? lh.querySelector('.' + CELL_CLASS) : null;
    const geo = hcell ? null : ((badgeOpts.colourStyle == 'column' || !badgeOpts.colourStyle) ? colGeometry() : null);
    const head = hcell || (geo ? lh : document.querySelector('.ratingsTab'));
    if (head && !head.querySelector('.' + SORT_CLASS)) {
        const btn = document.createElement('div');
        btn.className = SORT_CLASS;
        btn.style.cssText = 'display:inline-block;margin:0px;padding:0px 2px;font-size:13px;font-weight:bold;line-height:15px;white-space:nowrap;cursor:pointer;';
        btn.addEventListener('click', e => {
            e.stopPropagation();
            e.preventDefault();
            if (sortOn) { sortOff('click'); return; }
            const rows = [...document.querySelectorAll(ROW_SELECTOR)];
            const why = rows.length > 1 ? sortApply(rows, true) : 'no rows';
            if (why) { sortOn = true; sortOff(''); badgeNote(`Colour sort: not possible (${why})`); return; }
            sortOn = true;
            sortRows = rowsKey(rows);
            badgeNote('Colour sort: on');
            sortButtonState();
        });
        if (geo) btn.style.position = 'absolute';
        else btn.style.position = 'relative';
        btn.style.zIndex = '4';
        head.appendChild(btn);
        // another header (the game's own sort) ends ours
        const bar = head.parentElement;
        if (bar && !bar._blSort) {
            bar._blSort = true;
            bar.addEventListener('click', e => { if (sortOn && !isOurNode(e.target)) sortOff('game column sort'); }, true);
        }
    }
    // 15.12. 18:14 (MrPantone: "Colour" twice): only the label in this header
    for (const o of document.querySelectorAll('.' + SORT_CLASS)) if (!head || o.parentNode !== head) { o.remove(); badgeNote('Colour header: second copy removed'); }
    sortButtonState();
    const btn = head && head.querySelector('.' + SORT_CLASS);
    if (btn && geo) {
        // the header label 'Farbe' at our column's x, vertically centred
        const ref = btn.offsetParent || head, rr = ref.getBoundingClientRect(), hr = head.getBoundingClientRect();
        const left = `${f2(geo.x + 6 - rr.left)}px`, top = `${f2(hr.top + hr.height / 2 - 7.5 - rr.top)}px`;
        if (btn.style.left != left) btn.style.left = left;
        if (btn.style.top != top) btn.style.top = top;
    }
    if (!sortOn) return;
    const rows = [...document.querySelectorAll(ROW_SELECTOR)];
    if (!rows.length || rowsKey(rows) != sortRows) { sortOff('new page or filter'); return; }
    if (sortApply(rows, false)) sortOff('rows rebuilt');
}

