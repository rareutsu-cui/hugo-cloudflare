#!/usr/bin/env python3
"""Install local theme overlays and the extension; never enable or reconfigure them."""
# SPDX-License-Identifier: GPL-3.0-or-later
import argparse
from datetime import datetime
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys

UUID = "next-panel-gaps@rareutsu"
THEME_NAME = "NeXT-Cinnamon"
SOURCE = Path(__file__).resolve().parent


def setting(key):
    result = subprocess.run(
        ["gsettings", "get", "org.cinnamon", key],
        text=True, capture_output=True, check=True,
    )
    import ast
    return ast.literal_eval(result.stdout.strip().removeprefix("@as "))


def install(base, home, bundle=SOURCE, runner=subprocess.run):
    if base.is_symlink():
        base = base.resolve()
    for relative in ("cinnamon/cinnamon.css", "gtk-3.0/gtk.css", "gtk-3.0/gtk.gresource"):
        if not (base / relative).is_file():
            raise ValueError(f"元テーマに必要なファイルがありません: {relative}")
    stamp = datetime.now().strftime("%Y%m%d-%H%M%S-%f")
    backup = home / ".local/share/next-cinnamon/backups" / stamp
    backup.mkdir(parents=True, exist_ok=False)
    targets = [
        home / ".themes" / THEME_NAME,
        home / ".local/share/cinnamon/extensions" / UUID,
    ]
    for target in targets:
        if target.is_symlink():
            raise ValueError(f"保存先がシンボリックリンクです。自動上書きしません: {target}")
        if target.exists() and not target.is_dir():
            raise ValueError(f"保存先がディレクトリではありません: {target}")
    for label, target in zip(("theme", "extension"), targets):
        if target.exists():
            shutil.copytree(target, backup / label, symlinks=True)
    dump = runner(["dconf", "dump", "/org/cinnamon/"],
                  capture_output=True, text=True, check=True)
    (backup / "cinnamon-settings.dconf").write_text(dump.stdout)

    # Stage every file first. Distribute only our overlays; the installed base
    # is read on the user's machine, with its own resources and notices intact.
    stage = backup / "staging"
    new_theme = stage / "theme"
    shutil.copytree(base, new_theme, symlinks=False)
    for name in ("gtk.css", "gtk-dark.css"):
        dest = new_theme / "gtk-3.0" / name
        if not dest.exists():
            continue
        with dest.open("a") as output:
            output.write("\n" + (bundle / "theme/gtk-overlay.css").read_text())
    with (new_theme / "cinnamon/cinnamon.css").open("a") as output:
        output.write("\n" + (bundle / "theme/cinnamon-overlay.css").read_text())
    (new_theme / "index.theme").write_text(
        "[Desktop Entry]\nType=X-GNOME-Metatheme\nName=NeXT-Cinnamon\n"
        "[X-GNOME-Metatheme]\nGtkTheme=NeXT-Cinnamon\n"
    )
    new_extension = stage / "extension"
    shutil.copytree(bundle / "extension", new_extension)
    installed = []
    try:
        for label, candidate, target in zip(("theme", "extension"),
                                            (new_theme, new_extension), targets):
            target.parent.mkdir(parents=True, exist_ok=True)
            installed.append((label, target))
            if target.exists():
                shutil.rmtree(target)
            shutil.copytree(candidate, target)
    except Exception:
        for label, target in reversed(installed):
            if target.exists():
                shutil.rmtree(target)
            if (backup / label).exists():
                shutil.copytree(backup / label, target, symlinks=True)
        raise
    shutil.rmtree(stage)
    return backup


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--base-theme", type=Path,
                        default=Path("/usr/share/themes/Yaru-cinnamon-dark"))
    args = parser.parse_args()
    if hasattr(os, "geteuid") and os.geteuid() == 0:
        sys.exit("sudoではなく、Cinnamonを利用しているユーザーで実行してください。")
    if os.environ.get("XDG_SESSION_TYPE") != "x11":
        sys.exit("検証対象はCinnamon 6.4のX11セッションです。変更せず終了します。")
    for command in ("cinnamon", "gsettings", "dconf"):
        if not shutil.which(command):
            sys.exit(f"必要なコマンドがありません: {command}")
    version = subprocess.check_output(["cinnamon", "--version"], text=True)
    if not any(part.startswith("6.4.") for part in version.split()):
        sys.exit("検証対象はCinnamon 6.4系です。変更せず終了します。")
    enabled = setting("enabled-extensions")
    if any(value.lstrip("!") == UUID for value in enabled):
        sys.exit("先にNeXT Panel Gapsを無効にしてください。変更せず終了します。")
    try:
        backup = install(args.base_theme, Path.home())
    except (OSError, ValueError, subprocess.CalledProcessError) as error:
        sys.exit(f"インストールできませんでした: {error}")
    print("インストール完了。テーマと拡張はまだ有効にしていません。")
    print("バックアップ:", backup)
    print("次はREADME.mdの『設定と有効化』を確認してください。")


if __name__ == "__main__":
    main()
