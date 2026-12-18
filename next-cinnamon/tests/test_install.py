import importlib.util
from pathlib import Path
import subprocess
import tempfile
import unittest
from unittest.mock import patch

ROOT = Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location("installer", ROOT / "install.py")
installer = importlib.util.module_from_spec(spec)
spec.loader.exec_module(installer)


class InstallTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.home = Path(self.temp.name) / "home"
        self.home.mkdir()
        self.base = Path(self.temp.name) / "base"
        for name, content in {
            "cinnamon/cinnamon.css": "/* original panel */",
            "gtk-3.0/gtk.css": "/* original gtk */",
            "gtk-3.0/gtk-dark.css": "/* original dark */",
            "gtk-3.0/gtk.gresource": "resource placeholder",
        }.items():
            path = self.base / name
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_text(content)
        self.theme = self.home / ".themes/NeXT-Cinnamon"
        self.extension = self.home / ".local/share/cinnamon/extensions" / installer.UUID

    @staticmethod
    def runner(*args, **kwargs):
        return subprocess.CompletedProcess(args[0], 0, "[test]\nvalue=true\n", "")

    def test_backup_and_complete_local_theme(self):
        self.theme.mkdir(parents=True)
        (self.theme / "old.txt").write_text("old theme")
        self.extension.mkdir(parents=True)
        (self.extension / "old.txt").write_text("old extension")
        backup = installer.install(self.base, self.home, runner=self.runner)
        self.assertEqual((backup / "theme/old.txt").read_text(), "old theme")
        self.assertEqual((backup / "extension/old.txt").read_text(), "old extension")
        self.assertTrue((self.theme / "gtk-3.0/gtk.gresource").is_file())
        self.assertIn("#245a81", (self.theme / "gtk-3.0/gtk.css").read_text())
        self.assertIn("/* original gtk */", (self.theme / "gtk-3.0/gtk.css").read_text())
        self.assertEqual(len(list((self.extension / "icons").glob("*.svg"))), 3)
        self.assertFalse((backup / "staging").exists())

    def test_missing_base_does_not_overwrite(self):
        self.theme.mkdir(parents=True)
        (self.theme / "old.txt").write_text("keep")
        (self.base / "gtk-3.0/gtk.gresource").unlink()
        with self.assertRaises(ValueError):
            installer.install(self.base, self.home, runner=self.runner)
        self.assertEqual((self.theme / "old.txt").read_text(), "keep")

    def test_second_target_failure_restores_both(self):
        for target in (self.theme, self.extension):
            target.mkdir(parents=True)
            (target / "old.txt").write_text("keep")
        copytree = installer.shutil.copytree
        failed = False

        def fail_new_extension(source, target, *args, **kwargs):
            nonlocal failed
            if Path(target) == self.extension and Path(source).parent.name == "staging" and not failed:
                failed = True
                raise OSError("simulated write failure")
            return copytree(source, target, *args, **kwargs)

        with patch.object(installer.shutil, "copytree", side_effect=fail_new_extension):
            with self.assertRaises(OSError):
                installer.install(self.base, self.home, runner=self.runner)
        for target in (self.theme, self.extension):
            self.assertEqual((target / "old.txt").read_text(), "keep")


if __name__ == "__main__":
    unittest.main()
