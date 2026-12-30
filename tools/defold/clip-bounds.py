"""Nonempty alpha bounds in source-cell coordinates, batched by role."""
import json
import re
import struct
import sys
from pathlib import Path

try:
    from PIL import Image, features
except ImportError:
    sys.exit(78)
if not features.check('webp'):
    sys.exit(78)

role = Path(sys.argv[1])
pixels = '--pixels' in sys.argv
visible = [int(v > 4) for v in range(256)]
result = {}
atlas = json.loads((role / 'atlas.json').read_text())
clips = (c for side in ('us', 'ge') for c in atlas['factions'][side]['clips'].values())
for clip in clips:
    if not re.fullmatch(r'(us|ge)/[\w-]+\.webp', clip['file']):
        raise ValueError('Invalid sheet path')
    with Image.open(role / clip['file']) as image:
        if image.format != 'WEBP' or getattr(image, 'is_animated', False):
            raise ValueError('Expected a still WebP sheet')
        rgba = image.convert('RGBA')
        alpha = rgba.getchannel('A').point(visible)
        bounds = []
        for x, y, w, h in clip['rects']:
            if x < 0 or y < 0 or x + w > image.width or y + h > image.height:
                raise ValueError(f'Frame outside {clip["file"]}')
            bounds.append(alpha.crop((x, y, x + w, y + h)).getbbox())
        if pixels:
            header = json.dumps(dict(file=clip['file'], width=image.width,
                                     height=image.height, boxes=bounds)).encode()
            sys.stdout.buffer.write(struct.pack('<I', len(header)))
            sys.stdout.buffer.write(header)
            sys.stdout.buffer.write(rgba.tobytes())
        else:
            result[clip['file']] = bounds
if not pixels:
    json.dump(result, sys.stdout)
