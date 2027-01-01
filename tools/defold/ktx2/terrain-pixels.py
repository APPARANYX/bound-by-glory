"""Optional offline check: python3 terrain-pixels.py PACKED_COMPARISON_ROOT.
Needs Pillow, numpy, moderngl and an EGL GL driver with ASTC LDR (Mesa llvmpipe works).
Use the final KTX2 blocks and the installed shader, without a game or browser launch.
"""
import ctypes
import sys
from pathlib import Path

import moderngl as gl
import numpy as np
from pack import Image, MAGIC, pixels

root = Path(sys.argv[1])
source = Path(__file__).resolve().parents[1] / 'fieldworks'
ctx = gl.create_standalone_context(backend='egl')
assert 'GL_KHR_texture_compression_astc_ldr' in ctx.extensions
print(ctx.info['GL_RENDERER'])
upload = ctypes.CDLL('libGL.so.1').glCompressedTexImage2D
upload.restype = None
upload.argtypes = [ctypes.c_int] * 7 + [ctypes.c_void_p]
n, padded = 1254, 1256
vertex = """#version 330
out vec2 uv;
uniform vec4 region;
void main() {
    vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
    uv = region.xy + region.zw * p;
    gl_Position = vec4(2.0*p - 1.0, 0, 1);
}"""


def texture(name, side, compressed):
    base = root / 'data' / 'terrain' / name
    if compressed:
        ktx = base.with_suffix('.ktx2').read_bytes()
        assert ktx.startswith(MAGIC)
        payload = ktx[176:]
        assert len(payload) == padded*padded
        tex = ctx.texture((side,side), 4)
        tex.use(0)
        upload(0x0DE1, 0, 0x93B0, side, side, 0, len(payload), payload)
        assert ctx.error == 'GL_NO_ERROR'
    else:
        img = pixels(Image.open(base.with_suffix('.png')))
        assert img.size == (side,side)
        tex = ctx.texture(img.size, 4, img.tobytes())
    tex.repeat_x = tex.repeat_y = False
    tex.filter = (gl.LINEAR, gl.LINEAR)
    return tex


def program(path):
    # Desktop GLSL, with the one Defold uniform block exposed as a plain uniform.
    frag = path.read_text().replace('#version 140', '#version 330')
    frag = frag.replace('uniform fs_uniforms { highp vec4 u_world; };', 'uniform vec4 u_world;')
    return ctx.program(vertex_shader=vertex, fragment_shader=frag)


def render(shader, tex, region, size, grain):
    frame = ctx.simple_framebuffer((size,size),components=4)
    frame.use()
    shader['region'] = region
    tex.use(0)
    if grain:
        shader['grain'] = 0
        shader['terrain'] = 1
        base.use(1)
        shader['u_world'] = (500, n/tex.width, (n-.5)/tex.width if tex.width != n else 1, 0)
    else:
        shader['atlas'] = 0
    vao = ctx.vertex_array(shader, [])
    vao.render(vertices=3)
    result = np.frombuffer(frame.read(components=4), np.uint8).astype(np.int16)
    vao.release()
    frame.release()
    assert ctx.error == 'GL_NO_ERROR'
    return result


base = ctx.texture((1,1), 4, bytes([87,105,62,255]))
stamps = program(source / 'project' / 'works.fp')
for grain, name in enumerate(['terrain-normandy', 'normandy-grass']):
    old = program(source / 'soil.fp') if grain else stamps
    new = program(root / 'soil.fp') if grain else stamps
    png = texture(name, n, False)
    original = texture(name, n, True)
    aligned = texture(name, padded, True)
    assert np.array_equal(render(stamps, original, (0,0,1,1), n, False),
                          render(stamps, aligned, (0,0,n/padded,n/padded), n, False))
    # Compare all stamp centers and fractional/mirrored crops. Exercise grass
    # in world space at multiple zooms, including both sides of repeat seams.
    regions = ([(0,0,1,1),(.99,.1,-.87,.83),(.21,.73,.15,.18)] if not grain else
               [(-.05,-.05,.1,.1),(.22,.35,.04,.04),(.9,.9,.2,.2),(0,0,.37,.37)])
    for region in regions:
        size = n if region==(0,0,1,1) else 768
        adjusted = region if grain else tuple(x*n/padded for x in region)
        ref = render(old,original,region,size,grain)
        actual = render(new,aligned,adjusted,size,grain)
        fallback = render(old,png,region,size,grain)
        assert np.array_equal(fallback,render(new,png,region,size,grain))
        diff = np.abs(actual-ref)
        print(name,region,'ASTC mean/max',diff.mean(),diff.max(),'PNG mean',np.abs(actual-fallback).mean())
        assert diff.max() <= 1 and diff.mean() < .01
