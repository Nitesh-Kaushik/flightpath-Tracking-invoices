#!/usr/bin/env python3
"""
Flipkart Suite — Desktop operator client

Opens the SAME web dashboard as VPS (no separate Tk login screen).
Starts the local Node agent so Flipkart Login / Gift / Checkout Chrome
runs on THIS PC — never on the VPS (protects VPS RAM).

  FlipkartSuite.exe              → VPS dashboard + local agent
  FlipkartSuite.exe --local      → local dashboard (PULL-AND-RUN)
  FlipkartSuite.exe --launcher   → optional one-time agent credential UI
"""
from __future__ import annotations

import json
import os
import subprocess
import sys
import threading
import time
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
    existing: dict = {}
    if AGENT_JSON.exists():
        try:
            existing = json.loads(AGENT_JSON.read_text(encoding="utf-8"))
        except Exception:
            existing = {}
    existing.update(
        {
            "apiUrl": api_url.rstrip("/"),
            "email": email.strip(),
            "password": password,
            "label": existing.get("label") or os.environ.get("COMPUTERNAME") or "FlipkartSuite-PC",
        }
    )
    AGENT_JSON.write_text(json.dumps(existing, indent=2), encoding="utf-8")


def load_agent_credentials() -> dict | None:
    if not AGENT_JSON.exists():
        return None
    try:
        data = json.loads(AGENT_JSON.read_text(encoding="utf-8"))
        if data.get("apiUrl") and data.get("email") and data.get("password"):
            return data
    except Exception:
        return None
    return None


def find_npm() -> str | None:
    from shutil import which

    for name in ("npm.cmd", "npm"):
        p = which(name)
        if p:
            return p
    return None


def start_local_agent(status_cb=None) -> bool:
    """Spawn Node desktop-agent so LOGIN jobs run Chrome on this PC."""
    global _agent_proc
    stop_local_agent()

    def say(msg: str) -> None:
        if status_cb:
            status_cb(msg)
        print(msg, flush=True)

    npm = find_npm()
    if not npm:
        say(
            "WARNING: Node/npm not found — run team\\RUN-LOCAL-AGENT.bat "
            "or install Node 20. Login jobs will stay queued on VPS (no VPS Chrome)."
        )
        return False
    if not (REPO_ROOT / "apps" / "desktop-agent" / "src" / "index.ts").exists():
        say("WARNING: desktop-agent source missing — keep the git repo next to the EXE.")
        return False
    if not load_agent_credentials():
        say(
            f"WARNING: missing {AGENT_JSON} — run FlipkartSuite.exe --launcher once "
            "or team\\RUN-EXE.bat will create it."
        )
        return False

    env = os.environ.copy()
    env["HEADLESS"] = "false"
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
    say(f"Local agent started (pid {_agent_proc.pid}) — Flipkart Chrome opens on THIS PC")
    return True


def stop_local_agent() -> None:
    global _agent_proc
    if _agent_proc and _agent_proc.poll() is None:
        try:
            _agent_proc.terminate()
        except Exception:
            pass
    _agent_proc = None


def open_dashboard(web_url: str, on_close=None) -> None:
    try:
        import webview
    except ImportError as exc:
        raise RuntimeError("pip install pywebview  (or team\\BUILD-EXE.bat)") from exc

    webview.create_window(
        "Flipkart Automation Suite",
        url=web_url.rstrip("/") + "/login",
        width=1280,
        height=800,
        min_size=(900, 600),
    )
    webview.start(debug=False)
    if on_close:
        on_close()


def run_launcher_once() -> None:
    """Optional first-run UI to write agent.json (not the daily path)."""
    import tkinter as tk
    from tkinter import messagebox, ttk

    class Setup(tk.Tk):
        def __init__(self) -> None:
            super().__init__()
            self.title("Flipkart Suite — local agent setup (one-time)")
            self.geometry("560x420")
            self.cfg = load_config()
            pad = {"padx": 12, "pady": 4}
            frm = ttk.Frame(self, padding=16)
            frm.pack(fill=tk.BOTH, expand=True)
            ttk.Label(
                frm,
                text="One-time: credentials for local Chrome agent",
                font=("Segoe UI", 14, "bold"),
            ).pack(anchor="w", **pad)
            ttk.Label(
                frm,
                text=(
                    "Daily use opens the same VPS dashboard (no this screen).\n"
                    "These credentials let the agent claim Login jobs on YOUR PC."
                ),
                wraplength=500,
            ).pack(anchor="w", **pad)
            ttk.Label(frm, text="Server").pack(anchor="w", **pad)
            self.preset = tk.StringVar(value=self.cfg.get("preset", "VPS (production)"))
            ttk.Combobox(
                frm, textvariable=self.preset, values=list(PRESETS.keys()), state="readonly", width=42
            ).pack(anchor="w", **pad)
            ttk.Label(frm, text="Member / Admin email").pack(anchor="w", **pad)
            self.email = tk.StringVar(value="")
            prev = load_agent_credentials()
            if prev:
                self.email.set(prev.get("email", ""))
            ttk.Entry(frm, textvariable=self.email, width=52).pack(anchor="w", **pad)
            ttk.Label(frm, text="Password").pack(anchor="w", **pad)
            self.password = tk.StringVar(value="")
            ttk.Entry(frm, textvariable=self.password, show="*", width=52).pack(anchor="w", **pad)
            self.status = tk.StringVar(value="Save once, then the EXE opens the VPS UI.")
            ttk.Label(frm, textvariable=self.status, wraplength=500).pack(anchor="w", **pad)
            ttk.Button(frm, text="Save & open dashboard", command=self._save).pack(anchor="w", pady=12)

        def _save(self) -> None:
            name = self.preset.get()
            preset = PRESETS.get(name, PRESETS["VPS (production)"])
            email = self.email.get().strip()
            password = self.password.get()
            if not email or not password:
                messagebox.showerror("Required", "Email and password are required for the local agent.")
                return
            save_agent_credentials(preset["api_url"], email, password)
            save_config({"preset": name, "web_url": preset["web_url"], "api_url": preset["api_url"]})
            self.destroy()
            launch_dashboard(preset["web_url"], preset["api_url"], start_agent=True)

    Setup().mainloop()


def launch_dashboard(web_url: str, api_url: str, start_agent: bool = True) -> None:
    if start_agent:
        # Warm connection check in background (non-blocking)
        def ping() -> None:
            ok_a, msg_a = check_url(api_url.rstrip("/") + "/health")
            print(f"API health: {'OK' if ok_a else 'FAIL'} ({msg_a})", flush=True)

        threading.Thread(target=ping, daemon=True).start()
        start_local_agent()
        time.sleep(0.5)
    try:
        open_dashboard(web_url, on_close=stop_local_agent)
    except Exception:
        stop_local_agent()
        raise
    finally:
        stop_local_agent()


def main() -> None:
    args = [a.lower() for a in sys.argv[1:]]

    if "--launcher" in args or "--setup" in args:
        run_launcher_once()
        return

    if len(sys.argv) >= 3 and sys.argv[1] == "--url":
        web = sys.argv[2].rstrip("/")
        api = (
            sys.argv[4].rstrip("/")
            if len(sys.argv) >= 5 and sys.argv[3] == "--api"
            else PRESETS["VPS (production)"]["api_url"]
        )
        launch_dashboard(web, api, start_agent="--no-agent" not in args)
        return

    # Default: same UI as VPS — no Tk login screen
    if "--local" in args:
        preset = PRESETS["Local (this PC)"]
        name = "Local (this PC)"
    else:
        cfg = load_config()
        name = cfg.get("preset", "VPS (production)")
        preset = PRESETS.get(name, PRESETS["VPS (production)"])
        # Prefer VPS for production operators unless --local
        if "--vps" in args or name not in PRESETS:
            preset = PRESETS["VPS (production)"]
            name = "VPS (production)"

    save_config({"preset": name, "web_url": preset["web_url"], "api_url": preset["api_url"]})

    if not load_agent_credentials() and "--no-agent" not in args:
        # First run only — collect agent credentials, then always open web UI
        run_launcher_once()
        return

    launch_dashboard(preset["web_url"], preset["api_url"], start_agent="--no-agent" not in args)


if __name__ == "__main__":
    main()
