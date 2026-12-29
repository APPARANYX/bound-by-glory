// Coordinates in these sketches run from the north edge down. Storage is north-positive.
function template(kind = 'bocage', size = 400, seed = 107) {
  let state = seed;
  const rand = () => (state = (Math.imul(1664525, state) + 1013904223) >>> 0) / 4294967296;
  const m = {
    format: 'braid-mission',
    version: 1,
    name: 'Untitled mission',
    brief: '',
    size,
    seed,
    duration: 300,
    perSquad: 8,
    objects: []
  };
  if (kind === 'blank') return m;
  const round = n => Math.round(n * 10) / 10;
  const put = (type, x, y, data = {}) => m.objects.push({ type, x: round(x), z: round(size - y), ...data });
  const squad = (side, ...pairs) => pairs.forEach(([x, y]) => put(side, x, y));
  const obj = (x, y, r, name, priority = 1, initial = 'neutral') =>
    put('objective', x, y, { r, name, priority, initial });
  const line = (type, w, ...pairs) => {
    for (let i = 1; i < pairs.length; i++) {
      const [x2, y] = pairs[i];
      put(type, ...pairs[i - 1], { x2, z2: size - y, w });
    }
  };
  const road = (...p) => line('road', 8, ...p),
    track = (...p) => line('road', 4, ...p);
  const hedge = (...p) => line('hedge', 3.1, ...p),
    wall = (...p) => line('wall', 1.2, ...p),
    trench = (...p) => line('trench', 3, ...p);
  const field = (x, y, w, h, angle = 0, crop = 'wheat') => put('field', x, y, { w, h, angle, crop });
  const house = (x, y, w, h, angle = 0, roof = 'slate') => put('house', x, y, { w, h, angle, roof });
  const tree = (x, y, r = 4 + rand() * 3) => put('tree', x, y, { r: round(r) });
  function grove(x, y, w, h, n) {
    for (let i = 0; i < n; i++) {
      const a = rand() * Math.PI * 2,
        t = Math.sqrt(rand()),
        xx = x + Math.cos(a) * t * w,
        yy = y + Math.sin(a) * t * h;
      if (xx < 1 || xx > size - 1 || yy < 1 || yy > size - 1) continue;
      if (!m.objects.some(o => o.type === 'tree' && Math.hypot(o.x - xx, o.z - size + yy) < 5)) tree(xx, yy);
    }
  }
  function holes(x, y, w, h, n) {
    for (let i = 0; i < n; i++)
      put('crater', x + (rand() - 0.5) * w, y + (rand() - 0.5) * h, { r: round(2.5 + rand() * 3.6) });
  }
  if (kind === 'bocage') {
    m.name = 'Bocage Crossroads';
    m.brief = 'Take the village crossroads. Use the hedgerows to reach the orchard and the eastern farm.';
    field(44, 64, 83, 104, -8, 'green');
    field(164, 63, 113, 97, 8, 'wheat');
    field(351, 68, 93, 126, -5, 'plough');
    field(56, 298, 91, 117, 8, 'wheat');
    field(289, 322, 75, 104, -12, 'green');
    field(358, 293, 54, 69, -12, 'wheat');
    field(210, 348, 49, 80, 9, 'plough');
    field(24, 203, 53, 42, -6, 'green');
    field(314, 161, 60, 37, -9, 'wheat');
    road(
      [0, 163],
      [54, 170],
      [96, 183],
      [142, 184],
      [176, 194],
      [211, 199],
      [255, 213],
      [303, 212],
      [354, 225],
      [400, 244]
    );
    road(
      [129, 400],
      [147, 351],
      [151, 314],
      [171, 279],
      [180, 244],
      [211, 199],
      [221, 168],
      [247, 131],
      [263, 91],
      [298, 46],
      [313, 0]
    );
    track([0, 265], [43, 259], [74, 251], [100, 225], [96, 183], [107, 142], [94, 104], [103, 0]);
    track([211, 199], [254, 171], [301, 149], [358, 128], [400, 126]);
    track([184, 236], [225, 251], [270, 269], [308, 274], [333, 260], [354, 225]);
    track([151, 314], [190, 302], [213, 302], [224, 324], [226, 359]);
    track([133, 183], [144, 157], [159, 144], [185, 145], [222, 166]);
    hedge([4, 119], [66, 127], [84, 121]);
    hedge([90, 22], [85, 69], [86, 108]);
    hedge([109, 24], [113, 83], [120, 112]);
    hedge([123, 118], [170, 112]);
    hedge([183, 110], [228, 104], [237, 76]);
    hedge([252, 19], [248, 43], [241, 57]);
    hedge([291, 111], [315, 123], [344, 124]);
    hedge([304, 14], [297, 77], [296, 92]);
    hedge([352, 135], [377, 133], [395, 146]);
    hedge([5, 226], [32, 231], [65, 228]);
    hedge([74, 229], [88, 220]);
    hedge([10, 278], [32, 270], [57, 265]);
    hedge([82, 257], [101, 253], [112, 287]);
    hedge([113, 303], [115, 336], [110, 367]);
    hedge([125, 232], [124, 251], [146, 263], [160, 257]);
    hedge([147, 205], [135, 218], [134, 224]);
    hedge([203, 268], [245, 281], [253, 295]);
    hedge([182, 324], [191, 388]);
    hedge([245, 309], [236, 371]);
    hedge([249, 385], [294, 391], [308, 381]);
    hedge([324, 274], [316, 313], [320, 345]);
    hedge([336, 259], [374, 269], [397, 271]);
    hedge([329, 332], [364, 343], [385, 330]);
    hedge([393, 202], [365, 190], [363, 165]);
    hedge([123, 139], [135, 145]);
    hedge([145, 156], [142, 172]);
    for (const args of [
      [155, 169, 18, 12, -15, 'clay'],
      [179, 163, 22, 13, -23],
      [198, 176, 10, 15, -19],
      [132, 202, 15, 10, 3, 'tin'],
      [160, 211, 18, 11, -17, 'slate'],
      [168, 229, 11, 16, -21, 'clay'],
      [209, 226, 12, 17, -30],
      [230, 232, 20, 11, -20, 'clay'],
      [249, 238, 11, 12, -18],
      [245, 190, 18, 11, 22, 'slate'],
      [269, 191, 11, 18, -4, 'clay'],
      [258, 152, 16, 9, 28],
      [300, 232, 20, 13, 1, 'clay'],
      [325, 244, 13, 18, -19, 'tin'],
      [337, 200, 13, 17, -10],
      [353, 179, 17, 10, -12, 'clay'],
      [73, 144, 16, 10, -12, 'clay'],
      [53, 154, 11, 9, 4],
      [77, 206, 13, 11, -10],
      [174, 288, 15, 9, 16],
      [215, 285, 11, 17, 18, 'tin']
    ])
      house(...args);
    wall([147, 175], [151, 178], [164, 181]);
    wall([177, 184], [201, 188]);
    wall([151, 219], [153, 235], [163, 243]);
    wall([215, 243], [242, 253], [260, 251]);
    wall([235, 180], [225, 186], [225, 196]);
    wall([248, 202], [276, 204], [281, 191]);
    wall([285, 236], [286, 250], [311, 256]);
    wall([330, 186], [329, 179], [342, 176]);
    for (let r = 0; r < 3; r++)
      for (let c = 0; c < 5; c++) tree(13 + c * 13 - 1.2 * r, 186 + r * 14 + c * 1.3, 4.4);
    for (const t of [
      [43, 143],
      [90, 114],
      [123, 159],
      [163, 135],
      [183, 133],
      [208, 141],
      [181, 180],
      [151, 230],
      [138, 236],
      [175, 252],
      [221, 216],
      [248, 250],
      [258, 222],
      [275, 249],
      [286, 222],
      [293, 195],
      [362, 196],
      [364, 177],
      [343, 152],
      [347, 288],
      [133, 294],
      [221, 275],
      [235, 299],
      [194, 338],
      [111, 312],
      [88, 242]
    ])
      tree(...t);
    for (const g of [
      [13, 12, 43, 48, 50],
      [18, 115, 35, 26, 29],
      [56, 115, 22, 15, 13],
      [69, 54, 23, 25, 13],
      [123, 12, 25, 20, 20],
      [211, 22, 27, 26, 18],
      [228, 88, 13, 31, 12],
      [295, 89, 22, 41, 24],
      [372, 16, 33, 42, 32],
      [392, 152, 30, 39, 27],
      [375, 345, 46, 35, 46],
      [349, 394, 26, 40, 25],
      [315, 364, 30, 27, 17],
      [255, 374, 19, 24, 14],
      [169, 397, 22, 41, 20],
      [56, 394, 58, 33, 52],
      [7, 354, 15, 44, 21],
      [22, 252, 26, 13, 16],
      [123, 251, 18, 17, 13],
      [107, 357, 15, 23, 12],
      [362, 267, 13, 14, 7],
      [284, 150, 16, 12, 7],
      [94, 151, 9, 14, 5],
      [198, 255, 9, 13, 5]
    ])
      grove(...g);
    holes(127, 123, 33, 10, 3);
    holes(280, 288, 27, 14, 4);
    holes(273, 177, 16, 12, 2);
    holes(69, 225, 17, 8, 2);
    obj(87, 182, 24, 'Orchard');
    obj(211, 199, 29, 'Crossroads', 1.6);
    obj(315, 212, 24, 'East farm');
    squad('us', [80, 302], [163, 312], [282, 310]);
    squad('ge', [63, 94], [182, 83], [321, 95]);
  } else if (kind === 'ridge') {
    m.name = 'Hold the Ridge';
    m.victory = 'us';
    m.duration = 240;
    m.brief =
      'The northern line holds the ridge. The southern force has an extra squad and four minutes to drive them off it.';
    road([69, 0], [98, 64], [154, 117], [170, 157], [193, 221], [217, 245], [264, 303], [306, 400]);
    track([0, 194], [90, 176], [179, 177], [261, 168], [324, 149], [400, 141]);
    for (const [x, y] of [
      [62, 153],
      [210, 135],
      [320, 118],
      [34, 251],
      [259, 257]
    ]) {
      trench([x - 29, y], [x - 14, y + 1], [x - 11, y + 7], [x + 1, y + 7], [x + 7, y + 1], [x + 25, y - 2]);
      for (let i = 0; i < 4; i++) put('foxhole', x - 21 + 14 * i, y + 17 + (i % 2) * 3, { r: 2.1 });
    }
    field(93, 306, 111, 79, -7, 'plough');
    field(337, 266, 85, 86, 9, 'green');
    hedge([38, 265], [133, 275]);
    hedge([145, 285], [142, 348]);
    hedge([312, 221], [378, 209]);
    for (const g of [
      [24, 66, 56, 60, 102],
      [261, 34, 78, 32, 88],
      [359, 73, 25, 43, 20],
      [366, 370, 39, 45, 65],
      [12, 348, 25, 48, 31],
      [224, 342, 27, 63, 37],
      [86, 249, 19, 17, 16],
      [319, 215, 20, 12, 12]
    ])
      grove(...g);
    house(129, 158, 18, 12, 6);
    house(140, 136, 10, 13, 12, 'tin');
    wall([99, 150], [103, 167], [125, 167]);
    holes(126, 222, 194, 64, 22);
    holes(303, 201, 131, 48, 16);
    obj(80, 172, 25, 'Western flank', 1, 'ge');
    obj(196, 156, 30, 'The ridge', 1.5, 'ge');
    obj(310, 144, 24, 'East dugout', 1, 'ge');
    squad('us', [66, 311], [155, 318], [266, 310], [332, 320]);
    squad('ge', [92, 129], [210, 112], [306, 103]);
  } else if (kind === 'hamlet') {
    m.name = 'The Outpost';
    m.duration = 120;
    m.perSquad = 6;
    m.brief =
      'Two patrols are closing in on the same outpost. Get to the courtyard and keep the other patrol out.';
    road([0, 101], [87, 112], [125, 126], [176, 128], [250, 118]);
    track([77, 250], [99, 182], [125, 126], [129, 78], [148, 0]);
    field(58, 46, 63, 61, -9);
    field(199, 170, 67, 56, 8, 'plough');
    hedge([25, 83], [69, 89], [83, 107]);
    hedge([162, 146], [167, 192], [187, 202]);
    hedge([83, 223], [93, 174]);
    house(97, 139, 19, 11, -15, 'clay');
    house(143, 102, 14, 24, 3);
    house(163, 117, 11, 9, 2, 'clay');
    house(135, 151, 23, 13, 9);
    wall([80, 137], [84, 151], [103, 156]);
    wall([154, 91], [169, 92], [172, 108]);
    for (const g of [
      [24, 14, 25, 37, 35],
      [233, 45, 49, 45, 60],
      [27, 183, 48, 57, 69],
      [209, 239, 52, 24, 41],
      [74, 152, 9, 23, 9],
      [176, 84, 22, 19, 11],
      [102, 15, 12, 41, 13]
    ])
      grove(...g);
    obj(125, 126, 24, 'Courtyard', 1.5);
    squad('us', [119, 200]);
    squad('ge', [135, 53]);
  }
  return m;
}
if (typeof module !== 'undefined') module.exports = template;
