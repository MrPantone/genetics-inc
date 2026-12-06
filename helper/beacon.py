"""
beacon.py - read BreedLab's memory beacon and name memory fields automatically.

BreedLab (Lua) keeps one text block in its own memory:

    BREEDLAB_BEACON_v1|<seq>|<time>|<n>
    id=19442<TAB>guid=...<TAB>habitat=18999<TAB>morph=0 ...
    ...
    BREEDLAB_BEACON_END

This script finds the newest block (highest seq), joins it with the animal
table (pz2_table.py) by entity ID and tests every field of the table record
against every beacon value. Offsets that match for (nearly) all animals are
written to scan_data/pz2_fields.json. It also checks the colour-gene rule
(hidden gene locus k "AA" -> morph k-1) against the game's morph values.

Read-only. Single player only (sandbox/career), never Franchise.

    python beacon.py            (game running, park loaded, BreedLab installed)
"""

from __future__ import annotations

import json
import re
import struct
import sys
import time
from pathlib import Path

import pz2_table as T

MARKER = b"BREEDLAB_BEACON_v1|"
END = b"BREEDLAB_BEACON_END"
LOG_HEAD = b"BREEDLAB_LOG|"
LOG_END = b"\nBREEDLAB_LOG_END"


def set_prefix(prefix: bytes) -> None:
    """Whose beacon: b"BREEDLAB_" (default) or b"GENETICS_" (Genetics Inc., 06.12.)."""
    global MARKER, END, LOG_HEAD, LOG_END
    MARKER = prefix + b"BEACON_v1|"
    END = prefix + b"BEACON_END"
    LOG_HEAD = prefix + b"LOG|"
    LOG_END = b"\n" + prefix + b"LOG_END"
OUT_DIR = Path(__file__).with_name("scan_data")
MAX_BEACON = 2 * 1024 * 1024


# --------------------------------------------------------------------------- #
# Finding and parsing the beacon
# --------------------------------------------------------------------------- #

def parse_beacon(raw: bytes) -> dict | None:
    """raw starts with MARKER. Returns {seq, time, animals: [dict]} or None."""
    end = raw.find(END)
    if end < 0:
        return None
    text = raw[:end].decode("ascii", errors="replace")
    lines = text.split("\n")
    head = lines[0].split("|")
    if len(head) < 4:
        return None
    try:
        seq = int(head[1])
    except ValueError:
        return None
    animals, pool = [], []
    target = animals
    for line in lines[1:]:
        if not line.strip():
            continue
        if line.startswith("POOL|"):
            target = pool           # market / storage animals follow
            continue
        rec = {}
        for part in line.split("\t"):
            if "=" in part:
                k, v = part.split("=", 1)
                rec[k.strip()] = v.strip()
        if target is animals and "id" in rec:
            animals.append(rec)
        elif target is pool and rec:
            pool.append(rec)
    # the park window's log, behind the end marker (BreedLab from 2026-11-10)
    log = None
    tail = raw[end + len(END):end + len(END) + 200000].lstrip(b"\n")
    if tail.startswith(LOG_HEAD):
        stop = tail.find(LOG_END)
        if stop > 0:
            log = tail[:stop].decode("ascii", errors="replace").split("\n")[1:]
    return {"seq": seq, "time": head[2], "animals": animals, "pool": pool, "log": log}


# --------------------------------------------------------------------------- #
# Market / storage animals: find their gene records by the 48 letters
# --------------------------------------------------------------------------- #

GENE_KEYS = ("size", "longevity", "fertility", "immunity")


def _letters_to_bytes(s: str) -> bytes | None:
    if len(s) != 12 or any(c not in "ABCD" for c in s):
        return None
    return bytes("ABCD".index(c) for c in s)


def gene_patterns(pool: list[dict]) -> dict[int, tuple[bytes, bytes, bytes]]:
    """index -> (Vitality+Longevity 24 bytes, Fertility 12, Immunity 12)."""
    out = {}
    for i, p in enumerate(pool):
        g = [_letters_to_bytes(p.get(k, "")) for k in GENE_KEYS]
        if all(g):
            out[i] = (g[0] + g[1], g[2], g[3])
            # market strand order is assumed mother-first; also try it swapped
            s = [x[6:] + x[:6] for x in g]
            out[(i, "swapped")] = (s[0] + s[1], s[2], s[3])
    return out


def find_gene_records(read, regions, pats: dict, progress=None) -> dict:
    """For each pattern: addresses where V+L (24 bytes) match and F/I follow at
    +0x24/+0x30 (the layout of every gene copy found so far). Returns
    key -> [(addr, 12-byte hidden gene)]; hidden gene at +0x3C (genome copies)
    or +0x41 (table). Candidates are windows of 24 letter bytes (values 0..3)
    with at least 6 non-A letters, looked up in a dict - fast for any pool size."""
    import numpy as np
    lookup = {}
    for key, (vl, f, im) in pats.items():
        lookup.setdefault(vl, []).append(key)
    out = {key: [] for key in pats}
    total = sum(s for _, s in regions)
    done = 0
    for base, size in regions:
        off = 0
        while off < size:
            n = min(T.CHUNK, size - off)
            buf = read(base + off, min(n + 0x60, size - off))
            if buf and len(buf) > 24:
                arr = np.frombuffer(buf, dtype=np.uint8)
                let = arr <= 3
                # runs of letter bytes: boundaries where let changes
                edges = np.flatnonzero(np.diff(let.view(np.int8))) + 1
                bounds = np.concatenate(([0], edges, [len(arr)]))
                starts, ends = bounds[:-1], bounds[1:]
                is_let = let[starts]
                lens = ends - starts
                sel = is_let & (lens >= 24) & (lens <= 4096)
                cand = []
                if sel.any():
                    s0, e0 = starts[sel], ends[sel]
                    nzc = np.add.reduceat(((arr > 0) & let).astype(np.int32), starts)[sel] if len(starts) else []
                    for st, en, c in zip(s0, e0, nzc):
                        if c >= 6:
                            cand.extend(range(int(st), min(int(en) - 23, n)))
                for pos in cand:
                    keys = lookup.get(buf[pos:pos + 24])
                    if not keys:
                        continue
                    for key in keys:
                        vl, f, im = pats[key]
                        if buf[pos + 0x24:pos + 0x30] == f and buf[pos + 0x30:pos + 0x3C] == im:
                            for h in (0x3C, 0x41):
                                hid = buf[pos + h:pos + h + 12]
                                if len(hid) == 12 and max(hid) <= 3:
                                    out[key].append((base + off + pos, hid))
                                    break
            off += n
            done += n
            if progress:
                progress(done, total)
    return out


def hidden_text(hid: bytes) -> str:
    return " ".join("ABCD"[a] + "ABCD"[b] for a, b in zip(hid[:6], hid[6:]))


def pool_report(read, regions, pool: list[dict]) -> list[str]:
    pats = gene_patterns(pool)
    raw = find_gene_records(read, regions, pats)
    found: dict[int, list] = {}
    swapped = 0
    for k, hits in raw.items():
        i = k[0] if isinstance(k, tuple) else k
        found.setdefault(i, []).extend(hits)
        swapped += bool(hits) and isinstance(k, tuple)
    lines = [f"market/storage: {len(pool)} animals, {len(found)} with genes, "
             f"{sum(1 for v in found.values() if v)} found in memory "
             f"({swapped} only with strands swapped)"]
    for i, hits in found.items():
        p = pool[i]
        hids = sorted({hidden_text(h) for _, h in hits})
        carrier = ""
        if len(hids) == 1:
            pairs = hids[0].split()
            shows = [k for k, x in enumerate(pairs) if x == "AA"]
            carries = [k for k, x in enumerate(pairs) if "A" in x and x != "AA"]
            carrier = (f"  shows morph {','.join(map(str, shows))}" if shows else "") + \
                      (f"  carries {','.join(map(str, carries))}" if carries else "")
        lines.append(f"  {p.get('src', '?'):7} {p.get('species', '?')[:18]:18} {p.get('gender', '?')[:6]:6} "
                     f"morph {p.get('morph', '?')[:10]:10} hidden {' / '.join(hids) or 'not found'}{carrier}")
    return lines


def find_beacon(read, regions, progress=None) -> tuple[int, dict] | None:
    """Newest complete beacon in memory: (address, parsed)."""
    best = None
    total = sum(s for _, s in regions)
    done = 0
    for base, size in regions:
        off = 0
        while off < size:
            n = min(T.CHUNK, size - off)
            buf = read(base + off, min(n + len(MARKER), size - off))
            if buf:
                pos = buf.find(MARKER)
                while pos != -1:
                    if pos < n:
                        a = base + off + pos
                        raw = read(a, min(MAX_BEACON, base + size - a))   # never past the region end
                        b = parse_beacon(raw) if raw else None
                        if b and (best is None or b["seq"] > best[1]["seq"]):
                            best = (base + off + pos, b)
                    pos = buf.find(MARKER, pos + 1)
            off += n
            done += n
            if progress:
                progress(done, total)
    return best


# --------------------------------------------------------------------------- #
# Naming fields
# --------------------------------------------------------------------------- #

def _num(v: str):
    v = v.strip().lower()
    if v in ("female", "male"):          # gender as text: our table uses 1 = female
        return 1 if v == "female" else 0
    if v in ("true", "false"):
        return 1 if v == "true" else 0
    try:
        return int(v)
    except ValueError:
        pass
    try:
        return float(v)
    except ValueError:
        return None


def candidate_values(field: str, value) -> list[tuple[str, float]]:
    """Ways a game could store a beacon value (label, number)."""
    out = [("", value)]
    if field == "ageraw" and isinstance(value, float):
        out = [("x3600", value * T.AGE_PER_YEAR), ("", value)]
    return out


def autoname(records: dict[int, bytes], beacon: list[dict], min_share: float = 0.95) -> dict:
    """records: id -> raw table record. Returns {field: [matches]}."""
    joined = [(b, records[int(b["id"])]) for b in beacon
              if b.get("id", "").isdigit() and int(b["id"]) in records]
    result = {"joined": len(joined), "fields": {}}
    if len(joined) < 3:
        return result
    fields = sorted({k for b, _ in joined for k in b} - {"id"})
    for f in fields:
        vals = [(_num(b.get(f, "")), r) for b, r in joined]
        vals = [(v, r) for v, r in vals if v is not None]
        if len(vals) < 3 or len({v for v, _ in vals}) < 2:
            continue   # constant or not numeric: cannot locate reliably
        hits = []
        for o in range(0, T.STRIDE):
            for typ, fmt, size in (("u8", "<B", 1), ("u16", "<H", 2), ("u32", "<I", 4), ("f32", "<f", 4)):
                if o + size > T.STRIDE:
                    continue
                for label, _ in candidate_values(f, vals[0][0]):
                    ok = 0
                    for v, r in vals:
                        want = dict(candidate_values(f, v))[label]
                        got = struct.unpack_from(fmt, r, o)[0]
                        if typ == "f32":
                            ok += abs(got - want) <= max(abs(want) * 0.002, 1e-3)
                        else:
                            ok += isinstance(want, int) and got == want or (
                                isinstance(want, float) and want.is_integer() and got == int(want))
                    if ok / len(vals) >= min_share:
                        hits.append({"offset": f"0x{o:03X}", "type": typ, "scale": label or "1",
                                     "match": f"{ok}/{len(vals)}"})
        # u8 hits on small values are cheap coincidences unless they are the only ones
        result["fields"][f] = hits[:6]
    return result


def morph_check(records: dict[int, bytes], beacon: list[dict]) -> list[str]:
    """Hidden gene rule: morph k <-> locus k+1 'AA' (k = GetColourMorphInt)."""
    lines, agree, total = [], 0, 0
    for b in beacon:
        if not b.get("id", "").isdigit() or int(b["id"]) not in records:
            continue
        m = _num(b.get("morph", ""))
        if m is None:
            continue
        r = records[int(b["id"])]
        pairs = T.gene_pairs(r, T.GENE_SLOTS["Hidden"])
        aa = [i for i, p in enumerate(pairs) if p == "AA"]
        predicted = aa[0] if aa else 99
        total += 1
        if predicted == m or (m == 99 and not aa):
            agree += 1
        else:
            lines.append(f"  #{b['id']} {b.get('species', '?')}: game morph {m} "
                         f"({b.get('morphname', '?')}), hidden gene {' '.join(pairs)}")
    lines.insert(0, f"colour rule agrees for {agree}/{total} animals; exceptions:")
    return lines


def find_beacon_live(handle, read, regions, seconds: float = 120) -> tuple[int, dict] | None:
    """The beacon is rebuilt every ~5 s in a fresh small allocation and the old
    one freed, so one slow full scan can miss it. Full scan first, then keep
    rescanning only the small regions (cheap) until one is caught."""
    b = find_beacon(read, regions)
    t_end = time.time() + seconds
    while not b and time.time() < t_end:
        small = [r for r in T.writable_regions(handle) if r[1] <= 0x200000]
        b = find_beacon(read, small)
        if not b:
            time.sleep(0.3)
    return b


def main() -> None:
    import pymem
    pm = pymem.Pymem(sys.argv[1] if len(sys.argv) > 1 else "PlanetZoo2.exe")

    def read(addr: int, size: int) -> bytes | None:
        try:
            return pm.read_bytes(addr, size)
        except Exception:
            return None

    regions = T.writable_regions(pm.process_handle)
    t0 = time.time()
    found = T.locate_table(read, regions)
    if not found:
        print("animal table not found (park loaded?)")
        return
    start, animals = found
    print(f"table at {start:#x}: {len(animals)} animals ({time.time() - t0:.0f} s)")
    b = find_beacon_live(pm.process_handle, read, regions)
    if not b:
        print("no BreedLab beacon in memory (BreedLab with beacon installed? park open for 10 s?)")
        return
    addr, beacon = b
    print(f"beacon seq {beacon['seq']} at {addr:#x}: {len(beacon['animals'])} animals")
    records = {a.id: read(a.address, T.STRIDE) for a in animals}
    OUT_DIR.mkdir(exist_ok=True)
    import pickle   # keep the raw data, so the analysis can be redone without the game
    with open(OUT_DIR / "beacon_snapshot.pkl", "wb") as fh:
        pickle.dump({"records": records, "beacon": beacon}, fh)
    print("snapshot saved, naming fields ...", flush=True)
    names = autoname(records, beacon["animals"])
    print("fields done", flush=True)
    report = [f"table {start:#x}, beacon seq {beacon['seq']}, joined {names['joined']} animals", ""]
    for f, hits in names["fields"].items():
        report.append(f"{f:12} " + (", ".join(f"{h['offset']} {h['type']}"
                                              + (f" {h['scale']}" if h['scale'] != '1' else "")
                                              + f" ({h['match']})" for h in hits) or "not in the table record"))
    report += [""] + morph_check(records, beacon["animals"])
    if beacon.get("pool"):
        print(f"searching {len(beacon['pool'])} market/storage animals ...", flush=True)
        report += [""] + pool_report(read, regions, beacon["pool"])
    OUT_DIR.mkdir(exist_ok=True)
    (OUT_DIR / "pz2_fields.json").write_text(json.dumps(names, indent=1), encoding="utf-8")
    (OUT_DIR / "beacon_report.txt").write_text("\n".join(report), encoding="utf-8")
    print("\n".join(report))
    print(f"\nsaved {OUT_DIR / 'beacon_report.txt'} and pz2_fields.json")


if __name__ == "__main__":
    main()
