const fs = require('node:fs');
const path = require('node:path');

module.exports = function project(write, world, selected, live) {
  write(
    'game.project',
    `[project]
title = BRAID - ${world.scenario} (${world.seed})
custom_resources = /data

[bootstrap]
main_collection = /main.collectionc

[display]
width = 1024
height = 1024

${
  live
    ? '[script]\nshared_state = 1\n\n[sprite]\nmax_count = 4096\n\n[collection]\nmax_instances = 8192\n\n[resource]\nmax_resources = 8192\n\n'
    : ''
}[input]
game_binding = /controls.input_bindingc
`
  );
  write(
    'controls.input_binding',
    [
      'LEFT',
      'RIGHT',
      'UP',
      'DOWN',
      'W',
      'S',
      'SPACE',
      ...(live
        ? [
            'A',
            'D',
            'M',
            'G',
            'H',
            'F',
            'V',
            'R',
            'P',
            'C',
            'Z',
            'TAB',
            'LSHIFT',
            'Q',
            'E',
            'B',
            'ENTER',
            'ESC'
          ].concat(['LBRACKET', 'RBRACKET'])
        : [])
    ]
      .map(k => `key_trigger { input: KEY_${k} action: "${k}" }`)
      .join('\n') +
      (live
        ? '\ntouch_trigger { input: TOUCH_MULTI action: "touch" }\n' +
          [
            ['MOUSE_BUTTON_1', 'shoot'],
            ['MOUSE_BUTTON_2', 'steady'],
            ['MOUSE_WHEEL_UP', 'wheel_up'],
            ['MOUSE_WHEEL_DOWN', 'wheel_down']
          ]
            .map(([k, a]) => `mouse_trigger { input: ${k} action: "${a}" }\n`)
            .join('') +
          // The Xbox pad as mobile.js reads it (padInput).
          [
            ['LSTICK_LEFT', 'ls_left'],
            ['LSTICK_RIGHT', 'ls_right'],
            ['LSTICK_UP', 'ls_up'],
            ['LSTICK_DOWN', 'ls_down'],
            ['RSTICK_LEFT', 'rs_left'],
            ['RSTICK_RIGHT', 'rs_right'],
            ['RSTICK_UP', 'rs_up'],
            ['RSTICK_DOWN', 'rs_down'],
            ['LTRIGGER', 'pad_lt'],
            ['RTRIGGER', 'pad_rt'],
            ['LSHOULDER', 'pad_lb'],
            ['RSHOULDER', 'pad_rb'],
            ['LSTICK_CLICK', 'pad_l3'],
            ['RPAD_DOWN', 'pad_a'],
            ['RPAD_RIGHT', 'pad_b'],
            ['RPAD_LEFT', 'pad_x'],
            ['RPAD_UP', 'pad_y'],
            ['LPAD_UP', 'pad_dup'],
            ['LPAD_DOWN', 'pad_ddown'],
            ['LPAD_LEFT', 'pad_dleft'],
            ['LPAD_RIGHT', 'pad_dright'],
            ['START', 'pad_start'],
            ['BACK', 'pad_back']
          ]
            .map(([k, a]) => `gamepad_trigger { input: GAMEPAD_${k} action: "${a}" }\n`)
            .join('')
        : '')
  );
  write('view.script', fs.readFileSync(path.join(__dirname, live ? 'live.script' : 'view.script')));
  if (!live) write('view.go', 'components { id: "view" component: "/view.script" }\n');
  write('terrain.atlas', 'images { image: "/terrain.png" }\n');
  write(
    'terrain.sprite',
    `default_animation: "terrain"
material: "/builtins/materials/sprite.material"
textures { sampler: "texture_sampler" texture: "/terrain.atlas" }
`
  );
  if (live) return liveScene(write, world);
  const idle = new Map(selected.filter(e => e.name === 'idle').map(e => [e.id, e]));
  for (const e of idle.values())
    write('sprites/' + e.id + '.go', `components { id: "body" component: "${e.resource}" }\n`);
  write('terrain.go', 'components { id: "ground" component: "/terrain.sprite" }\n');
  const instances = [],
    children = [];
  function add(id, prototype, x, y, z, angle, scale) {
    children.push(`children: "${id}"`);
    instances.push(`instances {
  id: "${id}" prototype: "/${prototype}.go"
  position { x: ${x} y: ${y} z: ${z} }
  rotation { x: 0 y: 0 z: ${Math.sin(angle / 2)} w: ${Math.cos(angle / 2)} }
  scale3 { x: ${scale} y: ${scale} z: 1 }
}`);
  }
  add('map', 'terrain', 0, 0, 0, 0, 1024 / world.pixels);
  const ppm = 1024 / world.size;
  for (const [i, m] of world.soldiers.entries()) {
    const e = idle.get(world.roles[m.role] + '_' + world.sides[m.side] + '_idle');
    if (!e) throw Error('No idle sheet for ' + m.id);
    add(
      'man' + i,
      'sprites/' + e.id,
      m.x * ppm - 512,
      m.z * ppm - 512,
      0.1,
      -m.heading,
      ppm / e.exportPxPerMetre
    );
  }
  write(
    'main.collection',
    `name: "main"
scale_along_z: 0
instances {
  id: "view" prototype: "/view.go"
  position { x: 512 y: 512 z: 0 }
  rotation { x: 0 y: 0 z: 0 w: 1 }
  ${children.join('\n  ')}
}
${instances.join('\n')}
`
  );
};

/* Live: the men are made at run time (a factory sprite each for body and shadow), their sheets loaded as the
   Lab picks them, so the scene holds only the map, the view and the HUD. */
function liveScene(write, world) {
  const quote = text => JSON.stringify(text);
  const sprite = atlas =>
    `embedded_components { id: "sprite" type: "sprite" data: ${quote(
      `default_animation: "f"\nmaterial: "/builtins/materials/sprite.material"\ntextures { sampler: "texture_sampler" texture: "${atlas}" }\n`
    )} }\n`;
  write(
    'blank.atlas',
    'images { image: "/blank.png" }\nanimations { id: "f" images { image: "/blank.png" } }\n'
  );
  write(
    'flash.atlas',
    'images { image: "/flash.png" }\nanimations { id: "f" images { image: "/flash.png" } }\n'
  );
  write('man.go', sprite('/blank.atlas'));
  write('flash.go', sprite('/flash.atlas'));
  write(
    'view.go',
    'components { id: "view" component: "/view.script" }\n' +
      'components { id: "hud" component: "/hud.gui" }\n' +
      `embedded_components { id: "men" type: "factory" data: ${quote('prototype: "/man.go"\n')} }\n` +
      `embedded_components { id: "flashes" type: "factory" data: ${quote('prototype: "/flash.go"\n')} }\n`
  );
  write('terrain.go', 'components { id: "ground" component: "/terrain.sprite" }\n');
  const scale = 1024 / world.pixels;
  write(
    'main.collection',
    `name: "main"
scale_along_z: 0
instances {
  id: "view" prototype: "/view.go"
  position { x: 512 y: 512 z: 0 }
  rotation { x: 0 y: 0 z: 0 w: 1 }
  children: "map"
}
instances {
  id: "map" prototype: "/terrain.go"
  position { x: 0 y: 0 z: 0 }
  rotation { x: 0 y: 0 z: 0 w: 1 }
  scale3 { x: ${scale} y: ${scale} z: 1 }
}
`
  );
}
