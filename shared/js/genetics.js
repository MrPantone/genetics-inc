// Shared genetics (BreedLab and Genetics Inc.): one copy instead of three
// (market.js, lab.js and planner.js each had their own until 06.12.).
//
// Model (confirmed on warthogs and wolves): every gene has 6 loci with two
// letters; a young gets one letter per locus from each parent (first from
// the mother). Vitality (size) and longevity: share of good letters (A, B);
// fertility and immunity: share of loci with two different letters. The
// expected value of a pairing is exact.
//
// Pure functions only: no game calls, no imports, safe in every page.

export const GENES = ['size', 'longevity', 'fertility', 'immunity'];
export const GENE_SHORT = { size: 'Vit', longevity: 'Lon', fertility: 'Fer', immunity: 'Imm' };
// genes rated by good letters (the rest by mixed loci)
export const ALLELE = { size: true, longevity: true };
// 16.11. (MrPantone): vitality and longevity need generations to improve,
// fertility and immunity can jump within one: the slow genes count twice
export const GENE_WEIGHT = { size: 2, longevity: 2, fertility: 1, immunity: 1 };

export const good = c => c == 'A' || c == 'B';
export const goodShare = p => ((good(p[0]) ? 1 : 0) + (good(p[1]) ? 1 : 0)) / 2;

// 0 / 0.5 / 1 for one locus
export function locusValue(pair, g) {
    return ALLELE[g] ? goodShare(pair) : (pair[0] != pair[1] ? 1 : 0);
}

// a gene's value in % (rounded), null without data
export function geneValue(pairs, g) {
    if (!pairs || !pairs.length) return null;
    return Math.round(pairs.reduce((s, p) => s + locusValue(p, g), 0) / pairs.length * 100);
}

// average gene value of an animal ({ genes: { size: ['AB', ...], ... } })
export function score(genes) {
    const v = GENES.map(g => geneValue(genes[g], g)).filter(x => x != null);
    return v.length ? v.reduce((a, b) => a + b, 0) / v.length : 0;
}

// the four letter pairs a young can get at one locus (mother letter first)
export function locusOptions(m, f) {
    return [[m[0], f[0]], [m[0], f[1]], [m[1], f[0]], [m[1], f[1]]].map(x => x.join(''));
}

// expected value (0..100, not rounded) of one gene in the young of a and b
export function expGene(pa, pb, g) {
    const n = Math.min(pa.length, pb.length);
    if (!n) return null;
    let s = 0;
    for (let i = 0; i < n; i++) {
        if (ALLELE[g]) s += (goodShare(pa[i]) + goodShare(pb[i])) / 2;
        else {
            let d = 0;
            for (const x of pa[i]) for (const y of pb[i]) if (x != y) d++;
            s += d / 4;
        }
    }
    return s / n * 100;
}

// expected % (rounded), chance of 100 %, and the lowest and highest %
// a young can reach for one gene of a pairing.
// 15.12. (community): a pair whose young can reach 100 % may have a lower
// expected value than a pair stuck at 83 %; max shows the potential.
// Highest per locus: vitality/longevity 1 when both parents carry a good
// letter there (0.5 when one does); fertility/immunity 1 when any letter
// of one parent differs from any letter of the other. Lowest: the same
// with "every" instead of "any".
export function forecastGene(a, b, g) {
    const n = Math.min(a.length, b.length);
    if (!n) return null;
    let sum = 0, all = 1, hi = 0, lo = 0;
    for (let i = 0; i < n; i++) {
        let v;
        if (ALLELE[g]) {
            const pa = goodShare(a[i]), pb = goodShare(b[i]);
            v = (pa + pb) / 2;
            all *= pa * pb;
            hi += ((pa > 0 ? 1 : 0) + (pb > 0 ? 1 : 0)) / 2;
            lo += ((pa == 1 ? 1 : 0) + (pb == 1 ? 1 : 0)) / 2;
        }
        else {
            let diff = 0;
            for (const x of [a[i][0], a[i][1]]) for (const y of [b[i][0], b[i][1]]) if (x != y) diff++;
            v = diff / 4;
            all *= diff / 4;
            hi += diff > 0 ? 1 : 0;
            lo += diff == 4 ? 1 : 0;
        }
        sum += v;
    }
    return { exp: Math.round(sum / n * 100), top: Math.round(all * 100), max: Math.round(hi / n * 100), min: Math.round(lo / n * 100) };
}

// weighted expected average of the young (not rounded per gene)
export function pairScore(a, b) {
    let t = 0, w = 0;
    for (const g of GENES) {
        const x = expGene(a.genes[g] || [], b.genes[g] || [], g);
        if (x == null) continue;
        t += x * GENE_WEIGHT[g];
        w += GENE_WEIGHT[g];
    }
    return w ? t / w : 0;
}

// How the market ranks partners (Genetics Inc. setting, 15.12. community):
//   'avg': by the expected young (default, as before)
//   'max': by the best young the pair can have (for 100 % breeders), the
//          expected young only breaks ties
export const scoreOpts = { rank: 'avg' };

// one pairing as the market shows it: weighted score of the per-gene
// rounded forecasts (avg = expected, max = best possible young), the
// ranking score by scoreOpts.rank, plus a text "Vit 75 (max 100, 100%: 12%), ..."
export function pairing(a, b) {
    let tot = 0, hi = 0, n = 0;
    const parts = [];
    for (const g of GENES) {
        const f = forecastGene(a.genes[g] || [], b.genes[g] || [], g);
        if (!f) continue;
        const w = GENE_WEIGHT[g];
        tot += f.exp * w;
        hi += f.max * w;
        n += w;
        parts.push(`${GENE_SHORT[g]} ${f.exp} (max ${f.max}, 100%: ${f.top}%)`);
    }
    if (!n) return null;
    const avg = tot / n, max = hi / n;
    // max mode: max decides, avg (0..100) only below one point of max
    const score = scoreOpts.rank == 'max' ? max + avg / 1000 : avg;
    return { score, avg, max, text: parts.join(', ') };
}

// 06.12. (MrPantone; offer_scan.py dump): animal GUIDs are UUIDv7, the first 48
// bits are the real time (ms, UTC) the animal was created. Young of one litter
// lie at most 1 ms apart (12 of 12 litters in MrPantone's park), other litters
// hours apart; an animal keeps its GUID when it is sold. So two animals of one
// species created within LITTER_MS are littermates (full siblings), even when
// the game knows no parents (bought animals, market offers).
export const LITTER_MS = 5;
export function guidTime(g) {
    const h = String(g || '').replace(/-/g, '');
    if (h.length < 13 || h[12] != '7' || /^0+$/.test(h)) return null;
    const t = parseInt(h.slice(0, 12), 16);
    return isFinite(t) && t > 0 ? t : null;
}
export function littermates(ga, gb) {
    if (!ga || !gb || String(ga) == String(gb)) return false;
    const a = guidTime(ga), b = guidTime(gb);
    return a != null && b != null && Math.abs(a - b) <= LITTER_MS;
}
