"""Render user flows from src/*.mmd to PNG (same look for every flow).

Usage (from any folder):  python render_flow.py            -> renders every src/*.mmd
                          python render_flow.py 09-money   -> renders only those slugs
Each .mmd starts with two comment lines, then a Mermaid flowchart that uses the shared classes:
  %% title: 9. Money: expenses, receipts and the monthly report
  %% sub: One line saying what this flow covers.
  flowchart TD
  A(["Start"]):::start --> B["Screen name"]:::screen -- "Button label" --> C{"Decision?"}:::decision
Classes: start, screen, decision, system (server does it), approval (waits for approval / alert / confirm), danger (error), endn (end).
Needs Google Chrome and Pillow (pip install pillow).
"""
import pathlib
import subprocess
import tempfile
from pathlib import Path
import sys

import flowlib as fl

ROOT = pathlib.Path(__file__).resolve().parent.parent
SRC, OUT, TOOLS = ROOT / "src", ROOT, pathlib.Path(__file__).resolve().parent


def render(mmd: pathlib.Path) -> None:
    lines = mmd.read_text(encoding="utf-8").splitlines()
    meta = {k: v for k, v in (l[2:].strip().split(":", 1) for l in lines if l.startswith("%%") and ":" in l)}
    code = "\n".join(l for l in lines if not l.startswith("%%")).strip()
    page = TOOLS / f"_{mmd.stem}.html"
    page.write_text(fl.HTML.format(title=meta.get("title", mmd.stem).strip(), sub=meta.get("sub", "").strip(), code=code,
                                   classes=fl.CLASSES.strip()), encoding="utf-8")
    png = OUT / f"{mmd.stem}.png"
    subprocess.run([fl.CHROME, "--headless=new", "--disable-gpu", "--hide-scrollbars", "--force-device-scale-factor=1.5",
                    "--window-size=4200,4200", "--virtual-time-budget=15000", f"--user-data-dir={Path(tempfile.gettempdir()) / 'steer-flow-chrome'}",
                    f"--screenshot={png}", page.as_uri()], capture_output=True, timeout=180)
    fl.crop(png)
    page.unlink(missing_ok=True)
    print(mmd.stem, fl.Image.open(png).size)


if __name__ == "__main__":
    only = set(sys.argv[1:])
    for f in sorted(SRC.glob("*.mmd")):
        if not only or f.stem in only:
            render(f)
