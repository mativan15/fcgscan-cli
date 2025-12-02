#!/usr/bin/env python3
"""Concatenate all files under RC6/tests into one .txt with clear file boundaries."""

from __future__ import annotations

from pathlib import Path

ROOT = Path(__file__).resolve().parent
TESTS_DIR = ROOT / "tests"
OUTPUT = ROOT / "tests_bundle.txt"
SEP = "=" * 72


def main() -> None:
    if not TESTS_DIR.is_dir():
        raise SystemExit(f"Missing tests directory: {TESTS_DIR}")

    files = sorted(p for p in TESTS_DIR.rglob("*") if p.is_file())
    if not files:
        raise SystemExit(f"No files under {TESTS_DIR}")

    parts: list[str] = []
    for path in files:
        rel = path.relative_to(ROOT).as_posix()
        parts.extend([SEP, f" FILE: {rel} ", SEP, ""])
        text = path.read_text(encoding="utf-8", errors="replace")
        parts.append(text if text.endswith("\n") else text + "\n")
        parts.append("")

    OUTPUT.write_text("\n".join(parts), encoding="utf-8")
    print(f"Wrote {OUTPUT} ({len(files)} file(s))")


if __name__ == "__main__":
    main()
