"""
Genetics Inc. Helper window (06.12., MrPantone: install the helper, open it
from a desktop shortcut, a small English window for settings and the
connection state).

The helper itself runs in the background without a window
(GeneticsInc-Helper.exe --autostart, started with Windows). This window is
what a double-click opens:

  * not installed yet (the exe sits anywhere but Documents\\GeneticsInc):
    Install (copy, start with Windows, desktop and Start menu shortcut) or
    Run once;
  * installed: the connection state the background helper writes to
    status.json every round (game, mod, mailbox, colour genes), Start / Stop,
    the settings (settings.json, read by the background helper), Open folder
    / log, Uninstall.

The window never touches the game. tkinter only (part of Python, bundled by
PyInstaller).
"""
from __future__ import annotations

import ctypes
import json
import os
import subprocess
import time
import tkinter as tk
from pathlib import Path
from tkinter import messagebox, ttk

LOGO48 = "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"
LOGO32 = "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"

# the colours of the Genetics Inc. menu in the game (panel.js): sand page,
# cream cards, brown text, teal header, fixed values
SAND, CARD, LINE, BROWN, TEAL, GOLD = "#E1C37A", "#FFF2DD", "#E3D4C0", "#725B4A", "#0F3B3A", "#F2B33D"
GREEN, ORANGE, RED, OFF, MINT = "#589690", "#F09000", "#A9472F", "#B8A48A", "#E9F1EE"
F = "Segoe UI"
NO_WINDOW = 0x08000000
DEFAULTS = {"crash_window": True}


def folder(csidl: int) -> Path | None:
    try:
        buf = ctypes.create_unicode_buffer(260)
        if ctypes.windll.shell32.SHGetFolderPathW(None, csidl, None, 0, buf) == 0 and buf.value:
            return Path(buf.value)
    except Exception:
        pass
    return None


def shortcut_paths(app: str) -> list[Path]:
    out = []
    for csidl in (0x10, 0x02):        # desktop, Start menu programs
        d = folder(csidl)
        if d:
            out.append(d / f"{app.replace('-', ' ')}.lnk")
    return out


def make_shortcuts(app: str, target: Path, desc: str) -> list[str]:
    made = []
    for lnk in shortcut_paths(app):
        ps = ("$s=(New-Object -ComObject WScript.Shell).CreateShortcut($env:GI_LNK);"
              "$s.TargetPath=$env:GI_EXE;$s.WorkingDirectory=$env:GI_DIR;$s.IconLocation=$env:GI_EXE+',0';"
              "$s.Description=$env:GI_DESC;$s.Save()")
        env = dict(os.environ, GI_LNK=str(lnk), GI_EXE=str(target), GI_DIR=str(target.parent), GI_DESC=desc)
        r = subprocess.run(["powershell", "-NoProfile", "-ExecutionPolicy", "Bypass", "-Command", ps],
                           capture_output=True, env=env, creationflags=NO_WINDOW)
        if r.returncode == 0 and lnk.exists():
            made.append(str(lnk))
    return made


def remove_shortcuts(app: str) -> None:
    for lnk in shortcut_paths(app):
        try:
            lnk.unlink()
        except Exception:
            pass


def mutex_running(name: str) -> bool:
    k32 = ctypes.windll.kernel32
    h = k32.OpenMutexW(0x00100000, False, name)       # SYNCHRONIZE
    if h:
        k32.CloseHandle(h)
        return True
    return False


def game_running(exe: str) -> bool:
    try:
        out = subprocess.run(["tasklist", "/FI", f"IMAGENAME eq {exe}", "/NH"], capture_output=True, text=True,
                             creationflags=NO_WINDOW).stdout
        return exe.lower() in out.lower()
    except Exception:
        return False


def autostart_on(run_key: str, app: str) -> bool:
    import winreg
    try:
        with winreg.OpenKey(winreg.HKEY_CURRENT_USER, run_key) as key:
            winreg.QueryValueEx(key, app)
            return True
    except OSError:
        return False


def set_autostart(run_key: str, app: str, target: Path, on: bool) -> None:
    import winreg
    with winreg.OpenKey(winreg.HKEY_CURRENT_USER, run_key, 0, winreg.KEY_SET_VALUE) as key:
        if on:
            winreg.SetValueEx(key, app, 0, winreg.REG_SZ, f'"{target}" --autostart')
        else:
            try:
                winreg.DeleteValue(key, app)
            except FileNotFoundError:
                pass


def ago(t: float) -> str:
    if not t:
        return "never"
    s = time.time() - t
    if s < 90:
        return f"{s:.0f} s ago"
    if s < 5400:
        return f"{s / 60:.0f} min ago"
    return time.strftime("%d.%m. %H:%M", time.localtime(t))


def rounded(c: tk.Canvas, x1, y1, x2, y2, r, **kw):
    """A rounded rectangle on a canvas (smoothed polygon)."""
    r = min(r, (x2 - x1) / 2, (y2 - y1) / 2)
    pts = [x1 + r, y1, x2 - r, y1, x2, y1, x2, y1 + r, x2, y2 - r, x2, y2, x2 - r, y2, x1 + r, y2,
           x1, y2, x1, y2 - r, x1, y1 + r, x1, y1]
    return c.create_polygon(pts, smooth=True, **kw)


class Pill(tk.Canvas):
    """A rounded button / switch like the ones in the game's menus."""

    def __init__(self, master, text, command=None, bg=TEAL, fg=CARD, size=10, padx=14, height=26, bold=True, parent_bg=CARD):
        self.font = (F, size, "bold" if bold else "normal")
        probe = tk.Label(master, text=text, font=self.font)
        w = probe.winfo_reqwidth() + 2 * padx - 6
        probe.destroy()
        super().__init__(master, width=w, height=height, bg=parent_bg, highlightthickness=0, bd=0, cursor="hand2")
        self.w, self.h, self.command = w, height, command
        self.set(text, bg, fg)
        self.bind("<Button-1>", lambda e: self.command and self.command())
        self.bind("<Enter>", lambda e: self.itemconfigure("bg", stipple="gray75"))
        self.bind("<Leave>", lambda e: self.itemconfigure("bg", stipple=""))

    def set(self, text, bg, fg=CARD):
        self.delete("all")
        rounded(self, 1, 1, self.w - 1, self.h - 1, self.h / 2, fill=bg, outline="", tags="bg")
        self.create_text(self.w / 2, self.h / 2, text=text, fill=fg, font=self.font)


class Switch(tk.Canvas):
    """On / Off switch: a small track with a knob, teal when on."""

    def __init__(self, master, value: bool, command, parent_bg=CARD):
        super().__init__(master, width=46, height=24, bg=parent_bg, highlightthickness=0, bd=0, cursor="hand2")
        self.value, self.command = value, command
        self.bind("<Button-1>", self.flip)
        self.draw()

    def draw(self):
        self.delete("all")
        rounded(self, 1, 2, 45, 22, 10, fill=GREEN if self.value else OFF, outline="")
        x = 34 if self.value else 12
        self.create_oval(x - 8, 4, x + 8, 20, fill=CARD, outline="")

    def flip(self, _=None):
        self.value = not self.value
        self.draw()
        self.command(self.value)

    def put(self, value: bool):
        self.value = bool(value)
        self.draw()


class Window(tk.Tk):
    def __init__(self, h):
        super().__init__()
        self.h = h
        self.title(f"{h.MOD} Helper")
        self.resizable(False, False)
        self.configure(bg=SAND)
        try:
            self.icon = tk.PhotoImage(data=LOGO32)
            self.iconphoto(True, self.icon)
            self.logo = tk.PhotoImage(data=LOGO48)
        except Exception:
            self.logo = None
        self.installed_exe = h.INSTALL_DIR / f"{h.APP}.exe"
        self.here = Path(h.exe_path())
        self.is_installed = h.frozen() and self.here.resolve().parent == h.INSTALL_DIR.resolve()

        # header: teal band with the logo, like the menu's title in the game
        head = tk.Frame(self, bg=TEAL)
        head.pack(fill="x")
        if self.logo:
            tk.Label(head, image=self.logo, bg=TEAL).pack(side="left", padx=(16, 12), pady=12)
        box = tk.Frame(head, bg=TEAL)
        box.pack(side="left", pady=12)
        tk.Label(box, text=h.MOD, font=(F, 17, "bold"), fg=CARD, bg=TEAL).pack(anchor="w")
        tk.Label(box, text=f"Helper {h.VERSION}  ·  colour genes for your badges", font=(F, 9), fg=GOLD, bg=TEAL).pack(anchor="w")
        tk.Frame(self, bg=GOLD, height=3).pack(fill="x")

        self.body = tk.Frame(self, bg=SAND)
        self.body.pack(fill="both", expand=True, padx=14, pady=12)
        if self.is_installed or not h.frozen():
            self.main_view()
        else:
            self.install_view()

    # ------------------------------------------------------------ building blocks
    def card(self, title):
        outer = tk.Frame(self.body, bg=SAND)
        outer.pack(fill="x", pady=(0, 10))
        tk.Label(outer, text=title, font=(F, 10, "bold"), fg=TEAL, bg=SAND).pack(anchor="w", padx=2, pady=(0, 3))
        c = tk.Frame(outer, bg=CARD, highlightbackground=LINE, highlightthickness=1)
        c.pack(fill="x")
        return c

    def row(self, card, label, first=False):
        if not first:
            tk.Frame(card, bg=LINE, height=1).pack(fill="x", padx=10)
        r = tk.Frame(card, bg=CARD)
        r.pack(fill="x", padx=12, pady=6)
        tk.Label(r, text=label, font=(F, 10), fg=BROWN, bg=CARD).pack(side="left")
        return r

    # ------------------------------------------------------------ not installed yet
    def install_view(self):
        h = self.h
        c = self.card("Install")
        tk.Label(c, bg=CARD, fg=BROWN, justify="left", wraplength=420, font=(F, 10), text=(
            f"The helper reads the hidden colour genes of your animals from the game's memory while you play "
            f"and hands them to the {h.MOD} mod, so its badges can show colour carriers. It only reads; the one "
            f"thing it writes is a text block the mod reserves for it (its mailbox), never game values.\n\n"
            f"Install copies it to {h.INSTALL_DIR}, starts it with Windows (it waits quietly for Planet Zoo 2) "
            f"and adds a shortcut to this window.")).pack(anchor="w", padx=12, pady=10)
        self.v_auto, self.v_lnk = True, True
        r = self.row(c, "Start with Windows")
        Switch(r, True, lambda v: setattr(self, "v_auto", v)).pack(side="right")
        r = self.row(c, "Desktop and Start menu shortcut")
        Switch(r, True, lambda v: setattr(self, "v_lnk", v)).pack(side="right")
        bar = tk.Frame(self.body, bg=SAND)
        bar.pack(fill="x", pady=(4, 0))
        Pill(bar, "Install", self.do_install, bg=TEAL, size=11, height=32, padx=22, parent_bg=SAND).pack(side="left")
        Pill(bar, "Run once without installing", self.run_once, bg=BROWN, height=32, parent_bg=SAND).pack(side="left", padx=8)
        tk.Label(self.body, bg=SAND, fg=BROWN, font=(F, 8), text=f"The {h.MOD} mod must be installed in the game.").pack(anchor="w", pady=(10, 0))

    def do_install(self):
        h = self.h
        try:
            target = h.install(quiet=True)
        except Exception as exc:
            messagebox.showerror(self.title(), f"Install failed:\n{exc}")
            return
        if not target:
            messagebox.showerror(self.title(), f"Could not copy to {h.INSTALL_DIR}. Is an old helper still running?")
            return
        if not self.v_auto:
            set_autostart(h.RUN_KEY, h.APP, target, False)
        made = make_shortcuts(h.APP, target, f"{h.MOD} Helper: status and settings") if self.v_lnk else []
        messagebox.showinfo(self.title(), f"Installed and running.\n\nFolder: {h.INSTALL_DIR}"
                            + ("\nShortcut on the desktop and in the Start menu." if made else ""))
        subprocess.Popen([str(target)], cwd=str(target.parent), creationflags=0x00000008)
        self.destroy()

    def run_once(self):
        self.h.start_background(self.here)
        self.is_installed = True
        for w in self.body.winfo_children():
            w.destroy()
        self.main_view()

    # ------------------------------------------------------------ installed: state and settings
    def main_view(self):
        # the big line: one word for the whole connection
        self.banner = tk.Frame(self.body, bg=CARD, highlightbackground=LINE, highlightthickness=1)
        self.banner.pack(fill="x", pady=(0, 10))
        self.dot = tk.Canvas(self.banner, width=22, height=22, bg=CARD, highlightthickness=0)
        self.dot.pack(side="left", padx=(12, 8), pady=10)
        tb = tk.Frame(self.banner, bg=CARD)
        tb.pack(side="left", fill="x", expand=True, pady=8)
        self.b_title = tk.Label(tb, text="...", font=(F, 13, "bold"), fg=BROWN, bg=CARD, anchor="w")
        self.b_title.pack(anchor="w")
        self.b_text = tk.Label(tb, text="", font=(F, 9), fg=BROWN, bg=CARD, anchor="w", justify="left", wraplength=300)
        self.b_text.pack(anchor="w")
        self.b_btn = Pill(self.banner, "Stop", self.toggle_run, bg=BROWN)
        self.b_btn.pack(side="right", padx=12)

        con = self.card("Connection")
        self.rows = {}
        for i, (k, label) in enumerate((("game", "Planet Zoo 2"), ("mod", f"{self.h.MOD} mod"), ("mailbox", "Mailbox"),
                                         ("genes", "Colour genes known"), ("update", "Last update"))):
            r = self.row(con, label, first=i == 0)
            v = tk.Label(r, text="...", font=(F, 10, "bold"), fg=BROWN, bg=CARD)
            v.pack(side="right")
            tag = tk.Canvas(r, width=10, height=10, bg=CARD, highlightthickness=0)
            tag.pack(side="right", padx=(0, 8))
            self.rows[k] = (tag, v)

        sets = self.card("Settings")
        s = self.settings()
        r = self.row(sets, "Start with Windows", first=True)
        Switch(r, autostart_on(self.h.RUN_KEY, self.h.APP), self.set_auto).pack(side="right")
        r = self.row(sets, "Desktop and Start menu shortcut")
        Switch(r, any(p.exists() for p in shortcut_paths(self.h.APP)), self.set_lnk).pack(side="right")
        r = self.row(sets, "Close the game's crash window (dumps stay)")
        Switch(r, s.get("crash_window", True), self.set_crash).pack(side="right")

        bar = tk.Frame(self.body, bg=SAND)
        bar.pack(fill="x")
        Pill(bar, "Open folder", lambda: os.startfile(str(self.h.data_dir())), bg=TEAL, parent_bg=SAND).pack(side="left")
        Pill(bar, "Helper log", self.open_log, bg=TEAL, parent_bg=SAND).pack(side="left", padx=6)
        Pill(bar, "Uninstall", self.uninstall, bg=RED, parent_bg=SAND).pack(side="right")
        self.refresh()

    def settings(self) -> dict:
        try:
            return dict(DEFAULTS, **json.loads((self.h.data_dir() / "settings.json").read_text(encoding="utf-8")))
        except Exception:
            return dict(DEFAULTS)

    def set_crash(self, on):
        s = self.settings()
        s["crash_window"] = bool(on)
        try:
            (self.h.data_dir() / "settings.json").write_text(json.dumps(s, indent=1), encoding="utf-8")
        except Exception as exc:
            messagebox.showerror(self.title(), f"Settings not saved:\n{exc}")

    def set_auto(self, on):
        set_autostart(self.h.RUN_KEY, self.h.APP, self.installed_exe, on)

    def set_lnk(self, on):
        if on:
            make_shortcuts(self.h.APP, self.installed_exe, f"{self.h.MOD} Helper: status and settings")
        else:
            remove_shortcuts(self.h.APP)

    def open_log(self):
        p = self.h.data_dir() / "helper.log"
        if p.exists():
            os.startfile(str(p))
        else:
            messagebox.showinfo(self.title(), "No log yet: the helper writes helper.log once it runs.")

    def toggle_run(self):
        if mutex_running(self.h.MUTEX):
            self.h.stop_others()
        else:
            self.h.start_background(self.installed_exe if self.installed_exe.exists() else self.here)
        self.after(900, self.refresh_once)

    def uninstall(self):
        if not messagebox.askyesno(self.title(), "Stop the helper, remove it from Windows start and remove the shortcuts?\n\n"
                                   f"The files in {self.h.INSTALL_DIR} stay (delete the folder yourself if you like)."):
            return
        self.h.uninstall(quiet=True)
        remove_shortcuts(self.h.APP)
        self.destroy()

    def put(self, key, text, colour):
        tag, v = self.rows[key]
        tag.delete("all")
        tag.create_oval(1, 1, 9, 9, fill=colour, outline="")
        v.configure(text=text)

    def banner_put(self, title, text, colour, running):
        self.dot.delete("all")
        self.dot.create_oval(3, 3, 19, 19, fill=colour, outline="")
        self.b_title.configure(text=title)
        self.b_text.configure(text=text)
        self.b_btn.set("Stop" if running else "Start", BROWN if running else TEAL)

    def refresh_once(self):
        h = self.h
        try:
            st = json.loads((h.data_dir() / "status.json").read_text(encoding="utf-8"))
        except Exception:
            st = {}
        run = mutex_running(h.MUTEX)
        game = game_running(h.GAME)
        fresh = run and game and time.time() - st.get("t", 0) < 120
        seq, mb = st.get("beacon_seq", 0), st.get("mailbox")
        if not run:
            self.banner_put("Helper stopped", "Start it to get colour carriers in your badges.", RED, False)
        elif not game:
            self.banner_put("Waiting for Planet Zoo 2", "Running in the background. Start the game whenever you like.", OFF, True)
        elif fresh and seq and mb:
            self.banner_put("Connected", "Colour genes go to your badges while you play.", GREEN, True)
        else:
            self.banner_put("Connecting...", st.get("phase") or "Open the trade hub once so the mod shows itself.", ORANGE, True)
        self.put("game", "running" if game else "not running", GREEN if game else OFF)
        if not fresh:
            self.put("mod", "-", OFF)
            self.put("mailbox", "-", OFF)
        else:
            self.put("mod", "found" if seq else "not seen yet", GREEN if seq else ORANGE)
            self.put("mailbox", f"connected ({st.get('mail_seq', 0)} deliveries)" if mb else "not found yet", GREEN if mb else ORANGE)
        known = st.get("known")
        self.put("genes", f"{known} animals" if known is not None else "-", GREEN if known else OFF)
        err = st.get("error") if fresh else ""
        self.put("update", ago(st.get("t_tick", 0)) + (f"  ({err[:40]})" if err else ""), RED if err else OFF)

    def refresh(self):
        try:
            self.refresh_once()
        except Exception:
            pass
        self.after(2000, self.refresh)


def main(h) -> None:
    Window(h).mainloop()
