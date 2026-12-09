"""Offline test of chainlearn.py on a made-up process memory (no game needed):
python helper/test_chainlearn.py"""
import os
import random
import struct
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import chainlearn as CL   # noqa: E402

CL.time.sleep = lambda s: None
MBASE, MSIZE = 0x140000000, 0x10000
mem = {MBASE: bytearray(MSIZE), 0x20000000: bytearray(0x4000), 0x30000000: bytearray(0x1000)}


def put(addr, value):
    for b, buf in mem.items():
        if b <= addr < b + len(buf):
            buf[addr - b:addr - b + 8] = struct.pack("<Q", value)
            return
    raise KeyError(hex(addr))


def read(addr, size):
    for b, buf in mem.items():
        if b <= addr and addr + size <= b + len(buf):
            return bytes(buf[addr - b:addr - b + size])
    return None


objA, objB, table = 0x20000000, 0x20002000, 0x30000000
put(MBASE + 0x5000, objA)
put(objA + 0x40, objB)
put(objB + 0x10, table)
put(objB + 0x18, objB + 0x800)      # noise
regions = [(b, len(v)) for b, v in mem.items()]
edges, roots = CL.backward(read, regions, [table], MBASE, MSIZE, 4, CL.HEAD)
cs = CL.chains(edges, roots, [table], MBASE, 4)
assert (0x5000, (0x40, 0x10, 0x0)) in cs, cs
assert CL.follow(read, MBASE, 0x5000, (0x40, 0x10, 0x0)) == table
print("chain ok:", cs)

# byte patterns: the code loading the root moves and the root moves (a patch)
random.seed(1)
ctx = bytes([0x55, 0x48, 0x89, 0xE5, 0x41, 0x57, 0x41, 0x56, 0x53, 0x48, 0x83, 0xEC, 0x28, 0x48, 0x8B, 0x05])
tail = bytes([0x48, 0x85, 0xC0, 0x74, 0x10, 0x48, 0x8B, 0x48])


def code_with(code_rva, at, root_rva, filler):
    code = bytearray(random.randbytes(filler))
    code[at - 16:at] = ctx
    code[at:at + 4] = struct.pack("<i", root_rva - (code_rva + at + 4))
    code[at + 4:at + 12] = tail
    return bytes(code)


old = code_with(0x1000, 0x2000, 0x5000, 0x8000)
sigs = CL.make_sigs(0x1000, old, 0x5000)
assert sigs and sigs[0]["pre"].endswith("488b05"), sigs
new = code_with(0x1000, 0x2340, 0x5120, 0x9000)
roots2 = CL.find_by_sigs(0x1000, new, sigs)
assert roots2 and roots2[0] == 0x5120, [hex(r) for r in roots2]
print("pattern ok: new root", hex(roots2[0]))
print("ALLE TESTS GRUEN")


# ---- the helper itself: learn the offer list from found offers, use it, keep it
def helper_test():
    import tempfile
    from pathlib import Path
    sys.argv = [sys.argv[0]]
    import breedlab_helper as H
    d = Path(tempfile.mkdtemp())
    h = H.Helper(H.Files(d))
    h.exe_base, h.exe_stamp, h.exe_size = MBASE, 777, MSIZE
    arr = 0x30000000 + 0x100
    mem[0x30000000] = bytearray(0x10000)
    keys = []
    for j in range(5):
        g = bytearray(0x48)
        vis = [random.randrange(4) for _ in range(48)]
        g[:0x18] = bytes(vis[:24])
        g[0x24:0x3C] = bytes(vis[24:])
        g[0x3C:0x48] = bytes(random.randrange(4) for _ in range(12))
        e = arr + j * H.OFFER_STRIDE
        mem[0x30000000][e - 0x30000000 + H.OFFER_GENOME:e - 0x30000000 + H.OFFER_GENOME + 0x48] = g
        keys.append((e + H.OFFER_GENOME, "".join("ABCD"[x] for x in vis)))
    holder = 0x20001000
    put(holder + 0x778, arr)            # list object holds the array
    put(MBASE + 0x6000, holder)         # static root -> list object
    CL.scan_regions = lambda handle, b, s: [(bb, len(v)) for bb, v in mem.items()]
    hits = [(H.time.time(), a, k) for a, k in keys[1:4]]
    h._learn_offer(read, None, hits, MBASE)
    assert h.learned.get("stamp") == 777 and [0x6000, [0x778]] in h.learned["offer"], h.learned
    out = h._offer_list(read)
    assert all(k in out for _, k in keys), len(out)
    assert "offer" in h.chain_said and (d / "hints.json").exists()
    # a new game process on the same build: the learned chain is used again
    h2 = H.Helper(H.Files(d))
    h2.exe_base, h2.exe_stamp, h2.exe_size = MBASE, 777, MSIZE
    assert any(c[2] == "gelernt" and c[0] == 0x6000 for c in h2._candidates(read, "offer"))
    assert len(h2._offer_list(read)) >= 5
    print("helper offer learning ok")


helper_test()
print("ALLE TESTS GRUEN (Helper)")
