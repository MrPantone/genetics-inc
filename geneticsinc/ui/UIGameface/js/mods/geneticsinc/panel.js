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

export const VERSION = '0.2.0';
const LOGO = 'GeneticsInc/logo.svg';

// game-like colours (fixed values: the game's CSS variables went transparent)
const C = { sand: '#E1C37A', cream: '#FFF2DD', brown: '#725B4A', line: '#E3D4C0', teal: '#0F3B3A', green: '#589690',
    orange: '#F09000', gold: '#F2B33D', off: '#B8A48A', pink: '#E77C98' };

export const DEFAULTS = {
    market: true, storage: true, partner: true, place: true, seller: true, colour: true,
    minScore: 0, good: 75, ok: 60, size: 11, pool: 'both', parkMarks: true, lang: 'auto',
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

let saveTimer = null;
function changed(what) {
    apply();
    render();
    if (saveTimer) clearTimeout(saveTimer);
    saveTimer = setTimeout(() => {
        saveTimer = null;
        // only what differs from the defaults (printable ASCII for the save)
        const diff = {};
        for (const k of Object.keys(DEFAULTS)) if (settings[k] !== DEFAULTS[k]) diff[k] = settings[k];
        send('GeneticsInc_UI_SetSettings', JSON.stringify(diff));
    }, 800);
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
    return row(label, pill(settings[key] ? 'On' : 'Off', settings[key], () => {
        settings[key] = !settings[key];
        changed(`${label} ${settings[key] ? 'on' : 'off'}`);
    }));
}
function stepper(label, key, step, lo, hi, unit) {
    const box = el('div', 'display:flex;flex-direction:row;align-items:center;');
    const btn = (t, d) => clickable(el('div', `width:22px;height:22px;border-radius:11px;background:${C.brown};color:${C.cream};`
        + 'display:flex;align-items:center;justify-content:center;font-weight:bold;font-size:14px;', t), () => {
        const v = Math.max(lo, Math.min(hi, settings[key] + d));
        if (v == settings[key]) return;
        settings[key] = v;
        changed(`${label} ${v}${unit}`);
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
            changed(`${label}: ${text}`);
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
    body.appendChild(heading(where == 'park' ? 'Badges in the trade hub' : 'Badges'));
    body.appendChild(toggle('In the Animal Market', 'market'));
    body.appendChild(toggle('In Animal Storage', 'storage'));
    body.appendChild(toggle('Partner name', 'partner'));
    body.appendChild(toggle("Partner's habitat", 'place'));
    body.appendChild(toggle('Selling zoo', 'seller'));
    body.appendChild(toggle('Colour morphs and carriers', 'colour'));
    body.appendChild(choice('Partners from', 'pool', [['both', 'Park + storage'], ['park', 'Park'], ['storage', 'Storage']]));
    body.appendChild(heading('Scores'));
    body.appendChild(stepper('Hide badges below', 'minScore', 5, 0, 95, '%'));
    body.appendChild(stepper('Green from', 'good', 5, 5, 100, '%'));
    body.appendChild(stepper('Orange from', 'ok', 5, 0, 95, '%'));
    body.appendChild(heading('Look'));
    body.appendChild(choice('Text size', 'size', [[10, 'Small'], [11, 'Normal'], [13, 'Large']]));
    body.appendChild(choice('Badge language', 'lang', [['auto', 'Game'], ['en', 'English'], ['de', 'Deutsch']]));
    body.appendChild(heading('Park'));
    body.appendChild(toggle('Colour marks in the animal list', 'parkMarks'));
    const reset = clickable(el('div', `margin:10px 8px 4px auto;padding:3px 12px;border-radius:10px;background:${C.brown};color:${C.cream};`
        + 'font-size:12px;font-weight:bold;align-self:flex-end;', 'Reset to defaults'), () => {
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
    bar.appendChild(el('div', 'flex:1;font-size:12px;', logNote || `${logLines.length} lines`));
    const b1 = pill('Refresh', true, () => send('GeneticsInc_UI_GetLog', 1));
    const b2 = pill('Copy', true, () => {
        logNote = 'copying...';
        send('GeneticsInc_UI_Copy', logLines.join('\n'));
        render();
    });
    b2.style.marginLeft = '6px';
    bar.appendChild(b1);
    bar.appendChild(b2);
    body.appendChild(bar);
    const list = el('div', `margin:0 8px 6px 8px;padding:6px;background:${C.cream};border-radius:6px;font-size:11px;`);
    if (!logLines.length) list.appendChild(el('div', '', 'Nothing logged yet.'));
    for (const l of logLines.slice(-150)) list.appendChild(el('div', 'padding:1px 0;', l));
    body.appendChild(list);
}

function ago(s) {
    if (s == null || s < 0) return 'never';
    if (s < 90) return `${s} s ago`;
    if (s < 5400) return `${Math.round(s / 60)} min ago`;
    return `${Math.round(s / 3600)} h ago`;
}
function renderStatus() {
    const s = status || {};
    const line = (a, b, tone) => {
        const r = row(a, el('div', `font-size:12px;font-weight:bold;max-width:250px;text-align:right;color:${tone || C.brown};`, String(b)));
        body.appendChild(r);
    };
    body.appendChild(heading('Helper app (colour carriers)'));
    const helper = s.colourGenes > 0;
    line('Connection', helper ? 'connected' : 'no data yet', helper ? C.green : C.orange);
    line('Colour genes known', s.colourGenes != null ? s.colourGenes : '?');
    line('Last update', ago(s.colourAge));
    line('Mailbox', s.mailbox || '?');
    line('Beacon', s.beacon || '?');
    if (!helper) body.appendChild(el('div', 'padding:4px 8px;font-size:11px;',
        'Without the Genetics Inc. Helper app the badges show the visible colour only. Start it from its desktop shortcut.'));
    body.appendChild(heading('Your zoo'));
    line('Park animals read', s.parkAnimals != null ? `${s.parkAnimals} (${s.parkSpecies} species)` : '?');
    line('Park scan', s.park || '?');
    body.appendChild(heading('Mod'));
    line('Version', `${s.version || VERSION}${s.build && !String(s.build).startsWith('__') ? ' (' + s.build + ')' : ''}`);
    line('Park page', s.hud || '?');
    line('Trade hub page', s.market || '?');
    line('Settings', s.store || '?');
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
    tbox.appendChild(el('div', 'font-size:11px;opacity:0.85;', 'Breeding intelligence for Planet Zoo 2'));
    head.appendChild(tbox);
    head.appendChild(clickable(el('div', `width:24px;height:24px;border-radius:12px;background:${C.brown};color:${C.cream};`
        + 'display:flex;align-items:center;justify-content:center;font-weight:bold;', 'x'), () => { open = false; render(); }));
    panel.appendChild(head);
    const strip = el('div', `display:flex;flex-direction:row;padding:3px;background:${C.cream};border-radius:6px 6px 0 0;`);
    for (const [k, label] of [['display', 'Display'], ['log', 'Log'], ['status', 'Status']]) {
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
    setInterval(() => {
        const on = shown();
        btn.style.display = on ? 'flex' : 'none';
        if (!on && open) {
            open = false;
            render();
        }
        // live while open
        if (open && tab == 'status') send('GeneticsInc_UI_Status', 1);
        if (open && tab == 'log') send('GeneticsInc_UI_GetLog', 1);
    }, 1000);
    send('GeneticsInc_UI_Hello', 1);
}

engine.on('GeneticsInc_UI_Settings', text => {
    takeSettings(text);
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
