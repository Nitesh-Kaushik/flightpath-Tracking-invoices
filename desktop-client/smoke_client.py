#!/usr/bin/env python3
"""
Flipkart Suite — Desktop Smoke Client (Phase 0)

Purpose for the team:
  - Prove LOCAL API (localhost:4000) accepts login and returns accounts
  - Prove VPS (flipkart.flightpath.co.in) accepts the same credentials/data path
  - No Playwright yet — data loading only (login + GET /api/accounts)

Build EXE:  team\\BUILD-EXE.bat
Run:        team\\RUN-EXE.bat

Default login (local seed): admin@flipkart-suite.local / Admin@12345
"""
from __future__ import annotations

import threading
import tkinter as tk
from tkinter import messagebox, ttk

from api_client import PRESETS, ApiError, health, list_accounts, login


class SmokeApp(tk.Tk):
    def __init__(self) -> None:
        super().__init__()
        self.title("Flipkart Suite — Smoke Client")
        self.geometry("920x560")
        self.minsize(720, 420)

        self.access_token: str | None = None
        self._build_ui()

    def _build_ui(self) -> None:
        pad = {"padx": 8, "pady": 4}

        frm = ttk.Frame(self, padding=10)
        frm.pack(fill=tk.BOTH, expand=True)

        ttk.Label(frm, text="API target").grid(row=0, column=0, sticky="w", **pad)
        self.preset = tk.StringVar(value=list(PRESETS.keys())[0])
        ttk.Combobox(
            frm,
            textvariable=self.preset,
            values=list(PRESETS.keys()),
            state="readonly",
            width=48,
        ).grid(row=0, column=1, columnspan=2, sticky="we", **pad)

        ttk.Label(frm, text="Or custom URL").grid(row=1, column=0, sticky="w", **pad)
        self.custom_url = tk.StringVar(value="")
        ttk.Entry(frm, textvariable=self.custom_url, width=50).grid(
            row=1, column=1, columnspan=2, sticky="we", **pad
        )

        ttk.Label(frm, text="Email").grid(row=2, column=0, sticky="w", **pad)
        self.email = tk.StringVar(value="admin@flipkart-suite.local")
        ttk.Entry(frm, textvariable=self.email, width=50).grid(
            row=2, column=1, columnspan=2, sticky="we", **pad
        )

        ttk.Label(frm, text="Password").grid(row=3, column=0, sticky="w", **pad)
        self.password = tk.StringVar(value="Admin@12345")
        ttk.Entry(frm, textvariable=self.password, show="*", width=50).grid(
            row=3, column=1, columnspan=2, sticky="we", **pad
        )

        btn_row = ttk.Frame(frm)
        btn_row.grid(row=4, column=0, columnspan=3, sticky="w", **pad)
        ttk.Button(btn_row, text="1. Ping / Health", command=self.on_health).pack(side=tk.LEFT, padx=4)
        ttk.Button(btn_row, text="2. Login", command=self.on_login).pack(side=tk.LEFT, padx=4)
        ttk.Button(btn_row, text="3. Load accounts", command=self.on_accounts).pack(side=tk.LEFT, padx=4)

        self.status = tk.StringVar(value="Ready — pick Local or VPS, then Login.")
        ttk.Label(frm, textvariable=self.status, wraplength=860).grid(
            row=5, column=0, columnspan=3, sticky="we", **pad
        )

        cols = ("email", "accountType", "status", "mobile", "otpKey")
        self.tree = ttk.Treeview(frm, columns=cols, show="headings", height=16)
        headings = {
            "email": "Email",
            "accountType": "Type",
            "status": "Status",
            "mobile": "Mobile",
            "otpKey": "OTP Key",
        }
        widths = {"email": 240, "accountType": 120, "status": 100, "mobile": 120, "otpKey": 160}
        for c in cols:
            self.tree.heading(c, text=headings[c])
            self.tree.column(c, width=widths[c], stretch=True)
        self.tree.grid(row=6, column=0, columnspan=3, sticky="nsew", **pad)

        scroll = ttk.Scrollbar(frm, orient=tk.VERTICAL, command=self.tree.yview)
        self.tree.configure(yscrollcommand=scroll.set)
        scroll.grid(row=6, column=3, sticky="ns")

        frm.columnconfigure(1, weight=1)
        frm.rowconfigure(6, weight=1)

        tip = (
            "Local: start API with team\\PULL-AND-RUN.bat first (port 4000).\n"
            "VPS: use production password from lead if seed password was changed.\n"
            "Type column should show Gmail / Gmail Redirect / Domain Main / Rediff."
        )
        ttk.Label(frm, text=tip, foreground="#444").grid(
            row=7, column=0, columnspan=3, sticky="w", **pad
        )

    def base_url(self) -> str:
        custom = self.custom_url.get().strip()
        if custom:
            return custom.rstrip("/")
        return PRESETS[self.preset.get()]

    def _set_status(self, text: str) -> None:
        self.status.set(text)

    def _run_bg(self, work, on_ok, on_err) -> None:
        def runner() -> None:
            try:
                result = work()
                self.after(0, lambda: on_ok(result))
            except Exception as exc:  # noqa: BLE001 — show any failure in UI
                self.after(0, lambda: on_err(exc))

        threading.Thread(target=runner, daemon=True).start()

    def on_health(self) -> None:
        url = self.base_url()
        self._set_status(f"Pinging {url} ...")

        def work():
            return health(url)

        def ok(data):
            self._set_status(f"Health OK on {url}: {data}")

        def err(exc):
            self._set_status(f"Health check: {exc}")
            messagebox.showwarning("Health", str(exc))

        self._run_bg(work, ok, err)

    def on_login(self) -> None:
        url = self.base_url()
        email = self.email.get().strip()
        password = self.password.get()
        self._set_status(f"Logging in to {url} ...")

        def work():
            return login(url, email, password)

        def ok(data):
            self.access_token = data.get("accessToken")
            user = data.get("user") or {}
            self._set_status(
                f"Logged in as {user.get('email')} ({user.get('role')}) on {url}"
            )

        def err(exc):
            self.access_token = None
            self._set_status(f"Login failed: {exc}")
            messagebox.showerror("Login failed", str(exc))

        self._run_bg(work, ok, err)

    def on_accounts(self) -> None:
        if not self.access_token:
            messagebox.showinfo("Login required", "Click Login first.")
            return
        url = self.base_url()
        token = self.access_token
        self._set_status(f"Loading accounts from {url} ...")

        def work():
            return list_accounts(url, token)

        def ok(rows):
            for item in self.tree.get_children():
                self.tree.delete(item)
            for row in rows:
                self.tree.insert(
                    "",
                    tk.END,
                    values=(
                        row.get("email") or "",
                        row.get("accountType") or "",
                        row.get("status") or "",
                        row.get("mobile") or "",
                        row.get("otpKey") or "",
                    ),
                )
            self._set_status(f"Loaded {len(rows)} account(s) from {url}")

        def err(exc):
            self._set_status(f"Load accounts failed: {exc}")
            if isinstance(exc, ApiError) and exc.status == 403:
                messagebox.showerror(
                    "Permission denied",
                    "User needs flipkartAccounts permission (admin seed usually has it).",
                )
            else:
                messagebox.showerror("Accounts", str(exc))

        self._run_bg(work, ok, err)


def main() -> None:
    app = SmokeApp()
    app.mainloop()


if __name__ == "__main__":
    main()
