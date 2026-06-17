#!/usr/bin/env python3
"""
Engramory index-size guard — a Claude Code PreToolUse hook.
Keeps the memory index (MEMORY.md) from growing past 200 lines / 25 KB.
"""
import json
import os
import sys


def _allow_silently():
    sys.exit(0)


def _emit(decision=None, reason=None, context=None):
    hso = {"hookEventName": "PreToolUse"}
    if decision is not None:
        hso["permissionDecision"] = decision
    if reason is not None:
        hso["permissionDecisionReason"] = reason
    if context is not None:
        hso["additionalContext"] = context
    print(json.dumps({"hookSpecificOutput": hso}))
    sys.exit(0)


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


def _bytes(text):
    return len(text.encode("utf-8"))


def _kb(n):
    return f"{n} B" if n < 1024 else f"{n / 1024:.1f} KB"


def _plural(n, word):
    return f"{n} {word}" if n == 1 else f"{n} {word}s"


def _apply_edits(current, edits):
    result = current
    for e in edits:
        old = e.get("old_string", "") or ""
        new = e.get("new_string", "") or ""
        if not old:
            continue
        if e.get("replace_all"):
            result = result.replace(old, new)
        elif result.count(old) == 1:
            result = result.replace(old, new, 1)
    return result


def main():
    data = json.loads(sys.stdin.read())

    tool = data.get("tool_name", "")
    ti = data.get("tool_input", {}) or {}
    file_path = ti.get("file_path", "") or ""
    if not file_path:
        _allow_silently()

    index_name = os.environ.get("ENGRAMORY_INDEX_NAME", "MEMORY.md")
    index_path = os.environ.get("ENGRAMORY_INDEX_PATH", "")

    if index_path:
        def _key(p):
            return os.path.normcase(os.path.realpath(p))
        if _key(file_path) != _key(index_path):
            _allow_silently()
    else:
        if os.path.basename(file_path).lower() != index_name.lower():
            _allow_silently()

    hard = _envint("ENGRAMORY_HARD", 200)
    warn = _envint("ENGRAMORY_WARN", 150)
    hard_b = _envint("ENGRAMORY_HARD_BYTES", 25600)
    warn_b = _envint("ENGRAMORY_WARN_BYTES", 20480)

    try:
        with open(file_path, "rb") as fh:
            raw = fh.read()
    except OSError:
        raw = b""
    current = raw.decode("utf-8", "replace")
    cur_lines = _lines(current)
    cur_bytes = len(raw)

    if tool == "Write":
        new_text = ti.get("content")
        if new_text is None:
            new_text = ti.get("file_text", "")
        result = new_text or ""
    elif tool in ("Edit", "MultiEdit"):
        edits = [ti] if tool == "Edit" else (ti.get("edits", []) or [])
        result = _apply_edits(current, edits)
    else:
        _allow_silently()

    p_lines = _lines(result)
    p_bytes = _bytes(result)

    over_hard = p_lines > hard or p_bytes > hard_b
    over_warn = p_lines > warn or p_bytes > warn_b
    worsens_cap = ((p_lines > hard and p_lines > cur_lines)
                   or (p_bytes > hard_b and p_bytes > cur_bytes))

    size = f"{_plural(p_lines, 'line')} / {_kb(p_bytes)}"
    caps = f"{hard} lines / {_kb(hard_b)}"

    if worsens_cap:
        _emit(
            "deny",
            reason=(
                f"Engramory: this edit would GROW the memory index to {size}, past the "
                f"host's load window (cap {caps}). Compact first (pointer-ify / merge / "
                f"archive). Shrinking edits ARE allowed."
            ),
        )
    elif over_hard:
        _emit(
            context=(
                f"Engramory: index will be {size}, still over cap but shrinking. "
                f"Keep compacting until at or under {caps}."
            ),
        )
    elif over_warn:
        _emit(
            context=(
                f"Engramory: index will be {size} — getting long (caps {caps}). "
                f"Plan a compaction pass soon."
            ),
        )
    else:
        _allow_silently()


if __name__ == "__main__":
    try:
        main()
    except SystemExit:
        raise
    except Exception:
        sys.exit(0)
