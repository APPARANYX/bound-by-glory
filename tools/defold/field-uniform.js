// Each army occupies one row of the four-column contact sheet. A print can
// also lend its uniform to any custom head. Trace just the fabric, including
// the inner collar and shoulder straps. Never borrow a neck or a backdrop.
// Each row gives the left and right neck landmarks, vertical registration
// and the top edge of the fabric in the first 313px tile, left to right.
const serviceFits = [
  [
    96,
    217,
    199,
    361,
    1.35,
    [
      [0, 259],
      [20, 251],
      [40, 246],
      [55, 234],
      [70, 232],
      [85, 215],
      [96, 201],
      [98, 230],
      [107, 244],
      [124, 263],
      [148, 285],
      [162, 300],
      [181, 280],
      [197, 266],
      [210, 249],
      [216, 232],
      [217, 197],
      [229, 208],
      [240, 224],
      [256, 232],
      [267, 234],
      [289, 244],
      [312, 255]
    ]
  ],
  [
    101,
    209,
    191,
    357,
    1.32,
    [
      [0, 245],
      [27, 237],
      [57, 228],
      [76, 231],
      [83, 224],
      [94, 196],
      [101, 190],
      [102, 199],
      [108, 211],
      [119, 223],
      [143, 244],
      [157, 254],
      [166, 249],
      [184, 235],
      [201, 218],
      [208, 206],
      [209, 187],
      [216, 193],
      [222, 209],
      [231, 226],
      [240, 230],
      [254, 228],
      [280, 237],
      [312, 244]
    ]
  ],
  [
    103,
    218,
    214,
    371,
    1.58,
    [
      [0, 268],
      [16, 263],
      [40, 257],
      [61, 249],
      [78, 248],
      [91, 233],
      [97, 220],
      [103, 214],
      [104, 222],
      [111, 230],
      [123, 238],
      [151, 253],
      [168, 253],
      [195, 239],
      [211, 228],
      [218, 214],
      [223, 213],
      [237, 231],
      [248, 244],
      [259, 245],
      [280, 251],
      [312, 263]
    ]
  ],
  [
    103,
    220,
    211,
    376,
    1.48,
    [
      [0, 270],
      [34, 255],
      [65, 241],
      [78, 236],
      [90, 241],
      [99, 231],
      [103, 212],
      [107, 218],
      [116, 227],
      [131, 236],
      [151, 244],
      [165, 246],
      [185, 241],
      [204, 231],
      [217, 220],
      [220, 211],
      [225, 213],
      [231, 231],
      [239, 235],
      [249, 233],
      [269, 240],
      [312, 257]
    ]
  ]
];
const coatTop = 350;
function serviceCoat(g, sheet, head, uniform, paper, photo) {
  const [l, r, startY, top, scale, points] = serviceFits[uniform - 1];
  const [a, b] = neckEdges[head];
  const left = photo ? printPoint(photo[14]) + 2 : a[4] + 2,
    right = photo ? printPoint(photo[15]) - 2 : b[4] - 2;
  const tile = Math.round(((uniform - 1) * 1254) / 4);
  g.drawImage(sheet, 0, tile, 313, 313, 0, 0, 313, 313);
  const src = g.getImageData(0, 0, 313, 313).data;
  const layer = new Uint8ClampedArray(512 * (512 - coatTop) * 4);
  let segment = 1;
  for (let x = 0; x < 512; x++) {
    const u =
      x < left
        ? 2 + (x * (l - 2)) / left
        : x > right
          ? r + ((x - right) * (310 - r)) / (511 - right)
          : l + ((x - left) * (r - l)) / (right - left);
    while (u > points[segment][0]) segment++;
    const [x0, y0] = points[segment - 1],
      [x1, y1] = points[segment];
    const slope = (y1 - y0) / (x1 - x0);
    const line = y0 + slope * (u - x0);
    const outside = faceRamp(Math.max(left - x, x - right) / 5);
    const clearAt = Math.max(coatTop, shirtLine(x, head) - 18);
    const feather = Math.min(7, 1.6 + Math.abs(slope));
    for (let y = coatTop; y < 512; y++) {
      const pos = 4 * ((y - coatTop) * 512 + x);
      const v = startY + (y - (photo ? 369 : top)) / scale;
      const opacity = faceRamp((v - line) / feather);
      const clear = photo ? 0 : (1 - opacity) * outside * faceRamp((y - clearAt) / 12);
      if (!opacity && !clear) continue;
      const i = 4 * (Math.floor(v) * 313 + Math.floor(u)),
        tx = u % 1,
        ty = v % 1;
      for (let k = 0; k < 3; k++) {
        const j = i + k;
        const wool =
          (1 - ty) * ((1 - tx) * src[j] + tx * src[j + 4]) +
          ty * ((1 - tx) * src[j + 1252] + tx * src[j + 1256]);
        layer[pos + k] = wool * opacity + paper[coatTop * 2048 + pos + k] * clear;
      }
      layer[pos + 3] = (opacity + clear) * 255;
    }
  }
  return layer;
}
function wearCoat(pixels, coat) {
  for (let j = 0; j < coat.length; j += 4) {
    const i = coatTop * 2048 + j;
    if (!coat[j + 3]) continue;
    const keep = 1 - coat[j + 3] / 255;
    for (let k = 0; k < 3; k++) pixels[i + k] = coat[j + k] + keep * pixels[i + k];
  }
}
