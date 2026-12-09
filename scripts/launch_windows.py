"""Start the bundled Windows app, with bundled assets and per-user storage."""

import argparse
import os
from pathlib import Path
import socket
import threading
import time
import webbrowser

import uvicorn

from backend.main import app


def open_when_ready(server, address):
    for _ in range(150):
        if server.started:
            webbrowser.open(address)
            return
        time.sleep(0.1)


def main():
    parser = argparse.ArgumentParser(description="IELTS Writing Lab")
    parser.add_argument("--port", type=int, choices=range(1024, 65536), metavar="PORT")
    parser.add_argument("--no-browser", action="store_true")
    options = parser.parse_args()

    home = Path(os.environ.get("LOCALAPPDATA", Path.home() / "AppData" / "Local"))
    os.environ.setdefault("IELTS_DB", str(home / "IELTS Writing Lab" / "lab.sqlite3"))

    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as listener:
        # A bound socket reserves the selected port until the app has started.
        ports = (options.port,) if options.port else range(8765, 8785)
        for port in ports:
            try:
                listener.bind(("127.0.0.1", port))
                break
            except OSError:
                continue
        else:
            parser.exit(1, "Unable to bind the requested local port. Try --port PORT.\n")
        address = f"http://127.0.0.1:{port}"
        config = uvicorn.Config(app, loop="asyncio", http="h11", ws="none", lifespan="on",
                                access_log=False, use_colors=False)
        server = uvicorn.Server(config)
        print(f"IELTS Writing Lab  |  {address}", flush=True)
        print("Keep this window open. Press Ctrl+C to stop.", flush=True)
        if not options.no_browser:
            threading.Thread(target=open_when_ready, args=(server, address), daemon=True).start()
        server.run(sockets=[listener])
        if not server.started:
            raise SystemExit(1)


if __name__ == "__main__":
    main()
