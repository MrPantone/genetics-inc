// 15.12.: the colour column's chip figures (1 centred, 2 side by side,
// 3 triangle, 4 square, 5+ circle) stay inside the cell and do not pile up.
// Run: node tools/test_chip_figure.mjs
import { readFileSync } from 'node:fs';
const src = readFileSync(new URL('../shared/js/badges.js', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const body = src.match(/export function chipFigure[\s\S]*?\n}\n/)[0].replace('export ', '');
const chipFigure = new Function(body + "return chipFigure;")();
let fail = 0;
const cells = [[95, 56], [95, 46], [67, 46], [67, 36], [40, 20], [30, 16]];
for (const [w, h] of cells) for (let k = 1; k <= 6; k++) {
    const f = chipFigure(k, w, h), bad = [];
    if (f.at.length != k) bad.push(`${f.at.length} positions`);
    if (f.w > w + 0.01 || f.h > h + 0.01) bad.push(`box ${f.w.toFixed(1)}x${f.h.toFixed(1)} too big`);
    if (!(f.d > 0)) bad.push('no size');
    f.at.forEach(([x, y], i) => { if (x < -0.01 || y < -0.01 || x + f.d > f.w + 0.01 || y + f.d > f.h + 0.01) bad.push(`chip ${i + 1} outside`); });
    for (let i = 0; i < k; i++) for (let j = i + 1; j < k; j++) {
        const dist = Math.hypot(f.at[i][0] - f.at[j][0], f.at[i][1] - f.at[j][1]);
        if (dist < f.d * 0.5) bad.push(`chips ${i + 1}/${j + 1} on top of each other`);
    }
    if (bad.length) { fail++; console.log(`FAIL ${k} chips in ${w}x${h}: ${bad.join(', ')}`); }
}
console.log(fail ? `${fail} FAILED` : 'chip figures OK');
process.exit(fail ? 1 : 0);
