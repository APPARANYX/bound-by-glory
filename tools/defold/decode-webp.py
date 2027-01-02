"""Decode one tracked lossless or lossy WebP with the KTX2 toolchain's Pillow."""
import struct
import sys

try:
    from PIL import Image, features
except ImportError:
    sys.exit(78)
if not features.check('webp'):
    sys.exit(78)

with Image.open(sys.argv[1]) as image:
    if image.format != 'WEBP' or getattr(image, 'is_animated', False):
        raise ValueError('Expected a still WebP sheet')
    sys.stdout.buffer.write(struct.pack('<II', *image.size))
    sys.stdout.buffer.write(image.convert('RGBA').tobytes())
