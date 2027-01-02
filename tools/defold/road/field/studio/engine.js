// Bidirectional v1 data boundary between the editor and the BRAID runtime.
// A running battle may change its own geometry and objectives. Never hand
// the engine references into the draft, saved scenarios, or undo history.
(function (root) {
  'use strict';

  const sides = ['us', 'ge'];
  const sideNames = ['US', 'German'];
  const letters = 'ABCDEF';
  const lines = {
    road: [7, 1, 30],
    hedge: [3.4, 0.5, 14],
    wall: [1.1, 0.2, 8],
    trench: [4.8, 0.5, 14]
  };
  const circles = {
    tree: [5, 1, 30],
    foxhole: [1.8, 0.5, 20],
    crater: [3, 0.5, 20]
  };
  const types = [
    ...sides,
    'objective',
    'house',
    'field',
    'nest',
    ...Object.keys(lines),
    ...Object.keys(circles)
  ];
  const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
  const isRecord = v => v !== null && typeof v === 'object' && !Array.isArray(v);

  function number(value, fallback, min, max, label, integer = false) {
    if (value === undefined) value = fallback;
    if (!Number.isFinite(value) || value < min || value > max || (integer && !Number.isInteger(value))) {
      throw new Error(
        label + ' must be ' + (integer ? 'a whole number ' : '') + 'between ' + min + ' and ' + max + '.'
      );
    }
    return value;
  }

  function string(value, fallback, limit, label, multiline = false) {
    if (value === undefined) return fallback;
    if (typeof value !== 'string' || value.length > limit)
      throw new Error(label + ' must be text up to ' + limit + ' characters.');
    return (
      value.replace(multiline ? /[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/g : /[\x00-\x1f\x7f]/g, ' ').trim() ||
      fallback
    );
  }

  function choice(value, choices, label) {
    if (value === undefined) return choices[0];
    if (!choices.includes(value)) throw new Error(label + ' must be one of ' + choices.join(', ') + '.');
    return value;
  }

  // Accept incomplete drafts. Whitelist every stored key and reject bad
  // numbers rather than coercing a malformed position to (0,0).
  function sanitize(raw) {
    if (!isRecord(raw) || raw.format !== 'braid-mission' || raw.version !== 1)
      throw new Error('Choose a BRAID mission file in version 1 format.');
    if (!Array.isArray(raw.objects) || raw.objects.length > 1200)
      throw new Error('The map needs a list of up to 1,200 objects.');
    const size = number(raw.size, 400, 250, 800, 'Map size', true);
    // Bound total area and distance, not just object count. A stack of
    // map-wide fields or hundreds of diagonal walls is costly to paint.
    const squads = [0, 0];
    let guns = 0,
      flags = 0,
      houses = 0,
      fieldArea = 0,
      lineLength = 0;
    const objects = Array.from(raw.objects, (o, i) => {
      const id = 'Object ' + (i + 1);
      if (!isRecord(o) || !types.includes(o.type)) throw new Error(id + ' has an unknown type.');
      const read = (key, def, lo, hi) => number(o[key], def, lo, hi, id + ' ' + key);
      const coordinate = key => read(key, undefined, 0, size);
      const type = o.type;
      const item = { type, x: coordinate('x'), z: coordinate('z') };
      if (type === 'us' || type === 'ge') {
        const i = sides.indexOf(type);
        if (++squads[i] > 8) throw new Error('Use at most eight ' + sideNames[i] + ' squads.');
      }
      if (type === 'nest') {
        if (++guns > 24) throw new Error('Use at most 24 machine-gun nests.');
        item.angle = read('angle', 0, -360, 360);
        item.side = number(o.side, 0, 0, 1, id + ' side', true);
        if (o.autoFill !== undefined) item.autoFill = choice(o.autoFill, [false, true], id + ' auto-fill');
      }
      if (type === 'house' && o.skin === 'pillbox') item.skin = 'pillbox';
      if (
        type === 'wall' &&
        [
          'wire',
          'hedgehog',
          'shingle',
          'craft',
          'tide',
          'supplies',
          'breach',
          'sandbags',
          'teeth',
          'logs',
          'stakes',
          'gate'
        ].includes(o.skin)
      )
        item.skin = o.skin;
      if (type === 'objective') {
        if (++flags > letters.length) throw new Error('Use at most six objectives.');
        item.r = read('r', 25, 5, 100);
        item.name = string(o.name, '', 40, id + ' objective name');
        item.priority = read('priority', 1, 0.1, 10);
        item.initial = choice(o.initial, ['neutral', 'us', 'ge'], id + ' starting owner');
      } else if (type === 'house' || type === 'field') {
        const house = type === 'house';
        if (house && ++houses > 100) throw new Error('The map supports up to 100 houses.');
        item.w = read('w', house ? 20 : 60, house ? 6 : 2, house ? 100 : size);
        item.h = read('h', house ? 12 : 40, house ? 6 : 2, house ? 100 : size);
        item.angle = read('angle', 0, -360, 360);
        if (house) item.roof = choice(o.roof, ['slate', 'clay', 'tin'], id + ' roof');
        else {
          item.crop = choice(o.crop, ['wheat', 'plough', 'green'], id + ' crop');
          fieldArea += item.w * item.h;
          if (fieldArea > 4 * size * size)
            throw new Error(
              'Combined field area exceeds four times the map area. Remove overlapping fields.'
            );
        }
      } else if (lines[type]) {
        item.x2 = coordinate('x2');
        item.z2 = coordinate('z2');
        item.w = read('w', ...lines[type]);
        const length = Math.hypot(item.x - item.x2, item.z - item.z2);
        if (length < 0.1) throw new Error(id + ' needs two separate endpoints.');
        lineLength += length;
        if (lineLength > 60 * size)
          throw new Error('Keep roads, hedges, walls and trenches under ' + 60 * size + ' m combined.');
      } else if (circles[type]) item.r = read('r', ...circles[type]);
      return item;
    });
    return {
      format: 'braid-mission',
      version: 1,
      ...(raw.chapter != null ? { chapter: number(raw.chapter, 1, 1, 6, 'Campaign chapter', true) } : {}),
      victory: choice(raw.victory, ['points', 'us', 'ge'], 'Victory condition'),
      name: string(raw.name, 'Untitled mission', 80, 'Mission name'),
      brief: string(raw.brief, '', 2000, 'Briefing', true),
      seed: number(raw.seed, 7, 0, 4294967295, 'Seed', true),
      size,
      duration: number(raw.duration, 300, 60, 1800, 'Duration', true),
      perSquad: number(raw.perSquad, 8, 4, 8, 'Squad size', true),
      objects
    };
  }

  // Use BRAID's two files with the editor marker at the centroid. For an
  // odd headcount, the last soldier takes the center. Heading comes from
  // issued geography only and never from the opposing deployment.
  function deploy(marker, count, objectives) {
    const { x, z } = marker;
    const nearest = objectives.reduce(
      (best, p) => (!best || distance(marker, p) < distance(marker, best) ? p : best),
      null
    );
    const heading =
      nearest && distance(marker, nearest) > 1
        ? Math.atan2(nearest.x - x, nearest.z - z)
        : marker.type === 'ge'
          ? Math.PI
          : 0;
    const pairs = Math.floor(count / 2);
    const members = [];
    for (let i = 0; i < pairs; i++) {
      const dz = (0.5 * (pairs - 1) - i) * 4.5 * (Math.cos(heading) < 0 ? -1 : 1);
      members.push({ x: x - 4.5, z: z + dz }, { x: x + 4.5, z: z + dz });
    }
    if (count % 2) members.push({ x, z });
    return { x, z, heading, members };
  }

  function compileMap(m) {
    const features = [],
      roads = [],
      nests = [],
      fields = [],
      objectives = [];
    for (const o of m.objects) {
      const { type, x, z, w, x2, z2 } = o;
      switch (type) {
        case 'nest':
          nests.push({ x, z, a: (o.angle * Math.PI) / 180, side: o.side, autoFill: o.autoFill === true });
          break;
        case 'objective':
          objectives.push({ ...o, id: letters[objectives.length] });
          break;
        case 'road':
          roads.push({
            pts: [
              [x, z],
              [x2, z2]
            ],
            w
          });
          break;
        case 'house': {
          const shape = root.BraidTerrain.building({
            x,
            z,
            w,
            d: o.h,
            a: (o.angle * Math.PI) / 180,
            doors: ['front', 'back']
          });
          const room = shape.find(f => f.type === 'building');
          room.missionRoof = o.roof;
          if (o.skin === 'pillbox') room.pillbox = true;
          features.push(...shape);
          break;
        }
        case 'field':
          fields.push({ ...o });
          break;
        case 'wall':
        case 'hedge':
          features.push({
            type: type === 'wall' ? 'cwall' : 'hedgerow',
            x: (x + x2) / 2,
            z: (z + z2) / 2,
            hw: Math.hypot(x2 - x, z2 - z) / 2,
            hd: w / 2,
            a: Math.atan2(z2 - z, x2 - x),
            h:
              type !== 'wall'
                ? 2.2
                : {
                    wire: 0.14,
                    hedgehog: 1.12,
                    craft: 1.5,
                    tide: 0.01,
                    supplies: 0.88,
                    shingle: 0.67,
                    breach: 2.45,
                    sandbags: 0.75,
                    teeth: 1.28,
                    logs: 1.04,
                    stakes: 0.94,
                    gate: 1.45
                  }[o.skin] || 1.35,
            ...(o.skin ? { works: o.skin } : {})
          });
          break;
        case 'trench':
          // Terrain.featureAt compares distance from the axis to half width.
          features.push({ type, x, z, x2, z2, w: w / 2, depth: 1.5 });
          break;
        case 'tree':
          features.push({ type: 'hedge', x, z, r: 0.65, h: 5, canopy: o.r });
          break;
        case 'foxhole':
        case 'crater':
          features.push({ type, x, z, r: o.r, depth: type === 'foxhole' ? 1.4 : 0.75 });
          break;
      }
    }
    const positions = sides.map(side =>
      m.objects.filter(o => o.type === side).map(o => deploy(o, m.perSquad, objectives))
    );
    const mean = (p, key) => (p.length ? p.reduce((sum, o) => sum + o[key], 0) / p.length : m.size / 2);
    const [usZ, geZ] = positions.map(p => mean(p, 'z'));
    const spawn = {
      positions,
      centres: positions.map(p => mean(p, 'x')),
      usZ,
      geZ,
      hqUsZ: usZ,
      hqGeZ: geZ,
      spacing: 0
    };
    const coast = m.chapter === 1 || m.chapter === 2 ? m.size * (m.chapter === 1 ? 0.636 : 0.724) : 0;
    // Use one set of sandbag solids for the editor, pathfinder and live world.
    if (nests.length) {
      if (!root.BraidNests) throw Error('Gun emplacements need the BRAID crew module.');
      features.push(...root.BraidNests.features(nests));
    }
    return { nests, coast, size: m.size, victory: m.victory, features, roads, fields, objectives, spawn };
  }

  function check(country) {
    const { objectives, spawn, size } = country;
    const errors = [];
    spawn.positions.forEach((p, side) => {
      if (!p.length) errors.push('Place at least one ' + sideNames[side] + ' squad.');
      if (p.length > 8) errors.push('Use at most eight ' + sideNames[side] + ' squads.');
    });
    if (!objectives.length) errors.push('Add a capture objective.');
    if (objectives.length > letters.length) errors.push('Use at most six objectives.');
    if (errors.length) return errors;

    if (country.victory !== 'points' && objectives.every(p => p.initial === country.victory))
      return [
        'Leave at least one objective outside attacker control or change the victory condition to points.'
      ];
    const terrain = root.BraidTerrain.create(country);
    const free = point =>
      (!country.coast || point.z <= country.coast) && terrain.free(point.x, point.z, 0.65);
    const starts = [];
    for (const [i, n] of country.nests.entries()) {
      const name = 'MG nest ' + (i + 1);
      if (
        Math.min(n.x, n.z, size - n.x, size - n.z) < 5 ||
        country.nests.slice(0, i).some(p => distance(p, n) < 7)
      )
        errors.push('Leave 5 m at the edge and 7 m between gun pivots. Check ' + name + '.');
      for (const role of ['gunner', 'assistant']) {
        const p = root.BraidNests.at(n, n.a, root.BraidNests.PLACE[role]);
        if (!free(p)) errors.push('Clear the ' + role + ' position at ' + name + '.');
        starts.push({ ...p, label: name + ' ' + role, crew: true });
      }
    }
    spawn.positions.forEach((positions, side) => {
      positions.forEach((p, i) => {
        const label = sideNames[side] + ' squad ' + (i + 1);
        if (!free(p) || !p.members.every(free))
          errors.push(
            'Move ' + label + ' to open ground with room for the formation and clear of map edges.'
          );
        const other = starts.find(
          s =>
            !s.crew && (distance(s, p) < 16 || s.members.some(a => p.members.some(b => distance(a, b) < 2)))
        );
        if (other)
          errors.push(
            'Place ' + label + ' at least 16 m from ' + other.label + ' with room for both squads.'
          );
        starts.push({ ...p, label });
      });
    });
    objectives.forEach((p, i) => {
      if (!free(p)) errors.push('Move objective ' + p.id + ' off solid cover and away from the map edge.');
      const other = objectives.slice(0, i).find(o => distance(o, p) < 5);
      if (other) errors.push('Place objectives ' + other.id + ' and ' + p.id + ' at least 5 m apart.');
    });
    if (errors.length) return errors;

    // Reuse the actual 1 m navigation grid. Every start and flag must
    // share one walkable region. Skip A* when the straight walk is clear.
    const anchor = objectives[0];
    for (const point of starts.concat(objectives.slice(1))) {
      if (
        terrain.segmentBlocked(point.x, point.z, anchor.x, anchor.z, 0.65) &&
        !terrain.path(point.x, point.z, anchor.x, anchor.z, size * size)
      ) {
        const label = point.label || 'Objective ' + point.id;
        errors.push(label + ' has no route to objective A. Leave a gap in the barriers.');
        break;
      }
    }
    return errors;
  }

  // Cache only the exact validated JSON. No terrain, roster or mutable
  // gameplay objects are shared between separate plays of the same draft.
  let checked = '';
  function prepare(raw) {
    const mission = sanitize(raw);
    const map = compileMap(mission);
    const key = JSON.stringify(mission);
    const errors = checked === key ? [] : check(map);
    if (!errors.length) checked = key;
    return { mission, map, errors };
  }

  function validate(raw) {
    try {
      return prepare(raw).errors;
    } catch (err) {
      return [err.message];
    }
  }

  function battleOptions(raw) {
    const { mission, map, errors } = prepare(raw);
    if (raw.campaign === true && mission.chapter) map.campaign = mission.chapter;
    if (errors.length) throw new Error(errors.join(' '));
    return {
      scenario: 'mission',
      armor: 0,
      trucks: 0,
      swap: false,
      respawn: false,
      // The Shingle has a fixed roster, including three preplaced wrecks.
      // Override inherited Meeting options before World creates either side's
      // replacement account or air missions. Scripted defender returns are separate.
      ...(map.campaign === 1
        ? { supportPoints: false, airSupport: false, aaSites: false, supportScene: null }
        : {}),
      nests: map.nests.length > 0,
      missionMap: map,
      seed: mission.seed,
      squads: map.spawn.positions[0].length,
      enemySquads: map.spawn.positions[1].length,
      duration: mission.duration,
      perSquad: mission.perSquad,
      trenchSpots: true
    };
  }
  function start(raw) {
    return root.BraidWorld.createBattle(battleOptions(raw));
  }

  root.MissionEngine = Object.freeze({
    sanitize,
    compile: raw => compileMap(sanitize(raw)),
    validate,
    battleOptions,
    start
  });
})(globalThis);
