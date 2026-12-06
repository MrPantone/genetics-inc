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
