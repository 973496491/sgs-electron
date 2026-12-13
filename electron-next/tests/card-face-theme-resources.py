"""Exercise the real build gate for ggbond shared references, missing PNGs and missing mappings."""
import copy, json, sys, tempfile, unittest
from pathlib import Path
from unittest.mock import patch
sys.path.insert(0, str(Path(__file__).resolve().parents[1]/'scripts'))
import package_release as pack
ROOT=Path(__file__).resolve().parents[2]
class Resources(unittest.TestCase):
    def setUp(self):
        self.temp=tempfile.TemporaryDirectory();self.addCleanup(self.temp.cleanup)
        self.root=Path(self.temp.name);self.project=self.root/'electron-next';self.project.mkdir()
        self.mapping=json.loads((ROOT/'electron-next/release-files.json').read_text('utf-8-sig'))
        self.mapping['files']=[e for e in self.mapping['files'] if e['target'].startswith('card-themes/ggbond/')]
        self.mapping['packageFiles']=[]
        for e in self.mapping['files']:
            p=self.root/e['source'];p.parent.mkdir(parents=True,exist_ok=True);p.write_bytes((ROOT/e['source']).read_bytes())
        self.manifest=self.root/'electron-next/resources/card-themes/ggbond/manifest.json'
    def gate(self):
        pack.validate_card_theme_resources(self.mapping,{'repo':self.root})
    def build(self):
        (self.project/'release-files.json').write_text(json.dumps(self.mapping),'utf8')
        with patch.object(pack,'PROJECT_ROOT',self.project):
            return pack.build_release(self.root/'candidate',self.root/'userData','python','1.0.24')
    def test_shared_paths_empty_symbols(self):
        self.gate();m=json.loads(self.manifest.read_text('utf8'))
        self.assertEqual(len(self.mapping['files']),45);self.assertEqual(m['ranks'],{});self.assertEqual(m['suits'],{})
        self.assertEqual(len(set(p for v in m['faces'].values() for p in v.values())),44)
    def test_missing_mapping_rejects_build(self):
        self.mapping['files'].pop(0)
        with self.assertRaisesRegex(ValueError,'missing from release-files'):self.build()
    def test_missing_png_rejects_build(self):
        (self.root/self.mapping['files'][0]['source']).unlink()
        with self.assertRaisesRegex(ValueError,'Mapped source is missing'):self.build()
    def test_wrong_id(self):
        m=json.loads(self.manifest.read_text('utf8'));m['id']='tarot';self.manifest.write_text(json.dumps(m),'utf8')
        with self.assertRaisesRegex(ValueError,'id does not match'):self.gate()
    def test_missing_manifest_mapping(self):
        self.mapping['files']=[e for e in self.mapping['files'] if not e['target'].endswith('manifest.json')]
        with self.assertRaisesRegex(ValueError,'manifest missing'):self.build()
if __name__=='__main__':unittest.main()
