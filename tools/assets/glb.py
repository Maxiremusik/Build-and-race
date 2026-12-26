"""Schreibt einfache GLB-Dateien: ein Knoten je Teil, beliebige Attribute."""
import json
import struct
import numpy as np

NAMES = {'position': 'POSITION', 'normal': 'NORMAL', 'uv': 'TEXCOORD_0', 'uv1': 'TEXCOORD_1', 'color': 'COLOR_0', 'tone': 'COLOR_1'}
TYPES = {1: 'SCALAR', 2: 'VEC2', 3: 'VEC3', 4: 'VEC4'}


def write(path, parts):
    """parts: Liste aus dict(name, index, position, ..., extras). Eigene Attribute heissen _NAME."""
    blob, views, accessors, meshes, nodes = bytearray(), [], [], [], []

    def add(array, target, **more):
        while len(blob) % 4:
            blob.append(0)
        views.append(dict(buffer=0, byteOffset=len(blob), byteLength=array.nbytes, target=target))
        blob.extend(array.tobytes())
        width = 1 if array.ndim == 1 else array.shape[1]
        kind = {np.dtype(np.float32): 5126, np.dtype(np.uint32): 5125}[array.dtype]
        accessors.append(dict(bufferView=len(views) - 1, componentType=kind, count=len(array), type=TYPES[width], **more))
        return len(accessors) - 1

    for part in parts:
        attributes = {}
        for key, value in part.items():
            if key in ('name', 'index', 'extras'):
                continue
            a = np.ascontiguousarray(value, np.float32)
            more = dict(min=a.min(0).tolist(), max=a.max(0).tolist()) if key == 'position' else {}
            attributes[NAMES.get(key, '_' + key.upper())] = add(a, 34962, **more)
        index = add(np.ascontiguousarray(np.asarray(part['index']).ravel(), np.uint32), 34963)
        meshes.append(dict(primitives=[dict(attributes=attributes, indices=index)]))
        nodes.append(dict(mesh=len(meshes) - 1, name=part['name'], **({'extras': part['extras']} if part.get('extras') else {})))
    while len(blob) % 4:
        blob.append(0)
    doc = json.dumps(dict(asset=dict(version='2.0'), scene=0, scenes=[dict(nodes=list(range(len(nodes))))], nodes=nodes,
                          meshes=meshes, accessors=accessors, bufferViews=views, buffers=[dict(byteLength=len(blob))])).encode()
    doc += b' ' * (-len(doc) % 4)
    with open(path, 'wb') as f:
        f.write(struct.pack('<III', 0x46546c67, 2, 28 + len(doc) + len(blob)))
        f.write(struct.pack('<II', len(doc), 0x4e4f534a) + doc + struct.pack('<II', len(blob), 0x004e4942) + bytes(blob))
