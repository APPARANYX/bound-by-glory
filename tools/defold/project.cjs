const fs = require('node:fs');
const path = require('node:path');

module.exports = function project(write, world, selected, live) {
  write(
    'game.project',
    `[project]
title = BRAID - ${world.scenario} (${world.seed})
custom_resources = /data
${live ? 'bundle_resources = /bundle\n' : ''}
[bootstrap]
main_collection = /main.collectionc
${live ? 'render = /fx/braid.renderc\n' : ''}
[display]
width = 1024
height = 1024
${live ? '\n[html5]\nhtmlfile = /page.html\nscale_mode = stretch\nshow_made_with_defold = 0\nshow_fullscreen_button = 0\n' : ''}
${
  live
    ? // The engine credits a frame its real time up to 0.5 s (Defold's default 1/30 s dropped the rest of every
      // longer frame); live.script's battle clock caps it lower itself (clock.lua, ?clockFix=0 for the old cap).
      '[engine]\nmax_time_step = 0.5\n\n' +
      '[script]\nshared_state = 1\n\n[sprite]\nmax_count = 4096\n\n[collection]\nmax_instances = 8192\n\n[resource]\nmax_resources = 8192\n\n' +
      // Native mixer: 48 one-shots + 3 loops on up to 6 tanks and 8 trucks, plus 18 range loops during changeover.
      '[sound]\nmax_sound_data = 1024\nmax_sound_buffers = 112\nmax_sound_sources = 112\nmax_sound_instances = 256\nmax_component_count = 112\n\n' +
      '[native_extension]\napp_manifest = /braid.appmanifest\n\n'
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
            'N',
            'LSHIFT',
            'Q',
            'E',
            'B',
            'ENTER',
            'ESC',
            'O',
            'T'
          ].concat(['LBRACKET', 'RBRACKET'], [...'0123456789JKL'])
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
            ['BACK', 'pad_back'],
            ['CONNECTED', 'gamepad_connected'],
            ['DISCONNECTED', 'gamepad_disconnected']
          ]
            .map(([k, a]) => `gamepad_trigger { input: GAMEPAD_${k} action: "${a}" }\n`)
            .join('')
        : '')
  );
  if (live) {
    const page = fs.readFileSync(path.join(__dirname, 'web-page.html'), 'utf8');
    require('./mission/export.cjs')(write);
    require('./mission/hinterland-export.cjs')(write);
    const roadBundle = require('./road/export.cjs')(write);
    write(
      'page.html',
      page.replace('<!-- BRAID_MENU -->', () => require('./field-page.cjs')(roadBundle))
    );
  }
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
/* The player view's looks (fx/): the render script, its materials and the meshes' starting buffers. The fog
   meshes are in world space under the view; the quad is already in clip space. */
function fx(write, quote) {
  const dir = path.join(__dirname, 'fx');
  for (const f of fs.readdirSync(dir)) write('fx/' + f, fs.readFileSync(path.join(dir, f)));
  write(
    'fx/braid.render',
    'script: "/fx/braid.render_script"\n' +
      ['down', 'fill', 'shade', 'smaa_edge', 'smaa_weight', 'smaa_blend']
        .map(m => `materials { name: "${m}" material: "/fx/${m}.material" }\n`)
        .join('')
  );
  const sampler = name =>
    `samplers { name: "${name}" wrap_u: WRAP_MODE_CLAMP_TO_EDGE wrap_v: WRAP_MODE_CLAMP_TO_EDGE filter_min: FILTER_MODE_MIN_LINEAR filter_mag: FILTER_MODE_MAG_LINEAR max_anisotropy: 1.0 }\n`;
  const user = name =>
    `fragment_constants { name: "${name}" type: CONSTANT_TYPE_USER value { x: 0.0 y: 0.0 z: 0.0 w: 0.0 } }\n`;
  // ?fogGpu (fogpu.lua): the same passes' shapes worked out from his eye on the GPU (fx/fogshadow.vp).
  for (const [id, tag] of [
    ['fogpg', 'fogp'],
    ['fogtg', 'fogt'],
    ['fogvg', 'fogv']
  ]) {
    write(
      `fx/${id}.material`,
      `name: "${id}"\ntags: "${tag}"\nvertex_program: "/fx/fogshadow.vp"\nfragment_program: "/fx/fogshadow.fp"\nvertex_space: VERTEX_SPACE_LOCAL\n` +
        'vertex_constants { name: "view_proj" type: CONSTANT_TYPE_VIEWPROJ }\nvertex_constants { name: "world" type: CONSTANT_TYPE_WORLD }\n' +
        ['u_eye', 'u_fog']
          .map(
            name =>
              `vertex_constants { name: "${name}" type: CONSTANT_TYPE_USER value { x: 0.0 y: 0.0 z: 0.0 w: 0.0 } }\n`
          )
          .join('')
    );
    write(
      `fx/${id}.buffer`,
      JSON.stringify([
        { name: 'position', type: 'float32', count: 3, data: new Array(9).fill(0) },
        { name: 'geo', type: 'float32', count: 4, data: new Array(12).fill(0) },
        { name: 'geo2', type: 'float32', count: 4, data: [0, 0, 7, 0, 0, 0, 7, 0, 0, 0, 7, 0] }
      ])
    );
  }
  for (const id of ['fogv', 'fogp', 'fogt'])
    write(
      `fx/${id}.material`,
      `name: "${id}"\ntags: "${id}"\nvertex_program: "/fx/fog.vp"\nfragment_program: "/fx/fog.fp"\nvertex_space: VERTEX_SPACE_WORLD\nvertex_constants { name: "view_proj" type: CONSTANT_TYPE_VIEWPROJ }\n`
    );
  const quadMaterial = (name, fp, extra) =>
    `name: "${name}"\ntags: "post"\nvertex_program: "/fx/quad.vp"\nfragment_program: "/fx/${fp}"\nvertex_space: VERTEX_SPACE_LOCAL\n${extra}`;
  write(
    'fx/post.material',
    quadMaterial(
      'post',
      'composite.fp',
      [
        'u_view',
        'u_eye',
        'u_cone',
        'u_w2a',
        'u_w2b',
        'u_dug',
        'u_dug2',
        'u_film',
        'u_warps',
        'u_warp',
        'u_feel',
        'u_hits',
        'u_medic',
        'u_aa'
      ]
        .map(user)
        .join('') + ['scene', 'small'].map(sampler).join('')
    )
  );
  write(
    'fx/shade.material',
    quadMaterial(
      'shade',
      'shade.fp',
      ['u_view', 'u_eye', 'u_w2a', 'u_w2b'].map(user).join('') +
        ['scene', 'small', 'mask'].map(sampler).join('')
    )
  );
  // SMAA (vendor/smaa): its three passes, and its two lookup tables (live.script loads them).
  write('fx/smaa_edge.material', quadMaterial('smaa_edge', 'smaa_edge.fp', user('u_px') + sampler('scene')));
  write(
    'fx/smaa_weight.material',
    quadMaterial(
      'smaa_weight',
      'smaa_weight.fp',
      user('u_px') +
        sampler('edges') +
        sampler('area') +
        sampler('search')
          .replace('MODE_MIN_LINEAR', 'MODE_MIN_NEAREST')
          .replace('MODE_MAG_LINEAR', 'MODE_MAG_NEAREST')
    )
  );
  write(
    'fx/smaa_blend.material',
    quadMaterial('smaa_blend', 'smaa_blend.fp', user('u_px') + sampler('scene') + sampler('weights'))
  );
  for (const table of ['area', 'search'])
    write(`data/smaa-${table}.png`, fs.readFileSync(path.join(__dirname, 'vendor', 'smaa', table + '.png')));
  // The builtin sprite material in the "roof" pass (lab.js drawBuildingTops: over the men and the fog shade).
  write(
    'fx/roof.material',
    'name: "roof"\ntags: "roof"\nvertex_program: "/builtins/materials/sprite.vp"\nfragment_program: "/builtins/materials/sprite.fp"\nvertex_space: VERTEX_SPACE_WORLD\nvertex_constants { name: "view_proj" type: CONSTANT_TYPE_VIEWPROJ }\nfragment_constants { name: "tint" type: CONSTANT_TYPE_USER value { x: 1.0 y: 1.0 z: 1.0 w: 1.0 } }\nsamplers { name: "texture_sampler" wrap_u: WRAP_MODE_CLAMP_TO_EDGE wrap_v: WRAP_MODE_CLAMP_TO_EDGE filter_min: FILTER_MODE_MIN_DEFAULT filter_mag: FILTER_MODE_MAG_DEFAULT max_anisotropy: 1.0 }\n'
  );
  /* The battle's effects (fx.lua): among the tiles and men (tag tile), over the tops (roof, premultiplied as
     that pass blends) and added light (fxadd, the canvas's 'lighter'). */
  const fxMaterial = (name, tag, fp, wrap = 'CLAMP_TO_EDGE') =>
    `name: "${name}"\ntags: "${tag}"\nvertex_program: "/fx/fx.vp"\nfragment_program: "/fx/${fp}"\nvertex_space: VERTEX_SPACE_WORLD\nvertex_constants { name: "view_proj" type: CONSTANT_TYPE_VIEWPROJ }\n` +
    `samplers { name: "atlas" wrap_u: WRAP_MODE_${wrap} wrap_v: WRAP_MODE_${wrap} filter_min: FILTER_MODE_MIN_LINEAR filter_mag: FILTER_MODE_MAG_LINEAR max_anisotropy: 1.0 }\n` +
    (fp === 'fx.fp' || fp === 'wake.fp' || fp === 'cloud.fp'
      ? 'samplers { name: "art" wrap_u: WRAP_MODE_CLAMP_TO_EDGE wrap_v: WRAP_MODE_CLAMP_TO_EDGE filter_min: FILTER_MODE_MIN_LINEAR filter_mag: FILTER_MODE_MAG_LINEAR max_anisotropy: 1.0 }\n'
      : '');
  write('fx/fxtile.material', fxMaterial('fxtile', 'tile', 'fx.fp'));
  // Local paint coordinates live outside the camera. The sampling mesh follows the map.
  write(
    'fx/fxpaint.material',
    fxMaterial('fxpaint', 'decal_paint', 'fx.fp').replace('VERTEX_SPACE_WORLD', 'VERTEX_SPACE_LOCAL')
  );
  write(
    'fx/fxdecals.material',
    fxMaterial('fxdecals', 'tile', 'decal.fp')
      .replace('name: "atlas"', 'name: "decal_sheet"')
      .replace('/fx/fx.vp', '/fx/settled.vp')
      .replace('VERTEX_SPACE_WORLD', 'VERTEX_SPACE_LOCAL') +
      'vertex_constants { name: "world" type: CONSTANT_TYPE_WORLD }\n'
  );
  // Keep settled vertices in local space so camera movement only changes the world matrix.
  write(
    'fx/fxsettled.material',
    fxMaterial('fxsettled', 'tile', 'fx.fp')
      .replace('/fx/fx.vp', '/fx/settled.vp')
      .replace('VERTEX_SPACE_WORLD', 'VERTEX_SPACE_LOCAL') +
      'vertex_constants { name: "world" type: CONSTANT_TYPE_WORLD }\n'
  );
  write(
    'fx/fxcloud.material',
    fxMaterial('fxcloud', 'tile', 'cloud.fp').replace('/fx/fx.vp', '/fx/cloud.vp') +
      user('u_plume').replace('fragment_constants', 'vertex_constants')
  );
  write('fx/fxboat.material', fxMaterial('fxboat', 'tile', 'wake.fp') + user('u_wake'));
  /* The swaying crowns (fx.lua keptCrowns): in the mesh's own space, moved by fx/breeze.vp at the battle
     time drawn (u_breeze: time, map px a metre). */
  write(
    'fx/fxbreeze.material',
    fxMaterial('fxbreeze', 'tile', 'fx.fp')
      .replace('/fx/fx.vp', '/fx/breeze.vp')
      .replace('/fx/fx.fp', '/fx/breeze.fp')
      .replace('VERTEX_SPACE_WORLD', 'VERTEX_SPACE_LOCAL') +
      'vertex_constants { name: "world" type: CONSTANT_TYPE_WORLD }\n' +
      'vertex_constants { name: "u_breeze" type: CONSTANT_TYPE_USER value { x: 0.0 y: 1.0 z: 0.0 w: 0.0 } }\n' +
      'vertex_constants { name: "u_press" type: CONSTANT_TYPE_USER value { x: 0.0 y: 0.0 z: -1.0 w: 0.0 } }\n'
  );
  // A material of the water's, repeated.
  const repeated = name =>
    `samplers { name: "${name}" wrap_u: WRAP_MODE_REPEAT wrap_v: WRAP_MODE_REPEAT filter_min: FILTER_MODE_MIN_LINEAR_MIPMAP_LINEAR filter_mag: FILTER_MODE_MAG_LINEAR max_anisotropy: 1.0 }\n`;
  /* The moving water (water.lua): under the ground's tiles, which leave a hole for it, and over them (the foam
     that runs up the sand, rain rings, mooring ropes). climate.js's four water materials, repeated. */
  write(
    'fx/fxwater.material',
    'name: "fxwater"\ntags: "tile"\nvertex_program: "/fx/water.vp"\nfragment_program: "/fx/water.fp"\nvertex_space: VERTEX_SPACE_LOCAL\n' +
      'vertex_constants { name: "view_proj" type: CONSTANT_TYPE_VIEWPROJ }\nvertex_constants { name: "world" type: CONSTANT_TYPE_WORLD }\n' +
      'vertex_constants { name: "u_move" type: CONSTANT_TYPE_USER value { x: 0.0 y: 1.0 z: 0.0 w: 0.0 } }\n' +
      ['u_water', 'u_sea', 'u_piers'].map(user).join('') +
      ['water0', 'water9', 'water10', 'water11'].map(repeated).join('')
  );
  // The menu's river or sea north of the map (climate.js shore; water.lua), on the same vertices.
  write(
    'fx/fxshore.material',
    'name: "fxshore"\ntags: "tile"\nvertex_program: "/fx/water.vp"\nfragment_program: "/fx/shore.fp"\nvertex_space: VERTEX_SPACE_LOCAL\n' +
      'vertex_constants { name: "view_proj" type: CONSTANT_TYPE_VIEWPROJ }\nvertex_constants { name: "world" type: CONSTANT_TYPE_WORLD }\n' +
      'vertex_constants { name: "u_move" type: CONSTANT_TYPE_USER value { x: 0.0 y: 1.0 z: 0.0 w: 0.0 } }\n' +
      ['u_water', 'u_shore'].map(user).join('') +
      ['shore0', 'shore9', 'shoreBed', 'shoreSand', 'shoreVerge'].map(repeated).join('')
  );
  // The moving wheat, tall grass and chaff (crops.lua), where the painter's picture of them says they grow.
  write(
    'fx/fxcrop.material',
    'name: "fxcrop"\ntags: "tile"\nvertex_program: "/fx/crop.vp"\nfragment_program: "/fx/crop.fp"\nvertex_space: VERTEX_SPACE_LOCAL\n' +
      'vertex_constants { name: "view_proj" type: CONSTANT_TYPE_VIEWPROJ }\nvertex_constants { name: "world" type: CONSTANT_TYPE_WORLD }\n' +
      ['u_crop', 'u_px', 'u_chunk', 'u_men']
        .map(name => user(name).replace('fragment_constants', 'vertex_constants'))
        .join('') +
      user('u_dots') +
      sampler('crops')
        .replace('MODE_MIN_LINEAR', 'MODE_MIN_NEAREST')
        .replace('MODE_MAG_LINEAR', 'MODE_MAG_NEAREST')
  );
  // What glides between two ticks (fx.lua GLIDE), in the mesh's own space: over the tops, and in the sky.
  const glide = text =>
    text.replace('/fx/fx.vp', '/fx/glide.vp').replace('VERTEX_SPACE_WORLD', 'VERTEX_SPACE_LOCAL') +
    'vertex_constants { name: "world" type: CONSTANT_TYPE_WORLD }\n' +
    'vertex_constants { name: "u_glide" type: CONSTANT_TYPE_USER value { x: 1.0 y: 0.0 z: 0.0 w: 0.0 } }\n';
  write('fx/fxroof.material', glide(fxMaterial('fxroof', 'roof', 'fx.fp')));
  write('fx/fxadd.material', fxMaterial('fxadd', 'fxadd', 'fx.fp'));
  /* The sky (lab.js after the tops, in its order; the render's sky passes, over the fog shade and under the
     focus cone): daylight's light map repeated over the map, the air, the screen's atmosphere (window px),
     the lights over it. */
  write('fx/fxsun.material', fxMaterial('fxsun', 'sky', 'sun.fp', 'REPEAT'));
  write('fx/fxsky.material', glide(fxMaterial('fxsky', 'sky', 'fx.fp')));
  // The chimneys' smoke (fx.lua smoke_mesh): in the sky pass after the air, in the mesh's own space.
  write(
    'fx/fxsmoke.material',
    'name: "fxsmoke"\ntags: "sky"\nvertex_program: "/fx/smoke.vp"\nfragment_program: "/fx/smoke.fp"\nvertex_space: VERTEX_SPACE_LOCAL\n' +
      'vertex_constants { name: "view_proj" type: CONSTANT_TYPE_VIEWPROJ }\nvertex_constants { name: "world" type: CONSTANT_TYPE_WORLD }\n' +
      'vertex_constants { name: "u_smoke" type: CONSTANT_TYPE_USER value { x: 0.0 y: 0.0 z: 0.0 w: 0.0 } }\n'
  );
  // The desert's dust (fx.lua dust_mesh): in the sky pass after the air's 'x', under the smoke, in the mesh's own space.
  write(
    'fx/fxdust.material',
    'name: "fxdust"\ntags: "sky"\nvertex_program: "/fx/dust.vp"\nfragment_program: "/fx/dust.fp"\nvertex_space: VERTEX_SPACE_LOCAL\n' +
      'vertex_constants { name: "view_proj" type: CONSTANT_TYPE_VIEWPROJ }\nvertex_constants { name: "world" type: CONSTANT_TYPE_WORLD }\n' +
      'vertex_constants { name: "u_dust" type: CONSTANT_TYPE_USER value { x: 0.0 y: 0.0 z: 0.0 w: 0.0 } }\n' +
      'vertex_constants { name: "u_cells" type: CONSTANT_TYPE_USER value { x: 0.0 y: -1.0 z: 0.0 w: -1.0 } }\n'
  );
  write('fx/fxscreen.material', fxMaterial('fxscreen', 'screen', 'fx.fp'));
  write('fx/fxsky2.material', fxMaterial('fxsky2', 'sky2', 'fx.fp'));
  for (const [id, material] of FX_MESHES) {
    if (material === 'fxcrop') {
      write(`fx/${id}.buffer`, cropBuffer(id));
      continue;
    }
    if (material === 'fxsmoke' || material === 'fxdust') {
      write(
        `fx/${id}.buffer`,
        JSON.stringify([
          { name: 'position', type: 'float32', count: 3, data: new Array(9).fill(0) },
          {
            name: material === 'fxdust' ? 'dust' : 'smoke',
            type: 'float32',
            count: 4,
            data: new Array(12).fill(0)
          },
          { name: 'corner', type: 'float32', count: 2, data: new Array(6).fill(0) }
        ])
      );
      continue;
    }
    write(
      `fx/${id}.buffer`,
      JSON.stringify([
        { name: 'position', type: 'float32', count: 3, data: new Array(9).fill(0) },
        { name: 'texcoord0', type: 'float32', count: 2, data: new Array(6).fill(0) },
        { name: 'rgba', type: 'float32', count: 4, data: new Array(12).fill(0) },
        // The crowns' mesh: each vertex's crown (x, z, radius m, wind) and part (cluster, leaf, point, kind).
        ...(id === 'fxb' || id === 'fxv' || id === 'fxn'
          ? ['sway', 'leaf'].map(name => ({ name, type: 'float32', count: 4, data: new Array(12).fill(0) }))
          : []),
        // What glides between ticks: each vertex's place and alpha a tick ago (fx.lua GLIDE).
        ...(id === 'fxx' || id === 'fxw' || id === 'fxj'
          ? [{ name: 'from', type: 'float32', count: 3, data: new Array(9).fill(0) }]
          : []),
        // The moving water: each vertex's place (x, z, the banks north and south, metres) and what it is.
        ...(id === 'fxo' || id === 'fxr' || id === 'fxh'
          ? ['place', 'part'].map(name => ({ name, type: 'float32', count: 4, data: new Array(12).fill(0) }))
          : [])
      ])
    );
  }
  write('fx/down.material', quadMaterial('down', 'down.fp', sampler('scene')));
  write('fx/fill.material', quadMaterial('fill', 'fill.fp', user('fill')));
  const buffer = (pos, uv) =>
    JSON.stringify([
      { name: 'position', type: 'float32', count: 3, data: pos },
      { name: 'texcoord0', type: 'float32', count: 2, data: uv }
    ]);
  for (const id of ['fogv', 'fogp', 'fogt'])
    write(`fx/${id}.buffer`, buffer(new Array(9).fill(0), new Array(6).fill(0)));
  write(
    'fx/post.buffer',
    buffer([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, -1, 0, 1, 1, 0, -1, 1, 0], [0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1])
  );
}

/* The effects' meshes (fx.lua): each its own object under the view, at the depth that puts it among the
   tiles and the men (ground.lua Z: ground overview .01, tiles .03, over overview .045, tiles .05; actors.lua:
   shadows .07, the dead .08, the living .1 to .13, flashes .15; tops .2 and .25, roofs .3). */
const FX_MESHES = [
  ['fxo', 'fxwater', 0.005], // the moving water, through the hole the ground's tiles leave (water.lua)
  ['fxh', 'fxshore', 0.034], // the menu's river or sea north of the map, over its tiles' overhang (water.lua)
  ['fxr', 'fxwater', 0.036], // over them: foam on the sand, rain rings, mooring ropes (water.lua)
  ['fxv', 'fxbreeze', 0.039], // the woodland floor's plants (fx.lua keptWoods, swayed by fx/breeze.vp)
  ['fxu', 'fxtile', 0.04], // under the 'over' layer: strikes, marks, pools
  ['fxn', 'fxbreeze', 0.041], // the footprints, among them (fx.lua traces, faded by fx/breeze.vp)
  ['fxg', 'fxtile', 0.042], // what the 'u' layer draws after the footprints
  ['fxpaint', 'fxpaint', 0, true], // offscreen atlas only
  ['fxdecals', 'fxdecals', 0.04225],
  ['fxfresh', 'fxtile', 0.0425], // live marks, pools and drag trails
  ['fxboat', 'fxboat', 0.043], // campaign hulls and wakes, below the over tiles and actors
  ['fxairshadow', 'fxtile', 0.059],
  ['fxairchuteShadow', 'fxtile', 0.0595],
  ['fxe', 'fxtile', 0.06], // over it, under the men's shadows: scars, objectives, effects, grenades
  ['fxb', 'fxbreeze', 0.061], // the crowns swaying in the wind (fx.lua, swayed by fx/breeze.vp)
  ['fxf', 'fxtile', 0.062], // what the 'e' layer draws after the crowns (objectives, effects, grenades)
  // the moving wheat and grass, over the ground and under the men's shadows (crops.lua): gaps, chaff, stalks
  ['fxcg', 'fxcrop', 0.0651],
  ['fxcd', 'fxcrop', 0.0652],
  ...[1, 2, 3, 4, 5, 6].map(k => ['fxc' + k, 'fxcrop', 0.0653]),
  ['fxp', 'fxtile', 0.065], // the earth a landing tracer throws up (per frame)
  ['fxfallenShadow', 'fxsettled', 0.07],
  ['fxfallen', 'fxsettled', 0.08],
  ['fxs', 'fxcloud', 0.16], // smoke over the men
  ['fxm', 'fxtile', 0.17], // the marks over the men (per frame)
  ['fxw', 'fxroof', 0.35], // over the tops: wall strikes, flying debris
  ['fxa', 'fxadd', 0], // added light, each tick
  ['fxt', 'fxadd', 0], // the tracers (per frame)
  ['fxd', 'fxsun', 0.1], // daylight's cloud shadows (per frame)
  ['fxx', 'fxsky', 0.2], // birds, chimney smoke, the fountain, pollen (climate.js air)
  ['fxi', 'fxdust', 0.202], // the desert's dust, from the battle time every frame (fx/dust.vp; ?dustGpu=0: in fxx)
  ['fxz', 'fxsmoke', 0.205], // the chimneys' smoke, from the battle time every frame (fx/smoke.vp; ?airGpu=0: in fxx)
  ['fxj', 'fxsky', 0.21], // what climate.js air draws over that smoke: the hedges' sun rays, glints, pollen (?airGpu)
  ['fxk', 'fxscreen', 0, true], // the atmosphere, in window px (per frame; not under the view)
  ['fxl', 'fxsky2', -0.01], // the lighthouse's beam, turned every frame (fx.lua)
  ['fxy', 'fxsky2', 0], // lit window panes, harbour lights
  ['fxairblast', 'fxsky2', -0.006],
  ['fxairsoldier', 'fxsky2', -0.0055],
  ['fxairstraps', 'fxsky2', -0.005],
  ['fxaircanopy', 'fxsky2', -0.0045],
  ['fxairflight', 'fxsky2', -0.004],
  ['fxq', 'fxsky2', 0.01] // where his grenade would land, the aim guides, the squads' symbols (per frame)
];

/* The crops' meshes never change (fx/crop.vp): each vertex says which stalk, gap or bit of chaff it is of, and
   which corner. Its position only gives the mesh the map's size, for the engine not to cull it. */
function cropBuffer(id) {
  const position = [],
    part = [];
  const quad = (n, k, kind) => {
    for (const corner of [0, 1, 2, 0, 2, 3]) {
      position.push(corner === 1 || corner === 2 ? 512 : -512, corner > 1 ? 512 : -512, 0);
      part.push(n, corner, k, kind);
    }
  };
  if (id === 'fxcg') for (let n = 0; n < 24; n++) quad(n, 0, 1);
  else if (id === 'fxcd') for (let n = 0; n < 2048; n++) quad(n >> 1, 0, 2 + (n & 1));
  else for (let k = 0; k < 16; k++) for (let n = 0; n < 256; n++) quad(n, k, 0);
  return JSON.stringify([
    { name: 'position', type: 'float32', count: 3, data: position },
    { name: 'part', type: 'float32', count: 4, data: part }
  ]);
}

function liveScene(write, world) {
  const quote = text => JSON.stringify(text);
  const sprite = (atlas, material = '/builtins/materials/sprite.material') =>
    `embedded_components { id: "sprite" type: "sprite" data: ${quote(
      `default_animation: "f"\nmaterial: "${material}"\ntextures { sampler: "texture_sampler" texture: "${atlas}" }\n`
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
  // A voice (listen.lua sets each clip it plays, streamed from the site): its own sound, a moment of silence.
  const silence = Buffer.alloc(44 + 2);
  silence.write('RIFF', 0);
  silence.writeUInt32LE(36 + 2, 4);
  silence.write('WAVEfmt ', 8);
  silence.writeUInt32LE(16, 16);
  silence.writeUInt16LE(1, 20); // PCM
  silence.writeUInt16LE(1, 22); // mono
  silence.writeUInt32LE(48000, 24);
  silence.writeUInt32LE(96000, 28);
  silence.writeUInt16LE(2, 32);
  silence.writeUInt16LE(16, 34);
  silence.write('data', 36);
  silence.writeUInt32LE(2, 40);
  write('silence.wav', silence);
  write(
    'sound.go',
    `embedded_components { id: "sound" type: "sound" data: ${quote('sound: "/silence.wav"\ngroup: "master"\n')} }\n`
  );
  /* Ogg Opus (the site's clips are Opus twins of its MP3s) is an optional decoder: every platform's engine
     links it. */
  write('braid.appmanifest', manifest());
  // The same, looping: a tank's engine and tracks (tank_sound.lua).
  write(
    'loop.go',
    `embedded_components { id: "sound" type: "sound" data: ${quote('sound: "/silence.wav"\nlooping: 1\ngroup: "master"\n')} }\n`
  );
  write('flash.go', sprite('/flash.atlas'));
  write('roof.go', sprite('/blank.atlas', '/fx/roof.material'));
  write(
    'view.go',
    'components { id: "view" component: "/view.script" }\n' +
      'components { id: "hud" component: "/hud.gui" }\n' +
      `embedded_components { id: "men" type: "factory" data: ${quote('prototype: "/man.go"\n')} }\n` +
      `embedded_components { id: "flashes" type: "factory" data: ${quote('prototype: "/flash.go"\n')} }\n` +
      // The painted ground's tiles (ground.lua): one sprite each, with its own texture.
      `embedded_components { id: "tiles" type: "factory" data: ${quote('prototype: "/man.go"\n')} }\n` +
      // The battle's sound (listen.lua): a voice each, up to audio.js's 48 at once.
      `embedded_components { id: "sounds" type: "factory" data: ${quote('prototype: "/sound.go"\n')} }\n` +
      `embedded_components { id: "loops" type: "factory" data: ${quote('prototype: "/loop.go"\n')} }\n` +
      // ... and the tops over the men (the 'tops' layer and the roofs).
      `embedded_components { id: "tops" type: "factory" data: ${quote('prototype: "/roof.go"\n')} }\n` +
      // The fog shade's triangles (filled each frame by view.script) and the screen pass's quad.
      ['fogv', 'fogp', 'fogt', 'fogvg', 'fogpg', 'fogtg', 'post']
        .map(
          id =>
            `embedded_components { id: "${id}" type: "mesh" data: ${quote(
              `material: "/fx/${id}.material"\nvertices: "/fx/${id}.buffer"\nprimitive_type: PRIMITIVE_TRIANGLES\nposition_stream: "position"\nnormal_stream: ""\n`
            )} }\n`
        )
        .join('')
  );
  write('terrain.go', 'components { id: "ground" component: "/terrain.sprite" }\n');
  for (const [id, material] of FX_MESHES)
    write(
      `fx/${id}.go`,
      `embedded_components { id: "mesh" type: "mesh" data: ${quote(
        `material: "/fx/${material}.material"\nvertices: "/fx/${id}.buffer"\nprimitive_type: PRIMITIVE_TRIANGLES\nposition_stream: "position"\nnormal_stream: ""\n`
      )} }\n`
    );
  fx(write, quote);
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
${FX_MESHES.filter(m => !m[3])
  .map(([id]) => `  children: "${id}"`)
  .join('\n')}
}
${FX_MESHES.map(
  ([id, , z]) => `instances {
  id: "${id}" prototype: "/fx/${id}.go"
  position { x: 0 y: 0 z: ${z} }
  rotation { x: 0 y: 0 z: 0 w: 1 }
}`
).join('\n')}
instances {
  id: "map" prototype: "/terrain.go"
  position { x: 0 y: 0 z: 0 }
  rotation { x: 0 y: 0 z: 0 w: 1 }
  scale3 { x: ${scale} y: ${scale} z: 1 }
}
`
  );
}

// Defold 1.14.2 editor/app_manifest.clj, webgpu-toggles for the wasm-web comparison.
// The default GL adapter stays linked. Bob derives the additional WGSL target from the manifest.
function manifest(preset = 'webgl') {
  const platforms = [
    'x86_64-linux',
    'arm64-linux',
    'x86_64-osx',
    'arm64-osx',
    'x86_64-win32',
    'x86-win32',
    'js-web',
    'wasm-web',
    'wasm_pthread-web',
    'armv7-android',
    'arm64-android',
    'arm64-ios',
    'x86_64-ios'
  ];
  return (
    'platforms:\n' +
    platforms
      .map(p => {
        const dual = p === 'wasm-web' && preset === 'dual';
        const flags = dual
          ? `      emscriptenLinkFlags:
        - USE_WEBGPU=1
        - GL_WORKAROUND_SAFARI_GETCONTEXT_BUG=0
        - ASYNCIFY=1
        - ASYNCIFY_IGNORE_INDIRECT=1
        - 'ASYNCIFY_ADD=["main","dmEngineCreate(*)","requestDeviceCallback(*)","WebGPUCreateSwapchain(*)","instanceRequestAdapterCallback(*)"]'
`
          : '';
        return `  ${p}:
    context:
      symbols: [AudioDecoderOpus, ResourceTypeOpus${dual ? ', GraphicsAdapterWebGPU' : ''}]
      libs: [decoder_opus, opus${dual ? ', graphics_webgpu' : ''}]
${flags}`;
      })
      .join('')
  );
}
module.exports.manifest = manifest;
