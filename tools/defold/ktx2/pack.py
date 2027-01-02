"""Generate single-level KTX2 from the final Defold web export, never the uncropped source."""
import argparse
import hashlib
import json
import shutil
import struct
import subprocess
import tempfile
from pathlib import Path

from PIL import Image

MAGIC = b'\xabKTX 20\xbb\r\n\x1a\n'
STATIC = {
    'works.png': [('fieldworks', 0)],
    'breakables.png': [('remnants', 0), ('caps', 0)],
    'data/terrain/terrain-normandy.png': [('pits', 0)],
    'data/terrain/normandy-grass.png': [('soil', 1)],
}


def container(w, h, astc):
    # astcenc's 16-byte file header, followed by one 128-bit block per 4x4 pixels.
    expected = b'\x13\xab\xa1\x5c\x04\x04\x01' + b''.join(
        n.to_bytes(3, 'little') for n in (w, h, 1))
    size = ((w + 3) // 4) * ((h + 3) // 4) * 16
    if astc[:16] != expected or len(astc) != size + 16:
        raise ValueError('Wrong ASTC dimensions, block geometry or payload length')
    # VK_FORMAT_ASTC_4x4_UNORM_BLOCK, KHR_DF_MODEL_ASTC, BT709, linear,
    # premultiplied, one 128-bit sample. Lua consumes the first level directly.
    dfd = struct.pack('<11I', 44, 0, (40 << 16) | 2, 0x010101a2, 0x303,
                      16, 0, 127 << 16, 0, 0, 0xffffffff)
    kv = struct.pack('<I', 18) + b'KTXorientation\0ru\0\0\0'
    header = MAGIC + struct.pack('<13I5Q', 157, 1, w, h, 0, 0, 1, 1, 0,
                                 104, len(dfd), 148, len(kv), 0, 0, 176, size, size)
    return (header + dfd + kv).ljust(176, b'\0') + astc[16:]


def pixels(image):
    # Match image.load_buffer(... premultiply_alpha=true, flip_vertically=true).
    src = image.convert('RGBA').transpose(Image.Transpose.FLIP_TOP_BOTTOM)
    return Image.frombytes('RGBA', src.size, src.convert('RGBa').tobytes())


def encode(path, tmp):
    with Image.open(path) as image:
        w, h = image.size
        pixels(image).save(tmp / 'in.png', compress_level=1)
    subprocess.run(['astcenc', '-cl', str(tmp / 'in.png'), str(tmp / 'out.astc'),
                    '4x4', '-medium', '-silent', '-j', '2'], check=True)
    result = container(w, h, (tmp / 'out.astc').read_bytes())
    path.with_suffix('.ktx2').write_bytes(result)
    return [w, h, len(result) - 176]


def replace(path, before, after):
    original = path.read_text()
    if original.count(before) != 1:
        raise ValueError(f'Expected one anchor in {path}: {before}')
    path.write_text(original.replace(before, after))


def stamp(root, index, metadata):
    build = json.loads(metadata.read_text())
    if (build['graphicsPreset'] not in ('webgl', 'dual') or not build['sha']
            or build['textureMode'] != 'decoded'):
        raise ValueError('Unexpected comparison export')
    # Include final PNG fallbacks, encoded bytes and their mapping, before Bob bundles them.
    digest = hashlib.sha256()
    for name in sorted(index):
        path = root / name[1:]
        digest.update(json.dumps([name, index[name]]).encode())
        for asset in (path, path.with_suffix('.ktx2')):
            digest.update(hashlib.sha256(asset.read_bytes()).digest())
    partial = [p for p, (w, h, _) in index.items() if w % 4 or h % 4]
    print('Partial ASTC blocks, sheets and fixed textures:', sum(p.startswith('/data/sheets/') for p in partial),
          [p for p in partial if not p.startswith('/data/sheets/')], flush=True)
    build.update(textureMode='astc4x4+png', textureSet=digest.hexdigest(), textureCount=len(index))
    metadata.write_text(json.dumps(build))
    print('KTX2 candidates', len(index), digest.hexdigest(), flush=True)


def section(file, start, end, value):
    text = file.read_text()
    a = text.index(start)
    b = text.index(end, a)
    replace(file, text[a:b], value)


def install_actor(actor):
    row = 'math.floor(k / e.cols) * P'
    replace(actor, row, row + ' + (img.padTop or 0)')
    section(actor, '    local img = image.load_buffer(sys.load_resource(e.png)', '    local P, geometries',
            '    generation = generation + 1\n'
            '    local path = "/braid/sheet" .. id .. "_" .. generation\n'
            '    local tex, img = require("ktx").create(path .. ".texturec", e.png, e)\n')


def install_terrain(root):
    # Only the paired exports opt in. Keep the ordinary game and its shaders untouched.
    world = root / 'world.lua'
    replace(world, '    go.set(base, "u_world", vmath.vector4(setup.size, 0, 0, 0))',
            '    local stampScale, grainScale, grainLimit = require("ktx").terrain_uv()\n'
            '    go.set(base, "u_world", vmath.vector4(setup.size, grainScale, grainLimit, 0))')
    # Apply scale AFTER the vertical flip. The added rows sit above the logical image.
    for coord in ('(a[6]+.5+u*(a[8]-1))/1254', '1-(a[7]+.5+(1-v)*(a[9]-1))/1254'):
        replace(world, coord, '(' + coord + ')*stampScale')
    # Keep both grass taps on the original 28 m period. The physical texture
    # clamps at its padded boundary, so clamp to the last real texel center first.
    soil = root / 'soil.fp'
    replace(soil, 'void main() {', """highp vec2 grain_uv(highp vec2 p) {
    return min(fract(p) * u_world.y, vec2(u_world.z));
}
void main() {""")
    for point in ('p', 'p + vec2(.008, .005)'):
        replace(soil, f'texture(grain, fract({point}))', f'texture(grain, grain_uv({point}))')


def install(root, comparison=None):
    from verify import check_meshes, inputs, verify
    check_meshes(root, packed=False)
    expected = inputs(root)
    data = root / 'data'
    sheets = json.loads((data / 'sheets.json').read_text())
    paths = [s['png'] for s in sheets]
    if not paths or not all(p.startswith('/data/sheets/') for p in paths):
        raise ValueError('Unknown sheet layout')
    # Avoid retaining a second full-size uncompressed texture in each mesh.
    for name, targets in STATIC.items():
        source = root / name
        if source.parent == root:
            shutil.copyfile(source, data / source.name)
        for obj, _ in targets:
            mesh = root / ('works.mesh' if obj == 'fieldworks' else obj + '.mesh')
            replace(mesh, f'textures: "/{name}"', 'textures: "/soil-placeholder.png"')
        paths.append('/data/' + source.name if source.parent == root else '/' + name)
    paths += ['/data/fx.png', '/data/sun.png']
    check_meshes(root, packed=True)
    with tempfile.TemporaryDirectory() as tmp:
        index = {p: encode(root / p[1:], Path(tmp)) for p in dict.fromkeys(paths)}
    (data / 'ktx-index.json').write_text(json.dumps(index, separators=(',', ':')))
    verify(root, expected)
    if comparison:
        stamp(root, index, comparison)
    ahead = json.loads((data / 'ahead.json').read_text())
    for group, items in [('ahead', {paths[i-1] for i in ahead}), ('all', index)]:
        raw = sum(index[p][0] * index[p][1] * 4 for p in items)
        packed = sum(index[p][2] for p in items)
        print(group, len(items), 'RGBA bytes', raw, 'ASTC bytes', packed, flush=True)
        if not 0 < packed < raw:
            raise ValueError('No texture reduction')
    shutil.copyfile(Path(__file__).with_name('ktx.lua'), root / 'ktx.lua')
    install_actor(root / 'actors.lua')
    view = root / 'view.script'
    init = '    perf.init(s.flag("perf", false))'
    args = 's.option("ktx2") ~= "0"'
    if comparison:
        install_terrain(root)
        args += ', s.option("ktxFault"), s.option("ktxEdges") ~= "0", s.option("ktxTerrain") ~= "0"'
    replace(view, init, init + f'\n    require("ktx").init({args})')
    if comparison:
        replace(view, 'function update(self, dt)', """function update(self, dt)
    if self.ktxAt and socket.gettime() >= self.ktxAt then
        self.ktxAt = socket.gettime()+1
        require("ktx").report(perf.lines[1]:match("^FPS (%d+)"))
    end""")
        replace(view, init, init + """
    self.ktxAt = html5.run("typeof window.braidTextureStats === 'function' ? 1 : 0") == "1" and 0 or nil""")
    else:
        replace(view, '    local bytes, budget = actors.memory()',
                '    require("ktx").report()\n        local bytes, budget = actors.memory()')
    section(view, '    local atlas = image.load_buffer(sys.load_resource("/data/fx.png")', '    local meshes = {}',
            '    local tex = require("ktx").create("/braid/fx_atlas.texturec", "/data/fx.png")\n'
            '    local sun_tex = require("ktx").create("/braid/sun.texturec", "/data/sun.png")\n')
    replace(root / 'page.html', 'let live = 0,', 'let astcUploads = 0, live = 0,')
    replace(root / 'page.html', "length) => {\n      if (target === gl.TEXTURE_2D)",
            "length) => {\n      if (format === 0x93b0) astcUploads++;\n      if (target === gl.TEXTURE_2D)")
    replace(root / 'page.html', "(detail || 'Loading battle…')",
            "(detail || 'Loading battle…') + '\\n' + (window.braidKTX || 'KTX2 pending') + (tracking ? ' GL ' + astcUploads : '')")


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('root', type=Path)
    parser.add_argument('--comparison', type=Path)
    args = parser.parse_args()
    install(args.root, args.comparison)
