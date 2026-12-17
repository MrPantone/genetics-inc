// Shared: colour marks in the game's own park animal list (Management >
// Animals, AnimalListItem.js rows). 06.12. (MrPantone): mark the colour
// carriers in the park table. Needs the helper (1.7+), which sends every
// park animal's colour gene; without it no marks appear. The list lives in
// the game's HUD page: BreedLab's lab.js calls this (Genetics Inc. has no HUD
// page, so it cannot mark this list).
//
// The game's list is virtualised and positions its rows itself: the row's
// own style is never touched. The mark is a small pill inside the species
// cell (that cell only gets position:relative so the pill can sit in it).
import { colourOfListing, colourName, realOnly } from './colour.js';
import { plain, sameSpecies, speciesLabel } from './gameui.js';
import { txl } from './i18n.js';
import { colourList, ownChip, chipFigure, rowKey } from './badges.js';

export const PARK_ROW = '.AnimalListItem_root';
export const PARK_MARK = 'GL_parkColour';

// 06.12. (MrPantone): round colour chips as on the market's colour badge
// (filled = shows, ring = carries), a bit bigger, at the right end of the
// name column just before the species cell; they may overlap the row's edge.
// They hang on the row (the species cell clips its children), placed from
// the cells' positions; colours set one style property at a time.
const CHIP = 22;   // 16.12.: as the trade hub's chips, a bit smaller for the park rows

// 16.12. 15:20 (two animals of one name got one animal's chips in the
// storage): a name that two park animals share is told apart by the game's
// row ID (if it is the GUID), the species, the place and the age in the row
let pickNoted = 0;
function pickAnimal(row, cands, sp, strict = false) {
    if (cands.length <= 1 && !strict) return cands[0];
    if (!cands.length) return null;
    const rk = rowKey(row);
    const byKey = rk && cands.find(x => x.guid && String(x.guid) == rk);
    if (byKey) return byKey;
    let c = cands.filter(x => sameSpecies(speciesLabel(x.species), sp));
    if (c.length <= 1) return c[0];
    const text = plain(row.textContent || '');
    const at = c.filter(x => x.habitat && text.includes(x.habitat));
    if (at.length) c = at;
    if (c.length > 1) {
        const mAge = /(\d+(?:\.\d+)?)\s*(?:years?|yrs?|Jahre?)/i.exec(text);
        const age = mAge ? Number(mAge[1]) : NaN;
        if (isFinite(age)) {
            const near = c.filter(x => x.ageYears != null && Math.abs(x.ageYears - age) < 0.15);
            if (near.length) c = near;
        }
    }
    if (strict && c.length == cands.length) return null;   // no place or age matched
    if (c.length > 1 && pickNoted < 5) {
        pickNoted++;
        try { console.log(`Park list: ${c.length} animals for one row (${text.slice(0, 60)}), row ID ${rk || 'none'}`); } catch (e) { /* */ }
    }
    return c.length == 1 ? c[0] : null;
}

// mine: the park animals (name, species, genes); colourOf(a) -> { shows, carries } or null
// returns how many rows had a name the park scan does not know (renamed)
export function markParkList(mine, colourOf = colourOfListing) {
    const rows = document.querySelectorAll(PARK_ROW);
    let unknownNames = 0;
    if (!rows.length) return 0;
    const byName = new Map();
    for (const m of mine || []) {
        const k = plain(m.name).trim();
        if (!byName.has(k)) byName.set(k, []);
        byName.get(k).push(m);
    }
    rows.forEach(row => {
        const cell = row.querySelector('.AnimalListItem_container.species');
        if (!cell) return;
        // the old pill inside the species cell (before 06.12. evening)
        const old = cell.querySelector('.' + PARK_MARK);
        if (old) old.remove();
        const nameEl = row.querySelector('.AnimalListItem_content .ListItem_label') || row.querySelector('.ListItem_label');
        const spEl = cell.querySelector('.AnimalListItem_label');
        const cands = byName.get(nameEl ? String(nameEl.textContent || '').trim() : '') || [];
        const sp = spEl ? spEl.textContent : '';
        // 16.12. 17:25 (MrPantone: a renamed animal lost its chips): until the
        // next park scan knows the new name, the animal of this species in
        // the row's place and of the row's age, if it is the only one
        if (!cands.length) unknownNames++;
        const m = cands.length ? pickAnimal(row, cands, sp) : pickAnimal(row, (mine || []).filter(x => sameSpecies(speciesLabel(x.species), sp)), sp, true);
        const c0 = m ? colourOf(m) : null;
        const c = c0 ? realOnly(c0, m.species) : null;
        let tag = [...row.children].find(x => x.classList && x.classList.contains(PARK_MARK));
        // 17.12. (MrPantone: the renamed animal's chip came back after ~15 s):
        // a row whose name the scan does not know yet keeps the chips it had
        // (for up to a minute), until the new name is scanned
        if (!m && !cands.length && tag && Date.now() - Number(tag.dataset.at || 0) < 60000) return;
        if (!c || (!c.shows.length && !c.carries.length)) {
            if (tag) tag.remove();
            return;
        }
        const H = Math.max(16, Math.min(40, (row.offsetHeight || 40) - 6));
        const cols = colourList(m.species, c);
        const fig = chipFigure(cols.length, cols.length <= 2 ? 2 * CHIP + 2 : H, cols.length <= 2 ? CHIP : H);
        const key = `${fig.d}|${m.species}|${c.shows.join(',')}|${c.carries.join(',')}|${c.shows.concat(c.carries).map(n => colourName(m.species, n)).join(',')}`;
        if (!tag) {
            tag = document.createElement('div');
            tag.className = PARK_MARK;
            tag.style.cssText = 'position:absolute;z-index:6;display:flex;flex-direction:row;align-items:center;justify-content:flex-end;pointer-events:none;margin:0px;';
            row.appendChild(tag);
        }
        if (tag.dataset.k != key) {
            tag.dataset.k = key;
            while (tag.firstChild) tag.removeChild(tag.firstChild);
            // 16.12. 15:20 (MrPantone: the chips' style as in the trade hub):
            // the same chips and figure as the market's colour column
            const figBox = document.createElement('div');
            figBox.style.cssText = `position:relative;flex-shrink:0;margin:0px;width:${fig.w.toFixed(2)}px;height:${fig.h.toFixed(2)}px;`;
            cols.map((x, i) => [x, i]).reverse().forEach(([[col, shown, n, hid], i]) => {
                const ch = ownChip(fig.d, col, shown, n, hid);
                ch.style.position = 'absolute';
                ch.style.left = `${fig.at[i][0].toFixed(2)}px`;
                ch.style.top = `${fig.at[i][1].toFixed(2)}px`;
                figBox.appendChild(ch);
            });
            tag.appendChild(figBox);
            tag.dataset.w = String(fig.w);
        }
        tag.dataset.at = String(Date.now());
        // right end of the name column = just left of the species cell; the
        // box is the row's height and centres the figure itself (flex)
        try {
            const rr = row.getBoundingClientRect(), cr = cell.getBoundingClientRect();
            const k = row.offsetWidth / (rr.width || 1) || 1;
            const w = Number(tag.dataset.w) || CHIP;
            tag.style.left = `${Math.round((cr.left - rr.left) * k - w - 4)}px`;
            tag.style.width = `${Math.ceil(w)}px`;
            tag.style.top = '0px';
            tag.style.height = `${row.offsetHeight}px`;
        }
        catch (e) { /* next round */ }
    });
    return unknownNames;
}

// 06.12. (MrPantone: the chips vanished now and then and came back): the game
// redraws its rows (new values, recycled rows) and drops our chips; the 2 s
// tick brought them back. Now a change in the list marks again at once.
// Only the game's own changes count (our chips' nodes are ignored), so our
// marking never sets off the next one.
const isMark = n => {
    for (let i = 0; n && i < 4; i++, n = n.parentElement) if (n.classList && n.classList.contains(PARK_MARK)) return true;
    return false;
};
let watched = null, watcher = null, pending = 0;
export function watchParkList(run) {
    const row = document.querySelector(PARK_ROW);
    const list = row && row.parentElement && (row.parentElement.parentElement || row.parentElement);
    if (!list || list == watched) return;
    if (watcher) watcher.disconnect();
    watched = list;
    watcher = new MutationObserver(recs => {
        if (pending) return;
        const theirs = recs.some(r => !isMark(r.target)
            && ![...r.addedNodes, ...r.removedNodes].every(isMark));
        if (!theirs) return;
        pending = setTimeout(() => {
            pending = 0;
            try { run(); } catch (e) { /* next tick */ }
        }, 30);
    });
    watcher.observe(list, { childList: true, subtree: true });
}

