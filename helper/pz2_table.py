"""
pz2_table.py - the Planet Zoo 2 animal table, as found on 2026-11-06 with
anchor_scan.py (gene letters from BreedLab Diagnose as fingerprint).

One contiguous array of 0x190-byte records, one per animal, sorted by entity
ID (new animals are appended). The array lives on the heap, so its address
changes with every game start and when it grows: locate_table() finds it by
its content, no pointer chain needed.

Verified fields (16 animals, wolves + warthogs, against BreedLab/Lua):
  +0x018  u32    species id (Wolf_Grey 34230, Warthog 34232)
  +0x01E  u8[72] genes, one byte per allele letter A=0..D=3, 12 bytes per gene,
                 strand A (6) then strand B (6):
                 +0x00 Vitality, +0x0C Longevity, +0x18 unknown (often zero),
                 +0x24 Fertility, +0x30 Immunity, +0x3C unknown
  +0x098  u32    entity ID (the id the Lua API uses)
  +0x05F  u8[12] hidden 5th gene (same format; not in GetGenes). Colour morph: locus 1
                 'AA' = albino in all 7 albino warthogs, recessive (see morph_hint)
  +0x0A8  u32    mother's entity ID (0 = none / bought)
  +0x0CC  f32    age, 3600 per year (GetAge = value / 3600)
  +0x0F4  f32    shrinks with age, probably remaining lifetime (same units)
  +0x145  u8     1 = female, 0 = male (all 21 mothers are 1; 9 animals vs GetGender)
  +0x0D0  f32    growth 0..1, 1.0 = grown up (juveniles below 1, rises with age)
  +0x146  u8     1 = adult, 0 = young (= GetAgeStatus, all 120 animals agree with +0x0D0;
                 +0x163 looked like it but is 0 for the old adult hyena #19171)
  +0x163  u8     1 = can breed (fertile adult); 0 for young AND for old, infertile
                 animals (#19171 Delma: adult, too old to breed - confirmed in game)

Read-only. Use only in single player (sandbox/career), never in Franchise.
"""

from __future__ import annotations

import ctypes
import struct
from dataclasses import dataclass

STRIDE = 0x190
OFF_SPECIES = 0x18
OFF_GENES = 0x1E
GENES_LEN = 0x48
OFF_ID = 0x98
OFF_MOTHER = 0xA8
OFF_AGE = 0xCC
OFF_LIFE_LEFT = 0xF4
OFF_ADULT = 0x146
OFF_GROWTH = 0xD0
OFF_FERTILE = 0x163
OFF_FEMALE = 0x145
AGE_PER_YEAR = 3600.0
GENE_SLOTS = {"Vitality": 0x00, "Longevity": 0x0C, "Fertility": 0x24, "Immunity": 0x30,
              "Hidden": 0x41}   # Hidden = colour gene, at record +0x5F

CHUNK = 64 * 1024 * 1024


@dataclass
class TableAnimal:
    address: int
    index: int
    id: int
    species: int
    age_years: float
    is_mature: bool
    mother: int
    is_female: bool
    growth: float        # 0..1, adult at 1.0
    is_fertile: bool     # can still breed
    genes: dict          # "Vitality" -> ["DC", "BA", ...] (locus pairs, like BreedLab)


def record_valid(rec: bytes) -> bool:
    if len(rec) < STRIDE:
        return False
    g = rec[OFF_GENES:OFF_GENES + 0x3C]
    if max(g) > 3 or not any(g):
        return False
    nid = struct.unpack_from("<I", rec, OFF_ID)[0]
    age = struct.unpack_from("<f", rec, OFF_AGE)[0]
    return 0 < nid < 100_000_000 and rec[OFF_ADULT] in (0, 1) and 0 <= age < 1e8


def gene_pairs(rec: bytes, slot: int) -> list[str]:
    raw = rec[OFF_GENES + slot:OFF_GENES + slot + 12]
    a, b = raw[:6], raw[6:]
    c = lambda v: "ABCD"[v] if v < 4 else "?"
    return [c(x) + c(y) for x, y in zip(a, b)]


def parse_record(rec: bytes, address: int, index: int) -> TableAnimal:
    return TableAnimal(
        address=address, index=index,
        id=struct.unpack_from("<I", rec, OFF_ID)[0],
        species=struct.unpack_from("<I", rec, OFF_SPECIES)[0],
        age_years=struct.unpack_from("<f", rec, OFF_AGE)[0] / AGE_PER_YEAR,
        is_mature=rec[OFF_ADULT] == 1,
        mother=struct.unpack_from("<I", rec, OFF_MOTHER)[0],
        is_female=rec[OFF_FEMALE] == 1,
        growth=struct.unpack_from("<f", rec, OFF_GROWTH)[0],
        is_fertile=rec[OFF_FERTILE] == 1,
        genes={name: gene_pairs(rec, slot) for name, slot in GENE_SLOTS.items()},
    )


def read_table(read, start: int, max_n: int = 4096) -> list[TableAnimal]:
    """Records from start while they are valid and IDs keep rising."""
    out: list[TableAnimal] = []
    batch = 256
    seen: set[int] = set()
    while len(out) < max_n:
        buf = read(start + len(out) * STRIDE, batch * STRIDE)
        if not buf:
            break
        for k in range(len(buf) // STRIDE):
            rec = buf[k * STRIDE:(k + 1) * STRIDE]
            if not record_valid(rec):
                return out
            a = parse_record(rec, start + len(out) * STRIDE, len(out))
            if a.id in seen:          # not strictly sorted: new animals can sit
                return out            # between old ones; a repeated ID ends it
            seen.add(a.id)
            out.append(a)
            if len(out) >= max_n:
                return out
    return out


# --------------------------------------------------------------------------- #
# Finding the table (once per game start, again when it moves)
# --------------------------------------------------------------------------- #

class _MBI(ctypes.Structure):
    _fields_ = [("BaseAddress", ctypes.c_ulonglong), ("AllocationBase", ctypes.c_ulonglong),
                ("AllocationProtect", ctypes.c_ulong), ("__align1", ctypes.c_ulong),
                ("RegionSize", ctypes.c_ulonglong), ("State", ctypes.c_ulong),
                ("Protect", ctypes.c_ulong), ("Type", ctypes.c_ulong),
                ("__align2", ctypes.c_ulong)]


# 14.12. (chain learning broke: "expected LP__MBI instance instead of pointer
# to _MBI"): chainlearn.py and pz2_table.py each set argtypes on the one
# shared kernel32.VirtualQueryEx object with their own _MBI class; with the
# chain learning in a background thread the other module's setting won. Each
# module now has a function pointer of its own.
_VQ = ctypes.WINFUNCTYPE(ctypes.c_size_t, ctypes.c_void_p, ctypes.c_ulonglong, ctypes.POINTER(_MBI), ctypes.c_size_t)(
    ("VirtualQueryEx", ctypes.windll.kernel32))


def writable_regions(process_handle, lo: int = 0x10000, hi: int = 0x7FFF_FFFF_FFFF) -> list[tuple[int, int]]:
    """Committed private read/write regions (where the game heap lives);
    lo/hi limit the walk to part of the address space (06.12., fast peeks)."""
    vq = _VQ
    out, addr, mbi = [], max(0x10000, lo), _MBI()
    while addr < hi:
        if not vq(process_handle, addr, ctypes.byref(mbi), ctypes.sizeof(mbi)):
            break
        if (mbi.State == 0x1000 and mbi.Type == 0x20000 and mbi.Protect & 0x04
                and not mbi.Protect & 0x100):
            out.append((mbi.BaseAddress, mbi.RegionSize))
        addr = mbi.BaseAddress + mbi.RegionSize
    return out


def _candidates(buf: bytes, base: int) -> list[int]:
    """16-byte aligned record starts in one chunk that pass the cheap checks."""
    import numpy as np
    n = (len(buf) - STRIDE) // 16
    if n <= 0:
        return []
    w = np.frombuffer(buf[:len(buf) // 4 * 4], dtype="<u4")
    pos = np.arange(n, dtype=np.int64) * 16 + (-base) % 16   # absolute 16-byte alignment
    pos = pos[pos + OFF_AGE + 4 <= len(w) * 4]
    if base % 4:
        return []                                                 # never happens (pages)
    nid = w[(pos + OFF_ID) // 4]
    keep = (nid > 0) & (nid < 100_000_000)
    pos = pos[keep]
    b = np.frombuffer(buf, dtype=np.uint8)
    pos = pos[b[pos + OFF_ADULT] <= 1]
    age = w[(pos + OFF_AGE) // 4].view("<f4")
    with np.errstate(invalid="ignore"):
        pos = pos[(age > 0) & (age < 1e8)]
    if not len(pos):
        return []
    genes = b[pos[:, None] + OFF_GENES + np.arange(0x3C)[None, :]]
    ok = (genes.max(axis=1) <= 3) & (genes.sum(axis=1) > 20)
    return [base + int(p) for p in pos[ok]]


def locate_table(read, regions: list[tuple[int, int]], min_records: int = 3,
                 progress=None) -> tuple[int, list[TableAnimal]] | None:
    """Scan memory for the longest run of valid records. None if not found.
    There are copies elsewhere (UI, save data); the live table is the one
    with the most consecutive records."""
    best: tuple[int, list[TableAnimal]] | None = None
    seen: set[int] = set()
    total = sum(s for _, s in regions)
    done = 0
    for rbase, rsize in regions:
        off = 0
        while off < rsize:
            n = min(CHUNK, rsize - off)
            buf = read(rbase + off, min(n + STRIDE, rsize - off))
            if buf:
                for c in _candidates(buf, rbase + off):
                    if c in seen:
                        continue
                    # walk back to the first record of this run
                    start = c
                    while True:
                        prev = read(start - STRIDE, STRIDE)
                        if not prev or not record_valid(prev):
                            break
                        start -= STRIDE
                    animals = read_table(read, start)
                    for a in animals:
                        seen.add(a.address)
                    if len(animals) >= min_records and (best is None or len(animals) > len(best[1])):
                        best = (start, animals)
            off += n
            done += n
            if progress:
                progress(done, total)
    return best


def main() -> None:
    """python pz2_table.py [PlanetZoo2.exe]  - find the table and list the animals."""
    import sys
    import time
    import pymem
    pm = pymem.Pymem(sys.argv[1] if len(sys.argv) > 1 else "PlanetZoo2.exe")

    def read(addr: int, size: int) -> bytes | None:
        try:
            return pm.read_bytes(addr, size)
        except Exception:
            return None

    regions = writable_regions(pm.process_handle)
    print(f"searching {sum(s for _, s in regions) / 2**30:.1f} GiB ...", flush=True)
    t0 = time.time()
    last = [0]

    def progress(done, total):
        if done - last[0] > 1 << 30:
            last[0] = done
            print(f"  {done / 2**30:.1f} / {total / 2**30:.1f} GiB", flush=True)
    found = locate_table(read, regions, progress=progress)
    if not found:
        print("table not found (park loaded?)")
        return
    start, animals = found
    print(f"table at {start:#x}: {len(animals)} animals ({time.time() - t0:.0f} s)\n")
    print("   id  species  sex   age  adult  mother  Vitality            Longevity           "
          "Fertility           Immunity            Hidden (colour)")
    for a in animals:
        print(f"{a.id:5}  {a.species:7}  {'f' if a.is_female else 'm':3}  {a.age_years:5.2f}  {('yes' if a.is_fertile else 'old') if a.is_mature else f'{a.growth:.0%}':5}  "
              f"{a.mother or '':6}  " + "   ".join(" ".join(a.genes[g])
                                                  for g in ("Vitality", "Longevity", "Fertility", "Immunity", "Hidden")))


if __name__ == "__main__":
    main()
