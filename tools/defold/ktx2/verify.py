"""Verify the assembled Defold texture set, its PNG fallback and ASTC 4x4 layout."""
import json
import struct
import sys
from pathlib import Path

from PIL import Image

# These are the consumers in ktx.lua and view.script, independent of the pack loop.
FIXED = ('works.png', 'breakables.png', 'terrain/terrain-normandy.png',
         'terrain/normandy-grass.png', 'fx.png', 'sun.png')


def inputs(root):
    data = root / 'data'
    sheets = json.loads((data / 'sheets.json').read_text())
    if not sheets:
        raise ValueError('No exported sheets')
    paths = {}
    for sheet in sheets:
        name = sheet['png']
        if not name.startswith('/data/sheets/') or '..' in Path(name).parts or not name.endswith('.png'):
            raise ValueError(f'Invalid sheet path {name}')
        cols, cell, frames = (sheet[k] for k in ('cols', 'cell', 'frames'))
        if min(cols, cell, frames) <= 0:
            raise ValueError(f'Empty sheet {name}')
        dims = (cols * cell, ((frames + cols - 1) // cols) * cell)
        if paths.setdefault(name, dims) != dims:
            raise ValueError(f'Conflicting geometry for {name}')
    ahead = json.loads((data / 'ahead.json').read_text())
    if not ahead or any(type(i) is not int or not 1 <= i <= len(sheets) for i in ahead):
        raise ValueError('Invalid preloaded sheet index')
    for name in FIXED:
        paths['/data/' + name] = None
    expected = {}
    for name, dims in paths.items():
        path = root / name[1:]
        if name in ('/data/works.png', '/data/breakables.png'):
            path = root / path.name
        with Image.open(path) as image:
            w, h = image.size
            if image.format != 'PNG' or (dims and dims != (w, h)):
                raise ValueError(f'Wrong final PNG geometry for {name}')
            image.verify()
        expected[name] = [w, h, ((w + 3) // 4) * ((h + 3) // 4) * 16]
    return expected


def verify(root, expected):
    index = json.loads((root / 'data/ktx-index.json').read_text())
    if index != expected:
        raise ValueError('KTX2 index does not match the final PNG set')
    for name, (w, h, size) in expected.items():
        png = root / name[1:]
        if name in ('/data/works.png', '/data/breakables.png'):
            if png.read_bytes() != (root / png.name).read_bytes():
                raise ValueError(f'Stale PNG fallback for {name}')
        texture = png.with_suffix('.ktx2')
        with texture.open('rb') as stream:
            header = stream.read(176)
        if (texture.stat().st_size != 176 + size or len(header) != 176
                or header[:12] != b'\xabKTX 20\xbb\r\n\x1a\n'
                or struct.unpack_from('<9I', header, 12) != (157, 1, w, h, 0, 0, 1, 1, 0)
                or struct.unpack_from('<4I2Q', header, 48) != (104, 44, 148, 24, 0, 0)
                or struct.unpack_from('<3Q', header, 80) != (176, size, size)
                or struct.unpack_from('<11I', header, 104) != (
                     44, 0, 0x280002, 0x010101a2, 0x303, 16, 0, 0x7f0000, 0, 0, 0xffffffff)
                or header[148:170] != b'\x12\0\0\0KTXorientation\0ru\0'):
            raise ValueError(f'Invalid single-level ASTC 4x4 texture for {name}')
    print('Verified', len(index), 'KTX2 headers, payload lengths and PNG fallbacks')


if __name__ == '__main__':
    project = Path(sys.argv[1])
    layout = inputs(project)
    if sys.argv[2:] == ['--inputs']:
        print(len(layout), 'final PNG inputs checked')
    else:
        verify(project, layout)
