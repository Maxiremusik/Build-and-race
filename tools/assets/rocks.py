"""Vereinfacht gescannte Felsen auf wenige hundert Dreiecke und normt sie auf einen Einheitswürfel.

assets-src/models/rocks.glb   boulder0..3 und crag0..1, dazu je eine leichte Fassung "<name>-lean"
"""
from pathlib import Path
import numpy as np
import fast_simplification
from scipy.spatial import cKDTree
import glb
from points import Source

ROOT = Path(__file__).resolve().parents[2]


def normals(p, f):
    n = np.zeros_like(p)
    c = np.cross(p[f[:, 1]] - p[f[:, 0]], p[f[:, 2]] - p[f[:, 0]])
    for i in range(3):
        np.add.at(n, f[:, i], c)
    return n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-12)


def rock(source, name, targets, turn=None):
    (_, parts), = Source(source).meshes()
    p = np.concatenate([q[1] for q in parts]).astype(np.float64)
    start = np.cumsum([0] + [len(q[1]) for q in parts])
    f = np.concatenate([q[3] + s for q, s in zip(parts, start)])
    if turn is not None:
        p = p @ np.array(turn, float).T
    key, back = np.unique(np.round(p / 2e-3).astype(np.int64), axis=0, return_inverse=True)
    v = np.zeros((len(key), 3)); v[back.ravel()] = p
    f = back.ravel()[f]
    f = f[(f[:, 0] != f[:, 1]) & (f[:, 1] != f[:, 2]) & (f[:, 0] != f[:, 2])]
    lo, hi = v.min(0), v.max(0)
    v = (v - (lo + hi) / 2) / (hi - lo)
    fine, tree = normals(v, f), cKDTree(v)
    out = []
    for suffix, target in zip(('', '-lean'), targets):
        q, g = fast_simplification.simplify(v.astype(np.float32) / 10, f, target_count=target, agg=6)
        q = np.clip(q * 10, -.5, .5)
        # Normalen des Scans, über die Umgebung gemittelt.
        near = tree.query(q, k=24)[1]
        n = fine[near].mean(1) * .6 + normals(q, g) * .4
        n /= np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9)
        out.append(dict(name=name + suffix, position=q, normal=n, index=g))
        print(name + suffix, len(g), 'Dreiecke', (hi - lo).round(2))
    return out


parts = []
for i, source in enumerate(('boulder_01', 'namaqualand_boulder_02', 'namaqualand_boulder_03', 'namaqualand_boulder_05')):
    parts += rock(source, f'boulder{i}', (420, 120))
parts += rock('namaqualand_cliff_02', 'crag0', (2200, 520))
parts += rock('mountainside', 'crag1', (2200, 520))
glb.write(ROOT / 'assets-src/models/rocks.glb', parts)
