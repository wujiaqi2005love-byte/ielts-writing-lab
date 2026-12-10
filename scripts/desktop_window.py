"""Serve the local UI inside a native application window."""
import argparse
import os
import socket
import sys
import threading
import time

import uvicorn

from backend.main import app


def launch(data_dir):
    parser = argparse.ArgumentParser(description="IELTS Writing Lab")
    parser.add_argument("--port", type=int, choices=range(1024, 65536), metavar="PORT")
    parser.add_argument("--no-browser", "--headless", dest="headless", action="store_true")
    args = parser.parse_args([arg for arg in sys.argv[1:] if not arg.startswith("-psn_")])
    os.environ.setdefault("IELTS_DB", str(data_dir / "lab.sqlite3"))

    with socket.socket() as listener:
        ports = (args.port,) if args.port else range(8765, 8785)
        for port in ports:
            try:
                listener.bind(("127.0.0.1", port))
                break
            except OSError:
                continue
        else:
            parser.exit(1, "Unable to bind the local port. Try --port PORT.\n")
        server = uvicorn.Server(uvicorn.Config(app, loop="asyncio", http="h11", ws="none",
                                                 access_log=False, use_colors=False))
        if args.headless:
            server.run(sockets=[listener])
            return

        import webview

        worker = threading.Thread(target=server.run, kwargs={"sockets": [listener]}, daemon=True)
        worker.start()
        try:
            deadline = time.monotonic() + 15
            while not server.started and worker.is_alive() and time.monotonic() < deadline:
                time.sleep(0.05)
            if not server.started:
                raise RuntimeError("The local IELTS Writing Lab server could not start.")
            webview.settings["ALLOW_DOWNLOADS"] = True
            webview.create_window("IELTS Writing Lab · 雅思写作实验室", f"http://127.0.0.1:{port}",
                                  width=1320, height=900, min_size=(790, 590))
            webview.start(gui="edgechromium" if sys.platform == "win32" else "cocoa",
                          private_mode=False, storage_path=str(data_dir / "WebView"))
        finally:
            server.should_exit = True
            worker.join(timeout=5)
