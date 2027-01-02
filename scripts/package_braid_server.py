"""Export the multiplayer npm app with the BRAID runtime and the sheets its client can load."""
from pathlib import Path
import argparse
import json
import zipfile

ROOT = Path(__file__).resolve().parents[1]
BRAID = ROOT / 'braid'
APP = BRAID / 'multiplayer'


def package(destination):
    with zipfile.ZipFile(destination, 'x', compression=zipfile.ZIP_DEFLATED) as output:
        base = 'BRAID-Server/'

        def add(path, name=None):
            if not path.is_file() or path.is_symlink():
                raise ValueError(f'Expected a regular file at {path}')
            output.write(path, base + (name or path.relative_to(ROOT).as_posix()))

        add(ROOT / 'LICENSE')
        add(APP / 'README.md', 'README.md')
        add(APP / '.gitignore', '.gitignore')
        # At the ZIP root, point npm at the same scripts in their original
        # directory. Keep public/ as ES modules and BRAID's world as CommonJS.
        manifest = json.loads((APP / 'package.json').read_text())
        manifest['type'] = 'commonjs'
        for key, command in manifest['scripts'].items():
            manifest['scripts'][key] = command.replace('node ', 'node braid/multiplayer/')
        output.writestr(base + 'package.json', json.dumps(manifest, indent=2) + '\n')
        add(APP / 'package-lock.json', 'package-lock.json')
        for name in ('package.json', 'server.mjs', 'setup.mjs', 'load.mjs', 'load-window.mjs',
                     'input-evidence.mjs',
                     'tick-boundary.mjs',
                     'simulation.mjs', 'room.mjs', 'voice.cjs', 'runtime-check.cjs',
                     'room-check.mjs', 'server-check.mjs', 'assigned-server-check.mjs', 'voice-check.cjs'):
            add(APP / name)
        for name in ('index.html', 'style.css', 'client.js', 'voice.js', 'capture.js', 'snapshot.mjs'):
            add(APP / 'public' / name)
        for module in ('air-general', 'air-support', 'armor', 'atlas', 'braid', 'countryside', 'landscapes', 'nests', 'sprites',
                       'tactics', 'terrain-art', 'terrain', 'trucks', 'watercourse', 'weapons', 'world'):
            add(BRAID / (module + '.js'))
        for path in sorted((BRAID / 'tactics').rglob('*.js')):
            add(path)
        for role in ('rifleman', 'scout', 'gunner', 'sergeant', 'medic'):
            folder = BRAID / 'sprites' / role
            atlas = folder / 'atlas.json'
            add(atlas)
            files = {clip['file'] for side in json.loads(atlas.read_text())['factions'].values()
                     for clip in side['clips'].values()}
            for name in sorted(files):
                path = (folder / name).resolve()
                if not path.is_relative_to(folder) or path.suffix != '.webp':
                    raise ValueError(name)
                add(path)
        for sheet in ('normandy-regions', 'terrain-normandy', 'normandy-wheat', 'normandy-village',
                      'normandy-grass', 'normandy-earth', 'normandy-lanes', 'normandy-damage'):
            add(BRAID / 'sprites' / 'terrain' / (sheet + '.webp'))
        print(f'{len(output.filelist)} files in {destination}')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('output', type=Path, help='New ZIP file, e.g. BRAID-Server.zip')
    package(parser.parse_args().output)
