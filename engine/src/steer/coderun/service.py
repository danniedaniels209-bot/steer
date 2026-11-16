"""Runs agent-written Python in a separate process with a time limit, no network and a
whitelist of safe standard-library modules. Used for exact maths, statistics, CSV and date work.

This is a sandbox for MISTAKES, not for hostile code: in-process patches are not a security boundary.
STEER_CODERUN_MODE=off disables the tool. For untrusted multi-tenant use, run this behind a container or WASM
(Pyodide) boundary. The interface stays the same.
"""

from __future__ import annotations

import asyncio
import json
import sys
import tempfile
import textwrap
from dataclasses import dataclass
from pathlib import Path

MAX_PARENT_BYTES = 512 * 1024  # hard cap on what the server reads back from the sandbox

ALLOWED_MODULES = sorted(
    {
        "math", "statistics", "decimal", "fractions", "random", "datetime", "calendar", "time",
        "json", "csv", "re", "string", "textwrap", "itertools", "functools", "collections", "operator",
        "heapq", "bisect", "dataclasses", "typing", "enum", "copy", "pprint", "io", "numbers", "uuid",
        "hashlib", "base64", "difflib", "unicodedata", "html", "struct", "array", "abc",
    }
)

RUNNER = r'''
import sys, json, builtins, io, contextlib, os
ALLOWED = set(json.loads(sys.argv[1]))
INPUT = json.loads(sys.argv[2]) if len(sys.argv) > 2 else None
_real_import = builtins.__import__
def _from_agent():
    # The frame that called __import__ (frame 0 = this helper, 1 = _guarded, 2 = the caller).
    try:
        return sys._getframe(2).f_code.co_filename == "<agent>"
    except ValueError:
        return False
def _guarded(name, globals=None, locals=None, fromlist=(), level=0, _real_import=_real_import):
    root = name.split(".")[0]
    # Police imports written directly in agent code (checked via the real caller frame, not spoofable globals).
    # The stdlib's own internal imports pass; agent code cannot reach importlib because it is not whitelisted.
    if level == 0 and root not in ALLOWED and _from_agent():
        raise ImportError(f"module '{root}' is not allowed. Allowed: {', '.join(sorted(ALLOWED))}")
    return _real_import(name, globals, locals, fromlist, level)
builtins.__import__ = _guarded
del _real_import  # no longer reachable through __import__.__globals__
def _no_open(*a, **k):
    raise PermissionError("file access is not allowed in the code runner")
builtins.open = _no_open
io.open = _no_open
io.FileIO = _no_open
for _n in ("open", "fdopen", "listdir", "scandir", "walk", "mkdir", "makedirs", "startfile", "getenv", "environ"):
    if hasattr(os, _n):
        setattr(os, _n, _no_open if _n != "environ" else {})
for _n in ("input", "breakpoint", "exit", "quit", "help"):
    if hasattr(builtins, _n):
        delattr(builtins, _n)
for _n in ("system", "popen", "spawnl", "spawnv", "execv", "execl", "fork", "remove", "unlink", "rmdir", "rename", "chmod"):
    if hasattr(os, _n):
        setattr(os, _n, _no_open)
code = sys.stdin.read()
class _Capped(io.TextIOBase):
    """Keeps at most LIMIT characters of output; anything beyond is dropped, never buffered."""
    LIMIT = 20000
    def __init__(self):
        self.parts = []; self.size = 0; self.dropped = 0
    def writable(self):
        return True
    def write(self, s):
        s = str(s)
        room = self.LIMIT - self.size
        if room > 0:
            self.parts.append(s[:room]); self.size += min(len(s), room)
        self.dropped += max(0, len(s) - max(room, 0))
        return len(s)
    def getvalue(self):
        v = "".join(self.parts)
        return v + ((chr(10) + f"[output truncated: {self.dropped} more characters]") if self.dropped else "")
out = _Capped()
ns = {"__name__": "__main__", "INPUT": INPUT, "result": None}
status = "ok"; error = None
with contextlib.redirect_stdout(out), contextlib.redirect_stderr(out):
    try:
        exec(compile(code, "<agent>", "exec"), ns)  # noqa
    except BaseException as e:  # noqa
        status = "error"; error = f"{type(e).__name__}: {e}"
res = ns.get("result")
try:
    enc = json.dumps(res)
except Exception:
    res = repr(res)[:20000]; enc = json.dumps(res)
if len(enc) > 100000:
    res = None
    if status == "ok":
        status = "error"; error = "result is too large (over 100,000 characters); return a summary instead"
sys.__stdout__.write(json.dumps({"status": status, "error": error, "stdout": out.getvalue(), "result": res}))
'''


@dataclass
class RunOutput:
    status: str
    stdout: str
    result: object
    error: str | None
    duration_ms: int

    def to_dict(self) -> dict:
        return {"status": self.status, "stdout": self.stdout, "result": self.result, "error": self.error, "duration_ms": self.duration_ms}


class CodeRunner:
    def __init__(self, timeout_s: float = 10.0, max_output: int = 20000) -> None:
        self.timeout_s = timeout_s
        self.max_output = max_output
        self._runner_path: Path | None = None

    def _runner(self) -> Path:
        if self._runner_path is None or not self._runner_path.exists():
            d = Path(tempfile.gettempdir()) / "steer-coderun"
            d.mkdir(exist_ok=True)
            p = d / "runner.py"
            if not p.exists() or p.read_text(encoding="utf-8") != RUNNER:
                p.write_text(RUNNER, encoding="utf-8")
            self._runner_path = p
        return self._runner_path

    async def run(self, code: str, input_data: object = None) -> RunOutput:
        code = textwrap.dedent(code)
        loop = asyncio.get_running_loop()
        started = loop.time()
        proc = await asyncio.create_subprocess_exec(
            sys.executable, "-I", "-S", str(self._runner()), json.dumps(ALLOWED_MODULES), json.dumps(input_data),
            stdin=asyncio.subprocess.PIPE, stdout=asyncio.subprocess.PIPE, stderr=asyncio.subprocess.PIPE,
        )
        async def capped_read(stream, cap: int) -> bytes:
            buf = bytearray()
            while True:
                chunk = await stream.read(65536)
                if not chunk:
                    return bytes(buf)
                buf += chunk
                if len(buf) > cap:
                    raise OverflowError
        try:
            proc.stdin.write(code.encode())
            await proc.stdin.drain()
            proc.stdin.close()
        except (BrokenPipeError, ConnectionResetError):
            pass  # the runner exited early; its output explains why
        try:
            out, err, _ = await asyncio.wait_for(
                asyncio.gather(capped_read(proc.stdout, MAX_PARENT_BYTES), capped_read(proc.stderr, 64 * 1024), proc.wait()),
                timeout=self.timeout_s,
            )
        except asyncio.TimeoutError:
            proc.kill()
            await proc.wait()
            return RunOutput("timeout", "", None, f"code ran longer than {self.timeout_s:.0f}s and was stopped", int((loop.time() - started) * 1000))
        except OverflowError:
            proc.kill()
            await proc.wait()
            return RunOutput("error", "", None, "output exceeded the size limit and the program was stopped", int((loop.time() - started) * 1000))
        ms = int((loop.time() - started) * 1000)
        try:
            data = json.loads(out.decode("utf-8", errors="replace").strip().splitlines()[-1])
        except (ValueError, IndexError):
            return RunOutput("error", out.decode(errors="replace")[-self.max_output:], None, err.decode(errors="replace")[-2000:] or "runner crashed", ms)
        return RunOutput(data["status"], data["stdout"][-self.max_output:], data["result"], data["error"], ms)
