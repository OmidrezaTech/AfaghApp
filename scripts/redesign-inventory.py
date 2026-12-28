#!/usr/bin/env python3
"""Static route/API inventory. No imports of server modules or environment secrets."""
import ast
import hashlib
import json
import subprocess
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


def sha(rel):
    return hashlib.sha256((ROOT / rel).read_bytes()).hexdigest()


def routes():
    web = []
    for file in sorted((ROOT / 'frontend/src/app').rglob('page.tsx')):
        rel = file.relative_to(ROOT).as_posix()
        parts = file.parent.relative_to(ROOT / 'frontend/src/app').parts
        route = '/' + '/'.join(parts)
        web.append({'route': route, 'file': rel})
    return web


def endpoints():
    result = []
    for file in sorted((ROOT / 'backend/app/routers').glob('*.py')):
        tree = ast.parse(file.read_text())
        prefix = ''
        for node in ast.walk(tree):
            if isinstance(node, ast.Call) and isinstance(node.func, ast.Name) and node.func.id == 'APIRouter':
                prefix = next((x.value.value for x in node.keywords if x.arg == 'prefix' and isinstance(x.value, ast.Constant)), '')
        for node in ast.walk(tree):
            if not isinstance(node, (ast.FunctionDef, ast.AsyncFunctionDef)):
                continue
            for dec in node.decorator_list:
                if isinstance(dec, ast.Call) and isinstance(dec.func, ast.Attribute) and dec.func.attr in {'get', 'post', 'put', 'patch', 'delete', 'head', 'options', 'websocket'} and isinstance(dec.func.value, ast.Name) and dec.func.value.id == 'router' and dec.args and isinstance(dec.args[0], ast.Constant):
                    result.append({'method': dec.func.attr.upper(), 'path': prefix + dec.args[0].value, 'handler': node.name, 'file': file.relative_to(ROOT).as_posix()})
    return sorted(result, key=lambda x: (x['path'], x['method']))


def inventory():
    web = routes()
    protected = [p.relative_to(ROOT).as_posix() for p in (ROOT/'backend/app').rglob('*.py')]
    protected += ['frontend/src/lib/api.ts', 'frontend/src/lib/socket.ts', 'frontend/src/lib/types.ts', 'frontend/src/lib/workspaceNavigation.ts', 'frontend/package-lock.json']
    return {'commit': subprocess.check_output(['git','rev-parse','HEAD'], cwd=ROOT, text=True).strip(), 'web': web, 'endpoints': endpoints(), 'protected_sha256': {p: sha(p) for p in sorted(protected)}}


if __name__ == '__main__':
    print(json.dumps(inventory(), ensure_ascii=False, indent=2))
