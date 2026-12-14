"""
chainlearn.py - the helper finds its memory shortcuts again by itself
(09.12., after a small game patch broke both fixed pointer chains).

Two layers, both read-only (ReadProcessMemory only, nothing is written):

1. Learning: once the slow content search has found the animal table (or the
   quick search has found offers of the open market page), a background
   thread searches backwards for pointer chains from PlanetZoo2.exe's static
   data to it, the way zoo-auto-mover/pointer_scan.py and offer_scan.py do.
   The chains that hold are kept in hints.json for this game build and
   checked again on the next game start.

2. Byte patterns: for every chain that works, the bytes of the game code that
   load its first pointer (an instruction "mov reg, [rip+disp32]") are kept
   with the disp32 left out. After a game patch the same code is found again
   by these bytes, its disp32 gives the new address of the first pointer, and
   the chain's offsets are tried there. Small patches usually leave both
   alone; when not, learning (layer 1) takes over.
"""

from __future__ import annotations

import ctypes
import struct
import time

import numpy as np

HEAD = 0x40           # the table chain's last pointer may point this far before the table
MAXOFF = 0x1000       # largest field offset inside one object along a chain
LEVEL_CAP = 300_000   # pointer locations followed per level (smallest offsets first)
PER_PTR = 4           # targets one pointer may reach inside its object
CHAIN_CAP = 20_000
KEEP = 200            # chains kept per kind
CHUNK = 64 * 1024 * 1024
SIG_PRE = 16          # code bytes kept before the disp32
SIG_POST = 8          # and after it
SIG_KEEP = 4          # patterns kept per chain root


# --------------------------------------------------------------------------- exe image

def image(read, mbase: int) -> dict:
    """PE header of the exe in memory: size, build stamp and sections."""
    e = struct.unpack("<I", read(mbase + 0x3C, 4))[0]
    hdr = read(mbase + e, 0x18)
    n_sec = struct.unpack("<H", hdr[6:8])[0]
    opt_size = struct.unpack("<H", hdr[20:22])[0]
    stamp = struct.unpack("<I", hdr[8:12])[0]
    opt = read(mbase + e + 0x18, opt_size)
    size = struct.unpack("<I", opt[56:60])[0]
    secs = []
    raw = read(mbase + e + 0x18 + opt_size, 40 * n_sec) or b""
    for i in range(len(raw) // 40):
        s = raw[i * 40:(i + 1) * 40]
        name = s[:8].rstrip(b"\0").decode("ascii", "replace")
        vsize, rva = struct.unpack("<II", s[8:16])
        chars = struct.unpack("<I", s[36:40])[0]
        secs.append((name, rva, vsize, chars))
    return {"size": size, "stamp": stamp, "sections": secs}


def code_section(read, mbase: int, img: dict) -> tuple[int, bytes]:
    """The exe's code (executable sections, read in pieces)."""
    best = None
    for name, rva, vsize, chars in img["sections"]:
        if chars & 0x20000000 and (best is None or vsize > best[1]):
            best = (rva, vsize)
    if not best:
        return 0, b""
    rva, vsize = best
    parts = []
    for off in range(0, vsize, CHUNK):
        b = read(mbase + rva + off, min(CHUNK, vsize - off))
        parts.append(b if b else b"\0" * min(CHUNK, vsize - off))
    return rva, b"".join(parts)


# --------------------------------------------------------------------------- memory

class _MBI(ctypes.Structure):
    _fields_ = [("BaseAddress", ctypes.c_ulonglong), ("AllocationBase", ctypes.c_ulonglong),
                ("AllocationProtect", ctypes.c_ulong), ("__a", ctypes.c_ulong),
                ("RegionSize", ctypes.c_ulonglong), ("State", ctypes.c_ulong),
                ("Protect", ctypes.c_ulong), ("Type", ctypes.c_ulong), ("__b", ctypes.c_ulong)]


# 14.12. (chain learning broke: "expected LP__MBI instance instead of pointer
# to _MBI"): chainlearn.py and pz2_table.py each set argtypes on the one
# shared kernel32.VirtualQueryEx object with their own _MBI class; with the
# chain learning in a background thread the other module's setting won. Each
# module now has a function pointer of its own.
_VQ = ctypes.WINFUNCTYPE(ctypes.c_size_t, ctypes.c_void_p, ctypes.c_ulonglong, ctypes.POINTER(_MBI), ctypes.c_size_t)(
    ("VirtualQueryEx", ctypes.windll.kernel32))


def scan_regions(handle, mbase: int, msize: int) -> list[tuple[int, int]]:
    """Committed writable memory: the heap (private) and the exe's own data
    sections (image), where the static roots live."""
    vq = _VQ
    out, addr, mbi = [], 0x10000, _MBI()
    while addr < 0x7FFF_FFFF_FFFF:
        if not vq(handle, addr, ctypes.byref(mbi), ctypes.sizeof(mbi)):
            break
        b, s = mbi.BaseAddress, mbi.RegionSize
        writable = mbi.Protect & (0x04 | 0x08 | 0x40 | 0x80) and not mbi.Protect & 0x100
        if mbi.State == 0x1000 and writable:
            if mbi.Type == 0x20000 or (mbi.Type == 0x1000000 and mbase <= b < mbase + msize):
                out.append((b, s))
        addr = b + s
    return out


def find_pointers(read, regions, targets, maxoff: int, gentle: float = 0.01):
    """Every 8-byte aligned qword v with v <= t <= v + maxoff for a target t.
    Returns three uint64 arrays: pointer location, target, offset (t - v).
    gentle: pause after every 64 MB read, so the game keeps its CPU."""
    tg = np.unique(np.asarray(targets, dtype=np.uint64))
    if not len(tg):
        e = np.zeros(0, dtype=np.uint64)
        return e, e, e
    lo, hi = max(int(tg[0]) - maxoff, 0x10000), int(tg[-1])
    locs, ts, offs = [], [], []
    for base, size in regions:
        off = 0
        while off < size:
            n = min(CHUNK, size - off)
            buf = read(base + off, n)
            if buf and len(buf) >= 8:
                a = np.frombuffer(buf[:len(buf) // 8 * 8], dtype="<u8")
                idx = np.flatnonzero((a >= lo) & (a <= hi))
                if len(idx):
                    v = a[idx]
                    left = np.searchsorted(tg, v, "left")
                    right = np.searchsorted(tg, v + np.uint64(maxoff), "right")
                    for k in range(PER_PTR):
                        m = left + k < right
                        if not m.any():
                            break
                        t = tg[left[m] + k]
                        locs.append(np.uint64(base + off) + idx[m].astype(np.uint64) * np.uint64(8))
                        ts.append(t)
                        offs.append(t - v[m])
            off += n
            if gentle:
                time.sleep(gentle)
    if not locs:
        e = np.zeros(0, dtype=np.uint64)
        return e, e, e
    return np.concatenate(locs), np.concatenate(ts), np.concatenate(offs)


def backward(read, regions, targets, mbase: int, msize: int, depth: int, first_maxoff: int, say=None):
    """Levels of pointers towards the targets. Returns edges {loc: [(target, off)]}
    and the root locations (inside the exe image)."""
    edges: dict[int, list[tuple[int, int]]] = {}
    roots: set[int] = set()
    tg = np.unique(np.asarray(targets, dtype=np.uint64))
    for level in range(1, depth + 1):
        t0 = time.time()
        locs, ts, offs = find_pointers(read, regions, tg, first_maxoff if level == 1 else MAXOFF)
        is_root = (locs >= np.uint64(mbase)) & (locs < np.uint64(mbase + msize))
        for L, t, o in zip(locs.tolist(), ts.tolist(), offs.tolist()):
            edges.setdefault(L, []).append((t, o))
        roots |= set(locs[is_root].tolist())
        heap = ~is_root
        order = np.argsort(offs[heap], kind="stable")
        tg = np.unique(locs[heap][order][:LEVEL_CAP])
        if say:
            say(f"  Ebene {level}: {len(locs)} Zeiger, {int(is_root.sum())} im Spielprogramm, {time.time() - t0:.0f} s")
        if not len(tg):
            break
    return edges, roots


def chains(edges, roots, goals, mbase: int, depth: int) -> list[tuple[int, tuple]]:
    """root -> ... -> goal paths as (rva, offsets), shortest first."""
    goals = set(goals)
    out: list[tuple[int, tuple]] = []
    seen: set = set()

    def walk(loc, offs, path):
        if len(out) >= CHAIN_CAP or len(offs) >= depth:
            return
        for t, o in edges.get(loc, []):
            if t in goals:
                c = (path[0] - mbase, tuple(offs + [o]))
                if c not in seen:
                    seen.add(c)
                    out.append(c)
            if t in edges and t not in path:
                walk(t, offs + [o], path + [t])
    for r in sorted(roots):
        walk(r, [], [r])
    out.sort(key=lambda c: (len(c[1]), sum(c[1]), c[0]))
    return out


def follow(read, mbase: int, rva: int, offs) -> int | None:
    a = mbase + rva
    for o in offs:
        p = read(a, 8)
        if not p or len(p) < 8:
            return None
        a = struct.unpack("<Q", p)[0] + o
    return a


# --------------------------------------------------------------------------- byte patterns

def rip_refs(code_rva: int, code: bytes, target_rva: int) -> list[int]:
    """Positions i in code where a disp32 at i points to target_rva as a
    RIP-relative operand ending right after it (next instruction at i + 4)."""
    out = []
    n = len(code)
    for k in range(4):
        m = (n - k) // 4
        if m <= 0:
            continue
        d = np.frombuffer(code[k:k + m * 4], dtype="<i4").astype(np.int64)
        pos = np.arange(m, dtype=np.int64) * 4 + k
        hit = np.flatnonzero(code_rva + pos + 4 + d == target_rva)
        out += (pos[hit]).tolist()
    return sorted(out)


def make_sigs(code_rva: int, code: bytes, root_rva: int) -> list[dict]:
    """Up to SIG_KEEP code patterns around instructions that load root_rva."""
    sigs = []
    for i in rip_refs(code_rva, code, root_rva):
        if i < SIG_PRE or i + 4 + SIG_POST > len(code):
            continue
        pre, post = code[i - SIG_PRE:i], code[i + 4:i + 4 + SIG_POST]
        # an opcode right before the disp32 (mov/lea/cmp with ModRM rm=101):
        # plain data that happens to match is left out
        if pre[-1] & 0xC7 != 0x05:
            continue
        sigs.append({"pre": pre.hex(), "post": post.hex()})
        if len(sigs) >= SIG_KEEP:
            break
    return sigs


def find_by_sigs(code_rva: int, code: bytes, sigs: list[dict]) -> list[int]:
    """Root rvas the patterns lead to in this build, most often found first.
    Per pattern the longest unique match counts: 16 bytes before the disp32
    and 8 after, then shorter (12/4, 8/4, 8/0) if nothing matches."""
    votes: dict[int, int] = {}
    for s in sigs:
        pre_all, post_all = bytes.fromhex(s["pre"]), bytes.fromhex(s["post"])
        for lp, lq in ((16, 8), (12, 4), (8, 4), (8, 0)):
            pre, post = pre_all[-lp:], post_all[:lq]
            found = set()
            p = code.find(pre)
            while p >= 0 and len(found) <= 3:
                i = p + lp
                if i + 4 + lq <= len(code) and code[i + 4:i + 4 + lq] == post:
                    d = struct.unpack("<i", code[i:i + 4])[0]
                    found.add(code_rva + i + 4 + d)
                p = code.find(pre, p + 1)
            if len(found) == 1:
                r = found.pop()
                votes[r] = votes.get(r, 0) + 1
                break
            if len(found) > 1:
                break          # not unique: shorter patterns only match more
    return [r for r, _ in sorted(votes.items(), key=lambda x: -x[1])]
