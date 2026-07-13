"""
Desktop client configuration — stored under %APPDATA%/FlipkartSuite/config.json

All operational data lives on the server (Local API or VPS). This file only
stores which server URL the EXE should open.
"""
from __future__ import annotations

import json
import os
from pathlib import Path

APP_DIR = Path(os.environ.get("APPDATA", str(Path.home()))) / "FlipkartSuite"
CONFIG_PATH = APP_DIR / "config.json"

PRESETS = {
    "VPS (production)": {
        "web_url": "https://flipkart.flightpath.co.in",
        "api_url": "https://api.flipkart.flightpath.co.in",
        "label": "VPS",
    },
    "Local (this PC)": {
        "web_url": "http://127.0.0.1:3000",
        "api_url": "http://127.0.0.1:4000",
        "label": "Local",
    },
}


def ensure_app_dir() -> Path:
    APP_DIR.mkdir(parents=True, exist_ok=True)
    return APP_DIR


def load_config() -> dict:
    ensure_app_dir()
    if CONFIG_PATH.exists():
        try:
            return json.loads(CONFIG_PATH.read_text(encoding="utf-8"))
        except Exception:
            pass
    return {
        "preset": "VPS (production)",
        "web_url": PRESETS["VPS (production)"]["web_url"],
        "api_url": PRESETS["VPS (production)"]["api_url"],
    }


def save_config(cfg: dict) -> None:
    ensure_app_dir()
    CONFIG_PATH.write_text(json.dumps(cfg, indent=2), encoding="utf-8")
