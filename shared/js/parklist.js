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
import { colourOfListing } from './colour.js';
import { plain, sameSpecies, speciesLabel } from './gameui.js';
import { txl } from './i18n.js';

export const PARK_ROW = '.AnimalListItem_root';
export const PARK_MARK = 'GL_parkColour';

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
        const nameEl = row.querySelector('.AnimalListItem_content .ListItem_label') || row.querySelector('.ListItem_label');
        const spEl = cell.querySelector('.AnimalListItem_label');
        const cands = byName.get(nameEl ? String(nameEl.textContent || '').trim() : '') || [];
        const sp = spEl ? spEl.textContent : '';
        const m = cands.length == 1 ? cands[0] : cands.find(x => sameSpecies(speciesLabel(x.species), sp));
        const c = m ? colourOf(m) : null;
        const text = !c ? '' : (c.shows.length ? txl`Farbe ${c.shows.join(',')}`
            : (c.carries.length ? txl`Träger ${c.carries.join(',')}` : ''));
        let tag = cell.querySelector('.' + PARK_MARK);
        if (!text) {
            if (tag) tag.remove();
            return;
        }
        if (!tag) {
            if (!cell.style.position) cell.style.position = 'relative';
            tag = document.createElement('div');
            tag.className = PARK_MARK;
            // 06.12. (MrPantone): at top:-2px the cell's edge cut the pill off; it
            // now sits inside the cell's top edge, one pixel smaller
            tag.style.cssText = 'position:absolute;top:1px;right:2px;z-index:5;padding:0 5px;border-radius:6px;'
                + 'font-size:9px;line-height:10px;font-weight:bold;color:#fff;pointer-events:none;white-space:nowrap;';
            cell.appendChild(tag);
        }
        if (tag.textContent != text) tag.textContent = text;
        tag.style.background = c.shows.length ? '#589690' : '#F09000';
    });
}
