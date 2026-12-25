"""Lädt die CC0-Originale nach assets-src/raw/ und prüft sie gegen sources.lock.json.

python tools/assets/fetch.py            lädt fehlende Dateien, prüft SHA-256
python tools/assets/fetch.py --lock     nimmt neue Quellen in die Sperrdatei auf
"""
import concurrent.futures, hashlib, json, sys, urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
RAW = ROOT / 'assets-src/raw'
HERE = Path(__file__).parent
LOCK = HERE / 'sources.lock.json'
AGENT = {'User-Agent': 'asset-fetch/1.0'}


def get(url):
    with urllib.request.urlopen(urllib.request.Request(url, headers=AGENT), timeout=600) as r:
        return r.read()


def files(name, role):
    info = json.loads(get('https://api.polyhaven.com/files/' + name))
    if role in ('ground', 'build', 'road'):
        out = {}
        for key, short in (('Diffuse', 'color'), ('nor_gl', 'normal'), ('Rough', 'rough'), ('AO', 'ao'), ('Displacement', 'height')):
            if key in info:
                out[short + '.jpg'] = info[key]['1k']['jpg']['url']
        return out
    if role == 'sky':
        return {'sky.hdr': info['hdri']['4k']['hdr']['url']}
    entry = info['gltf']['1k']['gltf']
    return {'model.gltf': entry['url'], **{k: v['url'] for k, v in entry['include'].items()}}


def main():
    sources = json.loads((HERE / 'sources.json').read_text())['assets']
    lock = json.loads(LOCK.read_text()) if LOCK.exists() else {}
    for name, spec in sources.items():
        if name not in lock:
            if '--lock' not in sys.argv:
                raise SystemExit(name + ' fehlt in sources.lock.json (--lock)')
            lock[name] = {'license': 'CC0-1.0', 'page': 'https://polyhaven.com/a/' + name,
                          'files': {k: {'url': u} for k, u in files(name, spec['role']).items()}}
    only = [a for a in sys.argv[1:] if not a.startswith('--')]
    jobs = [(RAW / n / f, e) for n, l in lock.items() if not only or n in only for f, e in l['files'].items()]

    def fetch(job):
        path, entry = job
        data = path.read_bytes() if path.exists() else None
        if data is None:
            data = get(entry['url'])
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_bytes(data)
        digest = hashlib.sha256(data).hexdigest()
        if entry.setdefault('sha256', digest) != digest:
            path.unlink()
            raise RuntimeError(f'{path}: Prüfsumme weicht ab')
        return len(data)

    with concurrent.futures.ThreadPoolExecutor(8) as pool:
        total = sum(pool.map(fetch, jobs))
    LOCK.write_text(json.dumps(lock, indent=1, sort_keys=True) + '\n')
    print(f'{len(jobs)} Dateien, {total / 1e6:.0f} MB geprüft')


main()
