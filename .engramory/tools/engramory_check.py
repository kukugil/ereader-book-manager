#!/usr/bin/env python3
"""
engramory_check — portable index-size check.

    python tools/engramory_check.py <path-to-MEMORY.md>

Exit code: 0 = OK, 1 = WARN, 2 = OVER.
"""
import os
import sys


def _envint(name, default):
    raw = os.environ.get(name)
    if raw is None:
        return default
    try:
        val = int(raw.strip())
    except (TypeError, ValueError):
        return default
    return val if val > 0 else default


def _lines(text):
    if not text:
        return 0
    return text.count("\n") + (0 if text.endswith("\n") else 1)


def _kb(n):
    return f"{n} B" if n < 1024 else f"{n / 1024:.1f} KB"


def main(argv):
    try:
        sys.stdout.reconfigure(errors="backslashreplace")
    except (AttributeError, ValueError, OSError):
        pass
    if any(a in ("-h", "--help") for a in argv[1:]):
        print((__doc__ or "").strip())
        return 0
    if len(argv) < 2:
        print("usage: engramory_check.py <path-to-index (MEMORY.md)>")
        return 64
    path = argv[1]
    hard = _envint("ENGRAMORY_HARD", 200)
    warn = _envint("ENGRAMORY_WARN", 150)
    hard_b = _envint("ENGRAMORY_HARD_BYTES", 25600)
    warn_b = _envint("ENGRAMORY_WARN_BYTES", 20480)
    try:
        with open(path, "rb") as fh:
            raw = fh.read()
    except OSError as e:
        print(f"engramory: cannot read {path}: {e}")
        return 66
    text = raw.decode("utf-8", "replace")
    lines, nbytes = _lines(text), len(raw)
    size = f"{lines} lines / {_kb(nbytes)}"
    caps = f"{hard} lines / {hard_b // 1024} KB"
    if lines > hard or nbytes > hard_b:
        print(f"OVER: index is {size} — over cap {caps}.")
        return 2
    if lines > warn or nbytes > warn_b:
        print(f"WARN: index is {size} — over warn limit.")
        return 1
    print(f"OK: index is {size} (cap {caps}).")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
