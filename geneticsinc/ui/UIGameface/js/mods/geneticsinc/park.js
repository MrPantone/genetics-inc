// Genetics Inc. in the park (HUD page): the logo button with the settings
// menu and log (panel.js), and colour marks in the game's own park animal
// list (Management > Animals) when the helper sends colour genes.
// Read only, like the rest of Genetics Inc.
import { mountPanel, onSettings, settings, send, log } from './panel.js';
import { parseMine } from './listings.js';
import { setColourGenes } from './colour.js';
import { markParkList, watchParkList, PARK_ROW, PARK_MARK } from './parklist.js';

let mine = [];
let mineAt = 0;
let marks = 0;

engine.on('GeneticsInc_UI_MineData', text => {
    mine = parseMine(text);
});
engine.on('GeneticsInc_UI_ColourGenes', text => {
    setColourGenes(text);
});

function unmark() {
    document.querySelectorAll('.' + PARK_MARK).forEach(n => n.remove());
}

function tick() {
    // own animals now and then (new young, moves; empty right after loading)
    if (Date.now() - mineAt > (mine.length ? 60000 : 5000)) {
        mineAt = Date.now();
        send('GeneticsInc_UI_Mine', 1);
    }
    if (!document.querySelector(PARK_ROW)) return;
    if (!settings.parkMarks) {
        unmark();
        return;
    }
    try {
        // 16.12. 17:25 (MrPantone: a renamed animal lost its chips): a name the
        // park scan does not know asks for a new scan and the animals again
        // every 5 s, until it is known
        if (markParkList(mine) > 0 && Date.now() - mineAt > 5000) {
            mineAt = Date.now();
            send('GeneticsInc_UI_Mine', 2);
        }
        watchParkList(() => { if (settings.parkMarks) markParkList(mine); });
    }
    catch (e) {
        // next tick
    }
    const n = document.querySelectorAll('.' + PARK_MARK).length;
    if (n && n != marks) log(`Park animal list: ${n} colour marks`);
    marks = n;
}

// BreedLab's park window does all this itself: never both
if (!window.BreedLabMain && !window.GeneticsIncPark) {
    window.GeneticsIncPark = true;
    const start = () => {
        mountPanel({ where: 'park' });
        onSettings(() => { if (!settings.parkMarks) unmark(); });
        setInterval(tick, 1500);
        // the beat for the helper: beacon rebuilt, mailbox read (Lua)
        setInterval(() => send('GeneticsInc_UI_Beat', 1), 5000);
        send('GeneticsInc_UI_Mine', 1);
        mineAt = Date.now();
    };
    if (document.body) start();
    else document.addEventListener('DOMContentLoaded', start);
}
