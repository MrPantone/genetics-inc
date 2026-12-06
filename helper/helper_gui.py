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

TEAL, CREAM, GOLD, GREEN, ORANGE, RED, GREY = "#0f3b3a", "#e9f1ee", "#f2b33d", "#3e8f6a", "#d98a00", "#b3412e", "#8a8a8a"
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


class Window(tk.Tk):
    def __init__(self, h):
        super().__init__()
        self.h = h
        self.title(f"{h.MOD} Helper")
        self.resizable(False, False)
        self.configure(bg="white")
        try:
            self.icon = tk.PhotoImage(data=LOGO32)
            self.iconphoto(True, self.icon)
            self.logo = tk.PhotoImage(data=LOGO48)
        except Exception:
            self.logo = None
        st = ttk.Style(self)
        try:
            st.theme_use("vista")
        except Exception:
            pass
        st.configure("Head.TLabel", font=("Segoe UI", 15, "bold"), foreground=TEAL, background="white")
        st.configure("Sub.TLabel", font=("Segoe UI", 9), foreground=GREY, background="white")
        st.configure("Big.TButton", font=("Segoe UI", 10, "bold"), padding=(14, 6))
        self.installed_exe = h.INSTALL_DIR / f"{h.APP}.exe"
        self.here = Path(h.exe_path())
        self.is_installed = h.frozen() and self.here.resolve().parent == h.INSTALL_DIR.resolve()

        head = tk.Frame(self, bg="white")
        head.pack(fill="x", padx=14, pady=(12, 6))
        if self.logo:
            tk.Label(head, image=self.logo, bg="white").pack(side="left", padx=(0, 10))
        box = tk.Frame(head, bg="white")
        box.pack(side="left")
        ttk.Label(box, text=f"{h.MOD} Helper", style="Head.TLabel").pack(anchor="w")
        ttk.Label(box, text=f"Version {h.VERSION}  |  reads colour genes for the {h.MOD} badges", style="Sub.TLabel").pack(anchor="w")

        self.body = tk.Frame(self, bg="white")
        self.body.pack(fill="both", expand=True, padx=14, pady=(0, 12))
        if self.is_installed or not h.frozen():
            self.main_view()
        else:
            self.install_view()

    # ------------------------------------------------------------ not installed yet
    def install_view(self):
        h = self.h
        f = self.body
        tk.Label(f, bg="white", justify="left", wraplength=430, font=("Segoe UI", 10), text=(
            f"The helper reads the hidden colour genes of your animals from the game's memory while you play "
            f"and hands them to the {h.MOD} mod, so its badges can show colour carriers. It only reads; the one "
            f"thing it writes is a text block the mod reserves for it (its mailbox), never game values.\n\n"
            f"Install copies it to {h.INSTALL_DIR}, starts it with Windows (it waits quietly for Planet Zoo 2) "
            f"and adds a shortcut to this window.")).pack(anchor="w", pady=(4, 8))
        self.v_auto = tk.BooleanVar(value=True)
        self.v_lnk = tk.BooleanVar(value=True)
        ttk.Checkbutton(f, text="Start with Windows", variable=self.v_auto).pack(anchor="w")
        ttk.Checkbutton(f, text="Desktop and Start menu shortcut", variable=self.v_lnk).pack(anchor="w")
        row = tk.Frame(f, bg="white")
        row.pack(fill="x", pady=(12, 0))
        ttk.Button(row, text="Install", style="Big.TButton", command=self.do_install).pack(side="left")
        ttk.Button(row, text="Run once without installing", command=self.run_once).pack(side="left", padx=8)
        tk.Label(f, bg="white", fg=GREY, font=("Segoe UI", 8), text=f"The {h.MOD} mod must be installed in the game.").pack(anchor="w", pady=(10, 0))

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
        if not self.v_auto.get():
            set_autostart(h.RUN_KEY, h.APP, target, False)
        made = make_shortcuts(h.APP, target, f"{h.MOD} Helper: status and settings") if self.v_lnk.get() else []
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
        f = self.body
        con = ttk.LabelFrame(f, text="Connection")
        con.pack(fill="x", pady=(4, 6))
        self.rows = {}
        for k, label in (("helper", "Helper"), ("game", "Planet Zoo 2"), ("mod", f"{self.h.MOD} mod"),
                         ("mailbox", "Mailbox"), ("genes", "Colour genes known"), ("update", "Last update")):
            r = tk.Frame(con)
            r.pack(fill="x", padx=8, pady=2)
            dot = tk.Canvas(r, width=12, height=12, highlightthickness=0)
            dot.create_oval(2, 2, 11, 11, fill=GREY, outline="", tags="d")
            dot.pack(side="left")
            tk.Label(r, text=label, width=18, anchor="w").pack(side="left", padx=(6, 0))
            v = tk.Label(r, text="...", anchor="w", width=46)
            v.pack(side="left")
            self.rows[k] = (dot, v)
        btns = tk.Frame(con)
        btns.pack(fill="x", padx=8, pady=(4, 8))
        ttk.Button(btns, text="Start helper", command=self.start).pack(side="left")
        ttk.Button(btns, text="Stop helper", command=self.stop).pack(side="left", padx=6)

        sets = ttk.LabelFrame(f, text="Settings")
        sets.pack(fill="x", pady=6)
        self.v_auto = tk.BooleanVar(value=autostart_on(self.h.RUN_KEY, self.h.APP))
        ttk.Checkbutton(sets, text="Start with Windows (waits quietly for Planet Zoo 2)", variable=self.v_auto,
                        command=self.toggle_auto).pack(anchor="w", padx=8, pady=2)
        self.v_lnk = tk.BooleanVar(value=any(p.exists() for p in shortcut_paths(self.h.APP)))
        ttk.Checkbutton(sets, text="Desktop and Start menu shortcut", variable=self.v_lnk,
                        command=self.toggle_lnk).pack(anchor="w", padx=8, pady=2)
        s = self.settings()
        self.v_crash = tk.BooleanVar(value=s.get("crash_window", True))
        ttk.Checkbutton(sets, text="Close the game's crash window automatically (crash dumps stay)",
                        variable=self.v_crash, command=self.save_settings).pack(anchor="w", padx=8, pady=(2, 8))

        more = tk.Frame(f)
        more.pack(fill="x", pady=(6, 0))
        ttk.Button(more, text="Open folder", command=lambda: os.startfile(str(self.h.data_dir()))).pack(side="left")
        ttk.Button(more, text="Open helper log", command=self.open_log).pack(side="left", padx=6)
        ttk.Button(more, text="Uninstall...", command=self.uninstall).pack(side="right")
        self.refresh()

    def settings(self) -> dict:
        try:
            return dict(DEFAULTS, **json.loads((self.h.data_dir() / "settings.json").read_text(encoding="utf-8")))
        except Exception:
            return dict(DEFAULTS)

    def save_settings(self):
        s = self.settings()
        s["crash_window"] = bool(self.v_crash.get())
        try:
            (self.h.data_dir() / "settings.json").write_text(json.dumps(s, indent=1), encoding="utf-8")
        except Exception as exc:
            messagebox.showerror(self.title(), f"Settings not saved:\n{exc}")

    def toggle_auto(self):
        set_autostart(self.h.RUN_KEY, self.h.APP, self.installed_exe, self.v_auto.get())

    def toggle_lnk(self):
        if self.v_lnk.get():
            make_shortcuts(self.h.APP, self.installed_exe, f"{self.h.MOD} Helper: status and settings")
        else:
            remove_shortcuts(self.h.APP)

    def open_log(self):
        p = self.h.data_dir() / "helper.log"
        if p.exists():
            os.startfile(str(p))
        else:
            messagebox.showinfo(self.title(), "No log yet: the helper writes helper.log once it runs.")

    def start(self):
        if not mutex_running(self.h.MUTEX):
            self.h.start_background(self.installed_exe if self.installed_exe.exists() else self.here)
        self.after(800, self.refresh_once)

    def stop(self):
        self.h.stop_others()
        self.after(800, self.refresh_once)

    def uninstall(self):
        if not messagebox.askyesno(self.title(), "Stop the helper, remove it from Windows start and remove the shortcuts?\n\n"
                                   f"The files in {self.h.INSTALL_DIR} stay (delete the folder yourself if you like)."):
            return
        self.h.uninstall(quiet=True)
        remove_shortcuts(self.h.APP)
        self.v_auto.set(False)
        self.v_lnk.set(False)
        self.refresh_once()

    def put(self, key, text, colour):
        dot, v = self.rows[key]
        dot.itemconfigure("d", fill=colour)
        v.configure(text=text)

    def refresh_once(self):
        h = self.h
        try:
            st = json.loads((h.data_dir() / "status.json").read_text(encoding="utf-8"))
        except Exception:
            st = {}
        run = mutex_running(h.MUTEX)
        game = game_running(h.GAME)
        self.put("helper", "running in the background" if run else "stopped", GREEN if run else RED)
        self.put("game", "running" if game else "not running", GREEN if game else GREY)
        fresh = run and game and time.time() - st.get("t", 0) < 120
        phase = st.get("phase", "")
        if not fresh:
            self.put("mod", "waiting for the game" if run else "-", GREY)
            self.put("mailbox", "-", GREY)
        else:
            seq = st.get("beacon_seq", 0)
            self.put("mod", f"found (beacon {seq})" if seq else (phase or "not seen yet: open the trade hub once"),
                     GREEN if seq else ORANGE)
            mb = st.get("mailbox")
            self.put("mailbox", f"connected (delivery {st.get('mail_seq', 0)})" if mb else "not found yet", GREEN if mb else ORANGE)
        known = st.get("known")
        self.put("genes", f"{known} animals" + (f"  ({st.get('summary')})" if st.get("summary") and fresh else "")
                 if known is not None else "-", GREEN if known else GREY)
        self.put("update", ago(st.get("t_tick", 0)) + (f"  |  {st['error']}" if fresh and st.get("error") else ""), GREY)

    def refresh(self):
        try:
            self.refresh_once()
        except Exception:
            pass
        self.after(2000, self.refresh)


def main(h) -> None:
    Window(h).mainloop()
