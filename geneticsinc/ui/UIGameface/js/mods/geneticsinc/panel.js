// Genetics Inc.: the round logo button and its settings menu, on the park
// page and on the trade hub page (06.12., MrPantone: "Icon im Park und im
// Marktplatz mit angehängtem Einstellungsmenü, hauptsächlich zum Tweaken
// der Anzeigen, ein englisch-sprachiges Log").
//
// Three tabs: Display (what the badges show), Log (English, kept by Lua for
// both pages, can be copied) and Status (helper connection, park scan).
// The settings are kept by Lua in the game's player save (the game's UI
// forgets localStorage at every start) and reach the other page at once.
// Inline styles only: the game's UI engine is picky with style sheets.
import { badgeOpts } from './badges.js';
import { scoreOpts } from './genetics.js';
import { uiLang } from './i18n.js';

// 06.12. (MrPantone): the menu in the game's language, or the one chosen under
// Language (it sets the badges' language too); the log stays English
const MENU_DE = {
    "On": "An",
    "Off": "Aus",
    "Badges in the trade hub": "Badges im Handelszentrum",
    "Badges": "Badges",
    "In the Animal Market": "Im Tierhandel",
    "In Animal Storage": "In der Aufbewahrung",
    "Partner name": "Partnername",
    "Partner's habitat": "Gehege des Partners",
    "Selling zoo": "Verkaufender Zoo",
    "Colour morphs and carriers": "Farbvarianten und Träger",
    "Partners from": "Partner aus",
    "Park + storage": "Park + Aufbewahrung",
    "Park": "Park",
    "Storage": "Aufbewahrung",
    "Scores": "Werte",
    "Hide badges below": "Badges ausblenden unter",
    "Breeding % by": "Zucht-% nach",
    "Average young": "Durchschnitt",
    "Best possible": "Bestmöglich",
    "Green from": "Grün ab",
    "Orange from": "Orange ab",
    "Look": "Aussehen",
    "Text size": "Textgröße",
    "Small": "Klein",
    "Normal": "Normal",
    "Large": "Groß",
    "Language": "Sprache",
    "Game": "Spiel",
    "English": "English",
    "Deutsch": "Deutsch",
    "Colour marks in the animal list": "Farbmarken in der Tierliste",
    "Reset to defaults": "Standard wiederherstellen",
    "Refresh": "Aktualisieren",
    "Copy": "Kopieren",
    "Nothing logged yet.": "Noch nichts protokolliert.",
    "copying...": "kopiere ...",
    "Helper app (colour carriers)": "Helfer-App (Farbträger)",
    "Connection": "Verbindung",
    "connected": "verbunden",
    "no data yet": "noch keine Daten",
    "Colour genes known": "Bekannte Farbgene",
    "Last update": "Letzte Aktualisierung",
    "Mailbox": "Postfach",
    "Beacon": "Beacon",
    "Without the Genetics Inc. Helper app the badges show the visible colour only. Start it from its desktop shortcut.": "Ohne die Genetics-Inc.-Helfer-App zeigen die Badges nur die sichtbare Farbe. Starte sie über die Desktop-Verknüpfung.",
    "Your zoo": "Dein Zoo",
    "Park animals read": "Gelesene Parktiere",
    "Park scan": "Park-Scan",
    "Mod": "Mod",
    "Version": "Version",
    "Park page": "Parkseite",
    "Trade hub page": "Handelsseite",
    "Settings": "Einstellungen",
    "Breeding intelligence for Planet Zoo 2": "Zuchtwissen für Planet Zoo 2",
    "Display": "Anzeige",
    "Log": "Protokoll",
    "Status": "Status",
    "never": "nie",
    "{} s ago": "vor {} s",
    "{} min ago": "vor {} min",
    "{} h ago": "vor {} h",
    "{} lines": "{} Zeilen",
    "{} ({} species)": "{} ({} Arten)"
};
function M(en, ...vals) {
    let t = uiLang() == 'de' && MENU_DE[en] != null ? MENU_DE[en] : en;
    for (const v of vals) t = t.replace('{}', String(v));
    return t;
}

export const VERSION = '0.2.0';
const LOGO = 'GeneticsInc/logo.svg';

// game-like colours (fixed values: the game's CSS variables went transparent)
const C = { sand: '#E1C37A', cream: '#FFF2DD', brown: '#725B4A', line: '#E3D4C0', teal: '#0F3B3A', green: '#589690',
    orange: '#F09000', gold: '#F2B33D', off: '#B8A48A', pink: '#E77C98' };

export const DEFAULTS = {
    market: true, storage: true, partner: true, place: true, seller: true, colour: true,
    minScore: 0, good: 75, ok: 60, size: 11, pool: 'both', parkMarks: true, lang: 'auto', rank: 'avg',
};
export const settings = Object.assign({}, DEFAULTS);

export function send(name, ...args) {
    try {
        engine.trigger(name, ...args);
    }
    catch (e) {
        // no engine (yet)
    }
}

// one line for the English log (Lua keeps it for both pages)
export function log(text) {
    send('GeneticsInc_UI_Log', String(text));
}

const listeners = [];
export function onSettings(fn) {
    listeners.push(fn);
}

function apply() {
    for (const k of Object.keys(badgeOpts)) if (k in settings) badgeOpts[k] = settings[k];
    // 15.12. (community): rank partners by the expected or the best possible young
    scoreOpts.rank = settings.rank == 'max' ? 'max' : 'avg';
    // the badges' language (shared/js/i18n.js reads window.BreedLabLang)
    window.BreedLabLang = settings.lang == 'en' || settings.lang == 'de' ? settings.lang : undefined;
    for (const fn of listeners) {
        try { fn(settings); }
        catch (e) { /* the page's own handler */ }
    }
}

function takeSettings(text) {
    let kept = {};
    try { kept = JSON.parse(String(text || '') || '{}') || {}; }
    catch (e) { kept = {}; }
    for (const k of Object.keys(DEFAULTS)) {
        settings[k] = typeof kept[k] == typeof DEFAULTS[k] ? kept[k] : DEFAULTS[k];
    }
    apply();
}

// 16.12. (MrPantone: settings not kept): known once Lua answered with the
// kept settings; until then nothing is saved (a save from the defaults
// replaced the kept settings), changes made meanwhile are put on top
let known = false;
const touched = {};
function save() {
    // only what differs from the defaults (printable ASCII for the save)
    const diff = {};
    for (const k of Object.keys(DEFAULTS)) if (settings[k] !== DEFAULTS[k]) diff[k] = settings[k];
    send('GeneticsInc_UI_SetSettings', JSON.stringify(diff));
}
let saveTimer = null;
function changed(what, key) {
    apply();
    render();
    if (!known) {
        if (key) touched[key] = settings[key];
        else for (const k of Object.keys(DEFAULTS)) touched[k] = settings[k];
    }
    else {
        if (saveTimer) clearTimeout(saveTimer);
        saveTimer = setTimeout(() => { saveTimer = null; save(); }, 800);
    }
    if (what) log('Setting changed: ' + what);
}

// ------------------------------------------------------------ small UI pieces
function el(tag, css, text) {
    const e = document.createElement(tag);
    if (css) e.style.cssText = css;
    if (text != null) e.textContent = text;
    return e;
}
function clickable(e, fn) {
    e.style.cursor = 'pointer';
    e.addEventListener('click', ev => { ev.stopPropagation(); fn(ev); });
    return e;
}
function pill(text, on, fn) {
    return clickable(el('div', `padding:2px 10px;border-radius:10px;font-weight:bold;font-size:12px;white-space:nowrap;`
        + `background:${on ? C.green : C.off};color:${C.cream};`, text), fn);
}
function row(label, ...right) {
    const r = el('div', `display:flex;flex-direction:row;align-items:center;padding:5px 8px;border-bottom:1px solid ${C.line};`);
    r.appendChild(el('div', 'flex:1;font-size:13px;', label));
    for (const x of right) r.appendChild(x);
    return r;
}
function toggle(label, key) {
    return row(label, pill(settings[key] ? M('On') : M('Off'), settings[key], () => {
        settings[key] = !settings[key];
        changed(`${label} ${settings[key] ? 'on' : 'off'}`, key);
    }));
}
function stepper(label, key, step, lo, hi, unit) {
    const box = el('div', 'display:flex;flex-direction:row;align-items:center;');
    const btn = (t, d) => clickable(el('div', `width:22px;height:22px;border-radius:11px;background:${C.brown};color:${C.cream};`
        + 'display:flex;align-items:center;justify-content:center;font-weight:bold;font-size:14px;', t), () => {
        const v = Math.max(lo, Math.min(hi, settings[key] + d));
        if (v == settings[key]) return;
        settings[key] = v;
        changed(`${label} ${v}${unit}`, key);
    });
    box.appendChild(btn('-', -step));
    box.appendChild(el('div', 'width:46px;text-align:center;font-weight:bold;font-size:13px;', `${settings[key]}${unit}`));
    box.appendChild(btn('+', step));
    return row(label, box);
}
function choice(label, key, options) {
    const box = el('div', 'display:flex;flex-direction:row;');
    for (const [v, text] of options) {
        const p = pill(text, settings[key] == v, () => {
            if (settings[key] == v) return;
            settings[key] = v;
            changed(`${label}: ${text}`, key);
        });
        p.style.marginLeft = '4px';
        box.appendChild(p);
    }
    return row(label, box);
}
function heading(text) {
    return el('div', `padding:8px 8px 3px 8px;font-size:11px;font-weight:bold;color:${C.teal};`, text);
}

// ------------------------------------------------------------ the panel
let where = 'market';
let open = false;
let tab = 'display';
let btn = null, panel = null, body = null;
let logLines = [], logNote = '', status = null;

function uiK() {
    let n = 18;
    try {
        n = parseFloat(document.documentElement.style.fontSize)
            || parseFloat(window.getComputedStyle(document.documentElement).fontSize) || 18;
    }
    catch (e) { /* unscaled */ }
    return n / 14.4 * 0.7;
}
function place() {
    if (!btn) return;
    const k = uiK();
    const size = Math.round(44 * k);
    // top right like BreedLab's button (Genetics Inc. never runs next to BreedLab)
    btn.style.width = btn.style.height = `${size}px`;
    btn.style.right = '14px';
    btn.style.top = `${Math.round(12 * k)}px`;
    panel.style.right = '14px';
    panel.style.top = `${Math.round(12 * k) + size + 6}px`;
    panel.style.maxHeight = `${Math.max(220, window.innerHeight - (Math.round(12 * k) + size + 30))}px`;
}

function renderDisplay() {
    body.appendChild(heading(where == 'park' ? M('Badges in the trade hub') : M('Badges')));
    body.appendChild(toggle(M('In the Animal Market'), 'market'));
    body.appendChild(toggle(M('In Animal Storage'), 'storage'));
    body.appendChild(toggle(M('Partner name'), 'partner'));
    body.appendChild(toggle(M("Partner's habitat"), 'place'));
    body.appendChild(toggle(M('Selling zoo'), 'seller'));
    body.appendChild(toggle(M('Colour morphs and carriers'), 'colour'));
    body.appendChild(choice(M('Partners from'), 'pool', [['both', M('Park + storage')], ['park', M('Park')], ['storage', M('Storage')]]));
    body.appendChild(heading(M('Scores')));
    body.appendChild(choice(M('Breeding % by'), 'rank', [['avg', M('Average young')], ['max', M('Best possible')]]));
    body.appendChild(stepper(M('Hide badges below'), 'minScore', 5, 0, 95, '%'));
    body.appendChild(stepper(M('Green from'), 'good', 5, 5, 100, '%'));
    body.appendChild(stepper(M('Orange from'), 'ok', 5, 0, 95, '%'));
    body.appendChild(heading(M('Look')));
    body.appendChild(choice(M('Text size'), 'size', [[10, M('Small')], [11, M('Normal')], [13, M('Large')]]));
    body.appendChild(choice(M('Language'), 'lang', [['auto', M('Game')], ['en', M('English')], ['de', M('Deutsch')]]));
    body.appendChild(heading(M('Park')));
    body.appendChild(toggle(M('Colour marks in the animal list'), 'parkMarks'));
    const reset = clickable(el('div', `margin:10px 8px 4px auto;padding:3px 12px;border-radius:10px;background:${C.brown};color:${C.cream};`
        + 'font-size:12px;font-weight:bold;align-self:flex-end;', M('Reset to defaults')), () => {
        Object.assign(settings, DEFAULTS);
        changed('all back to defaults');
    });
    body.appendChild(reset);
}

function clock(t) {
    const d = new Date(t);
    const p = n => String(n).padStart(2, '0');
    return `${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
}
// Lua's text: "NOW\t<s>" then "<s>\t<text>" (game seconds) -> clock times
function takeLog(text) {
    const lines = String(text || '').split('\n');
    const head = (lines.shift() || '').split('\t');
    const nowS = parseFloat(head[1]) || 0;
    const t0 = Date.now();
    logLines = lines.filter(Boolean).map(l => {
        const i = l.indexOf('\t');
        const s = parseFloat(l.slice(0, i)) || nowS;
        return `${clock(t0 - (nowS - s) * 1000)}  ${l.slice(i + 1)}`;
    });
    if (open && tab == 'log') render();
}
function renderLog() {
    const bar = el('div', 'display:flex;flex-direction:row;padding:4px 8px;');
    bar.appendChild(el('div', 'flex:1;font-size:12px;', logNote || M('{} lines', logLines.length)));
    const b1 = pill(M('Refresh'), true, () => send('GeneticsInc_UI_GetLog', 1));
    const b2 = pill(M('Copy'), true, () => {
        logNote = M('copying...');
        send('GeneticsInc_UI_Copy', logLines.join('\n'));
        render();
    });
    b2.style.marginLeft = '6px';
    bar.appendChild(b1);
    bar.appendChild(b2);
    body.appendChild(bar);
    const list = el('div', `margin:0 8px 6px 8px;padding:6px;background:${C.cream};border-radius:6px;font-size:11px;`);
    if (!logLines.length) list.appendChild(el('div', '', M('Nothing logged yet.')));
    for (const l of logLines.slice(-150)) list.appendChild(el('div', 'padding:1px 0;', l));
    body.appendChild(list);
}

function ago(s) {
    if (s == null || s < 0) return M('never');
    if (s < 90) return M('{} s ago', s);
    if (s < 5400) return M('{} min ago', Math.round(s / 60));
    return M('{} h ago', Math.round(s / 3600));
}
function renderStatus() {
    const s = status || {};
    const line = (a, b, tone) => {
        const r = row(a, el('div', `font-size:12px;font-weight:bold;max-width:250px;text-align:right;color:${tone || C.brown};`, String(b)));
        body.appendChild(r);
    };
    body.appendChild(heading(M('Helper app (colour carriers)')));
    const helper = s.colourGenes > 0;
    line(M('Connection'), helper ? 'connected' : M('no data yet'), helper ? C.green : C.orange);
    line(M('Colour genes known'), s.colourGenes != null ? s.colourGenes : '?');
    line(M('Last update'), ago(s.colourAge));
    line(M('Mailbox'), s.mailbox || '?');
    line(M('Beacon'), s.beacon || '?');
    if (!helper) body.appendChild(el('div', 'padding:4px 8px;font-size:11px;',
        M('Without the Genetics Inc. Helper app the badges show the visible colour only. Start it from its desktop shortcut.')));
    body.appendChild(heading(M('Your zoo')));
    line(M('Park animals read'), s.parkAnimals != null ? M('{} ({} species)', s.parkAnimals, s.parkSpecies) : '?');
    line(M('Park scan'), s.park || '?');
    body.appendChild(heading(M('Mod')));
    line(M('Version'), `${s.version || VERSION}${s.build && !String(s.build).startsWith('__') ? ' (' + s.build + ')' : ''}`);
    line(M('Park page'), s.hud || '?');
    line(M('Trade hub page'), s.market || '?');
    line(M('Settings'), s.store || '?');
}

function render() {
    if (!panel) return;
    btn.style.boxShadow = open ? `0 0 0 2px ${C.gold}, 0 0 6px rgba(0,0,0,0.45)` : '0 0 6px rgba(0,0,0,0.45)';
    panel.style.display = open ? 'flex' : 'none';
    if (!open) return;
    const y = body ? body.scrollTop : 0;
    panel.innerHTML = '';
    const head = el('div', 'display:flex;flex-direction:row;align-items:center;padding:4px 6px 8px 6px;');
    const logo = el('img', 'width:28px;height:28px;margin-right:8px;');
    logo.src = LOGO;
    head.appendChild(logo);
    const tbox = el('div', 'flex:1;display:flex;flex-direction:column;');
    tbox.appendChild(el('div', 'font-size:17px;font-weight:bold;', 'Genetics Inc.'));
    tbox.appendChild(el('div', 'font-size:11px;opacity:0.85;', M('Breeding intelligence for Planet Zoo 2')));
    head.appendChild(tbox);
    head.appendChild(clickable(el('div', `width:24px;height:24px;border-radius:12px;background:${C.brown};color:${C.cream};`
        + 'display:flex;align-items:center;justify-content:center;font-weight:bold;', 'x'), () => { open = false; render(); }));
    panel.appendChild(head);
    const strip = el('div', `display:flex;flex-direction:row;padding:3px;background:${C.cream};border-radius:6px 6px 0 0;`);
    for (const [k, label] of [['display', M('Display')], ['log', M('Log')], ['status', M('Status')]]) {
        strip.appendChild(clickable(el('div', `padding:3px 12px;border-radius:4px;font-weight:bold;font-size:13px;`
            + (tab == k ? `background:${C.teal};color:${C.cream};` : `color:${C.brown};`), label), () => {
            tab = k;
            if (k == 'log') send('GeneticsInc_UI_GetLog', 1);
            if (k == 'status') send('GeneticsInc_UI_Status', 1);
            render();
        }));
    }
    panel.appendChild(strip);
    body = el('div', `flex:1;overflow-y:auto;display:flex;flex-direction:column;background:${C.cream};border-radius:0 0 6px 6px;padding-bottom:6px;`);
    body.addEventListener('wheel', e => { body.scrollTop += e.deltaY > 0 ? 50 : -50; e.preventDefault(); e.stopPropagation(); });
    if (tab == 'display') renderDisplay();
    else if (tab == 'log') renderLog();
    else renderStatus();
    panel.appendChild(body);
    body.scrollTop = tab == 'log' && !y ? 1e6 : y;
    place();
}

// opts.where: 'park' | 'market'; opts.shown(): whether the button belongs on screen now
export function mountPanel(opts) {
    where = opts.where || 'market';
    if (document.getElementById('GI_btn')) return;
    btn = el('div', 'position:fixed;z-index:9999;border-radius:22%;cursor:pointer;display:none;');
    btn.id = 'GI_btn';
    const logo = el('img', 'width:100%;height:100%;pointer-events:none;');
    logo.src = LOGO;
    btn.appendChild(logo);
    btn.title = 'Genetics Inc.: display settings, log, helper status';
    clickable(btn, () => {
        open = !open;
        if (open) {
            send('GeneticsInc_UI_Status', 1);
            send('GeneticsInc_UI_GetLog', 1);
        }
        render();
    });
    panel = el('div', `position:fixed;width:400px;z-index:9999;padding:8px;flex-direction:column;display:none;`
        + `background:${C.sand};color:${C.brown};border:1px solid ${C.line};border-radius:10px;box-shadow:0 0 10px rgba(0,0,0,0.45);`);
    panel.addEventListener('click', e => e.stopPropagation());
    document.body.appendChild(btn);
    document.body.appendChild(panel);
    place();
    window.addEventListener('resize', () => requestAnimationFrame(place));
    const shown = opts.shown || (() => true);
    let wasOn = null;
    setInterval(() => {
        const on = shown();
        // 16.12. 14:20 (MrPantone: the logo was gone in the trade hub): a
        // button taken out of the page is put back; shown/hidden logged
        if (!btn.parentNode || btn.parentNode !== document.body) { document.body.appendChild(btn); document.body.appendChild(panel); log('GI button: put back (it was out of the page)'); }
        btn.style.display = on ? 'flex' : 'none';
        if (on !== wasOn) {
            wasOn = on;
            const r = btn.getBoundingClientRect(), root = document.querySelector('.AnimalMarketModule_root');
            log(`GI button: ${on ? 'shown' : 'hidden'} (market root ${root ? root.offsetWidth : 'none'}, at ${Math.round(r.left)},${Math.round(r.top)} ${Math.round(r.width)}px, window ${window.innerWidth})`);
        }
        if (!on && open) {
            open = false;
            render();
        }
        // live while open
        if (open && tab == 'status') send('GeneticsInc_UI_Status', 1);
        if (open && tab == 'log') send('GeneticsInc_UI_GetLog', 1);
    }, 1000);
    send('GeneticsInc_UI_Hello', 1);
    // until the kept settings came: ask every 3 s
    let asked = 0;
    setInterval(() => {
        if (!known && ++asked % 3 == 0) send('GeneticsInc_UI_Hello', 1);
    }, 1000);
}

engine.on('GeneticsInc_UI_Settings', text => {
    // "!wait": the player profile is not loaded yet, ask again (see known)
    if (String(text || '') == '!wait') return;
    takeSettings(text);
    if (!known) {
        known = true;
        if (Object.keys(touched).length) {
            Object.assign(settings, touched);
            apply();
            save();
        }
    }
    render();
});
engine.on('GeneticsInc_UI_LogData', takeLog);
engine.on('GeneticsInc_UI_StatusData', text => {
    try { status = JSON.parse(String(text || '{}')); }
    catch (e) { status = null; }
    if (open && tab == 'status') render();
});
engine.on('GeneticsInc_UI_Copied', how => {
    logNote = how == 'none' ? 'copy failed (no clipboard in this game version)' : `copied ${logLines.length} lines`;
    render();
});

// for the smoke tests outside the game
window.GeneticsIncPanel = { settings, render: () => render(), open: t => { open = true; tab = t || tab; render(); } };
