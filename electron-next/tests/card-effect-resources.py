"""Exercise the actual packaging gate with missing/invalid mapped assets."""
import copy
import json
from pathlib import Path
import sys
import tempfile
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "scripts"))
from package_release import validate_card_effect_resources, validate_card_theme_resources

ROOT = Path(__file__).resolve().parents[2]


class Resources(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.root = Path(self.temp.name)
        self.mapping = json.loads((ROOT / "electron-next/release-files.json").read_text(encoding="utf-8-sig"))
        self.mapping["files"] = [e for e in self.mapping["files"] if e["target"].startswith("card-effects/")]
        for e in self.mapping["files"]:
            destination = self.root / e["source"]
            destination.parent.mkdir(parents=True, exist_ok=True)
            destination.write_bytes((ROOT / e["source"]).read_bytes())
        self.roots = {"repo": self.root}
        self.manifest = self.root / "electron-next/resources/card-effects/ming-domain/manifest.json"

    def validate(self):
        validate_card_effect_resources(self.mapping, self.roots)

    def test_good(self):
        self.validate()

    def test_bad_fields(self):
        original = self.manifest.read_text(encoding="utf8")
        for key, value in [("file", "../outside.png"), ("width", 1400), ("frameCount", 72),
                           ("columns", 9), ("rows", True), ("durationMs", 0), ("sha256", "0" * 64),
                           ("layout", {}), ("schemaVersion", 2), ("source", {})]:
            with self.subTest(key=key):
                data = json.loads(original)
                data[key] = value
                self.manifest.write_text(json.dumps(data), encoding="utf8")
                with self.assertRaises(ValueError):
                    self.validate()

    def test_missing_mapping(self):
        self.mapping["files"].pop()
        with self.assertRaises(ValueError):
            self.validate()

    def test_missing_manifest_mapping(self):
        self.mapping["files"].pop(0)
        with self.assertRaises(ValueError):
            self.validate()

    def test_missing_png(self):
        (self.root / self.mapping["files"][1]["source"]).unlink()
        with self.assertRaises(FileNotFoundError):
            self.validate()

    def test_bad_png(self):
        (self.root / self.mapping["files"][1]["source"]).write_bytes(b"bad png")
        with self.assertRaises(ValueError):
            self.validate()

    def test_tarot_unchanged(self):
        mapping = json.loads((ROOT / "electron-next/release-files.json").read_text(encoding="utf-8-sig"))
        validate_card_theme_resources(mapping, {"repo": ROOT})


if __name__ == "__main__":
    unittest.main()
