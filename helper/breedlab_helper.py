"""
BreedLab-Helper - the small Windows add-on that ships with BreedLab.

Successor of zoo-auto-mover's "colourgenes.py --serve" (14.11.2026). It runs
in the background (Windows autostart, no window), waits for PlanetZoo2.exe,
and while the game runs it every 15 s:

  * READS the animal table and the BreedLab beacon (read-only) and finds the
    hidden colour gene of every park, storage and market animal;
  * writes ONLY into BreedLab's own memory mailbox (agreed exception, see
    mailbox.py): channel "colourgenes" and the pause switch "control" taken
    from breedlab-control.txt ("pause" / "weiter");
  * writes BreedLab's log to breedlab-log.txt plus a growing
    breedlab-log-archive.txt, and colourgenes.txt as a file fallback.

Genetics Inc. flavour (build_helper.bat geneticsinc): GeneticsInc-Helper.exe in
Documents\\GeneticsInc, reads only Genetics Inc.'s beacon (storage/market pool) and
writes only the "colourgenes" channel of Genetics Inc.'s own mailbox (GENETICS_
marker), and copies its log to gi.log; no park table, no pause switch.

When the game closes it lets go of the process and waits for the next start.
Nothing is ever written into the game apart from the mailbox. The old web
server on 127.0.0.1:47811 is gone (the game UI blocks localhost).

All files live in the helper's folder (default Documents\\BreedLab):
    BreedLab-Helper.exe, breedlab-control.txt, breedlab-log.txt,
    breedlab-log-archive.txt, colourgenes.txt, pool_colourgenes.json,
    helper.log (what the helper itself did)

    BreedLab-Helper.exe              double-click: outside Documents\\BreedLab it asks
                                     whether to install itself, else it just runs
    BreedLab-Helper.exe --autostart  what the Windows autostart entry starts
    BreedLab-Helper.exe --install    copy to Documents\\BreedLab, take over the
                                     old zoo-auto-mover files, add autostart, start
    BreedLab-Helper.exe --uninstall  remove the autostart entry (files stay)
    python breedlab_helper.py --console [--data DIR]   run with output (testing)
"""

from __future__ import annotations

import ctypes
import json
import struct
import os
import shutil
import subprocess
import sys
import threading
import time
from pathlib import Path

import beacon as B
import chainlearn as CL
import mailbox as M
import pz2_table as T

VERSION = "1.11.0"
# 1.10.5 (16.12., MrPantone: after quitting, the game's crash reporter keeps the
# old PlanetZoo2.exe alive for minutes): a second game process = the new
# game; the helper leaves the old one at once
# 1.10.4 (15.12.): Genetics Inc. flavour copies its log to gi.log too
# 1.9.0 (09.12., a small game patch after 06.12. broke both fixed chains
# below and nobody wants to run scan scripts after every patch): the helper
# keeps its shortcuts up to date itself (chainlearn.py). After the slow
# content search found the animal table, or the quick search found offers of
# the open market page, a background thread searches backwards for pointer
# chains to them (read-only, a few minutes, once per build). Chains that
# work are kept in hints.json per game build ("learned") and checked again on
# every game start. For each working chain the game code that loads its
# first pointer is kept as a byte pattern ("sigs"); after the next patch the
# patterns find that code again and the chain is tried at its new address
# before anything has to be learned. The fixed chains stay as first guess.
LEARN_GAP = 600          # s between two learning runs of the same kind
LEARN_MIN_ANIMALS = 20   # a table this long is the park's, not the main menu's
OFFER_LEARN_HITS = 3     # found offers of one page needed to learn the list
# 06.12. (MrPantone: find the pointer chain to the market's offer list;
# zoo-auto-mover/offer_scan.py chain + check over 2 game starts): the open
# market page's offers sit in an array of 0xE0-byte entries, the genome copy
# (V+L, ?, F at +0x24, I at +0x30, hidden colour gene at +0x3C) at entry +0x7C.
# Read through these chains every round and every 0.5 s peek: no search.
OFFER_CHAINS = [
    (0x361C1E0, (0xD8, 0xB50, 0x778)),
    (0x3A7A668, (0x180, 0xB50, 0x778)),
    (0x361C1E0, (0xD8, 0x70, 0xB50, 0x778)),
    (0x3625078, (0x260, 0xD8, 0xB50, 0x778)),
]
OFFER_GENOME = 0x7C
OFFER_STRIDE = 0xE0
OFFER_MAX = 1024
# 06.12. (MrPantone: read colour genes faster; zoo-auto-mover/pointer_scan.py):
# a fixed pointer chain from the exe's static data reaches the animal table in
# a few ms instead of a ~60 s search over all memory. It hit the table over 4
# game starts in 2 zoos. A game update can break it: then the content search
# below takes over as before (pointer_scan.py scan finds the new chain).
TABLE_CHAIN = (0x3D09CC0, (0xC86, 0x40, 0x50, 0x0))
# 16./17.12. (MrPantone: park chips minutes late after the game update): the
# chains of the current build (exe stamp 1796840753), found by a 6-level scan
# and checked over three game starts; tried before the learned ones
TABLE_CHAINS = [
    (0x36BB180, (0x10, 0x5A0, 0xDB0, 0x0,)),
    (0x36BB180, (0x10, 0x7A8, 0xDB0, 0x0,)),
    (0x36BB180, (0x10, 0x828, 0xDB0, 0x0,)),
    (0x36BB180, (0x10, 0xDC0, 0xDB0, 0x0,)),
    (0x36B3060, (0xD0, 0xD08, 0xDB0, 0x0,)),
    (0x36B3060, (0xF0, 0xD88, 0xDB0, 0x0,)),
    (0x36B3060, (0xB0, 0xE08, 0xDB0, 0x0,)),
    (0x36BB180, (0x0, 0x80, 0x70, 0xDB0, 0x0,)),
    (0x36BB180, (0x0, 0x20, 0x170, 0xDB0, 0x0,)),
    (0x36BB180, (0x0, 0x68, 0x150, 0xDB0, 0x0,)),
    (0x36BB180, (0x0, 0x38, 0x1A8, 0xDB0, 0x0,)),
    TABLE_CHAIN,
]
# 06.12. 13:10 (MrPantone: main menu and mailbox still slow): in the main menu
# the chain leads nowhere and the content search ran over all memory every
# round (~55 s). Once the chain has worked for this game build (exe stamp kept
# in hints.json) the helper just waits for it; the full search runs at most
# every CHAIN_WAIT s, in case the chain broke. hints.json was never written
# (save_hints had no caller), so after every helper restart the mailbox took a
# full search (38 s); it is now saved every 10 min, when the mailbox is found
# and when the game closes.
CHAIN_WAIT = 180
# 06.12. 13:20 (MrPantone: Genetics Inc. compares park animals with market animals,
# their colours should show too): every park animal's colour gene also goes
# out as an "S|<48 visible letters>|<12 colour letters>" line, the form the
# pages already use for storage / market animals, so a badge can name the
# partner's colours. Genetics Inc. reads the park table only through the chain
# (no 60 s search that would hold up the market colours); without the chain
# it shows no park colours.
# 06.12. (MrPantone: colour reading as a tool of its own): one program for two
# mods. The Genetics Inc. build (build_helper.bat geneticsinc) writes flavour_build.py
# with NAME = "GeneticsInc"; from source: --flavour GeneticsInc. Genetics Inc.'s helper
# looks for Genetics Inc.'s beacon and mailbox (GENETICS_ markers), lives in
# Documents\GeneticsInc and does only the colour genes of storage and market
# animals: no park animals, no log file, no pause switch.
try:
    from flavour_build import NAME as FLAVOUR
except ImportError:
    FLAVOUR = "BreedLab"
if "--flavour" in sys.argv:
    FLAVOUR = sys.argv[sys.argv.index("--flavour") + 1]
GENETICSINC = FLAVOUR == "GeneticsInc"
if GENETICSINC:
    B.set_prefix(b"GENETICS_")
    M.set_prefix(b"GENETICS_")
APP = f"{FLAVOUR}-Helper"
MUTEX = f"Local\\{FLAVOUR}Helper"
MOD = "Genetics Inc." if GENETICSINC else "BreedLab"
GAME = "PlanetZoo2.exe"
EVERY = 15          # s between refreshes while the game runs
IDLE = 10           # s between looks for the game
NOT_READY = 15      # s to wait while the park is still loading
# 15.11. (MrPantone: colour carriers in the market as fast as possible): new
# storage/market animals are searched at the next refresh, but the search
# takes at most a tenth of the time (wait >= 10 x its last duration); an
# animal not found 3 times is left out (no endless searching)
POOL_MIN = 15       # s at least between memory searches for new storage/market animals
# 16.11.: a market offer's genome is in memory only while its page is loaded
# (51 of 51 found right after a scan, 0 of 330 half an hour later). Offers
# read from a page within this many seconds (beacon "seen") are searched at
# once; older ones are not searched and do not count as failed.
MARKET_FRESH = 90
MARKET_TRIES = 10
# 16.11. (MrPantone: find the memory area instead of the whole game memory):
# every hit marks a window of +-HOT_PAD around it inside its region; a quick
# search over these windows runs first (seconds), the full search (~80 s)
# only for what the quick one did not find. Windows unused for HOT_KEEP
# seconds are dropped.
HOT_PAD = 16 * 1024 * 1024
HOT_KEEP = 3600
HOT_MAX = 32
POOL_TRIES = 3
# 16.11. (MrPantone: beacon and memory search more reliable): the beacon took
# up to 3 min to be found after loading, and the ~80 s full gene search
# blocked every refresh (market pages unloaded meanwhile). Regions where the
# beacon was found are tried first (kept across game starts, the layout is
# similar: the mailbox sat at 0x3ca0.... every time); the full gene search
# runs in its own thread, the refresh with its quick search goes on.
BEACON_HINTS = 16
# 18.11. (evaluation of helper.log 15.-18.11., MrPantone: faster and more
# efficient): 34 of 76 full searches (~100 s each, 56 min in all) found
# nothing; they were repeats for the same animals whose page was gone. The
# quick search ran on every refresh for the same missing animals (4-9 s each,
# a refresh took ~24 s instead of 15 s). The mailbox was searched over all
# memory after every game start (35-60 s before the first delivery).
# Now: an animal that missed a search is searched again only once its page
# was read again (new "seen" stamp) or, quick search only, after QUICK_RETRY;
# the refresh keeps a fixed EVERY period; the mailbox is looked for near its
# last address first; a "Bilanz" line every STATS_EVERY seconds.
QUICK_RETRY = 120
QUICK_PIECE = 8 * 1024 * 1024
MAIL_PAD = 64 * 1024 * 1024
STATS_EVERY = 600
# 18.11. 14:13 (MrPantone: market colours sooner, above all the live page while
# he pages by hand): Bilanz 12:00-15:12 market 106-158 of 155-311 known, but
# every quick search that ran found 100 %. It ran too late: a page read just
# after a refresh waited up to 15 s plus beacon time, and the background scan
# turns a page every ~1 s. Between refreshes the beacon is now peeked every
# PEEK s (only its last regions, cheap): an offer with a newer "seen" stamp
# and no colour yet starts the next refresh at once.
PEEK = 1.5
# 06.12. 14:55 (MrPantone: faster): rounds took 3.1 s although the quick search
# needed 0.1 s. The beacon search waited 3 x 0.5 s whenever Lua had not
# rebuilt the beacon since the last round (only a NEWER seq was accepted;
# the same seq is just as good), and the memory list (VirtualQueryEx over the
# whole address space) was walked up to five times per round and on every
# peek. Now: the same seq counts, the list is walked once per round, peeks
# read the hint regions by their remembered size, and PEEK is 0.5 s.
PEEK = 0.5
# 1.8.2 (MrPantone: colours faster, extra load only on the market): every
# 0.25 s while the market's offer list changed in the last 2 minutes
PEEK_FAST = 0.25
MARKET_LIVE = 120
# 06.12. 15:05: first log of 1.7.3: beacon still 3.6 s per round and no peek
# fired: Lua puts every rebuilt beacon into a FRESH small allocation, mostly
# not one of the 16 hint regions. Both now also look at the small regions
# within +-BEACON_NEAR of the last beacon (a short VirtualQueryEx walk).
BEACON_NEAR = 16 * 1024 * 1024
BEACON_NEAR_START = 64 * 1024 * 1024   # 1.10.10: around old finds after a game start
STALE_BEACON = 30          # s without a newer beacon seq -> look for a newer copy
# 1.10.3 (MrPantone 14.12. 17:40: rings took minutes; helper.log: seq 56 with 12
# pool animals read from 17:32:53 to 17:35:42 while the page was at seq 62):
# the copy counted as old only after 30 s without a newer seq and the full
# search for a newer one ran at most every 2 min. Genetics Inc. rebuilds its
# beacon at least every 5 s (park beat) and on every market page. Now: old
# after STALE_BEACON s, searched at most every STALE_AGAIN s; and at once
# (STALE_LIST s) when the market's offer list (pointer chain) shows offers the
# beacon's pool does not hold: that page's beacon must be newer.
STALE_BEACON = 12
STALE_AGAIN = 30
STALE_LIST = 3
# 18.11. 16:00 (Bilanz 15:43-16:52, market only 70-135 of 211-291 known):
# (1) one storage animal that is not in memory got a ~100 s full search every
# 2 min (12x, its storage stamp moved on every storage read), which kept the
# search thread busy so fresh market offers never got one; its new stamps also
# fired the "new page" refreshes (6-17 per 10 min) with nothing to search.
# Storage animals now get POOL_TRIES full searches in all, and only animals
# that can still be searched start a refresh. (2) After a helper restart the
# remembered memory windows were gone (3 windows instead of 9, quick search
# 0-2 hits); windows and beacon/mailbox hints are now kept in hints.json.
RUN_KEY = r"Software\Microsoft\Windows\CurrentVersion\Run"
# 06.12. (MrPantone: after every quit the game's crash window shows up, close it
# automatically, in both helpers): Frontier's crash_reporter.exe (started with
# the game, -parenth <game>) opens its window when PlanetZoo2.exe goes down.
# The reporter may show it while the dying game process still exists, so a
# small thread looks every CRASH_POLL s for a visible window of a
# crash_reporter.exe from the Planet Zoo 2 folder (other Frontier games are
# left alone) and closes it like a click on X (WM_CLOSE), once the
# CrashDumps folder has not changed for CRASH_SETTLE s (at most
# CRASH_SETTLE_MAX). Dumps are never touched, so real crashes stay readable;
# helper.log names each closed window. If the reporter is still there
# CRASH_KILL s after WM_CLOSE it is ended.
CRASH_POLL = 2
CRASH_SETTLE = 5
CRASH_SETTLE_MAX = 60
CRASH_KILL = 20
CRASH_EXE = "crash_reporter.exe"
CRASH_DIR = Path(os.environ.get("TEMP", "")) / "Frontier Developments" / "Planet Zoo 2" / "CrashDumps"


# --------------------------------------------------------------------------- folders

def documents() -> Path:
    """The real Documents folder (also when it was moved, e.g. to OneDrive)."""
    try:
        buf = ctypes.create_unicode_buffer(260)
        if ctypes.windll.shell32.SHGetFolderPathW(None, 5, None, 0, buf) == 0 and buf.value:
            return Path(buf.value)
    except Exception:
        pass
    return Path.home() / "Documents"


INSTALL_DIR = documents() / FLAVOUR
OLD_DIR = documents() / "_local.projects" / "zoo-auto-mover"


def frozen() -> bool:
    return bool(getattr(sys, "frozen", False))


def data_dir() -> Path:
    if "--data" in sys.argv:
        return Path(sys.argv[sys.argv.index("--data") + 1])
    return Path(sys.executable).parent if frozen() else INSTALL_DIR


class Files:
    def __init__(self, d: Path):
        self.dir = d
        self.control = d / "breedlab-control.txt"
        # 15.12.: Genetics Inc. writes its own log too (gi.log), from its beacon
        self.log = d / ("gi.log" if GENETICSINC else "breedlab-log.txt")
        self.archive = d / ("gi-log-archive.txt" if GENETICSINC else "breedlab-log-archive.txt")
        self.colourgenes = d / "colourgenes.txt"
        self.pool = d / "pool_colourgenes.json"
        self.hints = d / "hints.json"
        self.helper_log = d / "helper.log"


# --------------------------------------------------------------------------- own log

_out = {"files": None, "console": False}


def say(msg: str) -> None:
    line = time.strftime("%d.%m. %H:%M:%S ") + msg
    if _out["console"]:
        print(line, flush=True)
    f: Files | None = _out["files"]
    if not f:
        return
    try:
        if f.helper_log.exists() and f.helper_log.stat().st_size > 1_000_000:
            f.helper_log.replace(f.helper_log.with_suffix(".old.log"))
        with f.helper_log.open("a", encoding="utf-8", errors="replace") as h:
            h.write(line + "\n")
    except Exception:
        pass


# --------------------------------------------------------------------------- state for the window
# 06.12. (MrPantone: a small window with settings and the connection state):
# helper_gui.py reads status.json (written every round and on every change of
# phase) and writes settings.json, which the background helper reads here.

STATE: dict = {}
_settings = {"mtime": 0.0, "data": {}}


def status(**kw) -> None:
    STATE.update(kw, t=time.time(), version=VERSION)
    f: Files | None = _out["files"]
    if not f:
        return
    try:
        (f.dir / "status.json").write_text(json.dumps(STATE), encoding="utf-8")
    except Exception:
        pass


def setting(key: str, default):
    f: Files | None = _out["files"]
    if not f:
        return default
    p = f.dir / "settings.json"
    try:
        m = p.stat().st_mtime
        if m != _settings["mtime"]:
            _settings.update(mtime=m, data=json.loads(p.read_text(encoding="utf-8")))
    except Exception:
        pass
    v = _settings["data"].get(key, default) if isinstance(_settings["data"], dict) else default
    return v


# --------------------------------------------------------------------------- colour genes

class NotReady(Exception):
    """Park not loaded yet (main menu, loading screen, BreedLab not running)."""


def letters(raw: bytes) -> str:
    return "".join("ABCD"[x] if x < 4 else "?" for x in raw)


# 1.10.0 (10.12., MrPantone: parents of market offers): every offer of the list
# carries its animal's GUID (entry +0x08: string object, length at +0, text at
# +0x14). The mod asks the game's family tree for it (franchise:
# RequestFamilyTreeData, as the info panel does). Sent as
# "U|<48 visible letters>|<guid>" lines next to the S lines.
OFFER_GUID = 0x08
U_MAX = 250


def guid_at(read, ptr: int) -> str:
    t = read(ptr, 0x40) if ptr > 0x10000 else None
    if not t or len(t) < 0x38:
        return ""
    n = struct.unpack_from("<Q", t, 0)[0]
    if n != 36:
        return ""
    try:
        g = t[0x14:0x14 + 36].decode("ascii")
    except UnicodeDecodeError:
        return ""
    ok = len(g) == 36 and all(c in "0123456789abcdef-" for c in g) and g[8] == g[13] == g[18] == g[23] == "-"
    return g if ok else ""


def _stamp(p) -> int:
    try:
        return int(p.get("seen", "") or 0)
    except ValueError:
        return 0


class Helper:
    def __init__(self, files: Files):
        self.f = files
        self.table = None             # address of the animal table
        self.exe_base = 0             # PlanetZoo2.exe in memory (start of the pointer chain)
        self.offer_chain = 0          # index of the OFFER_CHAINS entry that worked last
        self.sent_keys: set = set()   # pool keys in the last delivered text
        self.list_keys: set = set()   # offers on the open market page (last list read)
        self.list_changed = 0.0       # when the market's offer list last changed
        self.fast = False             # next round only adds the offer list (1.8.3)
        self.last_lines: list | None = None
        self.full_at = 0.0
        self.last_summary = ""
        # 1.8.4 (MrPantone: storage colours slow after a game start): the storage
        # animals of the last run (kept in hints.json) go out with every round,
        # before the mod's beacon lists them again
        self.store_keys: set = set()
        self.exe_stamp = 0            # its build (PE time stamp)
        self.chain_ok = 0             # build on which the chain found the table (hints.json)
        self.chain_miss = 0.0         # since when the chain finds nothing
        self.exe_size = 0
        self.learned: dict = {}       # {"stamp", "table": [[rva, [offs]]], "offer": [...]} (hints.json)
        self.sigs: dict = {}          # {"table": {"stamp", "list": [{"pre", "post", "offs"}]}, "offer": ...}
        self.cands: dict = {}         # per game process: kind -> [(rva, offs, source)]
        self.chain_said: set = set()  # kinds whose working chain was named in this process
        self.learn_thread: threading.Thread | None = None
        self.learn_at: dict = {}      # kind -> time of the last learning run
        self.offer_hits: list = []    # (time, genome address, key) of market offers found lately
        self.offer_ok_at = 0.0        # when a chain last delivered the market's offer list
        self.pool: dict[str, str] = {}  # 48 visible gene letters -> hidden gene (never changes)
        self.guids: dict[str, str] = {}  # 48 visible gene letters -> offer GUID (1.10.0)
        self.pool_scan = 0.0
        self.pool_cost = 0.0
        self.pool_fail = {}
        self.hot: list[list] = []     # [lo, hi, last hit time] memory windows with gene hits
        self.last_text = ""
        self.last_control = ""
        self.log_text = ""
        self.seen: set[str] = set()   # log lines already in the archive
        self.mail_addr = None
        self.mail_seq = 0
        self.mail_searched = 0.0
        self.beacon_hint: list[int] = []   # region bases where the beacon was found
        self.beacon_seq = 0
        self.mail_hint: list[int] = []     # earlier mailbox addresses (kept across game starts)
        self.quick_try: dict = {}          # (src, key) -> (time, seen stamp) of the last quick miss
        self.full_try: dict = {}           # (src, key) -> seen stamp at the last full-search miss
        self.pid = 0                       # game process the hints belong to
        self.peek_mark = 0                 # newest "seen" stamp the last refresh handled
        self.stats = {"t0": time.time(), "peeks": 0, "ticks": 0, "tick_s": 0.0, "quick_s": 0.0, "quick_n": 0,
                      "quick_found": 0, "full_s": 0.0, "full_n": 0, "full_found": 0, "cov": ""}
        self.lock = threading.Lock()
        self.search: threading.Thread | None = None
        self._load()

    # ---- state from earlier runs
    def _load(self) -> None:
        try:
            self.pool.update(json.loads(self.f.pool.read_text(encoding="ascii")))
        except Exception:
            pass
        try:
            for line in self.f.colourgenes.read_text(encoding="ascii").splitlines():
                p = line.split("|")
                if len(p) == 3 and p[0] == "S" and len(p[1]) == 48:
                    self.pool.setdefault(p[1], p[2])
        except Exception:
            pass
        try:   # memory windows and hints of the last run (same game process: exact, else a good guess)
            h = json.loads(self.f.hints.read_text(encoding="ascii"))
            self.pid = int(h.get("pid", 0))
            self.hot = [list(w) for w in h.get("hot", []) if len(w) == 3]
            self.beacon_hint = [int(x) for x in h.get("beacon", [])]
            self.mail_hint = [int(x) for x in h.get("mail", [])]
            self.chain_ok = int(h.get("chain_ok", 0))
            self.learned = h.get("learned", {}) if isinstance(h.get("learned"), dict) else {}
            self.sigs = h.get("sigs", {}) if isinstance(h.get("sigs"), dict) else {}
            self.store_keys = {k for k in h.get("store", []) if isinstance(k, str) and len(k) == 48}
        except Exception:
            pass
        try:   # no double lines in the archive after a restart
            with self.f.archive.open("rb") as h:
                h.seek(max(0, h.seek(0, 2) - 400_000))
                tail = h.read().decode("ascii", "replace").splitlines()
            self.seen.update(tail[-3000:])
        except Exception:
            pass

    def new_game(self) -> None:
        """Addresses are only valid for one game process."""
        self.table = None
        self.exe_base = 0
        self.exe_stamp = 0
        self.exe_size = 0
        self.chain_miss = 0.0
        self.cands = {}
        self.chain_said = set()
        self.learn_at = {}
        self.offer_hits = []
        self.offer_ok_at = 0.0
        self.mail_addr = None
        self.mail_searched = 0.0
        self.last_text = ""
        self.beacon_seq = 0            # seq starts again in a new game; hints are kept

    # ---- files
    def control(self) -> str:
        """The pause switch as "<command>|<file time>", or "" without a file."""
        if GENETICSINC:
            return ""
        try:
            word = self.f.control.read_text(encoding="utf-8", errors="replace").strip().split()[0].lower()
            return f"{word}|{int(self.f.control.stat().st_mtime)}"
        except Exception:
            return ""

    def write_log(self, log) -> None:
        if not log:
            return
        try:
            text = "\n".join(log) + "\n"
            if text == self.log_text:
                return
            self.log_text = text
            self.f.log.write_text(text, encoding="ascii", errors="replace")
            # the beacon holds only the last 400 lines: every new one goes into the archive
            new = [l for l in log if l not in self.seen]
            if new:
                with self.f.archive.open("a", encoding="ascii", errors="replace") as h:
                    h.write("\n".join(new) + "\n")
                self.seen.update(new)
                if len(self.seen) > 20000:
                    self.seen = set(log)
        except Exception as exc:
            say(f"log not written: {exc}")

    # ---- reading the game (read-only)
    def _save_pool(self):
        try:
            self.f.pool.write_text(json.dumps(self.pool), encoding="ascii")
        except Exception:
            pass

    def _take_hits(self, raw, missing, regions) -> int:
        """Store found hidden genes; remember a window around every hit."""
        import bisect
        bases = [b for b, _ in regions]
        now, n = time.time(), 0
        for kk, hits in raw.items():
            i = kk[0] if isinstance(kk, tuple) else kk
            hids = {letters(h) for _, h in hits}
            if len(hids) == 1 and missing[i][0] not in self.pool:
                self.pool[missing[i][0]] = hids.pop()
                n += 1
            if missing[i][1].get("src") == "market":     # 1.9.0: for learning the offer list
                self.offer_hits += [(now, a, missing[i][0]) for a, _ in hits]
            for addr, _ in hits:
                j = bisect.bisect_right(bases, addr) - 1
                if j < 0:
                    continue
                rb, rs = regions[j]
                if not rb <= addr < rb + rs:
                    continue
                lo, hi = max(rb, addr - HOT_PAD), min(rb + rs, addr + HOT_PAD)
                for w in self.hot:
                    if lo <= w[1] and w[0] <= hi:      # overlaps: widen it
                        w[0], w[1], w[2] = min(w[0], lo), max(w[1], hi), now
                        break
                else:
                    self.hot.append([lo, hi, now])
        self.hot = sorted((w for w in self.hot if now - w[2] < HOT_KEEP), key=lambda w: -w[2])[:HOT_MAX]
        self.offer_hits = [h for h in self.offer_hits if now - h[0] < 60][-400:]
        return n

    def _hot_regions(self, regions, newest_first: bool = False) -> list[tuple[int, int]]:
        """The remembered windows, cut to the regions that still exist."""
        import bisect
        bases = [b for b, _ in regions]
        out = []
        for lo, hi, _ in (sorted(self.hot, key=lambda w: -w[2]) if newest_first else sorted(self.hot)):
            j = max(0, bisect.bisect_right(bases, lo) - 1)
            while j < len(regions) and regions[j][0] < hi:
                rb, rs = regions[j]
                a, b = max(lo, rb), min(hi, rb + rs)
                if b - a > 24:
                    out.append((a, b - a))
                j += 1
        return out

    def _quick_search(self, read, regions, quick) -> dict:
        """06.12. 14:30 (MrPantone: faster still): the windows had grown to 400 MB
        and every quick search read all of them (6-8 s per market page). Now
        the window with the newest hit comes first, each window from its
        middle outwards in QUICK_PIECE steps, and the search stops as soon as
        every animal of the page is found."""
        pats = B.gene_patterns([p for _, p in quick])
        raw = {k: [] for k in pats}
        left = set(range(len(quick)))
        for a, size in self._hot_regions(regions, newest_first=True):
            mid = a + size // 2
            pieces = []
            for k in range(0, size // QUICK_PIECE + 1):
                for lo in ((mid + k * QUICK_PIECE,) if k == 0 else (mid + k * QUICK_PIECE, mid - k * QUICK_PIECE)):
                    lo2, hi2 = max(a, lo), min(a + size, lo + QUICK_PIECE)
                    if hi2 - lo2 > 24:
                        pieces.append((lo2, hi2 - lo2 + 0x60 if hi2 + 0x60 <= a + size else hi2 - lo2))
            for piece in pieces:
                want = {k: v for k, v in pats.items() if (k[0] if isinstance(k, tuple) else k) in left}
                for k, hits in B.find_gene_records(read, [piece], want).items():
                    raw[k].extend(h for h in hits if h not in raw[k])
                    if hits:
                        left.discard(k[0] if isinstance(k, tuple) else k)
                if not left:
                    return raw
        return raw

    def _beacon(self, read, handle, regions):
        """Regions of earlier finds first (only a newer beacon counts there:
        freed memory can still hold an old copy), then the small allocations,
        full scan as fallback."""
        b = None
        self.region_size = {rb: rs for rb, rs in regions}
        if self.beacon_hint:
            hint = set(self.beacon_hint)
            near = getattr(self, "beacon_addr", 0)
            for k in range(3):
                rl = regions if k == 0 else T.writable_regions(handle)
                b = B.find_beacon(read, [r for r in rl if r[0] in hint
                                         or (near and r[1] <= 0x200000 and abs(r[0] - near) <= BEACON_NEAR)])
                if b and b[1]["seq"] >= self.beacon_seq:
                    break
                b = None
                time.sleep(0.5)
        # 1.10.10 (MrPantone 16.12.: park chips 2 min after a game start, the
        # beacon took an 89 s full search): the game lays its memory out
        # about the same way every start (the mailbox is found next to its
        # old address in < 1 s); the beacon lives in the same Lua heap, so
        # the memory around the old beacon regions and the mailbox goes first
        if not b and (self.beacon_hint or self.mail_hint):
            t0, end = time.time(), time.time() + 8
            while not b and time.time() < end:
                anchors = list(self.beacon_hint) + list(self.mail_hint)
                near = []
                for rb, rs in T.writable_regions(handle):
                    for a in anchors:
                        lo, hi = max(rb, a - BEACON_NEAR_START), min(rb + rs, a + BEACON_NEAR_START)
                        if hi - lo > 64:
                            near.append((lo, hi - lo))
                            break
                b = B.find_beacon(read, near)
                if b and b[1]["seq"] < self.beacon_seq:
                    b = None
                if not b:
                    time.sleep(0.3)
            if b and not getattr(self, "said_near", False):
                self.said_near = True
                say(f"Beacon nahe der alten Stelle gefunden ({time.time() - t0:.1f} s)")
        end = time.time() + 15
        while not b and time.time() < end:
            b = B.find_beacon(read, [r for r in T.writable_regions(handle) if r[1] <= 0x200000])
            if not b:
                time.sleep(0.3)
        # 06.12. (Genetics Inc.: helper read seq 8 for minutes while the page
        # was at seq 171 with 224 pool animals): an old copy never freed kept
        # answering, the live beacon (grown to ~50 KB) sat in a large region.
        # The beacon is rebuilt every few seconds: a seq that has not moved
        # for STALE_BEACON s means an old copy -> full search for a newer one
        now = time.time()
        if b and b[1]["seq"] > self.beacon_seq:
            self.beacon_moved_at = now
        quiet = now - getattr(self, "beacon_moved_at", now)
        stale = b and quiet > STALE_BEACON and now - getattr(self, "stale_search_at", 0) > STALE_AGAIN
        if b and not stale and quiet > STALE_LIST and self.list_keys:
            held = {"".join(p.get(g, "") for g in B.GENE_KEYS) for p in b[1].get("pool", [])}
            gap = frozenset(self.list_keys - held)
            # once per new set of missing offers (an offer the page never puts
            # into its pool must not start a full search every few seconds)
            if gap and gap != getattr(self, "stale_gap", None) and now - getattr(self, "stale_search_at", 0) > STALE_LIST * 3:
                self.stale_gap = gap
                stale = True
        if stale:
            self.stale_search_at = now
            t0 = time.time()
            nb = B.find_beacon(read, regions)
            if nb and nb[1]["seq"] > b[1]["seq"]:
                say(f"Beacon seq {b[1]['seq']} war eine alte Kopie, neuer: seq {nb[1]['seq']} "
                    f"({len(nb[1]['pool'])} Pool, Vollsuche {time.time() - t0:.0f} s)")
                b = nb
                self.beacon_moved_at = time.time()
        if not b:
            t0 = time.time()
            b = B.find_beacon_live(handle, read, regions)
            if b:
                say(f"Beacon nach {time.time() - t0:.0f} s Vollsuche gefunden")
                self.beacon_moved_at = time.time()
        if b:
            self.beacon_seq = b[1]["seq"]
            self.beacon_addr = b[0]
            for rb, rs in regions:
                if rb <= b[0] < rb + rs:
                    if rb in self.beacon_hint:
                        self.beacon_hint.remove(rb)
                    self.beacon_hint = ([rb] + self.beacon_hint)[:BEACON_HINTS]
                    break
        return b

    def _full_search(self, read, regions, missing, fk):
        """The long search over all memory, in its own thread."""
        try:
            t0 = time.time()
            # 16.11. (market: 5 of 17, the pages were gone before the search got
            # there): regions closest to earlier finds first, in batches of
            # ~512 MB; finds are kept after every batch, and the search stops
            # once everything is found
            hot = [(lo, hi) for lo, hi, _ in self.hot]

            def dist(r):
                rb, rs = r
                if not hot:
                    return 0
                return min(0 if lo < rb + rs and rb < hi else min(abs(rb - hi), abs(lo - (rb + rs)))
                           for lo, hi in hot)
            order = sorted(regions, key=dist)
            left = list(missing)
            batch, size = [], 0
            for r in order + [None]:
                if r is not None:
                    batch.append(r)
                    size += r[1]
                    if size < 512 * 1024 * 1024:
                        continue
                if not batch or not left:
                    break
                raw = B.find_gene_records(read, batch, B.gene_patterns([p for _, p in left]))
                with self.lock:
                    self._take_hits(raw, left, regions)
                left = [(k, p) for k, p in left if k not in self.pool]
                batch, size = [], 0
            with self.lock:
                for k, p in missing:
                    if k not in self.pool:
                        self.pool_fail[fk(k, p)] = self.pool_fail.get(fk(k, p), 0) + 1
                        self.full_try[fk(k, p)] = p.get("seen", "")
                self.pool_cost = time.time() - t0
                st = self.stats
                st["full_s"] += self.pool_cost
                st["full_n"] += 1
                st["full_found"] += sum(1 for k, _ in missing if k in self.pool)
                split = {}
                for k, p in missing:
                    w = p.get("src", "?")
                    n, f = split.get(w, (0, 0))
                    split[w] = (n + 1, f + (1 if k in self.pool else 0))
                say(f"Speichersuche: {len(missing)} neue Tiere, {sum(1 for k, _ in missing if k in self.pool)} gefunden, {self.pool_cost:.1f} s ("
                    + ", ".join(f"{w}: {f} von {n}" for w, (n, f) in sorted(split.items())) + f"), {len(self.hot)} Fundbereiche")
                self._save_pool()
        except Exception as exc:
            say(f"Speichersuche abgebrochen: {exc.__class__.__name__}: {exc}")

    # ---- memory shortcuts (pointer chains): fixed, learned, found by pattern
    def _exe(self, read, handle) -> bool:
        if not self.exe_base:
            import pymem.process
            self.exe_base = pymem.process.module_from_name(handle, GAME).lpBaseOfDll
            img = CL.image(read, self.exe_base)
            self.exe_stamp, self.exe_size = img["stamp"], img["size"]
        return bool(self.exe_base)

    def _candidates(self, read, kind: str) -> list:
        """Chains to try for kind ("table" / "offer"), once per game process:
        the fixed ones, those learned on this build, those the byte patterns
        of an older build lead to."""
        if kind in self.cands:
            return self.cands[kind]
        out = []
        fixed = TABLE_CHAINS if kind == "table" else OFFER_CHAINS
        out += [(rva, tuple(offs), "fest") for rva, offs in fixed]
        if self.learned.get("stamp") == self.exe_stamp:
            out += [(int(r), tuple(o), "gelernt") for r, o in self.learned.get(kind, [])]
        sg = self.sigs.get(kind) or {}
        if sg.get("list") and sg.get("stamp") != self.exe_stamp:
            try:
                t0 = time.time()
                code_rva, code = CL.code_section(read, self.exe_base, CL.image(read, self.exe_base))
                n0 = len(out)
                by_offs: dict = {}
                for e in sg["list"]:
                    by_offs.setdefault(tuple(e["offs"]), []).append(e)
                for offs, es in by_offs.items():
                    for root in CL.find_by_sigs(code_rva, code, es):
                        out.append((root, offs, "Muster"))
                say(f"Muster ({'Tiertabelle' if kind == 'table' else 'Angebotsliste'}): {len(out) - n0} Kandidaten "
                    f"aus Build {sg.get('stamp')}, {time.time() - t0:.1f} s")
            except Exception as exc:
                say(f"Muster nicht gelesen: {exc.__class__.__name__}: {exc}")
        seen, uniq = set(), []
        for c in out:
            if (c[0], c[1]) not in seen:
                seen.add((c[0], c[1]))
                uniq.append(c)
        self.cands[kind] = uniq[:CL.KEEP + 8]
        return self.cands[kind]

    def _chain_works(self, read, kind: str, i: int, check) -> None:
        """Candidate i of kind worked: it goes first. The first time in a game
        process the learned list keeps only chains that work now as well (so
        chains that do not survive a restart drop out), and byte patterns are
        made for it (background thread)."""
        cs = self.cands[kind]
        if i:
            cs.insert(0, cs.pop(i))
        rva, offs, src = cs[0]
        if kind in self.chain_said:
            return
        self.chain_said.add(kind)
        good = [c for c in cs if c is cs[0] or check(c)]
        if self.learned.get("stamp") != self.exe_stamp:
            self.learned = {"stamp": self.exe_stamp}
        self.learned[kind] = [[c[0], list(c[1])] for c in good if c[2] != "fest"][:CL.KEEP]
        self.cands[kind] = good + [c for c in cs if c not in good]
        say(f"Zeigerkette {'Tiertabelle' if kind == 'table' else 'Angebotsliste'} ({src}): {GAME}+{rva:#x} "
            + " ".join(f"-> +{o:#x}" for o in offs) + f", {len(good)} von {len(cs)} Ketten treffen")
        sg = self.sigs.get(kind) or {}
        if sg.get("stamp") != self.exe_stamp or src != "fest":
            threading.Thread(target=self._make_sigs, args=(read, kind, [c for c in good][:8]), daemon=True).start()
        self.save_hints()

    def _make_sigs(self, read, kind: str, good: list) -> None:
        try:
            code_rva, code = CL.code_section(read, self.exe_base, CL.image(read, self.exe_base))
            lst = []
            for rva, offs, _ in good:
                lst += [dict(s, offs=list(offs)) for s in CL.make_sigs(code_rva, code, rva)]
                if len(lst) >= 12:
                    break
            if lst:
                with self.lock:
                    self.sigs[kind] = {"stamp": self.exe_stamp, "list": lst}
                self.save_hints()
            say(f"Muster gemerkt ({'Tiertabelle' if kind == 'table' else 'Angebotsliste'}): {len(lst)} Codestellen")
        except Exception as exc:
            say(f"Muster nicht gemerkt: {exc.__class__.__name__}: {exc}")

    def _table_at(self, read, a) -> list:
        if not a:
            return []
        prev = read(a - T.STRIDE, T.STRIDE)
        if prev and T.record_valid(prev):      # not the start of a table
            return []
        return T.read_table(read, a)

    def _chain_table(self, read, handle) -> list:
        """The animal table through a pointer chain, re-read every round (it
        also follows the table when it grows and moves); [] if none works."""
        try:
            if not self._exe(read, handle):
                return []
            cs = self._candidates(read, "table")
            for i, (rva, offs, _) in enumerate(cs):
                a = CL.follow(read, self.exe_base, rva, offs)
                animals = self._table_at(read, a)
                if len(animals) >= 10:
                    self._chain_works(read, "table", i,
                                      lambda c: CL.follow(read, self.exe_base, c[0], c[1]) == a)
                    return animals
            return []
        except Exception:
            return []

    def _read_offers(self, read, a) -> dict:
        """The offer array whose address is stored at a: {48 visible
        letters: 12 hidden letters}; {} if it does not hold offers."""
        p = read(a, 8) if a else None
        arr = struct.unpack("<Q", p)[0] if p and len(p) == 8 else 0
        if arr < 0x10000:
            return {}
        out, bad = {}, 0
        for j0 in range(0, OFFER_MAX, 64):
            buf = read(arr + j0 * OFFER_STRIDE, 64 * OFFER_STRIDE)
            if not buf:
                break
            for j in range(len(buf) // OFFER_STRIDE):
                g = buf[j * OFFER_STRIDE + OFFER_GENOME:j * OFFER_STRIDE + OFFER_GENOME + 0x48]
                hid = g[0x3C:0x48]
                if len(g) < 0x48 or max(g[:0x3C]) > 3 or max(hid) > 3:
                    bad += 1
                    if bad >= 4:
                        break
                    continue
                vis = g[:0x18] + g[0x24:0x3C]
                if sum(1 for x in vis if x) < 6:      # zeroed memory, not a genome
                    bad += 1
                    if bad >= 4:
                        break
                    continue
                bad = 0
                k, h = letters(vis), letters(hid)
                out[k] = h
                # strand order as the page keys it is not proven for
                # this copy: also keep both strands swapped (the hidden
                # gene's locus pairs stay the same)
                sw = lambda x: "".join(x[i + 6:i + 12] + x[i:i + 6] for i in range(0, len(x), 12))
                out.setdefault(sw(k), sw(h))
                g = guid_at(read, struct.unpack_from("<Q", buf, j * OFFER_STRIDE + OFFER_GUID)[0])
                if g:
                    for kk in (k, sw(k)):
                        self.guids.pop(kk, None)
                        self.guids[kk] = g
                    while len(self.guids) > 4 * U_MAX:
                        self.guids.pop(next(iter(self.guids)))
            if bad >= 4:
                break
        return out

    def _offer_list(self, read) -> dict:
        """The open market page's offers through a chain: {48 visible
        letters: 12 hidden letters}; {} if no chain leads to a list."""
        if not self.exe_base:
            return {}
        cs = self._candidates(read, "offer")
        for i, (rva, offs, _) in enumerate(cs[:60]):
            try:
                out = self._read_offers(read, CL.follow(read, self.exe_base, rva, offs))
            except Exception:
                continue
            if len(out) >= 2:
                self.offer_ok_at = time.time()
                self._chain_works(read, "offer", i,
                                  lambda c: len(self._read_offers(read, CL.follow(read, self.exe_base, c[0], c[1]))) >= 2)
                return out
        return {}

    # ---- learning chains (background thread, read-only)
    def _learn(self, kind: str, read, handle, arg) -> None:
        now = time.time()
        if self.learn_thread is not None and self.learn_thread.is_alive():
            return
        if now - self.learn_at.get(kind, 0) < LEARN_GAP:
            return
        self.learn_at[kind] = now
        fn = self._learn_table if kind == "table" else self._learn_offer
        self.learn_thread = threading.Thread(target=fn, args=(read, handle, arg, self.exe_base), daemon=True)
        self.learn_thread.start()

    def _keep_learned(self, kind: str, found: list, base: int) -> None:
        if base != self.exe_base:          # the game was restarted meanwhile
            return
        with self.lock:
            if self.learned.get("stamp") != self.exe_stamp:
                self.learned = {"stamp": self.exe_stamp}
            self.learned[kind] = [[r, list(o)] for r, o in found[:CL.KEEP]]
            self.cands.pop(kind, None)
            self.chain_said.discard(kind)
        self.save_hints()

    # 1.10.9 (MrPantone 16.12.: "kommt da noch was?"): the table search ran
    # only inside the chain learning, which waits behind the offer learning
    # and said nothing when it found no table; now a search of its own, one
    # at a time, at most every 60 s, with its result in the log
    def _find_table(self, read, handle) -> None:
        t = getattr(self, "find_thread", None)
        if t is not None and t.is_alive() or time.time() - getattr(self, "find_at", 0) < 60:
            return
        self.find_at, base = time.time(), self.exe_base

        def run():
            t0 = time.time()
            try:
                found = T.locate_table(read, T.writable_regions(handle))
            except Exception as exc:
                say(f"Tiertabelle: Suche abgebrochen: {exc.__class__.__name__}: {exc}")
                return
            if found and len(found[1]) >= 10 and base == self.exe_base:
                self.table = found[0]
                say(f"Tiertabelle gefunden bei {found[0]:#x}: {len(found[1])} Tiere, {time.time() - t0:.0f} s")
            elif not getattr(self, "said_no_table", False):
                self.said_no_table = True
                say(f"Tiertabelle nicht gefunden ({len(found[1]) if found else 0} Tiere, {time.time() - t0:.0f} s): Park offen?")
        self.find_thread = threading.Thread(target=run, daemon=True)
        self.find_thread.start()

    def _learn_table(self, read, handle, table, base) -> None:
        try:
            t0 = time.time()
            if not table:
                found = T.locate_table(read, T.writable_regions(handle))
                if not found or len(found[1]) < LEARN_MIN_ANIMALS:
                    return
                table = found[0]
                if base == self.exe_base:
                    self.table = table     # 1.10.8: read directly until a chain works
            if len(self._table_at(read, table)) < LEARN_MIN_ANIMALS:
                return
            say(f"Zeigerkette lernen (Tiertabelle bei {table:#x}, Build {self.exe_stamp}): Suche im Hintergrund ...")
            regions = CL.scan_regions(handle, base, self.exe_size)
            edges, roots = CL.backward(read, regions, [table], base, self.exe_size, 4, CL.HEAD, say)
            cs = [c for c in CL.chains(edges, roots, [table], base, 4)
                  if CL.follow(read, base, c[0], c[1]) == table]
            say(f"Zeigerkette gelernt (Tiertabelle): {len(cs)} Ketten in {time.time() - t0:.0f} s"
                + (f", z.B. {GAME}+{cs[0][0]:#x} " + " ".join(f"-> +{o:#x}" for o in cs[0][1]) if cs else ""))
            if cs:
                self._keep_learned("table", cs, base)
        except Exception as exc:
            say(f"Zeigerkette lernen (Tiertabelle) abgebrochen: {exc.__class__.__name__}: {exc}")

    def _learn_offer(self, read, handle, hits, base) -> None:
        try:
            t0 = time.time()
            keys = {k for _, _, k in hits}
            es = sorted({a - OFFER_GENOME for _, a, _ in hits})
            span = OFFER_MAX * OFFER_STRIDE
            best = []
            for e in es:
                grp = [x for x in es if (x - e) % OFFER_STRIDE == 0 and abs(x - e) < span]
                if len(grp) > len(best):
                    best = grp
            if len(best) < OFFER_LEARN_HITS:
                say(f"Zeigerkette lernen (Angebotsliste): nur {len(best)} Angebote in einer Liste, zu wenig")
                return
            e0 = min(best)
            say(f"Zeigerkette lernen (Angebotsliste, {len(best)} Angebote, Build {self.exe_stamp}): Suche im Hintergrund ...")
            regions = CL.scan_regions(handle, base, self.exe_size)
            locs, ts, offs = CL.find_pointers(read, regions, [e0], span)
            goals = []
            for L, o in zip(locs.tolist(), offs.tolist()):
                if o % OFFER_STRIDE:
                    continue
                got = self._read_offers(read, L)
                if len(set(got) & keys) >= OFFER_LEARN_HITS:
                    goals.append(L)
                    if len(goals) >= 100:
                        break
            if not goals:
                say("Zeigerkette lernen (Angebotsliste): kein Zeiger auf den Anfang der Liste gefunden")
                return
            found = [(L - base, ()) for L in goals if base <= L < base + self.exe_size]
            edges, roots = CL.backward(read, regions, goals, base, self.exe_size, 4, CL.MAXOFF, say)
            gs = set(goals)
            found += [c for c in CL.chains(edges, roots, goals, base, 4)
                      if CL.follow(read, base, c[0], c[1]) in gs]
            say(f"Zeigerkette gelernt (Angebotsliste): {len(found)} Ketten in {time.time() - t0:.0f} s"
                + (f", z.B. {GAME}+{found[0][0]:#x} " + " ".join(f"-> +{o:#x}" for o in found[0][1]) if found else ""))
            if found:
                self._keep_learned("offer", found, base)
        except Exception as exc:
            say(f"Zeigerkette lernen (Angebotsliste) abgebrochen: {exc.__class__.__name__}: {exc}")

    def _maybe_learn_offer(self, read, handle) -> None:
        """Offers of the open page were found by searching, but no chain
        delivers the list: learn its chain from them."""
        now = time.time()
        if now - self.offer_ok_at < 120:
            return
        fresh = [h for h in self.offer_hits if now - h[0] < 30]
        if len({k for _, _, k in fresh}) >= OFFER_LEARN_HITS:
            self._learn("offer", read, handle, fresh)

    def _guid_lines(self, keys) -> list[str]:
        """U lines for these offer keys (newest GUIDs first, at most U_MAX)."""
        out = []
        for k in reversed(list(self.guids)):
            if k in keys:
                out.append(f"U|{k}|{self.guids[k]}")
                if len(out) >= U_MAX:
                    break
        self.guid_sent = getattr(self, "guid_sent", set()) | {l[2:50] for l in out}
        return out

    def _take_list(self, read) -> list[str]:
        """Stores the offer list's colour genes; returns the keys that were new."""
        t0 = time.time()
        lst = self._offer_list(read)
        if set(lst) != self.list_keys:
            self.list_changed = time.time()
        self.list_keys = set(lst)
        self.stats["olist_s"] = self.stats.get("olist_s", 0.0) + time.time() - t0
        with self.lock:
            new = [k for k in lst if k not in self.pool]
            for k in new:
                self.pool[k] = lst[k]
            if new:
                self._save_pool()
        self.stats["olist_n"] = self.stats.get("olist_n", 0) + len(new)
        return new

    def build(self, read, handle) -> tuple[str, str]:
        t0 = time.time()
        regions = T.writable_regions(handle)
        self.stats["list_s"] = self.stats.get("list_s", 0.0) + time.time() - t0
        animals = self._chain_table(read, handle)
        if len(animals) >= 10:
            self.chain_miss = 0.0
            if self.chain_ok != self.exe_stamp:
                self.chain_ok = self.exe_stamp
                self.save_hints()
            if animals[0].address != self.table:
                self.table = animals[0].address
                say(f"animal table at {self.table:#x}: {len(animals)} animals (Zeigerkette)")
        elif GENETICSINC:
            # 16.12. 1.10.8 (MrPantone: no colour chips in the park's animal list
            # since the game update): the chain from the old build no longer
            # hits and learning finds none; the table the learning's own search
            # found is read directly until a chain works again
            animals = T.read_table(read, self.table) if self.table else []
            if len(animals) < 10:
                animals = []
                self._find_table(read, handle)
            elif not getattr(self, "said_direct", 0) == self.table:
                self.said_direct = self.table
                say(f"animal table at {self.table:#x}: {len(animals)} animals (direkt, ohne Zeigerkette)")
            if self.chain_ok != self.exe_stamp:
                self._learn("table", read, handle, None)   # 1.9.0: find a chain for this build
        elif self.exe_stamp and self.chain_ok == self.exe_stamp:
            # 14.12. (MrPantone: helper finds nothing): a learned chain that stops
            # hitting kept the helper "waiting" with the park open, one round per
            # CHAIN_WAIT. The table address from the last search is tried first.
            animals = T.read_table(read, self.table) if self.table else []
            if len(animals) < 10:
                # the chain works on this build: no park loaded yet (main menu) -> wait
                now = time.time()
                if not self.chain_miss:
                    self.chain_miss = now
                if now - self.chain_miss < CHAIN_WAIT:
                    raise NotReady("no park loaded yet (Zeigerkette wartet)")
                self.chain_miss = now          # once every CHAIN_WAIT: full search, the chain may be broken
                animals = []
        else:
            animals = T.read_table(read, self.table) if self.table else []
        if not GENETICSINC and len(animals) < 10:
            found = T.locate_table(read, regions)
            if not found:
                raise NotReady("animal table not found (park loaded?)")
            self.table, animals = found
            say(f"animal table at {self.table:#x}: {len(animals)} animals")
            if self.exe_stamp and self.chain_ok == self.exe_stamp:
                # the content search found it, the learned chain did not: learn again
                say("Zeigerkette Tiertabelle trifft nicht mehr: wird neu gelernt")
                self.chain_ok = 0
                self.save_hints()
            if self.chain_ok != self.exe_stamp:
                self._learn("table", read, handle, self.table)   # 1.9.0: find a chain for this build
        lo = T.OFF_GENES + T.GENE_SLOTS["Hidden"]
        hidden, park_s = {}, {}
        g0 = T.OFF_GENES
        for a in animals:
            rec = read(a.address, T.STRIDE)
            if rec:
                hidden[a.id] = letters(rec[lo:lo + 12])
                # visible genes as the pages key them: V, L, F, I (strand A then B each)
                vis = letters(rec[g0:g0 + 0x18] + rec[g0 + 0x24:g0 + 0x3C])
                if "?" not in vis and "?" not in hidden[a.id]:
                    park_s[vis] = hidden[a.id]
        t0 = time.time()
        b = self._beacon(read, handle, regions)
        self.stats["beacon_s"] = self.stats.get("beacon_s", 0.0) + time.time() - t0
        if not b:
            # 1.10.3 (MrPantone 14.12.: pages used to show colours in 0.3-0.5 s):
            # the market's offer list (pointer chain) gives the open pages'
            # colour genes without the mod's beacon; after a game start the
            # beacon came minutes later and nothing went out meanwhile
            if not (GENETICSINC and self._offer_list(read)):
                raise NotReady(f"no {MOD} beacon in memory ({MOD} running, park open?)")
            if not getattr(self, "said_no_beacon", False):
                self.said_no_beacon = True
                say("noch kein Beacon: Farbgene der Angebotsliste gehen schon raus")
            b = (0, {"seq": self.beacon_seq, "animals": [], "pool": [], "log": None})
        beacon = b[1]
        self.write_log(beacon.get("log"))
        lines, n_park = [], 0
        for an in beacon["animals"]:
            try:
                nid = int(an.get("id", ""))
            except ValueError:
                continue
            h, guid = hidden.get(nid), an.get("guid", "")
            if h and guid and "?" not in h:
                lines.append(f"P|{guid}|{h}")
                n_park += 1
        # 09.12. (MrPantone: market scanning slow): on the trade screens the
        # beacon's park list is empty (the game's park reads are), so "0 of 0
        # matched" dropped the table every round and the next round searched
        # it again (~65 s without the pointer chain); meanwhile no market
        # colours went out and market.js waited 8 s on every page. An empty
        # park list says nothing about the table: keep it and go on.
        if not GENETICSINC and len(beacon["animals"]) >= 3 and n_park < max(3, len(beacon["animals"]) // 2):
            self.table = None         # wrong copy or moved: search again next time
            raise NotReady(f"only {n_park} of {len(beacon['animals'])} park animals matched (park still loading?)")
        pool = beacon.get("pool", [])
        keyed = [("".join(p.get(g, "") for g in B.GENE_KEYS), p) for p in pool]
        new = set(self._take_list(read))
        n_list = sum(1 for k, _ in keyed if k in new)
        if n_list:
            say(f"Angebotsliste: {n_list} neue Farbgene (Zeigerkette)")
        # 15.11. market offers were left out (0 of 241 found). 16.11.: the
        # installed helper (built before that) found 51 of 51, 111 of 157 and
        # 21 of 25 market offers while their pages were loaded, and the badges
        # matched (a visibly albino turtle read as AA at locus 1, a seller's
        # "ALBINO cA" name as carrier 1). So market offers are searched again;
        # POOL_TRIES stops offers that never show up.
        now = time.time()

        def fresh(p):
            try:
                return now - int(p.get("seen", "") or 0) <= MARKET_FRESH
            except ValueError:
                return False
        # failures count per source: an offer that was never found in the
        # market gets its own tries once it is bought and lies in storage
        # (16.11.: Belen, bought, stayed without colour)
        fk = lambda k, p: (p.get("src", "?"), k)
        # an offer on a page read just now is in memory right now: it is
        # tried again (up to MARKET_TRIES) even if earlier searches missed it
        # 16.11.: storage animals the same way (0 of 7 found while the storage
        # screen was closed): a mod that stamps storage rows with "seen" only
        # on the storage screen; without a stamp (older mod) the old rule
        # 16.11. 11:31 (MrPantone: storage animals were found at once before,
        # now not at all): a stale storage stamp must never hide an animal;
        # storage keeps the old rule and a fresh stamp only adds tries
        stamped = lambda p: p.get("src") == "market" or bool(p.get("seen"))

        wanted = lambda k, p: self._wanted(k, p, now)
        missing = [(k, p) for k, p in keyed if k not in self.pool and wanted(k, p)]
        self.peek_mark = max([self.peek_mark] + [_stamp(p) for _, p in keyed])

        def new_chance(k, p):
            """never missed a full search, or its page was read again since"""
            f = fk(k, p)
            if f not in self.full_try:
                return True
            # 18.11.: only a market page read again is a new chance; storage stamps move all the time
            return p.get("src") == "market" and p.get("seen", "") != self.full_try[f]
        # 18.11.: only something new is searched soon; repeats wait 10x the last search time
        hot = any(new_chance(k, p) for k, p in missing)
        found_q = 0
        quick = [(k, p) for k, p in missing
                 if fk(k, p) not in self.quick_try
                 or self.quick_try[fk(k, p)][1] != p.get("seen", "")
                 or now - self.quick_try[fk(k, p)][0] >= QUICK_RETRY]
        if quick and self.hot:
            # quick search: only the windows where genes were found before
            wins = self._hot_regions(regions)
            if wins:
                t0 = time.time()
                raw = self._quick_search(read, regions, quick)
                with self.lock:
                    found_q = self._take_hits(raw, quick, regions)
                n_q = len(quick)
                for k, p in quick:
                    if k not in self.pool:
                        self.quick_try[fk(k, p)] = (now, p.get("seen", ""))
                missing = [(k, p) for k, p in missing if k not in self.pool]
                self.stats["quick_s"] += time.time() - t0
                self.stats["quick_n"] += 1
                self.stats["quick_found"] += found_q
                if found_q:
                    self._maybe_learn_offer(read, handle)
                    say(f"Schnellsuche: {found_q} von {n_q} gefunden, {time.time() - t0:.1f} s, "
                        f"{sum(sz for _, sz in wins) // (1024 * 1024)} MB in {len(wins)} Bereichen")
                    with self.lock:
                        self._save_pool()
                hot = any(new_chance(k, p) for k, p in missing)
        self._maybe_learn_offer(read, handle)     # 1.9.0: also after finds of the full search
        busy = self.search is not None and self.search.is_alive()
        if missing and not busy and now - self.pool_scan >= (POOL_MIN if hot else max(POOL_MIN, 10 * self.pool_cost)):
            self.pool_scan = time.time()
            self.search = threading.Thread(target=self._full_search, args=(read, regions, list(missing), fk), daemon=True)
            self.search.start()
        n_pool = 0
        with self.lock:
            pool_now = dict(self.pool)
        for k, _ in keyed:
            if k in pool_now:
                lines.append(f"S|{k}|{pool_now[k]}")
                n_pool += 1
        sent = {k for k, _ in keyed if k in pool_now}
        # 1.8.1 (MrPantone: badges still ~3 s): the open page's list goes out at
        # once, without waiting until the mod's beacon lists these offers
        st = {k for k, p in keyed if p.get("src") == "storage"}
        if st and st != self.store_keys:
            self.store_keys = st
            self.save_hints()
        for k in self.list_keys | self.store_keys:
            if k not in sent and k in pool_now:
                lines.append(f"S|{k}|{pool_now[k]}")
                sent.add(k)
        self.sent_keys = sent
        lines += [f"S|{k}|{h}" for k, h in park_s.items() if k not in sent]
        lines += self._guid_lines(self.list_keys | {k for k, p in keyed if p.get("src") == "market"})
        self.last_lines, self.full_at = list(lines), time.time()
        text = "\n".join([f"BREEDLAB_COLOURGENES_v1|{len(lines)}"] + lines + ["END"])
        cov = {}
        for k, p in keyed:
            n, f = cov.get(p.get("src", "?"), (0, 0))
            cov[p.get("src", "?")] = (n + 1, f + (1 if k in pool_now else 0))
        self.stats["cov"] = ", ".join(f"{w} {f}/{n}" for w, (n, f) in sorted(cov.items()))
        return text, f"{n_park or len(park_s)} park animals, {n_pool} of {len(pool)} storage/market animals"

    # ---- the one write: BreedLab's mailbox
    def deliver(self, pm, read, text: str, ctl: str) -> None:
        for _ in (1, 2):
            if self.mail_addr is None:
                if time.time() - self.mail_searched < 120:
                    return                    # full search at most every 2 min
                self.mail_searched = time.time()
                regions = T.writable_regions(pm.process_handle)
                t0, found, how = time.time(), None, "Vollsuche"
                if self.mail_hint:
                    near = []
                    for rb, rs in regions:
                        for a in self.mail_hint:
                            lo, hi = max(rb, a - MAIL_PAD), min(rb + rs, a + MAIL_PAD)
                            if hi - lo > 64:
                                near.append((lo, hi - lo))
                                break
                    found, how = M.find_mailbox(read, near), "nahe der alten Adresse"
                    if not found:
                        self.mail_searched = 0.0    # cheap miss: the full search may follow at once
                if not found:
                    found, how = M.find_mailbox(read, regions), "Vollsuche"
                if not found:
                    say(f"no {MOD} mailbox found (yet)")
                    return
                self.mail_addr, _, self.mail_seq = found
                self.mail_hint = ([self.mail_addr] + [a for a in self.mail_hint if a != self.mail_addr])[:4]
                self.save_hints()
                say(f"Mailbox gefunden ({how}, {time.time() - t0:.1f} s)")
            try:
                self.mail_seq += 1
                ch = {"colourgenes": text}
                if ctl:
                    ch["control"] = ctl
                say(M.write_text(pm, self.mail_addr, M.sections(ch), self.mail_seq))
                return
            except Exception as exc:          # mailbox gone or changed: search again once
                say(f"mailbox write skipped: {exc}")
                self.mail_addr = None
                self.mail_searched = 0.0

    def _wanted(self, k: str, p: dict, now: float) -> bool:
        """Can this storage/market animal still be searched?"""
        n = self.pool_fail.get((p.get("src", "?"), k), 0)
        if p.get("src") == "market":
            return now - _stamp(p) <= MARKET_FRESH and n < MARKET_TRIES
        return n < POOL_TRIES

    def save_hints(self) -> None:
        try:
            with self.lock:
                data = {"pid": self.pid, "hot": self.hot, "beacon": self.beacon_hint, "mail": self.mail_hint,
                        "chain_ok": self.chain_ok, "store": sorted(self.store_keys),
                        "learned": self.learned, "sigs": self.sigs}
            self.f.hints.write_text(json.dumps(data), encoding="ascii")
        except Exception:
            pass

    def peek(self, read, handle) -> bool:
        """Cheap look between refreshes: a page was read since the last
        refresh and holds an animal without colour gene -> refresh now."""
        # 1.10.6 (MrPantone 16.12.: colours 25-35 s after a game start again):
        # the offer list is looked at even before its first keys are known
        if not self.beacon_hint and not GENETICSINC:
            return False
        try:
            # every 0.5 s: small hint regions whole, big ones only +-8 MB around the last beacon
            sizes, near, wins = getattr(self, "region_size", {}), getattr(self, "beacon_addr", 0), []
            for rb in self.beacon_hint:
                rs = sizes.get(rb, 0)
                if 0 < rs <= 16 * 1024 * 1024:
                    wins.append((rb, rs))
                elif rs and rb <= near < rb + rs:
                    lo = max(rb, near - 8 * 1024 * 1024)
                    wins.append((lo, min(rb + rs, near + 8 * 1024 * 1024) - lo))
            if near:      # fresh small allocations next to the last beacon
                seen = {w[0] for w in wins}
                wins += [r for r in T.writable_regions(handle, near - BEACON_NEAR, near + BEACON_NEAR)
                         if r[1] <= 0x200000 and r[0] not in seen]
            # 1.8: the market page's offer list through its pointer chain;
            # 1.8.1: anything on it not delivered yet -> refresh now
            self._take_list(read)
            if self.list_keys - self.sent_keys:
                self.stats["peeks"] += 1
                self.fast = True
                return True
            b = B.find_beacon(read, wins) if wins else None
            if not b or b[1]["seq"] < self.beacon_seq:
                return False
            with self.lock:
                for p in b[1].get("pool", []):
                    k = "".join(p.get(g, "") for g in B.GENE_KEYS)
                    if _stamp(p) > self.peek_mark and k not in self.sent_keys \
                            and (k in self.pool or self._wanted(k, p, time.time())):
                        self.stats["peeks"] += 1
                        return True
        except Exception:
            pass
        return False

    def report(self, force: bool = False) -> None:
        st = self.stats
        span = time.time() - st["t0"]
        if not st["ticks"] or (span < STATS_EVERY and not force):
            return
        say(f"Bilanz {span / 60:.0f} min: {st['ticks']} Runden ({st['peeks']} sofort wegen neuer Seite, {st.get('fast', 0)} davon ohne Beacon), je {st['tick_s'] / st['ticks']:.1f} s (Speicherliste {st.get('list_s', 0) / st['ticks']:.2f} s, Beacon {st.get('beacon_s', 0) / st['ticks']:.2f} s); "
            f"Angebotsliste {st.get('olist_n', 0)} neu ({st.get('olist_s', 0) / max(st['ticks'], 1):.3f} s je Runde); "
            f"Schnellsuche {st['quick_n']}x, {st['quick_s']:.0f} s, {st['quick_found']} gefunden; "
            f"Speichersuche {st['full_n']}x, {st['full_s']:.0f} s, {st['full_found']} gefunden; "
            f"Farbgene bekannt: {st['cov'] or '-'}")
        self.stats.update(t0=time.time(), peeks=0, ticks=0, tick_s=0.0, quick_s=0.0, quick_n=0, quick_found=0,
                          full_s=0.0, full_n=0, full_found=0, list_s=0.0, beacon_s=0.0, olist_n=0, olist_s=0.0, fast=0)
        self.save_hints()

    def _quick_text(self) -> tuple[str, str]:
        """The last text plus the offer list's colour genes not sent yet."""
        with self.lock:
            if self.last_lines is None:
                self.last_lines = []
            add = [k for k in self.list_keys if k not in self.sent_keys and k in self.pool]
            self.last_lines += [f"S|{k}|{self.pool[k]}" for k in add]
            self.last_lines += self._guid_lines(set(self.list_keys) - self.guid_sent)
        self.sent_keys |= set(add)
        lines = self.last_lines
        text = "\n".join([f"BREEDLAB_COLOURGENES_v1|{len(lines)}"] + lines + ["END"])
        return text, (self.last_summary or f"offer list: {len(self.list_keys)} animals")

    def _send(self, pm, read, text, summary) -> None:
        ctl = self.control()
        if text != self.last_text or self.mail_addr is None or ctl != self.last_control:
            self.last_text, self.last_control = text, ctl
            try:
                self.f.colourgenes.write_text(text, encoding="ascii")
            except Exception as exc:
                say(f"colourgenes.txt not written: {exc}")
            say(summary + (f", switch {ctl.split('|')[0]}" if ctl else ""))
            self.deliver(pm, read, text, ctl)

    def tick(self, pm, read) -> None:
        t_tick = time.time()
        # 1.8.3 (MrPantone: faster): a round started by a new market page only
        # adds the list's colour genes to the last text (no beacon search,
        # ~0.7 s); a full round still runs at least every EVERY seconds
        if self.fast and (self.last_lines is None or time.time() - self.full_at < EVERY):
            self.fast = False
            text, summary = self._quick_text()
            self.stats["fast"] = self.stats.get("fast", 0) + 1
        else:
            self.fast = False
            # 1.10.6 (MrPantone 16.12.: after a restart the first full round
            # searched an old beacon copy for 31 s, nothing went out
            # meanwhile): the open page's offers go out first, then the full
            # round
            if GENETICSINC:
                try:
                    self._take_list(read)
                    if self.list_keys - self.sent_keys:
                        qt, qs = self._quick_text()
                        self._send(pm, read, qt, qs + " (offer list first)")
                except Exception as exc:
                    say(f"offer list first: {exc.__class__.__name__}: {exc}")
            text, summary = self.build(read, pm.process_handle)
            self.last_summary = summary
        status(phase="connected", summary=summary, beacon_seq=self.beacon_seq, mailbox=self.mail_addr is not None,
               mail_seq=self.mail_seq, known=len(self.pool), cov=self.stats.get("cov", ""), t_tick=time.time(), error="")
        self.stats["ticks"] += 1
        self.stats["tick_s"] += time.time() - t_tick
        self.report()
        self._send(pm, read, text, summary)


# --------------------------------------------------------------------------- the game process

def game_pids() -> list[int]:
    import pymem.process
    try:
        return [p.th32ProcessID for p in pymem.process.list_processes()
                if p.szExeFile.decode(errors="ignore").lower() == GAME.lower()]
    except Exception:
        return []


def attach(skip: set | None = None):
    import pymem
    try:
        pids = [p for p in game_pids() if p not in (skip or set())]
        if not pids:
            return None
        pm = pymem.Pymem()
        pm.open_process_from_id(pids[-1])
        return pm
    except Exception:
        return None


def alive(pm) -> bool:
    code = ctypes.c_ulong()
    k32 = ctypes.windll.kernel32
    return bool(k32.GetExitCodeProcess(ctypes.c_void_p(pm.process_handle), ctypes.byref(code))) and code.value == 259


def run() -> None:
    files = Files(data_dir())
    files.dir.mkdir(parents=True, exist_ok=True)
    _out["files"] = files
    _out["console"] = "--console" in sys.argv or not frozen()
    k32 = ctypes.windll.kernel32
    mutex = k32.CreateMutexW(None, False, MUTEX)
    if k32.GetLastError() == 183:          # ERROR_ALREADY_EXISTS
        say(f"another {APP} is already running - this one quits")
        if frozen() and "--autostart" not in sys.argv:
            message(f"{APP} laeuft bereits im Hintergrund.")
        return
    say(f"{APP} {VERSION} started, folder {files.dir}")
    status(phase="waiting for Planet Zoo 2", game=False, error="")
    helper = Helper(files)
    threading.Thread(target=crash_window_watch, daemon=True).start()
    skip: set[int] = set()           # 1.10.5: old game processes left behind
    while True:
        skip &= set(game_pids())
        pm = attach(skip)
        if pm is None:
            time.sleep(IDLE)
            continue
        if not alive(pm):                  # 17.11.: an exiting game was found 50x in 1 s
            try:
                pm.close_process()
            except Exception:
                pass
            time.sleep(IDLE)
            continue
        say(f"{GAME} found (pid {pm.process_id})")
        status(phase="game found, waiting for the park", game=True, pid=pm.process_id, error="")
        helper.new_game()

        def read(addr: int, size: int) -> bytes | None:
            try:
                return pm.read_bytes(addr, size)
            except Exception:
                return None

        waiting = ""
        while alive(pm):
            try:
                t0 = time.time()
                helper.tick(pm, read)
                others = [p for p in game_pids() if p != pm.process_id and p not in skip]
                if others:
                    say(f"Spielprozess gewechselt: pid {pm.process_id} -> {others[-1]}")
                    skip.add(pm.process_id)
                    break
                if waiting:
                    say(f"bereit nach {time.time() - waited_at:.0f} s Warten ({waiting})")
                waiting = ""
                # fixed period, not work + 15 s; meanwhile peek for freshly read pages
                nap = lambda: time.sleep(PEEK_FAST if time.time() - helper.list_changed < MARKET_LIVE else PEEK)
                nap()
                while time.time() - t0 < EVERY and not helper.peek(read, pm.process_handle):
                    nap()
            except NotReady as exc:
                if str(exc) != waiting:
                    waiting, waited_at = str(exc), time.time()
                    say(f"waiting: {exc}")
                    status(phase=f"waiting: {exc}")
                # 1.10.7 (MrPantone 16.12.: market page open, colours 7 s
                # later): while waiting, the offer list is looked at every
                # second; an open market page ends the wait at once
                end = time.time() + NOT_READY
                while time.time() < end:
                    time.sleep(1)
                    try:
                        if GENETICSINC and helper.exe_base and helper._offer_list(read):
                            say("Marktseite offen: Warten abgebrochen")
                            break
                    except Exception:
                        pass
            except Exception as exc:
                if alive(pm):
                    say(f"error: {exc.__class__.__name__}: {exc}")
                    status(error=f"{exc.__class__.__name__}: {exc}")
                    time.sleep(NOT_READY)
        helper.report(force=True)
        helper.save_hints()
        say(f"{GAME} closed - waiting for the next start")
        status(phase="waiting for Planet Zoo 2", game=False)
        try:
            pm.close_process()
        except Exception:
            pass
        time.sleep(IDLE)
    del mutex


# --------------------------------------------------------------------------- crash window

def _crash_windows() -> list[tuple[int, int, str, str]]:
    """Visible top-level windows of crash_reporter.exe: (hwnd, pid, title, exe path)."""
    from ctypes import wintypes
    u32, k32 = ctypes.windll.user32, ctypes.windll.kernel32
    found, names = [], {}

    def exe_of(pid: int) -> str:
        if pid not in names:
            path = ""
            h = k32.OpenProcess(0x1000, False, pid)          # PROCESS_QUERY_LIMITED_INFORMATION
            if h:
                buf, n = ctypes.create_unicode_buffer(1024), wintypes.DWORD(1024)
                if k32.QueryFullProcessImageNameW(h, 0, buf, ctypes.byref(n)):
                    path = buf.value
                k32.CloseHandle(h)
            names[pid] = path
        return names[pid]

    @ctypes.WINFUNCTYPE(wintypes.BOOL, wintypes.HWND, wintypes.LPARAM)
    def each(hwnd, _):
        if u32.IsWindowVisible(hwnd):
            pid = wintypes.DWORD()
            u32.GetWindowThreadProcessId(hwnd, ctypes.byref(pid))
            path = exe_of(pid.value)
            if path.lower().endswith("\\" + CRASH_EXE):
                title = ctypes.create_unicode_buffer(256)
                u32.GetWindowTextW(hwnd, title, 256)
                found.append((hwnd, pid.value, title.value, path))
        return True

    u32.EnumWindows(each, 0)
    return found


def _dump_quiet_since() -> float:
    """Seconds since the last change in the game's CrashDumps folder (big if none)."""
    try:
        return time.time() - max((f.stat().st_mtime for f in CRASH_DIR.iterdir()), default=0)
    except Exception:
        return 1e9


def crash_window_watch() -> None:
    """Own thread for the helper's whole life: closes the game's crash window, never deletes."""
    seen: dict[int, float] = {}                     # reporter pid -> time WM_CLOSE was sent
    first: dict[int, float] = {}                    # reporter pid -> time its window showed up
    other: set[int] = set()
    while True:
        if not setting("crash_window", True):       # switched off in the helper window
            time.sleep(CRASH_POLL)
            continue
        try:
            every = _crash_windows()
            live = {pid for _, pid, _, _ in every}
            wins = [w for w in every if w[1] not in other]
            for hwnd, pid, title, path in wins:
                if pid in first:
                    continue
                if "planet zoo 2" not in path.lower():          # another Frontier game
                    other.add(pid)
                    say(f"Absturzfenster eines anderen Spiels bleibt offen: '{title}' ({path})")
                    continue
                first[pid] = time.time()
                say(f"Absturzfenster erkannt: '{title}' ({path}, pid {pid})")
            quiet = _dump_quiet_since() >= CRASH_SETTLE
            for hwnd, pid, title, _ in wins:
                if pid in first and pid not in seen and (quiet or time.time() - first[pid] >= CRASH_SETTLE_MAX):
                    ctypes.windll.user32.PostMessageW(hwnd, 0x0010, 0, 0)     # WM_CLOSE = click on X
                    seen[pid] = time.time()
                    say(f"Absturzfenster geschlossen: '{title}' (Dumps bleiben in {CRASH_DIR})")
            for pid, t in list(seen.items()):
                if pid not in live:
                    seen.pop(pid)
                elif time.time() - t >= CRASH_KILL:
                    subprocess.run(["taskkill", "/PID", str(pid), "/F"], capture_output=True,
                                   creationflags=0x08000000)
                    say(f"Absturzfenster reagiert nicht auf Schliessen - {CRASH_EXE} (pid {pid}) beendet")
                    seen.pop(pid)
            first = {pid: t for pid, t in first.items() if pid in live}
            other &= live
        except Exception as exc:
            say(f"Absturzfenster: {exc.__class__.__name__}: {exc}")
            time.sleep(30)
        time.sleep(CRASH_POLL)


# --------------------------------------------------------------------------- install

def message(text: str, error: bool = False) -> None:
    if "--console" in sys.argv or not frozen():
        print(text)
        return
    try:
        ctypes.windll.user32.MessageBoxW(None, text, APP, 0x10 if error else 0x40)
    except Exception:
        print(text)


def stop_others() -> None:
    """End running helpers (each one-file exe is two processes), never this one."""
    me = {os.getpid(), os.getppid()}
    flt = sum((["/FI", f"PID ne {p}"] for p in me), [])
    try:
        subprocess.run(["taskkill", "/F", "/IM", f"{APP}.exe", *flt], capture_output=True,
                       creationflags=0x08000000)          # CREATE_NO_WINDOW
    except Exception:
        pass


def start_background(exe: Path) -> None:
    """The helper without a window (what the autostart entry starts)."""
    env = dict(os.environ, PYINSTALLER_RESET_ENVIRONMENT="1")
    subprocess.Popen([str(exe), "--autostart"], cwd=str(Path(exe).parent), env=env, close_fds=True,
                     creationflags=0x00000008 | 0x00000200)   # DETACHED_PROCESS | NEW_PROCESS_GROUP


def install(quiet: bool = False) -> Path | None:
    import winreg
    src = Path(sys.executable if frozen() else __file__).resolve()
    if not frozen():
        message(f"--install only works with the built {APP}.exe", True)
        return None
    INSTALL_DIR.mkdir(parents=True, exist_ok=True)
    target = INSTALL_DIR / f"{APP}.exe"
    if src != target.resolve():
        stop_others()
        for _ in range(10):                 # an old helper may still be closing
            try:
                shutil.copy2(src, target)
                break
            except PermissionError:
                time.sleep(1)
        else:
            if not quiet:
                message(f"Konnte {target} nicht ersetzen - laeuft der Helfer noch?", True)
            return None
    taken = []
    for name in () if GENETICSINC else ("breedlab-control.txt", "breedlab-log.txt", "breedlab-log-archive.txt", "colourgenes.txt"):
        old, new = OLD_DIR / name, INSTALL_DIR / name
        if old.exists() and not new.exists():
            shutil.copy2(old, new)
            taken.append(name)
    old_pool, new_pool = OLD_DIR / "scan_data" / "pool_colourgenes.json", INSTALL_DIR / "pool_colourgenes.json"
    if not GENETICSINC and old_pool.exists() and not new_pool.exists():
        shutil.copy2(old_pool, new_pool)
        taken.append("pool_colourgenes.json")
    ctl = INSTALL_DIR / "breedlab-control.txt"
    if not GENETICSINC and not ctl.exists():
        ctl.write_text("weiter\n", encoding="utf-8")
    with winreg.OpenKey(winreg.HKEY_CURRENT_USER, RUN_KEY, 0, winreg.KEY_SET_VALUE) as key:
        winreg.SetValueEx(key, APP, 0, winreg.REG_SZ, f'"{target}" --autostart')
    start_background(target)
    if quiet:
        return target
    if GENETICSINC:
        # build_helper.bat installs too: the same shortcut the window offers
        try:
            import helper_gui
            helper_gui.make_shortcuts(APP, target, f"{MOD} Helper: status and settings")
        except Exception as exc:
            say(f"shortcut not made: {exc}")
        message(f"{APP} {VERSION} is installed and running.\n\nFolder: {INSTALL_DIR}\n"
                f"It starts with Windows and waits for Planet Zoo 2. The desktop shortcut opens its window.")
        return target
    message(f"{APP} {VERSION} ist installiert und laeuft.\n\n"
            f"Ordner: {INSTALL_DIR}\n"
            f"Startet ab jetzt mit Windows und wartet im Hintergrund auf Planet Zoo 2.\n"
            + (f"\nUebernommen aus zoo-auto-mover: {', '.join(taken)}" if taken else ""))
    return target


def uninstall(quiet: bool = False) -> None:
    import winreg
    stop_others()
    try:
        with winreg.OpenKey(winreg.HKEY_CURRENT_USER, RUN_KEY, 0, winreg.KEY_SET_VALUE) as key:
            winreg.DeleteValue(key, APP)
    except FileNotFoundError:
        pass
    if GENETICSINC:
        try:
            import helper_gui
            helper_gui.remove_shortcuts(APP)
        except Exception:
            pass
    if not quiet:
        message(f"Helfer beendet und Autostart entfernt. Die Dateien in {INSTALL_DIR} bleiben liegen.")


def gui_api():
    """What the window (helper_gui.py) needs from here."""
    from types import SimpleNamespace
    return SimpleNamespace(APP=APP, MOD=MOD, VERSION=VERSION, GAME=GAME, INSTALL_DIR=INSTALL_DIR, RUN_KEY=RUN_KEY,
                           MUTEX=MUTEX, frozen=frozen, data_dir=data_dir, install=install, uninstall=uninstall,
                           stop_others=stop_others, start_background=start_background,
                           exe_path=lambda: sys.executable if frozen() else __file__)


def main() -> None:
    if "--install" in sys.argv:
        install()
    elif "--uninstall" in sys.argv:
        uninstall()
    elif GENETICSINC and ("--gui" in sys.argv or (frozen() and len(sys.argv) == 1)):
        # 06.12. (MrPantone): a double-click (desktop shortcut) opens the window;
        # the autostart entry (--autostart) runs the helper without one
        import helper_gui
        helper_gui.main(gui_api())
    elif (frozen() and len(sys.argv) == 1
          and Path(sys.executable).resolve().parent != INSTALL_DIR.resolve()):
        # double-click on a copy someone passed on: offer to install
        answer = ctypes.windll.user32.MessageBoxW(
            None,
            f"{APP} {VERSION} jetzt installieren?\n\n"
            f"Ja: nach {INSTALL_DIR} kopieren, mit Windows starten und im Hintergrund "
            f"auf Planet Zoo 2 warten.\n"
            f"Nein: nur jetzt einmal laufen lassen (ohne Autostart).\n\n"
            f"Die {MOD}-Mod muss im Spiel installiert sein.",
            APP, 0x03 | 0x20)                          # Yes/No/Cancel, question icon
        if answer == 6:                                # Yes
            install()
        elif answer == 7:                              # No
            run()
    else:
        run()


if __name__ == "__main__":
    main()
