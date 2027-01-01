import json
import struct
import subprocess
import sys
import tempfile
from pathlib import Path

from verify import check_meshes, inputs, verify
from pack import Image, container, pixels, MAGIC, stamp, install_actor, install_terrain

pic = Image.new('RGBA', (1, 2))
pic.putdata([(255, 0, 0, 128), (255, 255, 255, 0)])
assert pixels(pic).tobytes() == bytes([0, 0, 0, 0, 128, 0, 0, 128])
raw = bytes.fromhex('13aba15c040401060000050000010000') + bytes(range(64))
ktx = container(6, 5, raw)
assert ktx[:12] == MAGIC and ktx[176:] == raw[16:]
assert struct.unpack_from('<3Q', ktx, 80) == (176, 64, 64)
for invalid in [raw[1:], raw[:-1], raw + b'x', bytes(len(raw))]:
    try:
        container(6, 5, invalid)
    except ValueError:
        continue
    raise AssertionError('Invalid blocks accepted')
here = Path(__file__).parent
with tempfile.TemporaryDirectory() as tmp:
    test = Path(tmp) / 'test.ktx2'
    test.write_bytes(ktx)
    aligned = Path(tmp) / 'aligned.ktx2'
    aligned.write_bytes(container(8, 8, bytes.fromhex('13aba15c040401080000080000010000') + bytes(range(64))))
    reader = here / 'ktx.lua'
    assert 'getContext' not in reader.read_text(), 'Never probe GL on a WebGPU surface'
    actor = Path(tmp) / 'actors.lua'
    actor.write_bytes((here.parent / 'actors.lua').read_bytes())
    install_actor(actor)
    subprocess.run([sys.argv[1], here / 'check.lua', test, reader, aligned, actor], check=True)


    world = Path(tmp) / 'world.lua'
    soil = Path(tmp) / 'soil.fp'
    for src in (world, soil):
        src.write_bytes((here.parent / 'fieldworks' / src.name).read_bytes())
    install_terrain(Path(tmp))
    shader = soil.read_text()
    assert shader.count('texture(grain, grain_uv(') == 2
    assert 'min(fract(p) * u_world.y, vec2(u_world.z))' in shader
    assert 'texture(terrain, uv)' in shader and 'metres / 28.0' in shader
    terrain = Path(tmp) / 'terrain.ktx2'
    side = (1254).to_bytes(3, 'little')
    blocks = raw[:7] + side * 2 + raw[13:16] + bytes(1256**2)
    terrain.write_bytes(container(1254, 1254, blocks))
    subprocess.run([sys.argv[1], here / 'terrain-check.lua', terrain, reader, world], check=True)


# Test the pack gate without invoking an encoder. Only the layout is under test.
def reject(fn):
    try:
        fn()
    except ValueError:
        return
    raise AssertionError('Bad texture set was accepted')


with tempfile.TemporaryDirectory() as tmp:
    root = Path(tmp)
    data = root / 'data'
    sheet = '/data/sheets/unit.png'
    names = [sheet, '/data/works.png', '/data/breakables.png', '/data/fx.png',
             '/data/sun.png', '/data/terrain/terrain-normandy.png', '/data/terrain/normandy-grass.png']
    image = Image.new('RGBA', (6, 5))
    for name in names:
        dest = root / name[1:]
        dest.parent.mkdir(parents=True, exist_ok=True)
        if name == sheet:
            # 3 columns, 2 rows, with the last cell unused.
            Image.new('RGBA', (6, 4)).save(dest)
            blocks = bytes.fromhex('13aba15c040401060000040000010000') + bytes(range(32))
            dest.with_suffix('.ktx2').write_bytes(container(6, 4, blocks))
        else:
            image.save(dest)
            dest.with_suffix('.ktx2').write_bytes(ktx)
    for name in ('works.png', 'breakables.png'):
        image.save(root / name)
    (data / 'sheets.json').write_text(json.dumps([dict(png=sheet, cols=3, cell=2, frames=5)]))
    (data / 'ahead.json').write_text('[1]')
    expected = inputs(root)
    assert set(expected) == set(names)
    index = data / 'ktx-index.json'
    index.write_text(json.dumps(expected))
    verify(root, expected)
    metadata = root / 'build.json'
    def signature(preset):
        metadata.write_text(json.dumps(dict(graphicsPreset=preset, sha='a'*40, textureMode='decoded')))
        stamp(root, expected, metadata)
        build = json.loads(metadata.read_text())
        assert build['textureCount'] == 7 and build['textureMode'] == 'astc4x4+png'
        return build['textureSet']
    control = signature('webgl')
    assert signature('dual') == control
    (data / 'fx.ktx2').write_bytes(ktx[:-1] + b'X')
    assert signature('dual') != control
    (data / 'fx.ktx2').write_bytes(ktx)
    for bad in ([6, 4, 33], [8, 4, 32], [6, 4, 32.0], [True, 4, 32], None):
        index.write_text(json.dumps({**expected, sheet: bad}))
        reject(lambda: verify(root, expected))
    index.write_text('{}')
    reject(lambda: verify(root, expected))
    index.write_text(json.dumps(expected))
    for offset in (12, 48, 64, 104, 116, 120, 124, 132, 148, 168):
        bad = ktx[:offset] + b'X' + ktx[offset+1:]
        (data / 'fx.ktx2').write_bytes(bad)
        reject(lambda: verify(root, expected))
    for bad in (ktx[:-1], ktx + b'x'):
        (data / 'fx.ktx2').write_bytes(bad)
        reject(lambda: verify(root, expected))
    (data / 'fx.ktx2').write_bytes(ktx)
    pic.save(data / 'breakables.png')
    reject(lambda: verify(root, expected))
    (data / 'ahead.json').write_text('[0]')
    reject(lambda: inputs(root))
    (data / 'ahead.json').write_text('[1]')
    image.save(root / sheet[1:])
    reject(lambda: inputs(root))

# A path match alone misses swapped slots and retained full-size textures.
with tempfile.TemporaryDirectory() as tmp:
    root = Path(tmp)
    blank = 'textures: "/soil-placeholder.png"\n'
    grass = 'textures: "/data/terrain/normandy-grass.png"\n'
    Image.new('RGBA', (2, 2)).save(root / 'soil-placeholder.png')
    soil = root / 'soil.mesh'
    soil.write_text(blank + grass)
    others = {'works': 'works', 'pits': 'data/terrain/terrain-normandy',
              'caps': 'breakables', 'remnants': 'breakables'}
    for mesh, texture in others.items():
        (root / (mesh + '.mesh')).write_text(f'textures: "/{texture}.png"\n')
    check_meshes(root, packed=False)
    for wrong in (grass + blank, grass, blank + grass + grass):
        soil.write_text(wrong)
        reject(lambda: check_meshes(root, packed=False))
    for mesh in others:
        (root / (mesh + '.mesh')).write_text(blank)
    soil.write_text(blank + grass)
    reject(lambda: check_meshes(root, packed=True))
    soil.write_text(blank + blank)
    check_meshes(root, packed=True)
    Image.new('RGBA', (2, 2), 'white').save(root / 'soil-placeholder.png')
    reject(lambda: check_meshes(root, packed=True))
