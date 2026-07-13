#!/usr/bin/env python3
"""
Flipkart Suite — Desktop operator client

1) Starts local agent (Node) so Login Chrome opens on THIS PC
2) Opens the full web dashboard (Local or VPS) — data stays on the server

Admin sees all rows; Member sees only their data (server RBAC).
"""
from __future__ import annotations

import json
import os
import subprocess
import sys
import threading
import tkinter as tk
from tkinter import messagebox, ttk
from pathlib import Path
from urllib.request import urlopen

from config import APP_DIR, PRESETS, ensure_app_dir, load_config, save_config

REPO_ROOT = Path(__file__).resolve().parents[1]
AGENT_JSON = APP_DIR / "agent.json"
_agent_proc: subprocess.Popen | None = None


def check_url(url: str, timeout: float = 4.0) -> tuple[bool, str]:
    try:
        with urlopen(url, timeout=timeout) as resp:
            return True, f"HTTP {resp.status}"
    except Exception as exc:  # noqa: BLE001
        return False, str(exc)


def save_agent_credentials(api_url: str, email: str, password: str) -> None:
    ensure_app_dir()
    AGENT_JSON.write_text(
        json.dumps(
            {
                "apiUrl": api_url.rstrip("/"),
                "email": email.strip(),
                "password": password,
                "label": os.environ.get("COMPUTERNAME") or "FlipkartSuite-PC",
            },
            indent=2,
        ),
        encoding="utf-8",
    )


def find_npm() -> str | None:
    for name in ("npm.cmd", "npm"):
        from shutil import which

        p = which(name)
        if p:
            return p
    return None


def start_local_agent(status_cb) -> None:
    """Spawn Node desktop-agent so LOGIN jobs run Chrome on this PC."""
    global _agent_proc
    stop_local_agent()

    npm = find_npm()
    if not npm:
        status_cb("WARNING: Node/npm not found — Login will stay queued until you run team\\RUN-LOCAL-AGENT.bat")
        return
    if not (REPO_ROOT / "apps" / "desktop-agent" / "src" / "index.ts").exists():
        status_cb("WARNING: desktop-agent source missing in this install")
        return

    env = os.environ.copy()
    env["HEADLESS"] = "false"
    # Avoid prisma hard-fail if unused; persist goes over HTTP
    env.setdefault("DATABASE_URL", "postgresql://postgres:postgres@127.0.0.1:5432/flipkart_suite")

    creation = 0
    if sys.platform == "win32":
        creation = subprocess.CREATE_NEW_CONSOLE  # type: ignore[attr-defined]

    _agent_proc = subprocess.Popen(
        [npm, "run", "start", "-w", "@flipkart/desktop-agent"],
        cwd=str(REPO_ROOT),
        env=env,
        creationflags=creation,
    )
    status_cb(f"Local agent started (pid {_agent_proc.pid}) — Chrome will open on this PC for Login")


def stop_local_agent() -> None:
    global _agent_proc
    if _agent_proc and _agent_proc.poll() is None:
        try:
            _agent_proc.terminate()
        except Exception:
            pass
    _agent_proc = None


class Launcher(tk.Tk):
    def __init__(self) -> None:
        super().__init__()
        self.title("Flipkart Suite — Desktop")
        self.geometry("580x520")
        self.minsize(500, 420)
        self.cfg = load_config()
        self.protocol("WM_DELETE_WINDOW", self._on_close)
        self._build()

    def _build(self) -> None:
        pad = {"padx": 12, "pady": 4}
        frm = ttk.Frame(self, padding=16)
        frm.pack(fill=tk.BOTH, expand=True)

        ttk.Label(frm, text="Flipkart Automation Suite", font=("Segoe UI", 16, "bold")).pack(
            anchor="w", **pad
        )
        ttk.Label(
            frm,
            text=(
                "Dashboard UI + data on the server (VPS or Local).\n"
                "Login automation runs on THIS PC via the local agent (Chrome opens here).\n"
                "Admin = all data · Member = only your accounts."
            ),
            wraplength=520,
            justify=tk.LEFT,
        ).pack(anchor="w", **pad)

        ttk.Separator(frm).pack(fill=tk.X, pady=8)

        ttk.Label(frm, text="Server").pack(anchor="w", **pad)
        self.preset = tk.StringVar(value=self.cfg.get("preset", "VPS (production)"))
        ttk.Combobox(
            frm, textvariable=self.preset, values=list(PRESETS.keys()), state="readonly", width=42
        ).pack(anchor="w", **pad)

        ttk.Label(frm, text="Member / Admin email (for local agent)").pack(anchor="w", **pad)
        self.email = tk.StringVar(value="")
        if AGENT_JSON.exists():
            try:
                self.email.set(json.loads(AGENT_JSON.read_text(encoding="utf-8")).get("email", ""))
            except Exception:
                pass
        ttk.Entry(frm, textvariable=self.email, width=52).pack(anchor="w", **pad)

        ttk.Label(frm, text="Password").pack(anchor="w", **pad)
        self.password = tk.StringVar(value="")
        ttk.Entry(frm, textvariable=self.password, show="*", width=52).pack(anchor="w", **pad)

        self.start_agent = tk.BooleanVar(value=True)
        ttk.Checkbutton(
            frm,
            text="Start local Login agent (required for Chrome on this PC when using VPS)",
            variable=self.start_agent,
        ).pack(anchor="w", **pad)

        self.status = tk.StringVar(value="Ready")
        ttk.Label(frm, textvariable=self.status, wraplength=520).pack(anchor="w", **pad)

        row = ttk.Frame(frm)
        row.pack(anchor="w", pady=10)
        ttk.Button(row, text="Test connection", command=self.on_test).pack(side=tk.LEFT, padx=4)
        ttk.Button(row, text="Open dashboard + agent", command=self.on_open).pack(side=tk.LEFT, padx=4)

    def _resolved(self) -> tuple[str, str, str]:
        name = self.preset.get()
        preset = PRESETS.get(name, PRESETS["VPS (production)"])
        return name, preset["web_url"], preset["api_url"]

    def on_test(self) -> None:
        _n, web, api = self._resolved()
        self.status.set(f"Checking {web} …")

        def work() -> None:
            ok_w, msg_w = check_url(web + "/login")
            ok_a, msg_a = check_url(api + "/health")
            self.after(
                0,
                lambda: self.status.set(
                    f"Web: {'OK' if ok_w else 'FAIL'} ({msg_w}) | API: {'OK' if ok_a else 'FAIL'} ({msg_a})"
                ),
            )

        threading.Thread(target=work, daemon=True).start()

    def on_open(self) -> None:
        name, web, api = self._resolved()
        email = self.email.get().strip()
        password = self.password.get()
        if self.start_agent.get():
            if not email or not password:
                messagebox.showerror(
                    "Credentials required",
                    "Enter Member/Admin email and password so the local agent can claim Login jobs.",
                )
                return
            save_agent_credentials(api, email, password)
            start_local_agent(lambda m: self.status.set(m))

        self.cfg = {"preset": name, "web_url": web, "api_url": api}
        save_config(self.cfg)
        self.withdraw()
        try:
            open_dashboard(web, on_close=self._on_shell_close)
        except Exception as exc:  # noqa: BLE001
            self.deiconify()
            messagebox.showerror("Cannot open dashboard", str(exc))

    def _on_shell_close(self) -> None:
        stop_local_agent()
        self.destroy()

    def _on_close(self) -> None:
        stop_local_agent()
        self.destroy()


def open_dashboard(web_url: str, on_close=None) -> None:
    try:
        import webview
    except ImportError as exc:
        raise RuntimeError("pip install pywebview  (or team\\BUILD-EXE.bat)") from exc

    webview.create_window(
        f"Flipkart Suite — {web_url}",
        url=web_url.rstrip("/") + "/login",
        width=1280,
        height=800,
        min_size=(900, 600),
    )
    webview.start(debug=False)
    if on_close:
        on_close()


def main() -> None:
    if len(sys.argv) >= 3 and sys.argv[1] == "--url":
        open_dashboard(sys.argv[2].rstrip("/"))
        return
    Launcher().mainloop()


if __name__ == "__main__":
    main()
