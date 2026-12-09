"""Start the bundled macOS app with a lightweight status window and per-user storage."""

import argparse
import json
import os
from pathlib import Path
import socket
import sys
import threading
import time
import urllib.request
import webbrowser

import uvicorn

from backend.main import app


def already_running(port: int) -> bool:
    try:
        with urllib.request.urlopen(f"http://127.0.0.1:{port}/api/health", timeout=0.8) as resp:
            data = json.loads(resp.read().decode("utf-8"))
            return data.get("app") == "ielts-writing-lab"
    except Exception:
        return False


def open_when_ready(server: uvicorn.Server, address: str) -> None:
    for _ in range(150):
        if server.started:
            webbrowser.open(address)
            return
        time.sleep(0.1)


def run_status_window(server: uvicorn.Server, thread: threading.Thread, address: str, db_path: Path) -> bool:
    try:
        import tkinter as tk
    except Exception:
        return False

    try:
        root = tk.Tk()
    except Exception:
        return False

    root.title("IELTS Writing Lab · 雅思写作实验室")
    root.geometry("430x210")
    root.resizable(False, False)
    root.configure(bg="#f6f7fb")

    frame = tk.Frame(root, bg="#f6f7fb", padx=22, pady=18)
    frame.pack(fill="both", expand=True)

    tk.Label(
        frame, text="IELTS Writing Lab 正在本机运行",
        font=("PingFang SC", 15, "bold"), fg="#172142", bg="#f6f7fb", anchor="w",
    ).pack(fill="x")
    tk.Label(
        frame, text=f"访问地址：{address}",
        font=("SF Pro Text", 12), fg="#454ad4", bg="#f6f7fb", anchor="w", pady=6,
    ).pack(fill="x")
    tk.Label(
        frame, text=f"数据位置：{db_path.parent}",
        font=("PingFang SC", 11), fg="#616b84", bg="#f6f7fb", anchor="w", wraplength=386, justify="left",
    ).pack(fill="x")

    buttons = tk.Frame(frame, bg="#f6f7fb", pady=14)
    buttons.pack(fill="x")

    stopping = False

    def stop_and_quit(*_args) -> None:
        nonlocal stopping
        if stopping:
            return
        stopping = True
        server.should_exit = True
        thread.join(timeout=2.5)
        try:
            root.destroy()
        except Exception:
            pass

    tk.Button(
        buttons, text="在浏览器中打开", command=lambda: webbrowser.open(address),
        padx=12, pady=5,
    ).pack(side="left")
    tk.Button(
        buttons, text="停止并退出", command=stop_and_quit,
        padx=12, pady=5,
    ).pack(side="right")

    root.protocol("WM_DELETE_WINDOW", stop_and_quit)
    try:
        root.createcommand("::tk::mac::Quit", stop_and_quit)
    except Exception:
        pass

    def poll_server() -> None:
        if not thread.is_alive():
            try:
                root.destroy()
            except Exception:
                pass
            return
        root.after(400, poll_server)

    root.after(400, poll_server)
    root.mainloop()
    server.should_exit = True
    thread.join(timeout=2.5)
    return True


def main() -> None:
    parser = argparse.ArgumentParser(description="IELTS Writing Lab")
    parser.add_argument("--port", type=int, choices=range(1024, 65536), metavar="PORT")
    parser.add_argument("--no-browser", action="store_true")
    clean_args = [arg for arg in sys.argv[1:] if not arg.startswith("-psn_")]
    options = parser.parse_args(clean_args)

    if options.port is None and already_running(8765):
        if not options.no_browser:
            webbrowser.open("http://127.0.0.1:8765")
        return

    support_dir = Path.home() / "Library" / "Application Support" / "IELTS Writing Lab"
    db_path = Path(os.environ.setdefault("IELTS_DB", str(support_dir / "lab.sqlite3")))

    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as listener:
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
        config = uvicorn.Config(
            app, loop="asyncio", http="h11", ws="none", lifespan="on",
            access_log=False, use_colors=False,
        )
        server = uvicorn.Server(config)
        print(f"IELTS Writing Lab  |  {address}", flush=True)

        if not options.no_browser:
            threading.Thread(target=open_when_ready, args=(server, address), daemon=True).start()
            server_thread = threading.Thread(target=server.run, kwargs={"sockets": [listener]}, daemon=True)
            server_thread.start()
            if run_status_window(server, server_thread, address, db_path):
                if not server.started:
                    raise SystemExit(1)
                return
            server_thread.join()
        else:
            server.run(sockets=[listener])

        if not server.started:
            raise SystemExit(1)


if __name__ == "__main__":
    main()
