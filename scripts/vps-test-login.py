#!/usr/bin/env python3
import json
import urllib.error
import urllib.request

payload = json.dumps({"email": "nobody@example.com", "password": "wrong"}).encode()
headers = {"Content-Type": "application/json"}

for label, url in [
    ("direct-api", "http://127.0.0.1:4000/api/auth/login"),
    ("next-proxy", "http://127.0.0.1:3000/api/auth/login"),
    ("https-nginx", "https://flipkart.flightpath.co.in/api/auth/login"),
]:
    req = urllib.request.Request(url, data=payload, headers=headers, method="POST")
    try:
        with urllib.request.urlopen(req, timeout=15) as resp:
            body = resp.read().decode()
            print(f"{label}: {resp.status} {body}")
    except urllib.error.HTTPError as exc:
        body = exc.read().decode()
        print(f"{label}: {exc.code} {body}")
    except Exception as exc:
        print(f"{label}: ERROR {exc}")
