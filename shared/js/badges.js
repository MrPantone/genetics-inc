// Shared badges in the game's market / storage list (BreedLab and Genetics Inc.).
// Each row of the game's list gets a small badge in the game's style:
// "Zucht 82% - Rufus, Wolf Nord | Seller | zeigt Farbe 1" or, without a
// partner, the gene average. Moved out of market.js 06.12.
import { GENES, geneValue, locusValue, scoreOpts } from './genetics.js';
import { speciesLabel, isCash, onMarketScreen, onStorageScreen, val, plain } from './gameui.js';
import { fertileShare, placeOf } from './bestmatch.js';
import { colourBadgeData, chipColour, colourWord, MORPH_ON, MORPH_OFF, takeColourChecks } from './colour.js';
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
        if (colour) { colour.partnerName = l.best.m.name; colour.animalName = l.name; }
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
export const FILT_CLASS = 'BL_colourFilter';
const OUR_CLASSES = [BADGE_CLASS, RING_CLASS, YOUNG_CLASS, YOUNG_BACK_CLASS, HOVER_CLASS, PCHIPS_CLASS, COL_CLASS, SORT_CLASS, FILT_CLASS];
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
export function colourList(sp, x) {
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
    if (gapOn) {
        const p = intPairs().find(q => !q.head && q.a);
        const g = p && gapGeo(p);
        if (g) { geoMemo = g; return g; }
    }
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
// ---- 15.12. 18:16 (MrPantone: a column of our own inside the table): our
// column between maturity and the genetic rating, INT_W wide (see gapSet)
const INT_W = 7.5;   // 18:26 (MrPantone: springboks with 4 colours were cramped); 23:55 larger chips; 16.12. 00:50 more room
// 16.12. 00:50 (MrPantone: maturity and appeal a bit narrower, more room for
// the colours): both get a fixed width, header and rows alike
const MAT_W = 7.5, APP_W = 6.5;
function remPx() { return parseFloat(window.getComputedStyle(document.documentElement).fontSize) || 18; }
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
// 16.12. 00:05 (MrPantone's log: with a cell of our own in the game's flex
// rows maturity collapsed 140 -> 39 px and the game re-sorted our row cell
// away): no node of ours in the game's rows any more. The maturity box gets
// a right margin of our column's width (header and every row, shrink off),
// so the game's flex layout makes the room itself; our chips and the header
// label sit absolutely in that gap
let gapMemo = '';
// 16.12. 00:13 (MrPantone: the chips start small and grow a moment later): the
// engine lays out after our task, so a fresh row still measures its old gap;
// sizes come from the known column width, and the rows are painted once more
// after the layout
let gapLater = 0, labelWait = false;
function gapSet(e, w, head) {
    // 16.12. 00:24 (MrPantone: the header label also starts elsewhere): a new
    // header hides our label until the rows are laid out
    if (!e._blGap && head) labelWait = true;
    if (!e._blGap && !gapLater) gapLater = setTimeout(() => { gapLater = 0; geoAt = 0; labelWait = false; if (lastDecorate) try { decorate(...lastDecorate); } catch (x) { badgeError(x, null); } }, 150);
    if (!e._blGap) e._blGap = [e.style.marginRight || '-', e.style.flexShrink || '-'];
    const v = `${f2(w)}px`;
    if (e.style.marginRight != v) e.style.marginRight = v;
    if (e.style.flexShrink != '0') e.style.flexShrink = '0';
}
function gapUnset(e) {
    if (!e || !e._blGap) return;
    e.style.marginRight = e._blGap[0] == '-' ? '' : e._blGap[0];
    e.style.flexShrink = e._blGap[1] == '-' ? '' : e._blGap[1];
    e._blGap = null;
}
const FIX_PROPS = ['flexBasis', 'flexGrow', 'flexShrink', 'width', 'minWidth', 'maxWidth'];
function fixW(e, px) {
    if (!e) return;
    if (!e._blFix) e._blFix = FIX_PROPS.map(k => e.style[k]);
    const v = `${f2(px)}px`;
    if (e.style.width == v) return;
    e.style.flexGrow = '0'; e.style.flexShrink = '0';
    e.style.flexBasis = v; e.style.width = v; e.style.minWidth = v; e.style.maxWidth = v;
}
function unfixW(e) {
    if (!e || !e._blFix) return;
    FIX_PROPS.forEach((k, i) => { e.style[k] = e._blFix[i]; });
    e._blFix = null;
}
function nextGame(e) { let n = e && e.nextElementSibling; while (n && isOurNode(n)) n = n.nextElementSibling; return n; }
let gapOn = false;
function colRevert(why) {
    for (const p of intPairs()) { gapUnset(p.a); unfixW(p.a); unfixW(nextGame(p.r)); }
    if (gapOn || why) { gapOn = false; badgeNote(`Colour column: overlay (${why})`); }
}
// 15.12. 19:00 (MrPantone's log: storage measured with the market header and
// back): the page is the one the visible header belongs to
function headPage(head) {
    const t = head ? String(head.innerHTML.slice(0, 4000)) : '';
    return /AnimalMarketStorage_/.test(t) ? 'storage' : (/AnimalMarketMarket_/.test(t) ? 'market' : pageName());
}
function colIntegrate() {
    if (!(badgeOpts.colourStyle == 'column' || !badgeOpts.colourStyle)) { if (gapOn) colRevert('column style off'); return; }
    const pairs = intPairs();
    const hp = pairs.find(p => p.head), row0 = pairs.find(p => !p.head);
    if (!hp || !row0 || !hp.a || !row0.a) return;
    const w = INT_W * remPx();
    const R = e => e.getBoundingClientRect();
    const before = `${Math.round(R(hp.a).width)}/${Math.round(R(row0.a).width)}`;
    const rem = remPx();
    for (const p of pairs) if (p.a) { fixW(p.a, MAT_W * rem); fixW(nextGame(p.r), APP_W * rem); gapSet(p.a, w, p.head); }
    gapOn = true;
    geoAt = 0;
    try { alignLog(hp, row0); } catch (e) { /* diagnosis only */ }
    const g = gapGeo(row0);
    const memo = `${headPage(listHead())} ${Math.round(w)} ${g ? Math.round(g.w) : '-'}`;
    if (memo != gapMemo) {
        gapMemo = memo;
        badgeNote(`Colour column: gap after maturity (${headPage(listHead())}, ${Math.round(w)} px; maturity header/row was ${before}, now ${Math.round(R(hp.a).width)}/${Math.round(R(row0.a).width)} px; gap in the row ${g ? `${Math.round(g.x)}+${Math.round(g.w)}` : 'none'}; rating header at ${Math.round(R(hp.r).left)}, row at ${Math.round(R(row0.r).left)})`);
    }
}
// the free gap in a row: from the maturity box's end to the rating box
// 16.12. 01:43 (MrPantone: 'Spalten verschoben!'): once per screen and width,
// every header cell and every cell of the first row, left/width and class,
// so header and row columns can be compared one by one
let alignMemo = '';
function alignLog(hp, row0) {
    // every child (ours marked *) and, one level down, the first visible
    // content (icon or text) of each, so a shift inside a cell shows too
    const cells = box => [...box.children].map(e => {
        const r = e.getBoundingClientRect(), c = String(e.className || '').split(' ').filter(x => !/^(hovered|hover|toggled|focused)$/.test(x)).slice(0, 2).join('.');
        let inner = '';
        const k = [...e.querySelectorAll('*')].find(x => { const q = x.getBoundingClientRect(); return q.width > 2 && q.width < r.width - 4 && !x.children.length; });
        if (k) { const q = k.getBoundingClientRect(); inner = ` [${Math.round(q.left)}+${Math.round(q.width)}]`; }
        return `${isOurNode(e) ? '*' : ''}${c || e.tagName}@${Math.round(r.left)}+${Math.round(r.width)}${inner}`;
    });
    const hb = hp.a.parentNode, rb = row0.a.parentNode;
    if (!hb || !rb) return;
    const key = headPage(listHead()) + ' ' + Math.round(hb.getBoundingClientRect().width);
    if (key == alignMemo) return;
    alignMemo = key;
    setTimeout(() => {
        // the log cuts long lines: four cells a line
        const out = (what, cs) => { for (let i = 0; i < cs.length; i += 4) badgeNote(`Columns ${what} (${headPage(listHead())}) ${i / 4 + 1}: ${cs.slice(i, i + 4).join(' | ')}`); };
        out('header', cells(hb));
        out('row', cells(rb).filter(x => !/portrait|newTag|Sticker|labelContainer/i.test(x)));
    }, 400);
}
function gapGeo(p) {
    const r = p.a.getBoundingClientRect(), x = r.right, w = p.r.getBoundingClientRect().left - x;
    return w >= 14 ? { x, w } : null;
}
// 15.12. 18:14 (MrPantone's market: chips ran into the rating number): per row
// the free space from the end of the maturity text to the genetic rating icon
function prevGame(e) { let n = e && e.previousElementSibling; while (n && isOurNode(n)) n = n.previousElementSibling; return n; }
function rowSpan(row, geo) {
    // from the end of the maturity text to the genetic rating's icon
    const cell = row.querySelector('.MarketAnimalListItem_container.ratings');
    const mat = cell && prevGame(cell);
    if (gapOn && cell && mat && mat._blGap) { const g = gapGeo({ a: mat, r: cell }); return { x: g ? g.x : mat.getBoundingClientRect().right, w: Math.max(g ? g.w : 0, INT_W * remPx()) }; }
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
    // 16.12. 00:12 (MrPantone: still small): one and two 31 px (00:34: one as large as two), side by
    // side, three and four overlap (each up to 28 px), 5+ up to 24 px
    const at = [];
    let d;
    if (k <= 1) { d = Math.min(31, w, h); at.push([0, 0]); return { d, w: d, h: d, at }; }
    if (k == 2) {
        d = Math.min(31, h, (w - 2) / 2);
        at.push([0, 0], [d + 2, 0]);
        return { d, w: 2 * d + 2, h: d, at };
    }
    if (k == 3) {
        // the two below overlap the top one (rows 0.72 d apart, 0.86 d side by side)
        d = Math.min(28, h / 1.72, w / 1.86);
        at.push([d * 0.43, 0], [0, d * 0.72], [d * 0.86, d * 0.72]);
        return { d, w: d * 1.86, h: d * 1.72, at };
    }
    if (k == 4) {
        d = Math.min(28, h / 1.72, w / 1.72);
        const g = d * 0.72;
        at.push([0, 0], [g, 0], [0, g], [g, g]);
        return { d, w: d + g, h: d + g, at };
    }
    const S = Math.min(w, h), sn = Math.sin(Math.PI / k);
    d = Math.min(24, S * sn / (0.75 + sn));
    const R = (S - d) / 2;
    for (let i = 0; i < k; i++) {
        const a = -Math.PI / 2 + 2 * Math.PI * i / k;
        at.push([R + R * Math.cos(a), R + R * Math.sin(a)]);
    }
    return { d, w: S, h: S, at };
}
let colGap = 0;   // the game's gap between header cells (set by colHeader)
function paintColumn(row, geo, sp, cols, young) {
    let box = ourChild(row, COL_CLASS);
    if (!cols.length) { if (box) box.remove(); return; }
    const span = rowSpan(row, geo);
    if (!span) { if (box) box.remove(); return; }
    // 15.12. 19:22 (MrPantone): the chips as a figure: 1 centred, 2 side by
    // side, 3 a triangle, 4 a square, 5+ on a circle; smaller (down to 10 px)
    // where the cell is too small, never clipped
    const li0 = row.querySelector('.MarketAnimalListItem_listRoot') || row;
    const lh = li0.offsetHeight || li0.getBoundingClientRect().height;   // layout height, not cut by the list's scroll
    const H = lh < 40 ? 56 : Math.max(16, Math.min(64, lh * 0.85));   // < 40: not laid out yet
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
        // 16.12. 13:35 (MrPantone: no align value to just say 'center', like a
        // table cell?): the box is the column's cell (header's x and width,
        // the row's height) and centres the figure itself (flex), no own
        // arithmetic for the chips' place
        const figBox = document.createElement('div');
        figBox.style.cssText = `position:relative;flex-shrink:0;margin:0px;width:${f2(fig.w)}px;height:${f2(fig.h)}px;`;
        box.appendChild(figBox);
        // 16.12. 00:35 (MrPantone): the lower the switch, the higher on top;
        // 00:45: the lowest shown switch in front of all, then the other
        // shown ones, then the carried ones (the list's order), each keeping
        // its place: drawn from the list's end
        list.map((c, i) => [c, i]).reverse().forEach(([[col, shown, n, hid], i]) => {
            const ch = ownChip(fig.d, col, shown, n, hid);
            ch.style.position = 'absolute';
            ch.style.left = `${f2(fig.at[i][0])}px`;
            ch.style.top = `${f2(fig.at[i][1])}px`;
            box.firstChild.appendChild(ch);
        });
    }
    const d = fig.h;
    if (box.style.position != 'absolute') box.style.position = 'absolute';
    // 16.12. 02:02 (MrPantone's storage: no chips): inside the maturity cell
    // the storage rows clip them; they stay in the row, placed from the
    // cell's layout offsets (offsetLeft chain, no screen rects)
    const cell0 = row.querySelector('.MarketAnimalListItem_container.ratings');
    const mat0 = cell0 && prevGame(cell0);
    if (box.style.marginTop) box.style.marginTop = '';
    // 16.12. 11:42 (MrPantone: the chips jump when a scroll stops): the box
    // lives in the row's list item, positioned from it, so it moves with the
    // row while the game's list scrolls (it stood in the list's frame before)
    const host = row.querySelector('.MarketAnimalListItem_listRoot') || row;
    if (host !== row) anchorIn(host);
    if (box.parentNode !== host) host.appendChild(box);
    const ref = box.offsetParent || row, rr = ref.getBoundingClientRect();
    const li = row.querySelector('.MarketAnimalListItem_listRoot') || row, lr = li.getBoundingClientRect();
    const at = gapOn && mat0 && mat0._blGap ? offsetIn(mat0, ref) : null;
    // 16.12. 12:05 (MrPantone's video: chips now left, now right, not in the
    // column): the market rows have no gap of their own, the chips were
    // centred in the whole free space; now always under our header
    const hc = headCol(ref);
    if (hc) {
        // the cell: the column's x and width, the row's full height; the figure in its middle
        const cs = `position:absolute;z-index:4;pointer-events:none;margin:0px;display:flex;flex-direction:row;justify-content:center;align-items:center;left:${f2(hc.x)}px;width:${f2(hc.w)}px;top:${f2(y0Of(li, ref))}px;height:${f2(li.offsetHeight)}px;`;
        if (box._cs != cs) { box._cs = cs; box.style.cssText = cs; }
        badgeNote(`Colour cell: overlay cell ${Math.round(hc.w)} px wide, chips centred by flex`);
        return;
    }
    box._cs = '';
    if (box.style.display != 'block') { box.style.display = 'block'; box.style.width = `${f2(fig.w)}px`; box.style.height = `${f2(fig.h)}px`; }
    const left = at ? `${f2(at.x - padL(ref) + cellEnd(mat0) + colGap + Math.max(0, (INT_W * remPx() - colGap - fig.w) / 2))}px`
        : `${f2(span.x + Math.max(0, (span.w - fig.w) / 2) - rr.left - (ref.clientLeft || 0))}px`;
    let y = 0, e = li;
    while (e && e !== ref) { y += e.offsetTop; e = e.offsetParent; }
    const mid = e === ref ? y + li.offsetHeight / 2 : lr.top + lr.height / 2 - rr.top - (ref.clientTop || 0);
    const top = `${f2(mid - d / 2)}px`;
    if (box.style.margin != '0px') box.style.margin = '0px';
    if (box.style.left != left) box.style.left = left;
    if (box.style.top != top) box.style.top = top;
}
// the top of an element inside an ancestor (0 when it is the ancestor)
function y0Of(el, anc) {
    let y = 0, e = el;
    while (e && e !== anc) { y += e.offsetTop; e = e.offsetParent; }
    return e === anc ? y : 0;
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
// 16.12. 00:35 (MrPantone: overlapping chips must not shine through each
// other): a carrier's lighter disc and faded number are solid mixed colours
const CHIP_BG = '#FBF3E4';
function mixTo(a, b, t) {
    const h = x => { const m = String(x).match(/^#?([0-9a-f]{6})$/i); return m ? [0, 2, 4].map(i => parseInt(m[1].substr(i, 2), 16)) : [128, 128, 128]; };
    const p = h(a), q = h(b);
    return '#' + p.map((v, i) => Math.round(v + (q[i] - v) * t).toString(16).padStart(2, '0')).join('');
}
// 16.12. 01:24 (MrPantone's warthogs: a light carrier chip looked like a shown
// one): a carrier is a cream disc with a thick ring in the colour
function chipSvg(col, shown, hid) {
    if (!shown) {
        const rim = lumOf(col) > 0.7 ? '<circle cx="20" cy="20" r="18.6" fill="none" stroke="#8A8580" stroke-width="1.2"/><circle cx="20" cy="20" r="12.6" fill="none" stroke="#8A8580" stroke-width="1"/>' : '';
        return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 40" width="100%" height="100%">'
            + `<circle cx="20" cy="20" r="18.3" fill="${CHIP_BG}"/><circle cx="20" cy="20" r="15.6" fill="none" stroke="${col}" stroke-width="5.4"/>` + rim
            + '<ellipse cx="14" cy="12.5" rx="7.5" ry="4.6" fill="#FFFFFF" fill-opacity="0.25" transform="rotate(-32 14 12.5)"/></svg>';
    }
    const L = lumOf(col);
    const dash = shown && hid ? `<circle cx="20" cy="20" r="17.3" fill="none" stroke="${L < 0.35 ? '#F4F1EA' : '#2B2B2B'}" stroke-dasharray="18 9.2" stroke-width="2.6"/>` : '';
    const fine = L > 0.7 && !dash ? '<circle cx="20" cy="20" r="17.7" fill="none" stroke="#8A8580" stroke-width="1.2"/>' : '';
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 40" width="100%" height="100%">'
        + (shown ? '<circle cx="20" cy="21" r="19.2" fill="#000000" fill-opacity="0.18"/><circle cx="20" cy="20.5" r="18.8" fill="#000000" fill-opacity="0.22"/>' : '')
        + `<circle cx="20" cy="20" r="18.3" fill="${col}"/>` + fine + dash
        + `<ellipse cx="14" cy="12.5" rx="7.5" ry="4.6" fill="#FFFFFF" fill-opacity="${shown ? 0.35 : 0.2}" transform="rotate(-32 14 12.5)"/>`
        + `<polygon points="${EDGE_PTS}" fill="#FFFFFF" fill-opacity="${shown ? 0.55 : 0.35}"/></svg>`;
}
function mixHex(a, b) {
    const h = x => { const m = String(x).match(/^#?([0-9a-f]{6})$/i); return m ? [0, 2, 4].map(i => parseInt(m[1].substr(i, 2), 16)) : [128, 128, 128]; };
    const p = h(a), q = h(b);
    return '#' + p.map((v, i) => Math.round((v + q[i]) / 2).toString(16).padStart(2, '0')).join('');
}
export function ownChip(d, col, shown, n, hid = false) {
    const o = document.createElement('div');
    o.style.cssText = `position:relative;flex-shrink:0;width:${f2(d)}px;height:${f2(d)}px;`;
    o.innerHTML = chipSvg(col, shown, hid);
    // 16.12. 02:05 (MrPantone: the hidden '6' unreadable): the strike is
    // thin (~1.5 px at 24 px), in a contrast tone and BELOW the number;
    // the number gets a halo in the opposite tone
    const L = lumOf(col);
    if (shown && hid && n > 0) {
        const x = document.createElement('div');
        x.style.cssText = `position:absolute;left:0px;top:0px;width:${f2(d)}px;height:${f2(d)}px;`;
        x.innerHTML = `<svg xmlns="http://www.w3.org/2000/svg" width="${f2(d)}" height="${f2(d)}" viewBox="0 0 40 40"><line x1="9" y1="31" x2="31" y2="9" stroke="${L < 0.45 ? '#F4F1EA' : '#2B2B2B'}" stroke-opacity="0.75" stroke-width="2.5" stroke-linecap="round"/></svg>`;
        o.appendChild(x);
    }
    const t = document.createElement('div');
    t.style.cssText = `position:absolute;left:0px;top:0px;width:${f2(d)}px;height:${f2(d)}px;display:flex;align-items:center;justify-content:center;`;
    const fill = shown ? col : CHIP_BG;
    chipNumber(t, n, fill, d * (shown ? 0.58 : 0.5), 0);
    if (!shown && t.lastChild) t.lastChild.style.color = '#4A4038';
    if (shown && hid && t.lastChild) {
        const hc = lumOf(fill) > 0.55 ? '#F4F1EA' : '#2B2B2B', h = f2(Math.max(1, d / 16));
        t.lastChild.style.textShadow = `${h}px 0 0 ${hc}, -${h}px 0 0 ${hc}, 0 ${h}px 0 ${hc}, 0 -${h}px 0 ${hc}`;
    }
    o.appendChild(t);
    return o;
}
// the breeding badge: its text, and (16.12. 01:14, MrPantone's pick B) behind
// it a separate light pill with the young: per colour one chip and its share
// (lowest switch first), the young without colour as an empty '–' chip, at
// most 3 entries + '+n'; an unknown partner colour: a '?' chip. The pill
// hangs off the badge (absolute, left of 100 %), so the badge text stays one
// plain text node.
const PILL_CLASS = 'BL_youngPill';
function youngEntries(c) {
    if (!c || !c.partner) return [];
    if (!c.young) return c.me && !c.me.unknown && c.partner.unknown ? [['?']] : [];
    const ys = c.young.slice().sort((p, q) => p.col - q.col);
    const ks = (c.youngCarry || []).slice().sort((p, q) => p.col - q.col);
    if (!ys.length && !ks.length) return [];
    const none = Math.max(0, 100 - ys.concat(ks).reduce((t, y) => t + y.pct, 0));
    const all = ys.map(y => ['c', y.col, y.pct]).concat(ks.map(y => ['k', y.col, y.pct]), none > 0 ? [['-', 0, none]] : []);
    if (all.length <= 3) return all;
    const top = all.slice().sort((p, q) => q[2] - p[2]).slice(0, 3);
    return all.filter(e => top.includes(e)).concat([['+', all.length - 3]]);
}
function pillChip(d, face, bg, line, fg) {
    const o = document.createElement('div');
    o.style.cssText = `flex-shrink:0;width:${f2(d)}px;height:${f2(d)}px;border-radius:${f2(d / 2)}px;background-color:${bg};border:1.5px solid ${line};`
        + `display:flex;align-items:center;justify-content:center;font-size:${f2(d * 0.62)}px;font-weight:bold;color:${fg};line-height:${f2(d)}px;`;
    o.textContent = face;
    return o;
}
function youngPill(c) {
    const es = youngEntries(c);
    if (!es.length) return null;
    const pill = document.createElement('div');
    pill.className = PCHIPS_CLASS + ' ' + PILL_CLASS;
    pill.style.cssText = 'position:absolute;left:100%;top:-3px;height:20px;margin-left:6px;padding:0 6px 0 3px;border-radius:10px;background-color:#FFF7E8;'
        + 'box-shadow:0px 1px 3px rgba(0,0,0,0.28);display:flex;flex-direction:row;align-items:center;white-space:nowrap;color:#5A5048;font-size:11px;font-weight:bold;';
    const txt = s2 => { const d = document.createElement('div'); d.style.cssText = 'margin:0 5px 0 2px;white-space:nowrap;'; d.textContent = s2; return d; };
    for (const e of es) {
        if (e[0] == 'c' || e[0] == 'k') { pill.appendChild(ownChip(16, chipColour(c.species, e[1], '')[0], e[0] == 'c', e[1])); pill.appendChild(txt(`${e[2]} %`)); }
        else if (e[0] == '-') { pill.appendChild(pillChip(13, '–', '#FBF3E4', '#C9B79C', '#8A7C6C')); pill.appendChild(txt(`${e[2]} %`)); }
        else if (e[0] == '?') pill.appendChild(pillChip(13, '?', '#D9D2C7', '#A59C90', '#5A5048'));
        else pill.appendChild(txt(`+${e[1]}`));
    }
    if (pill.lastChild) pill.lastChild.style.marginRight = '0px';
    return pill;
}
function paintBadge(badge, on) {
    const t = on && badge.dataset.long ? badge.dataset.long : (badge.dataset.short || '');
    const c = badge._colour, split = Number(badge.dataset.split || -1);
    // 16.12. 01:48 (MrPantone: badge and young pill go into the card, which
    // grows out of the badge): the row keeps only the compact badge
    const es = [];
    const key = t + '|' + JSON.stringify(es);
    const has = !!badge.querySelector('.' + PILL_CLASS);
    // 16.12. 09:58 (MrPantone: the first row's badge is often empty): the badge
    // at the list's top edge is written anew on every paint (the UI engine
    // skips painting its text now and then), and an empty one is logged
    const edge = badge.style.top == '3px';
    if (!t && !badge._emptyNoted) { badge._emptyNoted = true; const r = rowOf(badge); badgeNote(`Badge empty: ${r && r._bl ? r._bl.name : '?'} (no text for it: short '${badge.dataset.short || ''}', long '${(badge.dataset.long || '').slice(0, 30)}')`); }
    // 16.12. 11:50 (MrPantone's video: the first badge went empty while the
    // mouse was on the Maturity header): rewriting the text on every paint
    // (09:58) kept the UI engine from ever painting it while the header's
    // hover set off one paint after another; the text is written only when
    // it changed again
    if (badge._pk == key && (has == !!es.length) && badge.firstChild && badge.firstChild.nodeValue == t) return;
    if (edge && badge.firstChild && badge.firstChild.nodeValue == t && !es.length) { badge._pk = key; return; }
    badge._pk = key;
    badge.style.display = 'block';
    badge.textContent = t;
    const pill = es.length ? youngPill(c) : null;
    if (pill) badge.appendChild(pill);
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
const chipSeen = new Set();
// 16.12. 09:45 (MrPantone: Ralf's card stayed over Enam after a click): the
// card of a row that no longer has one goes
function cardOff(row) {
    const hv = document.querySelector('.' + HOVER_CLASS + '.card');
    if (hv && (!row || hv._row === row)) cardOut(hv);
}
function dropColour(row) {
    for (const cls of [RING_CLASS, YOUNG_CLASS, YOUNG_BACK_CLASS, HOVER_CLASS, COL_CLASS]) { const n = ourChild(row, cls); if (n) n.remove(); } cardOff(row);
}
// ring, young badge and hover badge of a row
function paintColour(row, badge, on) {
    const c = badge._colour;
    if (!c) { dropColour(row); return; }
    // 15.12. 18:06 (MrPantone: a column of our own instead of hanging on to
    // another): an overlay column, no cell in the game's layout: our box sits
    // in the row at the x of the widest free gap between the game's header
    // cells; the game's own cells stay untouched
    const geo = badgeOpts.colourStyle == 'column' || !badgeOpts.colourStyle ? colGeometry() : null;
    if (geo) {
        for (const cls of [RING_CLASS, YOUNG_CLASS, YOUNG_BACK_CLASS]) { const n = ourChild(row, cls); if (n) n.remove(); }
        const cl = colourList(c.species, c.me);
        // 16.12. 02:25 (MrPantone: every warthog row showed chip 1): which
        // chips each row got, once per animal and chip set
        const ck = `${row._bl && row._bl.name}|${cl.map(x => (x[1] ? 's' : 'c') + x[2]).join(',')}`;
        if (!chipSeen.has(ck) && chipSeen.size < 80) {
            chipSeen.add(ck);
            badgeNote(`Colour chips: ${row._bl ? row._bl.name : '?'} -> ${cl.map(x => (x[1] ? '' : 'carried ') + x[2]).join(', ') || 'none'}`);
        }
        paintColumn(row, geo, c.species, cl, []);   // young: in the breeding badge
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
    // 16.12. 01:19 (MrPantone's pick B): the hover is a small light card above
    // the row (below the badge line for a row at the list's top edge): a title
    // 'animal × partner' and the lines Tier / Partner / Junge, chips with
    // names, the young with their shares; behind the young pill, never on it
    // 16.12. 01:23 (MrPantone's screenshots: the card of a row near the top was
    // cut by the next row): one card for the whole list, on the page itself
    // (like the filter list), above the row or else below it
    { const old = ourChild(row, HOVER_CLASS); if (old) old.remove(); }
    let hv = document.querySelector('.' + HOVER_CLASS + '.card');
    const host = screenRoot(row) || document.body;
    if (hv && hv.parentNode !== host) { hv.remove(); hv = null; }
    if (!on || badge.style.display == 'none') { if (hv && hv._row === row) cardOut(hv); return; }
    if (!hv) {
        hv = document.createElement('div');
        hv.className = HOVER_CLASS + ' card';
        hv.style.cssText = 'position:absolute;z-index:40;pointer-events:none;background-color:#FFF7E8;border-radius:12px;'
            + 'box-shadow:0px 2px 8px rgba(0,0,0,0.3);padding:0px;display:flex;flex-direction:column;opacity:0;';
        host.appendChild(hv);
        // gone with its row (another page or screen): hidden (16.12. 01:47:
        // no longer hidden for the game's popover, which shows on every row
        // the zoo cannot afford; the card lies below it instead)
        const t = setInterval(() => {
            if (!hv.parentNode) { clearInterval(t); return; }
            if (hv.style.display != 'none' && !(hv._row && document.body.contains(hv._row) && hv._row.getBoundingClientRect().height > 0)) hv.style.display = 'none';
        }, 150);
    }
    if (hv._row !== row || hv.style.display == 'none' || hv._out) hv._pop = true;
    hv._row = row;
    hv._out = false;
    const head = badge.dataset.long || badge.dataset.short || '';
    const key = JSON.stringify([head, c.me, c.partner, c.young, c.youngCarry, c.partnerName, c.animalName]);
    const k2 = key + (badge ? getComputedStyle(badge).backgroundColor : '');
    if (hv.dataset.k != k2) { hv.dataset.k = k2; hoverCard(hv, c, head, badge); }
    hv.style.display = 'flex';
    placeHover(hv, badge, row, 0);
}
// 16.12. 01:26 (MrPantone: let the card pop out of the young pill): it grows
// from the pill (85 % -> 100 %, fading in, 120 ms) with a small tip pointing
// at the pill; it fades out in 80 ms
function screenRoot(row) {
    for (let n = row; n && n != document.body; n = n.parentElement) if (n.classList && (n.classList.contains('AnimalMarketMarket_root') || n.classList.contains('AnimalMarketStorage_root'))) return n;
    return null;
}
function gameTooltip() {
    for (const t of document.querySelectorAll('.Tooltip_root')) { const r = t.getBoundingClientRect(); if (r.width > 0 && r.height > 0) return true; }
    return false;
}
function cardOut(hv) {
    if (hv.style.display == 'none' || hv._out) return;
    hv._out = true;
    // 16.12. 02:13: back into the badge (80 ms), then gone
    const g = hv._g0;
    hv.style.transition = 'top 80ms ease-in, height 80ms ease-in, opacity 80ms linear';
    if (g) { hv.style.height = `${f2(hv.offsetHeight)}px`; void hv.offsetHeight; hv.style.top = g.top; hv.style.height = g.height; }
    else hv.style.opacity = '0';
    setTimeout(() => { if (hv._out) { hv.style.display = 'none'; hv.style.height = ''; } }, 90);
}
function hoverCard(hv, c, head, badge) {
    const sp = c.species;
    hv.textContent = '';
    const el = (css, t) => { const d = document.createElement('div'); d.style.cssText = css; if (t != null) d.textContent = t; return d; };
    // the head is the badge's own line, in the badge's font, so the card
    // looks as if the badge opened up
    if (head) {
        const bs = badge ? getComputedStyle(badge) : null;
        // 16.12. 01:53 (MrPantone: white on cream was unreadable): with the
        // badge's own fill, padding and rounding
        const fill = bs && bs.backgroundColor && !/rgba\(0, 0, 0, 0\)|transparent/.test(bs.backgroundColor) ? bs.backgroundColor : '#3D6E8C';
        // 16.12. 10:00 (MrPantone: the strip came up large, dark on a highlight):
        // its own fixed look, the badge's size and fill, never selectable
        const h = el(`white-space:nowrap;margin:0px;font-weight:bold;align-self:flex-start;color:#FFFFFF;font-size:${badgeOpts.size || 11}px;line-height:normal;`
            + `background-color:${fill};padding:0px 7px;border-radius:8px;user-select:none;-webkit-user-select:none;`, head);
        h.className = 'head';
        hv.appendChild(h);
        // 16.12. 01:53 (MrPantone): outlined in the badge's colour too
        hv.style.border = `2px solid ${fill}`;
    }
    else hv.style.border = '2px solid #C9B79C';
    // 16.12. 02:09 (MrPantone: strip and lines overlapped; the UI engine takes
    // neither 'order' nor the negative margins): the card is [strip, body]
    // or [body, strip] in the DOM itself; only the body has padding
    const body = el('display:flex;flex-direction:column;padding:3px 10px 5px 10px;');
    body.className = 'body';
    hv.appendChild(body);
    const line = label => {
        const l = el('display:flex;flex-direction:row;flex-wrap:wrap;align-items:center;min-height:27px;margin-top:2px;');
        l.appendChild(el('width:58px;flex-shrink:0;font-size:12px;font-weight:bold;color:#8A7C6C;white-space:nowrap;', label));
        body.appendChild(l);
        return l;
    };
    const word = s2 => el('font-size:13px;font-weight:bold;color:#5A5048;white-space:nowrap;margin:0 12px 0 5px;', s2);
    const side = (l, x) => {
        if (!x || x.unknown && !x.vis) { l.appendChild(pillChip(21, '?', '#D9D2C7', '#A59C90', '#5A5048')); l.appendChild(word('?')); return; }
        const cl = colourList(sp, x);
        if (!cl.length) { l.appendChild(word(tx('ohne Farbe'))); return; }
        for (const [col, shown, n, hid] of cl) {
            l.appendChild(ownChip(24, col, shown, n, !!hid));
            const w = colourWord(sp, n, n == x.shows.slice().sort((p, q) => p - q)[0] || !n ? x.vis : '');
            l.appendChild(word(!shown ? `${tx('trägt')} ${w}` : (hid ? `${w} (${tx('verdeckt')})` : w)));
        }
    };
    side(line(tx('Tier')), c.me);
    if (!c.partner) return;
    side(line(tx('Partner')), c.partner);
    const yl = line(tx('Junge'));
    if (!c.young) { yl.appendChild(pillChip(21, '?', '#D9D2C7', '#A59C90', '#5A5048')); return; }
    const ys = c.young.slice().sort((p, q) => p.col - q.col), ks = (c.youngCarry || []).slice().sort((p, q) => p.col - q.col);
    const none = Math.max(0, 100 - ys.concat(ks).reduce((t, y) => t + y.pct, 0));
    for (const y of ys) { yl.appendChild(ownChip(24, chipColour(sp, y.col, '')[0], true, y.col)); yl.appendChild(word(`${y.pct} % ${colourWord(sp, y.col)}`)); }
    for (const y of ks) { yl.appendChild(ownChip(24, chipColour(sp, y.col, '')[0], false, y.col)); yl.appendChild(word(`${y.pct} % ${tx('trägt')} ${colourWord(sp, y.col)}`)); }
    if (none > 0) { yl.appendChild(pillChip(21, '–', '#FBF3E4', '#C9B79C', '#8A7C6C')); yl.appendChild(word(ys.length || ks.length ? `${none} %` : tx('ohne Farbe'))); }
}
// 06.12. (MrPantone: on a new page the colour badge first lay over the
// breeding badge): right after a text change the breeding badge has no width
// yet; stay invisible until it has. The card sits above the row, left at the
// badge; a row at the list's clipped top edge gets it beside the young pill
// 16.12. 01:48 (MrPantone): the card grows out of the badge: its head line
// sits where the badge's text is, it opens to the right and down (up when
// the list has no room below), 120 ms size and fade in, 80 ms out
// 16.12. 02:13 (MrPantone: the badge itself should open the card): the strip
// is always the card's first line. At the start the card is just the strip,
// lying on the real badge; then it opens: upward the strip travels up to the
// card's top while the card grows behind it (its bottom stays on the badge's
// bottom), downward (first rows) the strip stays and the card grows down.
// 120 ms in, 80 ms back. Only top and height in px move (no CSS order,
// percentages or negative margins, which the UI engine does not take).
function placeHover(hv, badge, row, n) {
    const br = badge.getBoundingClientRect();
    const hd = hv.querySelector('.head');
    if (hd && hv.firstChild !== hd) hv.insertBefore(hd, hv.firstChild);
    // the card's own height, with no height set
    const hSet = hv.style.height;
    if (hSet) hv.style.height = '';
    const full = hv.offsetHeight || 0;
    if (hSet) hv.style.height = hSet;
    if (br.width > 0 && full > 0 && hv._row === row) {
        const rr = row.getBoundingClientRect();
        const cell = row.querySelector('.MarketAnimalListItem_container.ratings'), mat = cell && prevGame(cell);
        const capR = mat ? mat.getBoundingClientRect().right + (mat._blGap ? INT_W * remPx() : 0) : rr.left + rr.width / 2;
        const bt = hv.clientTop || 0, bl = hv.clientLeft || 0;
        const hTop = hd ? bt + hd.offsetTop : 0;
        const left = Math.max(4, br.left - bl - (hd ? hd.offsetLeft : 0));   // strip's left = badge's left
        const mw = `${f2(Math.max(160, capR - left))}px`;
        if (hv.style.maxWidth != mw) hv.style.maxWidth = mw;
        const up = br.bottom - full >= Math.max(clipTop(row), 0);
        const host = hv.parentNode, hr = host && host !== document.body ? host.getBoundingClientRect() : { left: 0, top: 0 };
        const top0 = br.top - hTop - hr.top;                                 // the strip on the badge
        const h0 = hd ? hTop + hd.offsetHeight + bt : full;
        const top1 = (up ? br.bottom + bt - full : br.top - hTop) - hr.top;  // opened
        hv.style.left = `${f2(left - hr.left)}px`;
        hv.style.transform = 'none';
        hv._g0 = { top: `${f2(top0)}px`, height: `${f2(h0)}px` };
        if (hv._pop) {
            hv._pop = false;
            hv.style.overflow = 'hidden';
            hv.style.transition = 'none';
            hv.style.top = `${f2(top0)}px`;
            hv.style.height = `${f2(h0)}px`;
            hv.style.opacity = '1';
            void hv.offsetHeight;
            hv._animTill = Date.now() + 160;
            setTimeout(() => {
                if (hv._row !== row || hv._out) return;
                hv.style.transition = 'top 120ms ease-out, height 120ms ease-out';
                hv.style.top = `${f2(top1)}px`;
                hv.style.height = `${f2(full)}px`;
                setTimeout(() => { if (hv._row === row && !hv._out) { hv.style.transition = 'none'; hv.style.height = ''; } }, 140);
            }, 16);
            // 16.12. 12:25 (MrPantone's videos: the card opened as a thin empty
            // strip now and then): once open, the card's texts are written
            // again (the UI engine had not drawn them) and a card still
            // shorter than its content is opened fully
            setTimeout(() => {
                if (hv._row !== row || hv._out) return;
                const n0 = redrawTexts(hv);
                const short = hv.offsetHeight + 1 < hv.scrollHeight;
                if (short) { hv.style.transition = 'none'; hv.style.height = ''; }
                if (short && cardFixN < 10) { cardFixN++; badgeNote(`Card: opened short (${hv.offsetHeight} of ${hv.scrollHeight} px), opened fully; ${n0} texts redrawn`); }
            }, 220);
        }
        else if (!hv._out && Date.now() > (hv._animTill || 0)) {
            hv.style.top = `${f2(top1)}px`;
            if (hv.style.height) hv.style.height = '';
            if (hv.style.opacity != '1') hv.style.opacity = '1';
        }
    }
    else if (hv._pop) hv.style.opacity = '0';
    if (n < 6 && (br.width <= 0 || full <= 0 || n < 2)) setTimeout(() => { if (hv._row === row && hv.style.display != 'none') placeHover(hv, badge, row, n + 1); }, br.width <= 0 || full <= 0 ? 40 : 160);
}
let cardFixN = 0;
// every text below an element written once more, so the UI engine draws it
function redrawTexts(root) {
    let n = 0;
    const walk = e => { for (const c of e.childNodes) { if (c.nodeType == 3) { c.nodeValue = c.nodeValue; n++; } else if (c.nodeType == 1) walk(c); } };
    walk(root);
    return n;
}
let listening = false;
function ensureStyle() {
    if (listening) return;
    listening = true;
    const onMove = e => {
        const hh = document.querySelector('.' + SORT_CLASS + '.head');
        if (hh && hh._blHover) {
            const inH = hh.contains(e.target);
            if (inH != !!hh._blIn) { hh._blIn = inH; try { hh._blHover(inH); } catch (x) { /* next move */ } }
        }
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
    document.addEventListener('click', e => { setTimeout(markSelected, 60); setTimeout(markSelected, 300); if (sortOn && rowOf(e.target)) { const r = rowOf(e.target), nm = r._bl ? r._bl.name : ''; setTimeout(() => sortClickLog(nm), 400); } }, true);
    // 16.12. 02:34 (MrPantone: the popover jumps visibly when it shows): moved
    // in every frame, so it is in place in its first frame
    const raf = window.requestAnimationFrame;
    if (raf) { const f = () => { try { moveGameTip(); } catch (e) { /* next frame */ } raf(f); }; raf(f); }
    else setInterval(() => { try { moveGameTip(); } catch (e) { /* next time */ } }, 80);
}
// 16.12. 01:35 (MrPantone: the game's row popover, e.g. 'not enough cash',
// sits in the middle of the row): in the market it is moved sideways (style
// 'left', the root is position:relative) so its arrow points at the row's
// price button; its content stays the game's
let tipMoved = false, tipDropped = false;
// the game draws the popover and its arrow each in a Constraint box whose
// left/top it sets on every update (16.12. 01:47: our 'left' was written
// over): we shift both boxes with a transform, which it leaves alone
function moveGameTip() {
    const tips = [...document.querySelectorAll('.Tooltip_root')].filter(t => { const r = t.getBoundingClientRect(); return r.width > 0 && r.height > 0; });
    const arrows = [...document.querySelectorAll('.TooltipArrow_root')].filter(t => { const r = t.getBoundingClientRect(); return r.width > 0 && r.height > 0; });
    // 16.12. 01:53 (MrPantone: still mid-row although logged as moved): the
    // Constraint box IS the tooltip, and its pop-in animation owns
    // 'transform': the shift goes into margin-left, which nobody else sets
    const box = el => el;
    const tx = el => parseFloat(el.style.marginLeft) || 0;
    if (tipDropped || !hoverRow || !onMarketScreen() || !tips.length) return;
    const price = hoverRow.querySelector('.MarketAnimalListItem_price');
    if (!price) return;
    const pr = price.getBoundingClientRect(), rr = hoverRow.getBoundingClientRect();
    if (!(pr.width > 0)) return;
    for (const t of tips) {
        const r = t.getBoundingClientRect();
        // only a popover at this row (just above or below it)
        if (r.bottom < rr.top - 60 || r.top > rr.bottom + 60) continue;
        const a = arrows.find(x => { const q = x.getBoundingClientRect(); return q.top >= r.top - 30 && q.bottom <= r.bottom + 30; });
        const cur = tx(t);
        const ax0 = (a ? (q => q.left + q.width / 2)(a.getBoundingClientRect()) - tx(a) : r.left + r.width / 2 - cur);
        const want = pr.left + pr.width / 2 - ax0;
        // the box stays inside the window; the arrow follows the price
        const maxRight = (window.innerWidth || 1e9) - 8;
        const boxShift = Math.min(want, maxRight - (r.right - cur));
        if (Math.abs(boxShift - cur) >= 1) box(t).style.marginLeft = `${f2(boxShift)}px`;
        if (a && Math.abs(want - tx(a)) >= 1) box(a).style.marginLeft = `${f2(want)}px`;
        if (!tipMoved) {
            tipMoved = true;
            setTimeout(() => {
                const q = t.getBoundingClientRect();
                // 16.12. 01:56: the game puts it back: the move is dropped (the
                // card no longer meets it anyway)
                if (Math.abs((q.left + q.right) / 2 - (pr.left + pr.right) / 2) > Math.abs(want) / 2 + 20) {
                    tipDropped = true;
                    box(t).style.marginLeft = '';
                    if (a) box(a).style.marginLeft = '';
                    badgeNote(`Tooltip: the game puts it back (now ${Math.round(q.left)}-${Math.round(q.right)}, price ${Math.round(pr.left)}-${Math.round(pr.right)}): move dropped`);
                    return;
                }
                badgeNote(`Tooltip verschoben (${String(t.className).trim().slice(0, 60)}; parent ${String(t.parentElement && t.parentElement.className).slice(0, 40)}; by ${Math.round(want)} px; now ${Math.round(q.left)}-${Math.round(q.right)}, price ${Math.round(pr.left)}-${Math.round(pr.right)})`); }, 200);
        }
    }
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
function nameRight(row) {
    const lc = row.querySelector('.ListItem_labelContainer');
    if (!lc) return 0;
    let r = 0;
    for (const e of lc.querySelectorAll('*')) {
        if (e.children.length || isOurNode(e) || !(e.textContent || '').trim()) continue;
        const q = e.getBoundingClientRect();
        if (q.width > 0) r = Math.max(r, q.right);
    }
    return r;
}
function clipBottom(row) {
    for (let n = row.parentElement; n && n != document.body; n = n.parentElement) {
        const ov = getComputedStyle(n).overflowY;
        if (ov && ov != 'visible') return n.getBoundingClientRect().bottom;
    }
    return window.innerHeight || 1e9;
}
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
    // 16.12. 10:00 (MrPantone: the first row's badge is often empty): 3 px below
    // the list's top edge instead of 1 px
    return r.top - 3 < c ? '3px' : '-2px';
}

// the listing a row of the game's list shows, or null
// names repeat across species (a hyena and a penguin both called Bogosi):
// the row must also show the listing's species, and come from the same
// list (market rows: offers, storage rows: storage animals)
const twiceSeen = new Set();
let reusedN = 0, dupN = 0;
export function listingOfRow(row, byName, taken = null) {
    const text = rowText(row);
    const fromList = onMarketScreen() ? 'market' : (onStorageScreen() ? 'storage' : '');
    const cands = byName.filter(x => text.includes(x.name)
        && (!fromList || x.source == fromList)
        && text.toLowerCase().includes(String(speciesLabel(x.species)).toLowerCase()));
    if (!cands.length) return null;
    // 16.12. 11:40 (MrPantone: leucistic Alake and Juma without a chip, though
    // sorted right): the same animal can come twice (one listing with genes,
    // one without); the storage rows show no gene values, so the first one
    // was taken: the one with genes goes first, the pair is logged once
    const withGenes = x => !!(x.genes && Object.keys(x.genes).length);
    cands.sort((a, b) => (b.name.length - a.name.length) || (withGenes(b) - withGenes(a)));
    if (cands.length > 1 && cands.some(withGenes) && cands.some(x => !withGenes(x)) && !twiceSeen.has(cands[0].name) && twiceSeen.size < 40) {
        twiceSeen.add(cands[0].name);
        badgeNote(`Listing twice: ${cands[0].name} (${cands.length}x, ${cands.filter(withGenes).length} with genes) - the one with genes is used`);
    }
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
const keyNoted = new Set();
let mismatchN = 0;
// the game's context key of a row (its list item's last context part), or ''
export function rowKey(row) {
    for (let n = row, i = 0; n && i < 4; n = n.parentElement, i++) {
        for (let c = n._component; c; c = c._component) {
            const ctx = c.props && c.props.context;
            if (Array.isArray(ctx) && ctx.length) return String(ctx[ctx.length - 1]);
        }
    }
    return '';
}
export function decorate(listings, pick = badgeFor) {
    if (!listings.length) return;
    lastDecorate = [listings, pick];
    ensureStyle();
    try { colIntegrate(); } catch (e) { badgeError(e, null); colRevert('error ' + String((e && e.message) || e)); }
    if (sortOn || lookTouched.size) try { sortLook(); } catch (e) { badgeError(e, null); }
    // longest names first, so "Ali" does not match the row of "Alina"
    const byName = listings.filter(x => x.name).sort((a, b) => b.name.length - a.name.length);
    const taken = new Set(), rowOfL = new Map();
    const src = onMarketScreen() ? 'market' : (onStorageScreen() ? 'storage' : '');
    const keyStat = [0, 0, 0];
    // 16.12. 15:30 (MrPantone's puffer Ratna, blue, got a warthog's grey
    // 'Leucistic' chip): animals remembered from an earlier page keep their
    // keys, and the game gives those keys to other animals later; only the
    // animals on the page now count, and the name must be in the row
    const byKey = new Map(listings.filter(x => x.key != null && (!src || x.source == src) && x.onPage !== false).map(x => [String(x.key), x]));
    document.querySelectorAll(ROW_SELECTOR).forEach(row => {
        let l = null;
        // 16.12. 14:45 (MrPantone: not every chip; two Jumas, two Alakes, two
        // Alettas in the storage): a row is the game's list item for one
        // context; its key is the animal's own ID, the name only where it
        // cannot be read
        const rk = rowKey(row);
        if (rk) {
            l = byKey.get(rk) || null;
            const rt = plain(row.textContent || ''), sl = plain(speciesLabel(l ? l.species : ''));
            if (l && sl && !rt.includes(sl)) {
                if (mismatchN++ < 10) badgeNote(`Species mismatch: row ${rt.slice(0, 50)} vs data ${l.name} (${sl}), ID ${rk}`);
                l = null;
            }
            if (l && (taken.has(l) || !rt.includes(plain(l.name)))) l = null;
            if (l) taken.add(l);
        }
        keyStat[rk ? (l ? 0 : 1) : 2]++;
        if (!l) try { l = listingOfRow(row, byName, taken); } catch (e) { l = null; }
        // 15.12. 19:09 (MrPantone: Pim's chip, earlier his badge, came and went
        // with the hover): a hovered or selected live offer briefly fails the
        // gene-value match; the row keeps its last listing while it still
        // shows that animal's name and species and the listing is still offered
        if (l && row._bl && row._bl !== l && reusedN < 20) { reusedN++; badgeNote(`Colour chips: row reused ${row._bl.name} -> ${l.name}`); }
        if (l) row._bl = l;
        // 16.12. 12:00: check only: two rows on one listing would show the same badge twice
        if (l) { const o = rowOfL.get(l); if (o && o !== row && dupN < 10) { dupN++; badgeNote(`Row map duplicate: ${l.name} in two rows (${rowText(o).slice(0, 30)} | ${rowText(row).slice(0, 30)})`); } rowOfL.set(l, row); }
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
        else if (moved) { badge._pk = '#'; paintBadge(badge, false); }
        if (moved) { const ring = ourChild(row, RING_CLASS); if (ring) ring.dataset.k = ''; }
        // 06.12. (MrPantone: the top row's badge still came up empty): the game's
        // UI engine sometimes skips painting the text of a badge right at the
        // list's top edge; write it again a moment later, once per text
        if (top == '3px' && badge._kicked != badge.dataset.t) {
            badge._kicked = badge.dataset.t;
            setTimeout(() => { if (badge.parentElement) { badge.textContent = ''; refreshRow(row); } }, 80);
            setTimeout(() => { if (badge.parentElement) { badge.textContent = ''; refreshRow(row); } }, 400);
        }
        const fs = `${badgeOpts.size || 11}px`;
        if (badge.style.fontSize != fs) badge.style.fontSize = fs;
        badge.style.background = b.tone;
        try { refreshRow(row); } catch (e) { badgeError(e, l); }
    });
    { const ks = `Row key: ${keyStat[0]} rows by the game's ID, ${keyStat[1]} IDs without a listing, ${keyStat[2]} rows without an ID (${src || 'other'})`; if (keyStat[1] + keyStat[2] > 0 || !keyNoted.has(src)) { keyNoted.add(src); badgeNote(ks); } }
    // 16.12. 10:03 (MrPantone: not every animal had its chip): every row whose
    // animal has chips must have the chip box; else drawn again, and logged
    try {
        const geo = badgeOpts.colourStyle == 'column' || !badgeOpts.colourStyle ? colGeometry() : null;
        if (geo) for (const row of document.querySelectorAll(ROW_SELECTOR)) {
            const bd = row.querySelector('.' + BADGE_CLASS), c = bd && bd._colour;
            if (sortOn && row._bl && (!c || !colourList(c.species, c.me).length)) {
                const rk = sortRank.get(String(row._bl.key)), up = sortDir > 0 ? rk : 299 - rk;
                if (rk != undefined && up < 200 && !chipMissAt.has('r:' + row._bl.name)) { chipMissAt.set('r:' + row._bl.name, Date.now()); badgeNote(`Colour chips: ${row._bl.name} sorted as coloured (rank ${up}) but its row has ${c ? 'no chips' : 'no colour data'} (row text: ${rowText(row).slice(0, 40)})`); }
            }
            if (!c || !colourList(c.species, c.me).length || ourChild(row, COL_CLASS)) continue;
            const nm = row._bl ? row._bl.name : '?', last = chipMissAt.get(nm) || 0;
            if (Date.now() - last > 60000) { chipMissAt.set(nm, Date.now()); badgeNote(`Colour chips: missing ${nm} (${rowSpan(row, geo) ? 'not drawn yet' : 'no place in the row yet'})`); }
            refreshRow(row);
        }
    } catch (e) { badgeError(e, null); }
    try { markSelected(); } catch (e) { badgeError(e, null); }
    try { colourSort(); } catch (e) { badgeError(e, null); }
    try { colourFilter(); } catch (e) { badgeError(e, null); }
    for (const m of takeColourChecks()) badgeNote(m);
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
// 16.12. 00:58 (MrPantone: in the trade centre we should be able to sort by
// colour; the log said 'order has no effect' every time): the game's list
// is ordered by the engine from each item's data value 'sortField' (the
// list binds its collection with that field and the header sorts set it).
// Our sort writes a colour rank into the 'sortField' of every animal of the
// list, so the game itself puts the rows in that order, and selection and
// actions keep their animal. Shown (lowest switch first), carried, none,
// unknown last; a second click reverses, a third gives the game's order
// back (old values restored), as does a game header click or a new page.
// 16.12. 01:36 (log: 'Assertion failure. Is not running in Coherent Player':
// the game's data store takes no writes from the UI): instead the game's
// list component (ManagementListComponent, found through the rows' DOM) is
// given our comparator: its own list-building takes it like the sort
// function a screen can pass, so the game renders the rows in our order
let keptNoted = false, sortLogAt = 0;
let sortOn = false, sortDir = 1, sortRows = '', sortRank = new Map(), sortN = 0, sortInst = null;
const rowsKey = rows => rows.map(r => { const b = r.querySelector('.' + BADGE_CLASS); return b ? b.dataset.t || '' : ''; }).sort().join('|');
function sortRankOf(l) {
    let d = null;
    try { d = colourBadgeData(l, null); } catch (e) { d = null; }
    const c = d && d.me;
    if (c && c.unknown) return 300;
    if (!c) return 200;
    if (c.shows.length) return Math.min(...c.shows);
    if (c.carries.length) return 100 + Math.min(...c.carries);
    return 200;
}
function listInst() {
    const row = document.querySelector(ROW_SELECTOR);
    for (let n = row; n && n != document.body; n = n.parentElement) {
        // preact 8: a node holds the OUTERMOST component rendering it, the
        // inner ones hang below it (_component) (16.12. 01:46: walking up
        // found nothing)
        for (let c = n._component; c; c = c._component) if (typeof c.onSetListItems == 'function' && c._col) return c;
    }
    return null;
}
function sortCmp(a, b) {
    const r = ctx => { const v = sortRank.get(String(ctx[ctx.length - 1])); return v == undefined ? 250 : v; };
    return r(a) - r(b);
}
function sortHook(inst) {
    if (inst._blOrig) return;
    inst._blOrig = inst.onSetListItems;
    // 16.12. 02:18 (MrPantone: a click put the rows back): the game rebuilds
    // the list on a click with its own sort function; while ours is on, ours
    // wins
    inst.onSetListItems = f => {
        const ours = sortOn && sortInst === inst;
        if (ours && f && !keptNoted) { keptNoted = true; badgeNote('Colour sort: kept after game update (the game asked for its own order)'); }
        if (ours && Date.now() - sortLogAt > 2000) {
            // 16.12. 02:25 (MrPantone: still jumps back): what the game asks for,
            // and how many of its rows our ranks know
            sortLogAt = Date.now();
            const src = (inst._col && inst._col.source) || [];
            const hit = src.filter(x => sortRank.has(String(x[x.length - 1]))).length;
            badgeNote(`Colour sort: list rebuilt by the game (own order ${f ? 'asked' : 'not asked'}, ${src.length} rows, ${hit} ranked${hit < src.length && src[0] ? `, key e.g. ${String(src[0][src[0].length - 1])}` : ''})`);
        }
        return listOrder(inst, ours ? sortCmp : f);
    };
}
// 16.12. 09:45 (MrPantone's market and storage: the rows took our order only
// on the next hover, and a click then selected the animal that stood there
// BEFORE the sort, Enam instead of Ralf): the game's rows keep the animal
// they were made for (their own bindings) when the list is only reordered.
// A new order therefore rebuilds the rows: the list is emptied and drawn
// again at once, so every row is made for its animal, now and not later.
function listOrder(inst, f) {
    const r = inst._blOrig(f);
    const seq = (inst._items || []).map(it => String(it.context && it.context[it.context.length - 1])).join('|');
    // only around our sort (on, or just turned off): the game's own updates stay its own
    const mine = f === sortCmp || inst._blSorted;
    inst._blSorted = f === sortCmp;
    if (mine && inst._blSeq !== undefined && seq != inst._blSeq && typeof inst.forceUpdate == 'function') {
        const it = inst._items;
        try {
            inst._items = [];
            inst.forceUpdate();
        }
        finally { inst._items = it; }
        inst.forceUpdate();
        if (!rebuiltNoted) { rebuiltNoted = true; badgeNote(`Colour sort: rows rebuilt in the new order (${it.length} rows)`); }
        // 16.12. 10:03 (MrPantone: the new order showed only after a hover): the
        // UI engine repaints the list only on its next event; a small style
        // change on the list makes it paint now, and the first row is checked
        const t0 = Date.now(), base = inst.base;
        if (base && base.style) {
            base.style.opacity = '0.995';
            const raf = window.requestAnimationFrame || (f => setTimeout(f, 16));
            raf(() => { base.style.opacity = ''; raf(() => { base.style.opacity = '0.999'; raf(() => { base.style.opacity = ''; }); }); });
            // 16.12. 11:55 (MrPantone's video: after the click our badges showed
            // the new order while the game's names, portraits and prices
            // still showed the old one until a hover): the engine kept the
            // old text pictures; each text of the rows is written once more,
            // which makes it draw them anew
            // 12:05: no TreeWalker in the UI engine (the step never ran): a
            // plain walk over the child nodes
            raf(() => raf(() => {
                let n = 0;
                // 12:25: our badges too (the first row's badge stayed an empty pill)
                try { for (const row of document.querySelectorAll(ROW_SELECTOR)) n += redrawTexts(row); }
                catch (e) { badgeError(e, null); }
                if (!textKickNoted) { textKickNoted = true; badgeNote(`Colour sort: row texts redrawn after the rebuild (${n} texts)`); }
            }));
        }
        else if (!textKickNoted) { textKickNoted = true; badgeNote('Colour sort: no list element to redraw'); }
        if (f === sortCmp) setTimeout(() => {
            const r0 = document.querySelector(ROW_SELECTOR), want = it[0] && sortRank.size ? [...sortRank.entries()].sort((a, b) => a[1] - b[1])[0] : null;
            const l0 = r0 && r0._bl;
            badgeNote(l0 && want && sortRank.get(String(l0.key)) == want[1] ? `Colour sort: rendered after click in ${Date.now() - t0} ms (rows=${it.length}, first=${l0.name})` : `Colour sort: render pending (first row ${l0 ? l0.name : '?'})`);
            // 16.12. 13:55 (MrPantone: gaps further down the sorted storage):
            // the order asked for and the rows' animals on screen, side by side
            try {
                const nameOf = new Map((lastDecorate ? lastDecorate[0] : []).map(x => [String(x.key), x.name]));
                const want = it.map(x => { const k = String(x.context && x.context[x.context.length - 1]); return `${nameOf.get(k) || '#' + k}=${sortRank.has(k) ? sortRank.get(k) : '-'}`; });
                const shown = [...document.querySelectorAll(ROW_SELECTOR)].map(r => { const x = r._bl, k = x && String(x.key); const di = r._component ? r._component.__dataIndex : undefined; return `${x ? x.name : '?'}=${k && sortRank.has(k) ? sortRank.get(k) : '-'}${ourChild(r, COL_CLASS) ? '' : '(no chip)'}${di != null ? '@' + di : ''}`; });
                sortSeqN++;
                if (sortSeqN <= 6) { badgeNote(`Colour sort order asked ${sortSeqN}: ${want.slice(0, 40).join(', ')}`); badgeNote(`Colour sort rows shown ${sortSeqN}: ${shown.slice(0, 40).join(', ')}`); }
            } catch (x) { badgeError(x, null); }
        }, 350);
    }
    inst._blSeq = seq;
    return r;
}
let rebuiltNoted = false, textKickNoted = false, sortSeqN = 0;
const chipMissAt = new Map();
// 16.12. 09:47 (MrPantone: the sort must survive a click on a row): is our
// order still the one on screen after the game handled the click?
function sortClickLog(clicked) {
    if (!sortOn) { badgeNote('Colour sort: lost after click (sort was turned off)'); return; }
    // 16.12. 09:58: the game's info panel must show the animal of the row that
    // was clicked; else our order is not safe: off, back to the game's order
    const panel = document.querySelector('.AnimalMarketInfoPanel_infoPanelHeader, .AnimalStorageInfoPanel_infoPanelHeader');
    if (clicked && panel) {
        const pt = (panel.textContent || '') + [...panel.querySelectorAll('input')].map(i => ' ' + (i.value || '')).join('');
        if (!pt.includes(clicked)) {
            const shown = [...panel.querySelectorAll('input')].map(i => i.value).join(' ') || pt.trim().slice(0, 30);
            sortOff('wrong selection');
            badgeNote(`Colour sort: WRONG SELECTION ${clicked} vs ${shown} -> sort off`);
            return;
        }
    }
    const rows = [...document.querySelectorAll(ROW_SELECTOR)].filter(r => r._bl && r.getBoundingClientRect().height > 0);
    const rk = rows.map(r => { const v = sortRank.get(String(r._bl.key)); return v == undefined ? 250 : v; });
    const ok = rk.every((v, i) => !i || v >= rk[i - 1]);
    badgeNote(ok ? `Colour sort: held after click (${rows.length} rows, first=${rows[0] ? rows[0]._bl.name : '?'})` : `Colour sort: lost after click (rows out of our order: ${rows.slice(0, 4).map(r => r._bl.name).join(', ')})`);
}
function sortOff(why) {
    const inst = sortInst;
    sortInst = null;
    sortRank = new Map();
    if (inst && inst._blOrig) try { listOrder(inst, undefined); } catch (e) { /* the list is gone */ }
    if (sortOn && why) badgeNote(`Colour sort: off (${why})`);
    sortOn = false;
    sortDir = 1;
    sortButtonState();
}
// 16.12. 11:55 (MrPantone's video: with the colour sort on, the Maturity
// column kept its arrow and its pink band): the game knows only its own sort;
// while ours is on its sorted column loses band and arrow (inline styles,
// taken off again when ours ends) and our column gets the band
const lookTouched = new Set();
let sortedBg = '';
// our header's place in an element's own px (left from its content box, as
// the UI engine places absolute children): null without a header
// 16.12. 13:00 (MrPantone's video: chips of hovered rows jumped right): a
// hovered row is drawn moved or scaled, so its screen place says nothing;
// the place is taken once from a row nobody hovers and used for every row
// (all rows share one layout), until the header or the list width changes
let hcCache = null;
function headCol(el) {
    const h = document.querySelector('.' + SORT_CLASS + '.head');
    if (!h || !el) return null;
    const hr = h.getBoundingClientRect();
    const sig = `${Math.round(hr.left)}|${Math.round(hr.width)}|${el.offsetWidth}`;
    if (hcCache && hcCache.sig == sig) return hcCache.v;
    const calm = [...document.querySelectorAll(ROW_SELECTOR)].map(r => r.querySelector('.MarketAnimalListItem_listRoot') || r)
        .find(li => li.offsetWidth == el.offsetWidth && !li.closest('.hover') && !li.querySelector('.hover, .hovered, .focused') && !String(li.className).match(/\b(hover|focused|down)\b/));
    const v = headColOf(h, calm || el);
    if (v && calm) hcCache = { sig, v };
    return v;
}
function headColOf(h, el) {
    const hr = h.getBoundingClientRect(), er = el.getBoundingClientRect();
    if (!hr.width || !er.width || !el.offsetWidth) return null;
    const k = el.offsetWidth / er.width;
    return { x: (hr.left - er.left) * k - (el.clientLeft || 0) - padL(el), w: hr.width * k };
}
const labelTouched = new Set();
function sortLook() {
    if (!sortOn) {
        for (const e of lookTouched) { e.style.backgroundColor = ''; if (e._blDisp != null) { e.style.display = e._blDisp; e._blDisp = null; } }
        lookTouched.clear();
        for (const e of labelTouched) e.classList.add('labelSorted');
        labelTouched.clear();
        for (const o of document.querySelectorAll('.' + FILT_CLASS + '.colsort')) o.remove();
        return;
    }
    for (const c of document.querySelectorAll('.MarketAnimalListItem_container.sortedColumn')) {
        if (!c.style.backgroundColor && !sortedBg) { const b = getComputedStyle(c).backgroundColor; if (b && !/rgba\(0, 0, 0, 0\)|transparent/.test(b)) sortedBg = b; }
        if (c.style.backgroundColor != 'transparent') { c.style.backgroundColor = 'transparent'; lookTouched.add(c); }
    }
    // the species column's band comes from a class on the row (labelSorted)
    for (const e of document.querySelectorAll(ROW_SELECTOR + ' .labelSorted')) if (!isOurNode(e)) { e.classList.remove('labelSorted'); labelTouched.add(e); }
    const lh = listHead();
    if (lh) for (const t of lh.querySelectorAll('.ManagementListHeadingTab_root.toggled')) {
        if (isOurNode(t)) continue;
        if (t.style.backgroundColor != 'transparent') { t.style.backgroundColor = 'transparent'; lookTouched.add(t); }
        for (const a of t.querySelectorAll('.ManagementListHeadingTab_arrow')) if (a.style.display != 'none') { a._blDisp = a.style.display; a.style.display = 'none'; lookTouched.add(a); }
    }
    let x0 = null;
    for (const row of document.querySelectorAll(ROW_SELECTOR)) {
        const li = row.querySelector('.MarketAnimalListItem_listRoot') || row;
        anchorIn(li);
        // check only: a row whose content stands apart from the first one's
        const fc = [...li.children].find(c => !isOurNode(c));
        if (fc) { const dx = Math.round(fc.getBoundingClientRect().left - li.getBoundingClientRect().left); if (x0 == null) x0 = dx; else if (Math.abs(dx - x0) > 2) badgeNote(`Row offset: ${row._bl ? row._bl.name : '?'} dx=${dx - x0}`); }
        const hc = headCol(li);
        if (!hc) continue;
        const css = `position:absolute;top:0px;height:${f2(li.clientHeight || li.offsetHeight)}px;left:${f2(hc.x)}px;width:${f2(hc.w)}px;z-index:1;margin:0px;pointer-events:none;background-color:${HEAD_PINK};`;
        // 16.12. 12:20 (MrPantone's video: rows moved right while sorted, no
        // band): put in front of the row's content the band took a place in
        // the layout; it goes after it now, like the chips
        let b = [...li.children].find(x => x.classList && x.classList.contains('colsort'));
        if (!b) { b = document.createElement('div'); b.className = FILT_CLASS + ' colsort'; }
        if (li.lastChild !== b && !(li.lastChild && li.lastChild.classList && li.lastChild.classList.contains(COL_CLASS) && b.nextSibling === li.lastChild)) li.appendChild(b);
        if (b._css != css) { b._css = css; b.style.cssText = css; }
    }
}
function headTint(h) {
    const tab = h && h.querySelector('.ManagementListHeadingTab_root');
    if (!tab) return;
    if (tab.style.backgroundColor != 'transparent') tab.style.backgroundColor = 'transparent';
    const bg = h._blHov || sortOn ? HEAD_PINK : '';
    if (h.style.backgroundColor != bg) h.style.backgroundColor = bg;
    if (!h.style.borderRadius) { const r = getComputedStyle(tab).borderRadius; if (r) h.style.borderRadius = r; }
}
const HEAD_PINK = 'rgba(231,124,152,0.2)';
function sortButtonState() {
    try { sortLook(); } catch (e) { badgeError(e, null); }
    const btn = document.querySelector('.' + SORT_CLASS);
    if (!btn) return;
    if (btn.classList.contains('head')) {
        const lab = btn.querySelector('.ManagementListHeadingTab_label');
        if (lab && lab.textContent != tx('Farbe')) lab.textContent = tx('Farbe');
        const tab = btn.querySelector('.ManagementListHeadingTab_root');
        headCls(tab, 'toggled', sortOn);
        headTint(btn);
        let ar = tab && tab.querySelector('.ManagementListHeadingTab_arrow');
        if (tab && !ar) { ar = document.createElement('div'); ar.className = 'ManagementListHeadingTab_arrow'; tab.appendChild(ar); }
        if (ar) { headCls(ar, 'hide', !sortOn); headCls(ar, 'isUp', sortOn && sortDir > 0); headCls(ar, 'toggled', sortOn); }
        return;
    }
    const t = tx('Farbe') + (sortOn ? ' \u25BC' : '');
    if (btn.textContent != t) btn.textContent = t;
    btn.style.color = sortOn ? '#E05A82' : '#5A5048';
}
function sortSet() {
    const src = onStorageScreen() ? 'storage' : (onMarketScreen() ? 'market' : '');
    const ls = src && lastDecorate ? lastDecorate[0].filter(l => l.source == src && l.key) : [];
    if (ls.length < 2) return 'no animals';
    const inst = listInst();
    if (!inst) {
        // which components the rows' ancestors carry, for the next try
        const seen = [];
        for (let n = document.querySelector(ROW_SELECTOR); n && n != document.body && seen.length < 12; n = n.parentElement)
            for (let c = n._component; c; c = c._component) { const nm = (c.constructor && c.constructor.name) || '?'; if (!seen.includes(nm)) seen.push(nm); }
        return `the game list component was not found (components above the rows: ${seen.join(', ') || 'none'})`;
    }
    sortHook(inst);
    sortRank = new Map();
    let known = 0;
    for (const l of ls) {
        const r = sortRankOf(l);
        if (r < 300) known++;
        sortRank.set(String(l.key), r >= 300 ? 300 : (sortDir > 0 ? r : 299 - r));
    }
    sortN = ls.length;
    sortInst = inst;
    sortOn = true;
    if (inst._blSeq === undefined) inst._blSeq = (inst._items || []).map(it => String(it.context && it.context[it.context.length - 1])).join('|');
    listOrder(inst, sortCmp);
    badgeNote(`Colour sort: ${src}, ${ls.length} animals (${known} with known colour genes), ${sortDir > 0 ? 'up' : 'down'} (${Date.now() % 100000})`);
    return '';
}
// 16.12. 01:10: an error in the click (the game's data store refusing the
// write) was silent: it is logged now, and the sort undone
function sortClick(e) {
    e.stopPropagation();
    e.preventDefault();
    // 16.12. 10:00 (MrPantone: not every click changes the column): one click
    // is one step, a second event of the same click (within 250 ms) is dropped
    const now = Date.now();
    if (now - sortClickAt < 250) return;
    sortClickAt = now;
    const was = !sortOn ? 'off' : (sortDir > 0 ? 'up' : 'down');
    try { sortStep(); } catch (x) { badgeNote(`Colour sort: error ${String((x && x.message) || x)}`); try { sortOff(''); } catch (y) { /* nothing more */ } }
    badgeNote(`Colour header click: ${was} -> ${!sortOn ? 'off' : (sortDir > 0 ? 'up' : 'down')}`);
}
let sortClickAt = 0;
// 16.12. 09:50 (MrPantone's market: after our sort a click on Mablevi's row
// selected Erikas, the animal of that row in the game's own order; the same
// in the storage, Iyapo -> Uwimana): the game selects by its own order, a
// reordered list would buy or send the wrong animal. Off until there is a
// way that keeps the game's selection right; the filter (dimming) stays.
// 09:55: the log showed why: the header bar's listener (meant for the game's
// column headers) also heard the click on a row, turned our sort off and
// rebuilt the list in the game's order before the click reached the row;
// the click then landed on the animal now standing there. Row clicks no
// longer end the sort.
const SORT_SAFE = true;
let sortBlockNoted = false;
function sortStep() {
    if (!SORT_SAFE) {
        if (sortOn) sortOff('off for safety');
        if (!sortBlockNoted) { sortBlockNoted = true; badgeNote('Colour sort: off for safety (the game selects by its own row order)'); }
        return;
    }
    if (sortOn && sortDir < 0) { sortOff('click'); return; }
    if (sortOn) sortDir = -1;
    const why = sortSet();
    if (why) { sortOn = true; sortOff(''); badgeNote(`Colour sort: not possible (${why})`); return; }
    sortOn = true;
    sortRows = '';
    sortButtonState();
}
// a state class (hovered, toggled, filtersApplied) on an element and on all
// of its parts, the way the game's components pass their modifiers down
function headCls(el, c, on) {
    if (!el) return;
    for (const e of [el, ...el.querySelectorAll('*')]) if (e.classList && e.classList.contains(c) != on) { if (on) e.classList.add(c); else e.classList.remove(c); }
}
// 16.12. 00:50 (MrPantone: the header rebuilt itself and jumped on every page,
// label and funnel apart; no hover and no underline like its neighbours): our
// header is a copy of the game's maturity header (same classes: underline,
// hover colour, filter button), made once per list header, laid over the gap
// right of maturity and moved from the header's own boxes, so a new page
// does not touch it; hover states are set by us, as the game's own tabs do
// 16.12. 01:03 (MrPantone: the hover of the header like its neighbours): the
// game tints the whole column while its header is hovered; ours gets a pink
// band over the colour gap of every row (no pointer events)
// 16.12. 01:57 (MrPantone: the band lit the immunity column): the game's UI
// engine does not take 'left:100%' / calc() against the cell: the cell's
// own layout width (offsetWidth, not a screen rect) in px instead
// an element's place inside an ancestor from the layout offsets (the
// offsetParent chain); null when the chain does not reach it
function offsetIn(e, anc) {
    let x = 0, y = 0, n = e;
    while (n && n !== anc) { x += n.offsetLeft || 0; y += n.offsetTop || 0; n = n.offsetParent; }
    return n === anc ? { x, y } : null;
}
// 16.12. 02:15 (MrPantone's screenshots: band and chips ~20 px right of the
// header in every row): the UI engine places an absolute child from its
// container's CONTENT box, not the padding box: its left padding is taken off
function padL(e) { return e ? parseFloat(getComputedStyle(e).paddingLeft) || 0 : 0; }
function cellEnd(e) { return Math.max(0, (e.offsetWidth || 0) - (e.clientLeft || 0)); }
function anchorIn(e) { if (e.style.position != 'relative') e.style.position = 'relative'; }
function colHover(on) {
    for (const o of document.querySelectorAll('.' + FILT_CLASS + '.colhov')) o.remove();
    if (!on) return;
    // 16.12. 01:56: inside each row's maturity cell, in its right margin
    for (const p of intPairs()) {
        if (p.head || !p.a || !p.a._blGap) continue;
        const row = p.r.closest ? p.r.closest(ROW_SELECTOR) : null;
        const li = row && (row.querySelector('.MarketAnimalListItem_listRoot') || row);
        if (!li) continue;
        anchorIn(li);
        const at = offsetIn(p.a, li);
        if (!at) continue;
        const b = document.createElement('div');
        b.className = FILT_CLASS + ' colhov';
        b.style.cssText = `position:absolute;top:0px;height:${f2(li.clientHeight || li.offsetHeight)}px;left:${f2(at.x - (li.clientLeft || 0) - padL(li) + cellEnd(p.a))}px;width:${f2(INT_W * remPx())}px;z-index:1;pointer-events:none;background-color:rgba(224,90,130,0.2);`;
        li.appendChild(b);
        if (!bandNoted && (li.offsetHeight || 0) > 0) {
            bandNoted = true;
            // check only: where band, header and chips landed on screen
            const R = el => { const q = el && el.getBoundingClientRect(); return q ? `${Math.round(q.left)}+${Math.round(q.width)}` : '-'; };
            badgeNote(`Colour column (anchored): band ${R(b)}, header ${R(document.querySelector('.' + SORT_CLASS + '.head'))}, chips ${R(row.querySelector('.' + COL_CLASS))}, maturity cell ${R(p.a)}`);
        }
    }
}
let bandNoted = false;
function colHeader(lh) {
    const hp = headPair(lh);
    if (!hp) return null;
    let h = lh.querySelector('.' + SORT_CLASS + '.head');
    if (!h) {
        h = hp.a.cloneNode(true);
        for (const e of [h, ...h.querySelectorAll('*')]) {
            if (e.removeAttribute) e.removeAttribute('id');
            if (e.classList) for (const c of ['toggled', 'hovered', 'hover', 'focused', 'filtersApplied', 'disabled', 'maturityTab']) e.classList.remove(c);
        }
        for (const e of h.querySelectorAll('.ManagementListHeadingTab_arrow, .ManagementListHeadingTab_inputIcon, .ManagementListHeadingTab_icon, .ManagementListHeadingTab_tooltip')) e.remove();
        h.className += ' ' + SORT_CLASS + ' head';
        h.style.cssText = 'position:absolute;z-index:4;';
        const tab = h.querySelector('.ManagementListHeadingTab_root');
        const lab = h.querySelector('.ManagementListHeadingTab_label');
        if (lab) lab.textContent = tx('Farbe');
        if (tab) {
            // 16.12. 02:16 (MrPantone's comparison with the game's Maturity
            // hover): only the header cell is tinted, all of it with the
            // funnel, no band in the rows: the tab's hover colour is taken
            // over by the whole cell
            // 16.12. 12:20 (MrPantone's video: our hover tint came only now and
            // then, the maturity funnel stayed pink): our header sits inside
            // the game's maturity cell, so the game never hears the mouse
            // leave its funnel; its hover marks are taken off while ours is
            // on, and our tint is the game's own (pink at 0.2), hovered or sorted
            const on = v => {
                h._blHov = v;
                if (v) for (const e of [hp.a, ...hp.a.querySelectorAll('.hovered')]) if (!isOurNode(e) && e.classList) e.classList.remove('hovered');
                headTint(h);
            };
            // 16.12. 11:50 (MrPantone's video: no hover on our header at all):
            // mouseenter/leave do not come here; the page's own mouse moves
            // decide (see ensureStyle)
            h._blHover = on;
            // inside the game's maturity cell: our clicks stay ours
            tab.addEventListener('click', e => { e.stopPropagation(); e.preventDefault(); sortClick(e); });
            for (const ev of ['mousedown', 'mouseup']) h.addEventListener(ev, e => e.stopPropagation());
        }
        const fb = [...h.children].find(e => e !== tab && !(tab && tab.contains(e)));
        if (fb) {
            fb.classList.add('fun');
            fb.addEventListener('mouseenter', () => headCls(fb, 'hover', true));
            fb.addEventListener('mouseleave', () => headCls(fb, 'hover', false));
            fb.addEventListener('click', e => { e.stopPropagation(); e.preventDefault(); filt.open = !filt.open; filt.page = rowsKey([...document.querySelectorAll(ROW_SELECTOR)]); filtPop(fb); });
        }
        badgeNote('Colour header: made from the maturity header, inside its cell');
    }
    // 16.12. 01:56 (MrPantone: anchor, don't measure): the header sits inside
    // the header's maturity cell, in its right margin, as the chips do in the
    // rows' cells: aligned by construction
    anchorIn(hp.a);
    if (h.parentNode !== hp.a) hp.a.appendChild(h);
    const set = (k, v) => { if (h.style[k] != v) h.style[k] = v; };
    // 16.12. 02:34 (MrPantone: the gap before our header, see the
    // underlines): the game's own gap between two header cells, taken from
    // the maturity cell and the one before it, opens our cell too
    const pv = hp.a.previousElementSibling;
    if (pv && pv.offsetWidth > 0) { const g = hp.a.offsetLeft - (pv.offsetLeft + pv.offsetWidth); if (g >= 0 && g < 40) colGap = g; }
    set('left', `${f2(cellEnd(hp.a) + colGap)}px`);
    set('top', '0px');
    set('width', `${f2(INT_W * remPx() - colGap)}px`);
    set('height', `${f2(hp.a.clientHeight || hp.a.offsetHeight)}px`);
    set('opacity', labelWait ? '0' : '1');
    return h;
}
function colourSort() {
    const lh = listHead();
    if (gapOn && lh) {
        const h = colHeader(lh);
        for (const o of document.querySelectorAll('.' + SORT_CLASS)) if (o !== h) o.remove();
        sortButtonState();
        if (h) {
            const bar = lh.parentElement;
            if (bar && !bar._blSort) {
                bar._blSort = true;
                bar.addEventListener('click', e => { if (sortOn && !isOurNode(e.target) && !rowOf(e.target)) sortOff('game column sort'); }, true);
            }
        }
        sortKeep();
        return;
    }
    const geo = (badgeOpts.colourStyle == 'column' || !badgeOpts.colourStyle) ? colGeometry() : null;
    const head = geo ? lh : document.querySelector('.ratingsTab');
    if (head && !head.querySelector('.' + SORT_CLASS)) {
        const btn = document.createElement('div');
        btn.className = SORT_CLASS;
        btn.style.cssText = 'display:inline-block;margin:0px;padding:0px 2px;font-size:13px;font-weight:bold;line-height:15px;white-space:nowrap;cursor:pointer;';
        btn.addEventListener('click', sortClick);
        if (geo) btn.style.position = 'absolute';
        else btn.style.position = 'relative';
        btn.style.zIndex = '4';
        head.appendChild(btn);
        // another header (the game's own sort) ends ours
        const bar = head.parentElement;
        if (bar && !bar._blSort) {
            bar._blSort = true;
            bar.addEventListener('click', e => { if (sortOn && !isOurNode(e.target) && !rowOf(e.target)) sortOff('game column sort'); }, true);
        }
    }
    // 15.12. 18:14 (MrPantone: "Colour" twice): only the label in this header
    for (const o of document.querySelectorAll('.' + SORT_CLASS)) if (!head || o.parentNode !== head) { o.remove(); badgeNote('Colour header: second copy removed'); }
    sortButtonState();
    const btn = head && head.querySelector('.' + SORT_CLASS);
    if (btn && geo) {
        // the header label 'Farbe' at our column's x, vertically centred
        const ref = btn.offsetParent || head, rr = ref.getBoundingClientRect(), hr = head.getBoundingClientRect();
        const left = `${f2(geo.x + Math.max(0, (geo.w - btn.getBoundingClientRect().width) / 2) - rr.left)}px`, top = `${f2(hr.top + hr.height / 2 - 7.5 - rr.top)}px`;
        if (btn.style.left != left) btn.style.left = left;
        if (btn.style.top != top) btn.style.top = top;
        const op = labelWait ? '0' : '1';
        if (btn.style.opacity != op) btn.style.opacity = op;
    }
    sortKeep();
}
// a market page is 12 offers: a new page ends the sort; the storage list
// is one list (rows come and go while scrolling): new animals get their rank
function sortKeep() {
    if (!sortOn) return;
    if (onMarketScreen()) {
        const rows = [...document.querySelectorAll(ROW_SELECTOR)];
        // 16.12. 10:00 (log: 'off (new page or filter)' right after our own
        // rebuild): new rows are compared only once they carry their badges
        if (!rows.length) return;
        if (rows.some(r => !r.querySelector('.' + BADGE_CLASS))) return;
        const k = rowsKey(rows);
        if (!sortRows) { sortRows = k; return; }
        if (k != sortRows) sortOff('new page or filter');
        return;
    }
    if (!onStorageScreen()) { sortOff('left the list'); return; }
    const n = lastDecorate ? lastDecorate[0].filter(l => l.source == 'storage' && l.key).length : 0;
    if (n != sortN) { sortSet(); return; }
    // the game made a new list component (e.g. after a click): ours again
    const now = listInst();
    if (now && now !== sortInst) { badgeNote('Colour sort: kept after game update (new list component)'); sortSet(); }
}

// ---- 16.12. 00:25 (MrPantone: "you cannot search yet"): a funnel right of the
// column's label opens a small list of the colours on this page (chip per
// species and switch) and shows / carries / any. Rows without a chosen
// colour are dimmed (opacity, no row is moved or hidden, so a click or a
// purchase still hits the animal under the pointer). The choice is kept per
// species while paging.
const filt = { sel: new Set(), mode: 'any', open: false, page: '' };
const rowCol = row => { const b = row.querySelector('.' + BADGE_CLASS); return b && b._colour; };
function filtMatch(c) {
    if (!c || !c.me || c.me.unknown) return false;
    const ok = n => filt.sel.has(c.species + '|' + n);
    return (filt.mode != 'carries' && c.me.shows.some(ok)) || (filt.mode != 'shows' && c.me.carries.some(ok));
}
// 16.12. 00:34 (MrPantone's screenshot: dimmed rows showed ghost copies of
// their parts): the engine draws opacity on a whole row badly, so a dimmed
// row gets a cream veil of ours over it instead (no pointer events)
// rows whose colours are not known yet are never veiled; no match on the
// page: nothing veiled, the funnel turns orange
let filtNone = false;
function filtRows() {
    const rows = [...document.querySelectorAll(ROW_SELECTOR)];
    const known = rows.filter(r => { const c = rowCol(r); return c && c.me && !c.me.unknown; });
    filtNone = !!filt.sel.size && known.length > 0 && !known.some(r => filtMatch(rowCol(r)));
    for (const row of rows) {
        const li = row.querySelector('.MarketAnimalListItem_listRoot') || row;
        let veil = [...li.children].find(e => e.classList && e.classList.contains(FILT_CLASS) && e.classList.contains('veil'));
        const c = rowCol(row);
        const want = filt.sel.size && !filtNone && c && c.me && !c.me.unknown && !filtMatch(c);
        if (!want) { if (veil) veil.remove(); continue; }
        if (veil) continue;
        if (window.getComputedStyle(li).position == 'static') li.style.position = 'relative';
        veil = document.createElement('div');
        veil.className = FILT_CLASS + ' veil';
        veil.style.cssText = 'position:absolute;left:0px;top:0px;width:100%;height:100%;z-index:20;pointer-events:none;background-color:rgba(251,243,228,0.72);border-radius:12px;';
        li.appendChild(veil);
    }
}
// 16.12. 01:13 (MrPantone, decision card 'Ja, mitschalten'): in the market our
// 'shows' also switches on the game's own server filter 'has colour variant'
// (the event its filter menu sends, then its confirm), so every page brings
// only animals with a visible colour; any / carries gives it back the state
// it had before we touched it. Storage: never.
const MARKET_FILTERS = ['hubAnimalsData', 'animalMarketData', 'filters'];
const srv = { owned: false };
function srvSend(on) {
    const eng = window.engine;
    if (!eng || !eng.trigger) throw new Error('no engine');
    eng.trigger('AnimalMarket_FilterColormorph', on);
    eng.trigger('AnimalMarket_FilterMenuConfirm');
}
function serverColour() {
    try {
        const want = filt.mode == 'shows' && onMarketScreen();
        if (want && !srv.owned) {
            if (val(MARKET_FILTERS, 'hasColormorph') === true) return;   // set by the player: left alone
            srvSend(true);
            srv.owned = true;
            badgeNote(`Colour filter: server colormorph on (${Date.now()})`);
        }
        else if (srv.owned && filt.mode != 'shows') {   // another tab: kept for the way back
            srvSend(false);
            srv.owned = false;
            badgeNote(`Colour filter: server colormorph off (${Date.now()})`);
        }
    }
    catch (e) { badgeNote(`Colour filter: server colormorph error ${String((e && e.message) || e)}`); }
}
function filtSay() {
    badgeNote(`Colour filter: ${filt.sel.size ? [...filt.sel].join(', ') + ' (' + filt.mode + ')' : 'off'}`);
}
function filtPop(btn) {
    let pop = document.querySelector('.' + FILT_CLASS + '.pop');
    if (!filt.open) { if (pop) pop.remove(); return; }
    // the colours on this page and the chosen ones
    const seen = new Map();
    for (const row of document.querySelectorAll(ROW_SELECTOR)) {
        const c = rowCol(row);
        if (c && c.me) for (const [col, , n] of colourList(c.species, c.me)) if (n > 0 && !seen.has(c.species + '|' + n)) seen.set(c.species + '|' + n, [c.species, n, col]);
    }
    for (const k of filt.sel) if (!seen.has(k)) { const [sp, n] = k.split('|'); seen.set(k, [sp, Number(n), chipColour(sp, Number(n), '')[0]]); }
    const key = JSON.stringify([[...seen.keys()], [...filt.sel], filt.mode]);
    if (filt.page != rowsKey([...document.querySelectorAll(ROW_SELECTOR)])) {
        // 16.12. 00:34 (MrPantone: paging with the list open): a new page closes it
        if (pop) { filt.open = false; for (const o of document.querySelectorAll('.' + FILT_CLASS + '.pop')) o.remove(); return; }
        filt.page = rowsKey([...document.querySelectorAll(ROW_SELECTOR)]);
    }
    if (!pop) {
        for (const o of document.querySelectorAll('.' + FILT_CLASS + '.pop')) o.remove();
        pop = document.createElement('div');
        pop.className = FILT_CLASS + ' pop';
        pop.style.cssText = 'position:absolute;z-index:60;background-color:#FBF3E4;border:2px solid #C9B79C;border-radius:8px;padding:6px;display:flex;flex-direction:column;';
        document.body.appendChild(pop);
        // gone with the list (another screen): the popup goes too
        const t = setInterval(() => {
            if (pop.parentNode && document.body.contains(btn) && btn.getBoundingClientRect().width > 0) return;
            clearInterval(t);
            pop.remove();
            filt.open = false;
        }, 500);
    }
    const r = btn.getBoundingClientRect();
    pop.style.left = `${f2(r.left - 8)}px`;
    pop.style.top = `${f2(r.bottom + 6)}px`;
    if (pop.dataset.k == key) return;
    pop.dataset.k = key;
    pop.textContent = '';
    const line = () => { const d = document.createElement('div'); d.style.cssText = 'display:flex;flex-direction:row;align-items:center;margin:2px 0px;'; pop.appendChild(d); return d; };
    const text = (box, t, on, fn) => {
        const d = document.createElement('div');
        d.style.cssText = `padding:2px 7px;margin-right:4px;border-radius:9px;font-size:13px;font-weight:bold;line-height:16px;cursor:pointer;white-space:nowrap;color:${on ? '#FFFFFF' : '#5A5048'};background-color:${on ? '#E05A82' : '#EFE3CF'};`;
        d.textContent = t;
        d.addEventListener('click', e => { e.stopPropagation(); e.preventDefault(); fn(); });
        box.appendChild(d);
    };
    const redo = () => { serverColour(); filtRows(); filtSay(); filtPop(btn); filtState(btn); };
    const m = line();
    for (const [k, t] of [['any', tx('egal')], ['shows', tx('zeigt')], ['carries', tx('trägt')]]) text(m, t, filt.mode == k, () => { filt.mode = k; redo(); });
    const species = new Set([...seen.values()].map(v => v[0]));
    for (const sp of species) {
        const l = line();
        if (species.size > 1) { const n = document.createElement('div'); n.style.cssText = 'font-size:12px;color:#5A5048;margin-right:6px;white-space:nowrap;'; n.textContent = speciesLabel(sp) || sp; l.appendChild(n); }
        for (const [k, [s2, n, col]] of seen) {
            if (s2 != sp) continue;
            const w = document.createElement('div');
            const on = filt.sel.has(k);
            w.style.cssText = `margin-right:4px;padding:1px;border-radius:15px;cursor:pointer;border:2px solid ${on ? '#E05A82' : 'transparent'};`;
            if (filt.sel.size && !on) w.style.opacity = '0.55';
            w.appendChild(ownChip(24, col, true, n));
            w.addEventListener('click', e => { e.stopPropagation(); e.preventDefault(); if (on) filt.sel.delete(k); else filt.sel.add(k); redo(); });
            l.appendChild(w);
        }
    }
    if (!seen.size) { const l = line(); l.textContent = tx('keine Farbe'); }
    if (srv.owned) { const l = line(); l.style.cssText += 'font-size:11px;color:#8A7C6C;'; l.textContent = tx('Server: nur Farbvarianten'); }
    const b = line();
    if (filt.sel.size) text(b, tx('alle zeigen'), false, () => { filt.sel.clear(); redo(); });
    text(b, '×', false, () => { filt.open = false; filtPop(btn); });
}
function filtState(btn) {
    if (btn.classList.contains('fun') && !btn.classList.contains(FILT_CLASS)) { headCls(btn, 'filtersApplied', filt.sel.size > 0 && !filtNone); return; }
    const c = filt.sel.size ? (filtNone ? '#D08A2B' : '#E05A82') : '#5A5048';
    const p = btn.querySelector('polygon');
    if (p && p.getAttribute('fill') != c) p.setAttribute('fill', c);
}
function colourFilter() {
    const head = document.querySelector('.' + SORT_CLASS + '.head');
    const hfb = head && head.querySelector('.fun');
    if (hfb) {
        for (const o of document.querySelectorAll('.' + FILT_CLASS + '.fun')) o.remove();
        filtRows();
        filtState(hfb);
        if (filt.open) filtPop(hfb);
        return;
    }
    const label = document.querySelector('.' + SORT_CLASS);
    let btn = document.querySelector('.' + FILT_CLASS + '.fun');
    if (!label || !label.parentNode) { if (btn) btn.remove(); filt.open = false; filtPop(null); filtRows(); return; }
    if (!btn || btn.parentNode !== label.parentNode) {
        if (btn) btn.remove();
        btn = document.createElement('div');
        btn.className = FILT_CLASS + ' fun';
        btn.style.cssText = 'position:absolute;z-index:4;width:14px;height:14px;cursor:pointer;';
        btn.innerHTML = '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 14 14"><polygon points="1,2 13,2 8.5,7.5 8.5,12.5 5.5,11 5.5,7.5" fill="#5A5048"/></svg>';
        btn.addEventListener('click', e => { e.stopPropagation(); e.preventDefault(); filt.open = !filt.open; filt.page = rowsKey([...document.querySelectorAll(ROW_SELECTOR)]); filtPop(btn); });
        label.parentNode.appendChild(btn);
    }
    const left = `${f2(label.offsetLeft + label.offsetWidth + 3)}px`, top = `${f2(label.offsetTop + 1)}px`;
    if (btn.style.left != left) btn.style.left = left;
    if (btn.style.top != top) btn.style.top = top;
    if (btn.style.opacity != label.style.opacity) btn.style.opacity = label.style.opacity;
    filtRows();
    filtState(btn);
    if (filt.open) filtPop(btn);
}

