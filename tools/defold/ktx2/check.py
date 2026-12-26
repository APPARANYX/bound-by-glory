import struct
import subprocess
import sys
import tempfile
from pathlib import Path

from pack import Image, container, pixels, MAGIC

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
    subprocess.run([sys.argv[1], here / 'check.lua', test, here / 'ktx.lua'], check=True)
