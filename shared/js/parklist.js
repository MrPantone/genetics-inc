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
import { colourOfListing, chipColour, colourName, realOnly } from './colour.js';
import { plain, sameSpecies, speciesLabel } from './gameui.js';
import { txl } from './i18n.js';

export const PARK_ROW = '.AnimalListItem_root';
export const PARK_MARK = 'GL_parkColour';

// 06.12. (MrPantone): round colour chips as on the market's colour badge
// (filled = shows, ring = carries), a bit bigger, at the right end of the
// name column just before the species cell; they may overlap the row's edge.
// They hang on the row (the species cell clips its children), placed from
// the cells' positions; colours set one style property at a time.
const CHIP = 18;
function chip(sp, n, filled) {
    const [bg, fg] = chipColour(sp, n, '');
    const light = /^#F/i.test(bg);
    const d = document.createElement('div');
    d.style.cssText = `display:flex;align-items:center;justify-content:center;width:${CHIP}px;height:${CHIP}px;margin:0 1px;border-radius:${CHIP}px;`
        + `font-size:11px;font-weight:bold;line-height:${CHIP}px;box-sizing:border-box;`;
    d.style.borderStyle = 'solid';
    d.style.backgroundColor = filled ? (light ? '#FFFFFF' : bg) : '#FFF2DD';
    d.style.color = filled ? fg : (light ? '#9A8A75' : '#5B4A35');
    d.style.borderWidth = filled ? (light ? '2px' : '0px') : '2px';
    // 06.12. (MrPantone: white 'shows' and 'carries' looked alike): a light
    // colour shows as white with a dark rim, carries as a faint pale ring
    d.style.borderColor = light ? (filled ? '#6B5A45' : '#D9CFC0') : bg;
    // 06.12. (MrPantone: the 4 sat off centre): the line height must fit inside
    // the rim (box-sizing border-box), or the digit is pushed down
    d.style.lineHeight = `${CHIP - 2 * (parseFloat(d.style.borderWidth) || 0)}px`;
    d.textContent = String(n);
    return d;
}

// mine: the park animals (name, species, genes); colourOf(a) -> { shows, carries } or null
export function markParkList(mine, colourOf = colourOfListing) {
    const rows = document.querySelectorAll(PARK_ROW);
    if (!rows.length) return;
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
        const m = cands.length == 1 ? cands[0] : cands.find(x => sameSpecies(speciesLabel(x.species), sp));
        const c0 = m ? colourOf(m) : null;
        const c = c0 ? realOnly(c0, m.species) : null;
        let tag = [...row.children].find(x => x.classList && x.classList.contains(PARK_MARK));
        if (!c || (!c.shows.length && !c.carries.length)) {
            if (tag) tag.remove();
            return;
        }
        const key = `${m.species}|${c.shows.join(',')}|${c.carries.join(',')}|${c.shows.concat(c.carries).map(n => colourName(m.species, n)).join(',')}`;
        if (!tag) {
            tag = document.createElement('div');
            tag.className = PARK_MARK;
            tag.style.cssText = 'position:absolute;z-index:6;display:flex;flex-direction:row;align-items:center;pointer-events:none;';
            row.appendChild(tag);
        }
        if (tag.dataset.k != key) {
            tag.dataset.k = key;
            while (tag.firstChild) tag.removeChild(tag.firstChild);
            c.shows.forEach(n => tag.appendChild(chip(m.species, n, true)));
            c.carries.forEach(n => tag.appendChild(chip(m.species, n, false)));
        }
        // right end of the name column = just left of the species cell, centred in the row
        try {
            const rr = row.getBoundingClientRect(), cr = cell.getBoundingClientRect();
            const w = (c.shows.length + c.carries.length) * (CHIP + 2);
            tag.style.left = `${Math.round(cr.left - rr.left - w - 3)}px`;
            tag.style.top = `${Math.round((cr.top - rr.top) + (cr.height - CHIP) / 2)}px`;
        }
        catch (e) { /* next round */ }
    });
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

