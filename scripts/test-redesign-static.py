#!/usr/bin/env python3
"""Dependency-free baseline regressions; not a substitute for live OpenAPI or E2E."""
import importlib.util
import json
import re
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location('redesign_inventory', ROOT/'scripts/redesign-inventory.py')
module = importlib.util.module_from_spec(spec)
spec.loader.exec_module(module)
BASELINE = json.loads((ROOT/'scripts/fixtures/redesign-baseline.json').read_text())


def contrast(a,b):
    def luminance(rgb):
        vals = [v/255 for v in rgb]
        vals = [v/12.92 if v <= .04045 else ((v+.055)/1.055)**2.4 for v in vals]
        return sum(x*y for x,y in zip(vals, (.2126,.7152,.0722)))
    a,b=sorted([luminance(a),luminance(b)])
    return (b+.05)/(a+.05)


class RedesignStaticTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.current = module.inventory()

    def test_web_routes_preserved(self):
        self.assertEqual(self.current['web'],BASELINE['web'])

    def test_web_only_project_scope(self):
        self.assertFalse((ROOT/'mobile').exists())
        self.assertFalse((ROOT/'scripts/plan-mobile-security-updates.sh').exists())

    def test_backend_route_declarations_preserved(self):
        self.assertEqual(self.current['endpoints'],BASELINE['endpoints'])

    def test_protected_api_auth_sync_and_backend_sources_unchanged(self):
        # Original backend and web API/lock hashes are preserved verbatim.
        self.assertEqual(self.current['protected_sha256'], BASELINE['protected_sha256'])

    def test_web_theme_contrast(self):
        base=(ROOT/'frontend/src/app/globals.css').read_text(encoding='utf-8-sig')
        new=(ROOT/'frontend/src/app/redesign.css').read_text()
        dark=new.split('@media (prefers-color-scheme: dark)',1)[1].split('/* Public surfaces',1)[0]
        for name, css in [('light',base),('dark',dark)]:
            colors={k:tuple(map(int,v.split())) for k,v in re.findall(r'--([\w-]+)-rgb:\s*(\d+ \d+ \d+)\s*;',css)}
            for fg,bg in [('ink','bg'),('ink','panel'),('muted','panel'),('brand','panel'),('on-accent','brand'),('danger','panel'),('warn','panel'),('success','panel')]:
                with self.subTest(theme=name,fg=fg,bg=bg):
                    self.assertGreaterEqual(contrast(colors[fg],colors[bg]),4.5)

    def test_css_import_and_system_theme_configuration(self):
        layout=(ROOT/'frontend/src/app/layout.tsx').read_text()
        self.assertIn('import "./redesign.css";',layout)
        self.assertIn('prefers-color-scheme: dark', (ROOT/'frontend/src/app/redesign.css').read_text())


if __name__=='__main__':
    unittest.main(verbosity=2)
