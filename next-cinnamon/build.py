#!/usr/bin/env python3
# SPDX-License-Identifier: GPL-3.0-or-later
"""Build a deterministic source/installer archive and a static Pages directory."""
from pathlib import Path
import hashlib
import shutil
import zipfile

ROOT = Path(__file__).resolve().parent
NAME = "next-cinnamon-v13"


def build():
    output = ROOT / "site/downloads"
    output.mkdir(parents=True, exist_ok=True)
    archive = output / (NAME + ".zip")
    sources = [ROOT / name for name in ("install.py", "README.md", "LICENSE", "ARTWORK.md")]
    for name in ("extension", "theme"):
        sources.extend(path for path in (ROOT / name).rglob("*") if path.is_file())
    with zipfile.ZipFile(archive, "w", zipfile.ZIP_DEFLATED) as bundle:
        for path in sorted(sources):
            info = zipfile.ZipInfo(NAME + "/" + path.relative_to(ROOT).as_posix(),
                                   date_time=(2026, 12, 18, 0, 0, 0))
            info.external_attr = 0o100644 << 16
            info.compress_type = zipfile.ZIP_DEFLATED
            bundle.writestr(info, path.read_bytes())
    for name in ("README.md", "LICENSE", "ARTWORK.md"):
        shutil.copyfile(ROOT / name, output / name)
    records = []
    for path, label in [(archive, archive.name),
                        (ROOT / "site/assets/next-raccoon-graphite.png",
                         "../assets/next-raccoon-graphite.png")]:
        records.append(hashlib.sha256(path.read_bytes()).hexdigest() + "  " + label)
    (output / "SHA256SUMS").write_text("\n".join(records) + "\n")
    print("Built", archive.name)


if __name__ == "__main__":
    build()
