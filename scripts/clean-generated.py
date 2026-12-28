#!/usr/bin/env python3
"""Remove only reproducible local build/review output; never application data."""
import argparse
import os
from pathlib import Path
import shutil

ROOT = Path(__file__).resolve().parents[1]
parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("--apply", action="store_true", help="Delete the listed generated files")
parser.add_argument("--builds", action="store_true", help="Also remove .next; stop a local dev server first")
args = parser.parse_args()
targets = [ROOT / "frontend/.next-review", ROOT / "frontend/.ui-review", ROOT / "frontend/tsconfig.tsbuildinfo"]
if args.builds:
    targets.append(ROOT / "frontend/.next")
targets.extend((ROOT / "backend/app").rglob("__pycache__"))
targets.extend((ROOT / "backend/tests").rglob("__pycache__"))
targets.extend((ROOT / "scripts").rglob("__pycache__"))


def size(path):
    if path.is_symlink() or path.is_file():
        return path.lstat().st_size
    return sum((Path(folder) / name).lstat().st_size for folder, _, files in os.walk(path) for name in files)


total = 0
for path in targets:
    if not path.exists() and not path.is_symlink():
        continue
    count = size(path)
    total += count
    print(f"{'Removed' if args.apply else 'Would remove'} {path.relative_to(ROOT)} ({count / 1024**2:.1f} MiB)")
    if args.apply:
        if path.is_dir() and not path.is_symlink():
            shutil.rmtree(path)
        else:
            path.unlink()
print(f"Total: {total / 1024**2:.1f} MiB")
