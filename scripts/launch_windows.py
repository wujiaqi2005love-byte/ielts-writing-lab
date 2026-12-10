"""Launch IELTS Writing Lab in a Windows application window."""
import os
from pathlib import Path

from desktop_window import launch


if __name__ == "__main__":
    local = Path(os.environ.get("LOCALAPPDATA", Path.home() / "AppData" / "Local"))
    launch(local / "IELTS Writing Lab")
