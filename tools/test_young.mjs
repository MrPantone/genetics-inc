// 16.12.: young colour shares of a cross (shows / carries / none), from
// shared/js/colour.js without loading the game modules
import { readFileSync } from 'fs';
const src = readFileSync(new URL('../shared/js/colour.js', import.meta.url), 'utf8');
const grab = name => { const a = src.indexOf('export function ' + name); const b = src.indexOf('\n}', a); return src.slice(a + 7, b + 2); };
const { youngShares, youngCarries } = new Function(grab('youngShares') + grab('youngCarries') + 'return { youngShares, youngCarries };')();
const side = (shows, carries) => ({ shows, carries });
let bad = 0;
const check = (name, me, pa, want) => {
    const got = JSON.stringify([youngShares(me, pa).map(y => [y.col, y.pct]).sort(), youngCarries(me, pa).map(y => [y.col, y.pct])]);
    if (got != JSON.stringify(want)) { bad++; console.log(`FAIL ${name}: ${got} want ${JSON.stringify(want)}`); }
    else console.log(`PASS ${name}`);
};
check('AA x Aa (Iyapo x Olaniyi)', side([1], []), side([], [1]), [[[1, 50]], [[1, 50]]]);
check('Aa x Aa (Chitoshi x Aletta)', side([], [1]), side([], [1]), [[[1, 25]], [[1, 50]]]);
check('AA x none', side([1], []), side([], []), [[], [[1, 100]]]);
check('AA x AA', side([1], []), side([1], []), [[[1, 100]], []]);
check('none x none', side([], []), side([], []), [[], []]);
check('Aa@1 x AA@2 (all carry, by lowest switch)', side([], [1]), side([2], []), [[], [[1, 50], [2, 50]]]);
if (bad) { console.log(`${bad} failed`); process.exit(1); }
console.log('young shares OK');
