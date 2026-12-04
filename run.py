"""Start the Recycling Collection Planner and open the dashboard.

    python run.py                 # http://127.0.0.1:8000 (next free port if busy)
    python run.py --port 9000
    python run.py --no-browser

Stop with Ctrl+C. The API docs are at /docs on the same address.
"""
from __future__ import annotations

import argparse
import socket
import threading
import time
import urllib.request
import webbrowser

import uvicorn

HOST = "127.0.0.1"


def free_port(start: int, attempts: int = 20) -> int:
    for port in range(start, start + attempts):
        with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
            try:
                s.bind((HOST, port))
            except OSError:
                continue
            return port
    raise SystemExit(f"No free port between {start} and {start + attempts - 1}.")


def open_when_ready(url: str, timeout: float = 15.0) -> None:
    """Open the browser once /api/health answers, so the first page load never fails."""
    deadline = time.monotonic() + timeout
    while time.monotonic() < deadline:
        try:
            with urllib.request.urlopen(url + "api/health", timeout=1) as r:
                if r.status == 200:
                    webbrowser.open(url)
                    return
        except OSError:
            time.sleep(0.2)
    print(f"Server did not answer within {timeout:.0f} s; open {url} manually.")


def main() -> None:
    parser = argparse.ArgumentParser(description="Start the planner API and dashboard.")
    parser.add_argument("--port", type=int, default=8000, help="first port to try (default 8000)")
    parser.add_argument("--no-browser", action="store_true", help="do not open a browser window")
    args = parser.parse_args()

    port = free_port(args.port)
    url = f"http://{HOST}:{port}/"
    print(f"Recycling Collection Planner: {url}  (API docs: {url}docs)  Stop with Ctrl+C.")
    if not args.no_browser:
        threading.Thread(target=open_when_ready, args=(url,), daemon=True).start()
    uvicorn.run("backend.main:app", host=HOST, port=port, log_level="warning")


if __name__ == "__main__":
    main()
