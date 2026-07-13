#!/usr/bin/env python3
"""
Flipkart Suite — Desktop operator client (EXE)

Same product UI as the web repo: embeds the Flipkart dashboard in a native window.
- Login with Member / Admin credentials created in Management → Members
- All data is stored on the server (Local API or VPS Postgres)
- ADMIN sees all records; MEMBER sees only their own (server RBAC / ownerScope)

Build:  team\\BUILD-EXE.bat
Run:    team\\RUN-EXE.bat
"""
from __future__ import annotations

import sys
import threading
import tkinter as tk
from tkinter import messagebox, ttk
from urllib.error import URLError
from urllib.request import urlopen

from config import PRESETS, load_config, save_config


def check_url(url: str, timeout: float = 4.0) -> tuple[bool, str]:
    try:
        with urlopen(url, timeout=timeout) as resp:
            return True, f"HTTP {resp.status}"
    except Exception as exc:  # noqa: BLE001
        return False, str(exc)


class Launcher(tk.Tk):
    """First window: pick Local vs VPS, then open the full dashboard."""

    def __init__(self) -> None:
        super().__init__()
        self.title("Flipkart Suite — Desktop")
        self.geometry("560x420")
        self.minsize(480, 360)
        self.cfg = load_config()
        self._build()

    def _build(self) -> None:
        pad = {"padx": 12, "pady": 6}
        frm = ttk.Frame(self, padding=16)
        frm.pack(fill=tk.BOTH, expand=True)

        ttk.Label(
            frm,
            text="Flipkart Automation Suite",
            font=("Segoe UI", 16, "bold"),
        ).pack(anchor="w", **pad)

        ttk.Label(
            frm,
            text=(
                "This desktop app opens the same dashboard as the website.\n"
                "Sign in with your Member or Admin account.\n"
                "Data stays on the server — Admin sees all; Members see only their data."
            ),
            wraplength=500,
            justify=tk.LEFT,
        ).pack(anchor="w", **pad)

        ttk.Separator(frm).pack(fill=tk.X, pady=8)

        ttk.Label(frm, text="Server").pack(anchor="w", **pad)
        self.preset = tk.StringVar(value=self.cfg.get("preset", "VPS (production)"))
        ttk.Combobox(
            frm,
            textvariable=self.preset,
            values=list(PRESETS.keys()),
            state="readonly",
            width=40,
        ).pack(anchor="w", **pad)

        ttk.Label(frm, text="Custom web URL (optional)").pack(anchor="w", **pad)
        self.custom_web = tk.StringVar(value="")
        ttk.Entry(frm, textvariable=self.custom_web, width=52).pack(anchor="w", **pad)

        self.status = tk.StringVar(value="Ready")
        ttk.Label(frm, textvariable=self.status, wraplength=500).pack(anchor="w", **pad)

        row = ttk.Frame(frm)
        row.pack(anchor="w", pady=12)
        ttk.Button(row, text="Test connection", command=self.on_test).pack(side=tk.LEFT, padx=4)
        ttk.Button(row, text="Open dashboard", command=self.on_open).pack(side=tk.LEFT, padx=4)

        ttk.Label(
            frm,
            text=(
                "Local: run team\\PULL-AND-RUN.bat first (web :3000, API :4000).\n"
                "VPS: https://flipkart.flightpath.co.in — ask lead for your member password.\n"
                "Login / Gift Card Chrome windows appear on the PC that hosts the API."
            ),
            foreground="#444",
            wraplength=500,
            justify=tk.LEFT,
        ).pack(anchor="w", pady=8)

    def _resolved(self) -> tuple[str, str, str]:
            custom = self.custom_web.get().strip()
        name = self.preset.get()
        preset = PRESETS.get(name, PRESETS["VPS (production)"])
        web = custom.rstrip("/") if custom else preset["web_url"]
        api = preset["api_url"]
        if custom and (":3000" in custom or "localhost:3000" in custom or "127.0.0.1:3000" in custom):
            api = "http://127.0.0.1:4000"
        return name, web, api

    def on_test(self) -> None:
        _name, web, api = self._resolved()
        self.status.set(f"Checking {web} …")

        def work() -> None:
            ok_w, msg_w = check_url(web + "/login")
            ok_a, msg_a = check_url(api + "/health")
            text = f"Web: {'OK' if ok_w else 'FAIL'} ({msg_w}) | API: {'OK' if ok_a else 'FAIL'} ({msg_a})"
            self.after(0, lambda: self.status.set(text))

        threading.Thread(target=work, daemon=True).start()

    def on_open(self) -> None:
        name, web, api = self._resolved()
        self.cfg = {"preset": name, "web_url": web, "api_url": api}
        save_config(self.cfg)
        self.status.set(f"Opening {web} …")
        self.withdraw()
        try:
            open_dashboard(web, api, on_close=self._on_shell_close)
        except Exception as exc:  # noqa: BLE001
            self.deiconify()
            messagebox.showerror("Cannot open dashboard", str(exc))
            self.status.set(str(exc))

    def _on_shell_close(self) -> None:
        self.destroy()


def open_dashboard(web_url: str, api_url: str, on_close=None) -> None:
    """Embed the full Flipkart web app (same UI as the repo)."""
    try:
        import webview
    except ImportError as exc:
        raise RuntimeError(
            "pywebview is required. Run: pip install pywebview\n"
            "Or rebuild with team\\BUILD-EXE.bat"
        ) from exc

    title = f"Flipkart Suite — {web_url}"
    window = webview.create_window(
        title,
        url=web_url.rstrip("/") + "/login",
        width=1280,
        height=800,
        min_size=(900, 600),
    )

    def _closed() -> None:
        if on_close:
            on_close()

    # pywebview 5+: events; older: start blocks until closed
    try:
        window.events.closed += _closed  # type: ignore[attr-defined]
    except Exception:
        pass

    webview.start(debug=False)
    if on_close:
        on_close()


def main() -> None:
    # Allow deep-link style: FlipkartSuite.exe --url https://...
    if len(sys.argv) >= 3 and sys.argv[1] == "--url":
        web = sys.argv[2].rstrip("/")
        api = sys.argv[4].rstrip("/") if len(sys.argv) >= 5 and sys.argv[3] == "--api" else web
        open_dashboard(web, api)
        return
    Launcher().mainloop()


if __name__ == "__main__":
    main()
