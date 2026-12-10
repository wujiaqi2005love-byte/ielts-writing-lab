"""Launch IELTS Writing Lab in a macOS application window."""
from pathlib import Path

from desktop_window import launch


if __name__ == "__main__":
    launch(Path.home() / "Library" / "Application Support" / "IELTS Writing Lab")
