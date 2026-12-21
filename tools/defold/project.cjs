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

${live ? '[script]\nshared_state = 1\n\n' : ''}[input]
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
        ? ['A', 'D', 'M', 'G', 'H', 'T', 'F', 'V', 'R', 'P', 'C', 'Z', 'X', 'TAB', 'LSHIFT', 'Q', 'E', 'B']
        : [])
    ]
      .map((k) => `key_trigger { input: KEY_${k} action: "${k}" }`)
      .join('\n') +
      (live
        ? '\ntouch_trigger { input: TOUCH_MULTI action: "touch" }\nmouse_trigger { input: MOUSE_BUTTON_1 action: "shoot" }\nmouse_trigger { input: MOUSE_BUTTON_2 action: "steady" }\n'
        : '')
  );
  write('view.script', fs.readFileSync(path.join(__dirname, live ? 'live.script' : 'view.script')));
  write(
    'view.go',
    'components { id: "view" component: "/view.script" }\n' +
      (live ? 'components { id: "hud" component: "/hud.gui" }\n' : '')
  );
  write('terrain.atlas', 'images { image: "/terrain.png" }\n');
  write(
    'terrain.sprite',
    `default_animation: "terrain"
material: "/builtins/materials/sprite.material"
textures { sampler: "texture_sampler" texture: "/terrain.atlas" }
`
  );
  const idle = new Map(selected.filter((e) => e.name === 'idle').map((e) => [e.id, e]));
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
