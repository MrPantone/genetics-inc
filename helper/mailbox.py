"""
mailbox.py - deliver text to BreedLab through its own memory "mailbox".

BreedLab keeps one long Lua string (created once per session):

    BREEDLAB_MAILBOX_v1|CAP=00131072|<CAP payload bytes, '.' at start>|BREEDLAB_MAILBOX_END

This module finds it and writes ONLY into the payload area:

    SEQ=%08d|LEN=%08d|ADLER=%08x|<text><dots up to CAP>

<text> is a list of channels (v2 of the payload, generic):

    @@<channel>|<n lines>
    <n lines of that channel>
    ...
    @@END

Readers ignore channels they don't know. Channel "colourgenes" holds the
BREEDLAB_COLOURGENES_v1 block.

Agreed with MrPantone on 2026-11-06 (option A). Safety rules:
  * only this placeholder is ever written, nothing else in the game;
  * before every write the whole mailbox is re-read and must match exactly
    (header, CAP, payload only '.' or a previous SEQ header, end marker);
  * text must be ASCII and fit; one WriteProcessMemory call for the payload;
  * after writing, read back and compare.
"""

from __future__ import annotations

import re
import zlib

import pz2_table as T

HEAD = b"BREEDLAB_MAILBOX_v1|CAP="
END = b"|BREEDLAB_MAILBOX_END"
HDR_LEN = len(HEAD) + 8 + 1          # "...CAP=00131072|" = 33 bytes


def set_prefix(prefix: bytes) -> None:
    """Whose mailbox: b"BREEDLAB_" (default) or b"GENETICS_" (Genetics Inc., 06.12.;
    same length, so the layout and offsets are the same)."""
    global HEAD, END, HDR_LEN
    HEAD = prefix + b"MAILBOX_v1|CAP="
    END = b"|" + prefix + b"MAILBOX_END"
    HDR_LEN = len(HEAD) + 8 + 1
PAY_RE = re.compile(rb"^SEQ=(\d{8})\|LEN=(\d{8})\|ADLER=([0-9a-f]{8})\|")


def adler32(data: bytes) -> int:
    return zlib.adler32(data) & 0xFFFFFFFF


def _check(raw: bytes) -> tuple[int, int] | None:
    """raw starts at HEAD. Returns (cap, last_seq) if it is a valid mailbox."""
    if not raw.startswith(HEAD) or len(raw) < HDR_LEN:
        return None
    try:
        cap = int(raw[len(HEAD):len(HEAD) + 8])
    except ValueError:
        return None
    if raw[HDR_LEN - 1:HDR_LEN] != b"|" or not 1024 <= cap <= 4 * 1024 * 1024:
        return None
    if len(raw) < HDR_LEN + cap + len(END) or raw[HDR_LEN + cap:HDR_LEN + cap + len(END)] != END:
        return None
    pay = raw[HDR_LEN:HDR_LEN + cap]
    if pay.strip(b".") == b"":
        return cap, 0
    m = PAY_RE.match(pay)
    if not m:
        return None                     # something else is in there: never touch it
    return cap, int(m.group(1))


def find_mailbox(read, regions) -> tuple[int, int, int] | None:
    """(address, cap, last_seq) of the live mailbox, or None."""
    found = []
    for base, size in regions:
        off = 0
        while off < size:
            n = min(T.CHUNK, size - off)
            buf = read(base + off, min(n + len(HEAD), size - off))
            if buf:
                pos = buf.find(HEAD)
                while pos != -1:
                    if pos < n:
                        a = base + off + pos
                        raw = read(a, min(HDR_LEN + 4 * 1024 * 1024 + len(END), base + size - a))
                        c = _check(raw) if raw else None
                        if c:
                            found.append((a, *c))
                    pos = buf.find(HEAD, pos + 1)
            off += n
    if len(found) != 1:
        return None if not found else max(found, key=lambda f: f[2])   # newest SEQ
    return found[0]


def write_text(pm, addr: int, text: str, seq: int) -> str:
    """Write text into the mailbox at addr after full verification."""
    data = text.encode("ascii")
    raw = pm.read_bytes(addr, HDR_LEN)
    c = _check(raw + pm.read_bytes(addr + HDR_LEN, int(raw[len(HEAD):len(HEAD) + 8]) + len(END))) \
        if raw.startswith(HEAD) else None
    if not c:
        raise RuntimeError("mailbox no longer valid - not written")
    cap, last = c
    head = b"SEQ=%08d|LEN=%08d|ADLER=%08x|" % (seq, len(data), adler32(data))
    payload = head + data
    if len(payload) > cap:
        raise RuntimeError(f"text too long for the mailbox ({len(payload)} > {cap})")
    payload += b"." * (cap - len(payload))
    pm.write_bytes(addr + HDR_LEN, payload, len(payload))
    if pm.read_bytes(addr + HDR_LEN, cap) != payload:
        raise RuntimeError("read-back mismatch after writing")
    return f"mailbox {addr:#x}: SEQ {seq}, {len(data)} bytes"


def sections(channels: dict[str, str]) -> str:
    """Pack {channel: text} into the generic payload text."""
    out = []
    for name, text in channels.items():
        if not re.fullmatch(r"[a-z0-9_]{1,32}", name):
            raise ValueError(f"bad channel name {name!r}")
        lines = text.split("\n")
        out.append(f"@@{name}|{len(lines)}")
        out.extend(lines)
    out.append("@@END")
    return "\n".join(out)
