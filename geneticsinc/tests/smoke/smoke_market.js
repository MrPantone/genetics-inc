// Genetics Inc. market page with fake DataStore offers: badges, then settings applied
const { chromium } = require('playwright');
const fs = require('fs');
const dir = process.argv[2];
const L = 'ABCD';
const genes = i => Object.fromEntries(['size', 'longevity', 'fertility', 'immunity'].map((g, k) => [g, Array.from({ length: 6 }, (_, j) => L[(i + j + k) % 4] + L[(i * 3 + j) % 4])]));
const offers = [['Rufus', 0, 'Zoo A'], ['Mira', 1, 'Zoo B'], ['Tala', 1, '']].map(([n, sex, z], i) => ({ name: n, sex, zoo: z, g: genes(i + 1) }));
const data = {};
const LIST = 'hubAnimalsData.animalMarketData.list';
offers.forEach((o, i) => {
  const c = `${LIST}.${i}`;
  Object.assign(data, { [`${c}|id`]: String(500 + i), [`${c}|name`]: o.name, [`${c}|species`]: '[Animal_Wolf_Grey]', [`${c}|gender`]: o.sex,
    [`${c}|age`]: '4.0', [`${c}|colormorphLabel`]: '[Wolf_Grey_Variation_Default_Value1]', [`${c}|auctionPrice`]: '$ 2.000' });
  for (const g of Object.keys(o.g)) o.g[g].forEach((p, k) => { data[`${c}.geneticIdentities.${g}.genes|gene${k}`] = `[STRING_LITERAL:Value=|${p}|]`; });
});
const mine = [['Grauzahn', 'male', 'Wolf Nord', 7], ['Luna', 'female', 'Wolf Sued', 9]].map(([n, s, h, i]) =>
  [n, 'Wolf_Grey', s, 'adult', Object.entries(genes(i)).map(([g, p]) => `${g}=${p.join(',')}`).join(';'), 'g' + i, '', '', '4.000', h].join('\t')).join('\n');
const DSJS = `const D = ${JSON.stringify(data)};
const key = c => (Array.isArray(c) ? c.join('.') : String(c));
export const getValue = (c, k) => D[key(c) + '|' + k];
export const __getChildrenOfContext = c => { const k = key(c); if (k != '${LIST}') return []; return [0,1,2].map(i => k.split('.').concat(String(i))); };
export const subscribe = () => {}; export const addListener = () => {}; export const hasValue = () => false; export const getContext = () => null;`;
const rows = offers.map(o => `<div class="MarketAnimalListItem_root" style="position:relative;height:40px;margin:8px;background:#fff2dd">${o.name} Wolf Grey</div>`).join('');
const html = `<html><body style="background:#3a4a3f;font-family:sans-serif"><div class="AnimalMarketModule_root" style="width:600px"><div class="AnimalMarketMarket_root">${rows}</div></div><script>window.H={};window.T=[];window.engine={on:(n,f)=>{(H[n]=H[n]||[]).push(f)},trigger:(...a)=>{T.push(a)},off:()=>{},call:()=>Promise.resolve('')};</script><script type="module" src="/js/mods/geneticsinc/geneticsinc.js"></script></body></html>`;
(async () => {
  const b = await chromium.launch();
  const errs = [];
  const p = await b.newPage({ viewport: { width: 1200, height: 700 } });
  p.on('pageerror', e => errs.push('PAGEERROR ' + e.message));
  await p.route('**/*', r => {
    const u = new URL(r.request().url()).pathname;
    if (u == '/') return r.fulfill({ contentType: 'text/html', body: html });
    if (u.endsWith('logo.svg')) return r.fulfill({ contentType: 'image/svg+xml', body: fs.readFileSync(dir + '/logo.svg') });
    if (u.endsWith('System.js')) return r.fulfill({ contentType: 'text/javascript', body: 'export const Language={Unknown:-1,German:2,English:0}; export const getLanguage=()=>2;' });
    if (u.endsWith('Localisation.js')) return r.fulfill({ contentType: 'text/javascript', body: 'export const translate = s => s;' });
    if (u.endsWith('DataStore.js')) return r.fulfill({ contentType: 'text/javascript', body: DSJS });
    if (u.endsWith('DataStoreCollection.js')) return r.fulfill({ contentType: 'text/javascript', body: 'export class DataStoreCollection { constructor() { this._source = []; } dispose() {} }' });
    if (u.startsWith('/js/mods/geneticsinc/')) return r.fulfill({ contentType: 'text/javascript', body: fs.readFileSync(dir + '/js/' + u.split('/').pop(), 'utf8') });
    return r.fulfill({ status: 404, body: '' });
  });
  await p.goto('http://smoke.test/');
  await p.waitForTimeout(500);
  const fire = (n, ...a) => p.evaluate(([n, a]) => (H[n] || []).forEach(f => f(...a)), [n, a]);
  await fire('GeneticsInc_FE_MineData', mine);
  await fire('GeneticsInc_FE_SpeciesInfo', '{}');
  await p.evaluate(() => { const r = document.querySelector('.MarketAnimalListItem_root'); r.appendChild(document.createElement('span')); });
  await p.waitForTimeout(4000);
  const badges = () => p.evaluate(() => [...document.querySelectorAll('.MarketAnimalListItem_root')].map(r => [...r.querySelectorAll('[class*=Badge],[class*=badge]')].map(b => b.textContent).join(' / ')));
  console.log('BADGES', JSON.stringify(await badges()));
  await fire('GeneticsInc_UI_Settings', '{"seller":false,"place":false,"size":13}');
  await p.waitForTimeout(1500);
  console.log('SETTINGS', JSON.stringify(await badges()));
  await fire('GeneticsInc_UI_Settings', '{"minScore":95}');
  await p.waitForTimeout(1500);
  console.log('MIN95', JSON.stringify(await badges()));
  await fire('GeneticsInc_UI_Settings', '{}');
  await p.waitForTimeout(1200);
  await p.screenshot({ path: '' + (process.env.TMPDIR || '/tmp') + '/gi-market.png' });
  console.log('LOG', JSON.stringify((await p.evaluate(() => T)).filter(t => t[0] == 'GeneticsInc_UI_Log').map(t => t[1])));
  console.log(errs.join('\n') || 'no page errors');
  await b.close();
})();
