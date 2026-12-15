/**
 * The valley's three compositions: wide (landscape screens), mid (portrait tablets), tall (phones).
 * Everything is drawn in `unit` screen pixels: each hill's crest line, and each pack's centre, bottom and width. Hills run
 * back to front; a pack stands just behind the crest of the hill named by `hill`, which covers its foot.
 */
const light = {
  sun: { dir: [-0.66, 0.58, 0.4], color: "#ffe6c0", e: 3.5, soft: 0.14 },
  rim: { dir: [0.55, 0.34, -0.8], color: "#ffc978", e: 2.0, soft: 0.22 },
  sky: 0.6, zenith: "#cfe0d2", horizon: "#ffe9c4",
};
const hills = {
  cashews: { gain: 1.06, mix: [["cashew", 1]], rough: 1.1, layers: 4, ground: "#5e3f1e", haze: ["#c9bd86", 0.06], detail: 22, depth: 36, drop: 24 },
  seeds: { gain: 1.22, mix: [["pumpkin", 0.68], ["sunflower", 0.32]], rough: 0.8, ground: "#2c3214", haze: ["#5d7a45", 0.03], detail: 14, depth: 32, drop: 16, furrow: { a: 0.75, p: 7.5, bow: 1 } },
  raisins: { gain: 1.5, mix: [["raisin", 1]], ground: "#120a0d", detail: 22, depth: 26, drop: 14 },
  dates: { gain: 1.2, mix: [["date", 1]], ground: "#140805", detail: 30, depth: 26, drop: 14 },
  chocolate: { gain: 1.2, mix: [["choco", 1]], ground: "#140a06", detail: 30, depth: 24, drop: 12 },
};
const hill = (id, z, scale, line, more = {}) => ({ id, ...hills[id], z, scale, line, ...more });
const A = { cashews: 800 / 1091, raisins: 518 / 704, choco: 957 / 591, safawi: 598 / 468, seeds: 745 / 1114 };
const pack = {
  cashews: (o) => ({ slug: "premium-cashews", aspect: A.cashews, ...o }),
  raisins: (o) => ({ slug: "premium-black-raisins", aspect: A.raisins, ...o }),
  choco: (o) => ({ slug: "dates-chocolate", aspect: A.choco, box: true, ...o }),
  safawi: (o) => ({ slug: "safawi-dates", aspect: A.safawi, box: true, ...o }),
  seeds: (o) => ({ slug: "roasted-super-seed-mix", aspect: A.seeds, ...o }),
};
const base = { focus: 165, aperture: 0.5, exposure: 1.08, light };

export const wide = {
  ...base, unit: [1440, 764], w: 2880, h: 1528, fov: 24.2, eye: [0, 34, 175], at: [0, 19.5, 0], shadow: { c: [0, 8, 0], r: 100 },
  hills: [
    hill("cashews", -42, 1.4, [[-60, 214], [40, 226], [120, 300], [215, 290], [310, 232], [386, 170], [452, 258], [540, 372], [720, 440], [900, 374], [980, 268], [1056, 178], [1130, 240], [1225, 300], [1318, 286], [1400, 196], [1500, 178]]),
    hill("seeds", -16, 1.6, [[-60, 488], [120, 474], [290, 488], [480, 536], [720, 560], [960, 536], [1150, 488], [1320, 472], [1500, 484]]),
    hill("raisins", 8, 1.6, [[-60, 494], [120, 522], [310, 580], [480, 614], [640, 662], [760, 734]]),
    hill("dates", 14, 1.25, [[660, 744], [790, 660], [940, 614], [1110, 584], [1300, 528], [1500, 490]]),
    hill("chocolate", 40, 1.15, [[-60, 636], [160, 668], [420, 702], [560, 724], [720, 728], [870, 722], [1020, 700], [1290, 664], [1500, 630]]),
  ],
  packs: [
    pack.cashews({ hill: 1, cx: 212, bottom: 502, width: 204 }),
    pack.raisins({ hill: 2, cx: 452, bottom: 630, width: 212 }),
    pack.choco({ hill: 4, cx: 716, bottom: 717, width: 306 }),
    pack.safawi({ hill: 3, cx: 982, bottom: 630, width: 252 }),
    pack.seeds({ hill: 1, cx: 1232, bottom: 502, width: 190 }),
  ],
};
/** phones: the packs in two rows, the pouches behind and the gift boxes in front */
export const tall = {
  ...base, unit: [390, 640], w: 1290, h: 2116, fov: 40, eye: [0, 34, 175], at: [0, -2, 0], aperture: 0.45, shadow: { c: [0, -15, 0], r: 85 },
  hills: [
    hill("cashews", -42, 1.9, [[-20, 192], [22, 182], [64, 254], [120, 292], [195, 308], [270, 292], [328, 250], [370, 176], [412, 192]], { drop: 34 }),
    hill("seeds", -16, 2.1, [[-20, 416], [90, 430], [195, 438], [300, 426], [412, 412]], { drop: 24 }),
    hill("raisins", 8, 2.2, [[-20, 440], [70, 454], [150, 476], [220, 516], [270, 560]], { drop: 22 }),
    hill("dates", 14, 1.8, [[130, 590], [190, 548], [270, 534], [350, 524], [412, 510]], { drop: 22 }),
    hill("chocolate", 40, 1.6, [[-20, 540], [40, 560], [104, 574], [160, 574], [230, 566], [290, 574], [412, 556]], { drop: 16 }),
  ],
  packs: [
    pack.cashews({ hill: 1, cx: 196, bottom: 446, width: 128 }),
    pack.seeds({ hill: 1, cx: 312, bottom: 434, width: 108 }),
    pack.raisins({ hill: 2, cx: 78, bottom: 466, width: 120 }),
    pack.safawi({ hill: 3, cx: 290, bottom: 540, width: 160 }),
    pack.choco({ hill: 4, cx: 104, bottom: 571, width: 178 }),
  ],
};
/** portrait tablets */
export const mid = {
  ...base, unit: [768, 860], w: 1920, h: 2150, fov: 34, eye: [0, 34, 175], at: [0, 4, 0], shadow: { c: [0, -8, 0], r: 90 },
  hills: [
    hill("cashews", -42, 1.6, [[-40, 300], [44, 282], [110, 376], [200, 412], [290, 452], [384, 470], [480, 450], [570, 408], [656, 372], [726, 276], [810, 298]], { drop: 30 }),
    hill("seeds", -16, 1.8, [[-40, 590], [180, 606], [384, 620], [590, 604], [810, 584]], { drop: 20 }),
    hill("raisins", 8, 1.8, [[-40, 630], [140, 646], [290, 678], [420, 742], [500, 800]], { drop: 18 }),
    hill("dates", 14, 1.5, [[290, 820], [400, 762], [540, 744], [690, 728], [810, 706]], { drop: 18 }),
    hill("chocolate", 40, 1.35, [[-40, 742], [90, 776], [220, 796], [340, 790], [440, 786], [600, 800], [810, 776]], { drop: 14 }),
  ],
  packs: [
    pack.cashews({ hill: 1, cx: 386, bottom: 630, width: 216 }),
    pack.seeds({ hill: 1, cx: 606, bottom: 614, width: 190 }),
    pack.raisins({ hill: 2, cx: 160, bottom: 662, width: 208 }),
    pack.safawi({ hill: 3, cx: 572, bottom: 754, width: 270 }),
    pack.choco({ hill: 4, cx: 222, bottom: 792, width: 310 }),
  ],
};
