/**
 * Paint the trail guide at print resolution. The interactive trail and names
 * are drawn separately in the browser, in the same 1000-unit square.
 * As for stills.mjs use Playwright, Chromium and optionally CHROME_PATH.
 */
import { chromium } from "playwright";
import { writeFile } from "node:fs/promises";

function paint() {
  const paper = document.createElement("canvas");
  paper.width = paper.height = 2000;
  const g = paper.getContext("2d");
  g.scale(2, 2);
  let seed = 189;
  const roll = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const rand = (x) => (roll() * 2 - 1) * x;
  const stops = (gr, ...colors) => {
    colors.forEach((c, i) => gr.addColorStop(i / (colors.length - 1), c));
    return gr;
  };
  const grad = (a, b, ...colors) => stops(g.createLinearGradient(0, a, 0, b), ...colors);
  function path(c, d, w) {
    const p = new Path2D(d);
    if (w) {
      g.strokeStyle = c;
      g.lineWidth = w;
      g.stroke(p);
    } else {
      g.fillStyle = c;
      g.fill(p);
    }
  }
  const rect = (c, x, y, w, h) => {
    g.fillStyle = c;
    g.fillRect(x, y, w, h);
  };
  const disc = (c, x, y, rx, ry = rx) => {
    g.fillStyle = c;
    g.beginPath();
    g.ellipse(x, y, rx, ry, 0, 0, 7);
    g.fill();
  };
  const glow = (c, x, y, r) => disc(stops(g.createRadialGradient(x, y, 0, x, y, r), c, c.slice(0, 7) + "00"), x, y, r);
  const poly = (color, points) => path(color, "M" + points.join("L"));
  function ridge(a, b, depth, jitter) {
    if (!depth) return [a];
    const m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2 + rand(jitter)];
    return [...ridge(a, m, depth - 1, jitter * 0.6), ...ridge(m, b, depth - 1, jitter * 0.6)];
  }
  function hills(anchors, color, jitter, finish = 1000) {
    const pts = anchors.slice(1).flatMap((pt, i) => ridge(anchors[i], pt, 6, jitter));
    pts.push(anchors.at(-1));
    poly(color, [...pts, [1000, finish], [0, finish]]);
    return pts;
  }

  // The long bands of cirrus catch the light before the valleys.
  rect(grad(0, 325, "#102945", "#525583", "#e79586", "#ffdd9d", "#fff0ba"), 0, 0, 1000, 500);
  glow("#ffaf5aa0", 464, 141, 248);
  for (let i = 0; i < 680; i++) {
    const x = roll() * 1000,
      y = roll() * 135;
    disc("#fff9e1" + Math.floor(220 - y * 1.25).toString(16), x, y, 0.2 + roll() ** 5 * 1.2);
  }
  for (let i = 0; i < 55; i++) {
    const x = roll() * 1000,
      y = roll() * 98 + 86;
    for (let j = 0; j < 25; j++)
      disc(j < 20 ? "#ffbb9e30" : "#ffe4bf46", x + rand(78), y + rand(4) + (j > 19 ? 4 : 0), roll() * 44, roll() * 1.3);
  }
  glow("#fff9c5cf", 481, 135, 135);
  disc("#fff9d9", 481, 135, 57);
  for (let i = 0; i < 5; i++) {
    const x = roll() * 100 + 579,
      y = 75 + rand(26),
      s = roll() * 4 + 4;
    path(
      "#4b3b55",
      `M${x - s} ${y - 2}q${s * 0.7} -.8 ${s} 2q${s * 0.56} -5 ${s} -4q${-s * 0.6} 1 ${-s} 5q${-s * 0.5} -3 ${-s} -3`,
    );
  }
  for (let i = 0; i < 4; i++) {
    const y = 185 + 28 * i;
    hills(
      Array.from({ length: 11 }, (_, j) => [100 * j, y + rand(41)]),
      ["#dd9083", "#b87681", "#805883", "#45486e"][i],
      22,
    );
  }
  function peak(x, y, w, h, light, shadow, snow, shade) {
    const left = ridge([x - w, y + h], [x, y], 7, h * 0.081);
    const right = ridge([x, y], [x + w, y + h], 7, h * 0.105);
    const edge = [...left, ...right, [x + w, y + h]];
    const spine = [
      [x, y],
      [x - 6, y + h * 0.23],
      [x + 9, y + h * 0.37],
      [x - 4, y + h * 0.68],
      [x + w * 0.1, y + h],
    ];
    poly(shadow, edge);
    poly(light, [...left, ...spine]);
    for (let i = 0; i < 256; i += 2) {
      const a = edge[i],
        b = edge[i + 2],
        flip = i < 128 ? -1 : 1;
      const sz = Math.max(0, (y + h - a[1]) * 0.95);
      const length = sz * (0.14 + roll() * 0.62);
      const d = [a[0] + length * flip * (0.44 + roll() * 0.6), a[1] + length];
      const lit = roll() < (flip < 0 ? 0.88 : 0.25);
      poly(lit ? snow : shade, [a, edge[i + 1], b, d, [a[0] + (d[0] - a[0]) * 0.44, a[1] + length * 0.38]]);
      poly(lit ? "#fff9ce80" : "#171b3980", [b, [b[0] - 1, b[1]], d]);
    }
    const edge2 = ridge([x, y], [x + w * 0.22, y + h * 0.91], 5, h * 0.015);
    for (let i = 0; i < edge2.length - 2; i++) {
      const a = edge2[i];
      poly(i % 3 ? shade : shadow, [a, edge2[i + 2], [a[0] + h * roll() * 0.42, a[1] + h * 0.43]]);
    }
  }
  for (const [x, y, w, h] of [
    [77, 91, 266, 267],
    [929, 123, 290, 257],
    [280, 154, 310, 240],
    [724, 159, 242, 235],
    [376, 183, 180, 188],
  ]) {
    peak(x, y, w, h, "#b87a7d", "#5a5372", "#ffcb97", "#796286");
  }
  peak(525, 127, 297, 235, "#c77870", "#383960", "#ffe0ac", "#796489");
  // A small pennant catches the wind at the top.
  path("#232640", "M525 132v-32", 2);
  path("#ed4e25", "M526 101q7 3 14 1t15 4q-7 -1 -14 3t-15 1");
  path("#ffb437", "M526 102q7 3 14 1t15 4", 1);
  rect(grad(191, 354, "#ffddbc00", "#f9b1a955", "#e8af9c"), 0, 191, 1000, 168);
  for (let i = 0; i < 330; i++) {
    const x = roll() * 1000,
      y = rand(17) + 308 - (53 * Math.abs(x - 500)) / 500;
    disc("#fff2c434", x, y, roll() * 97, roll() * 3);
  }
  // Beyond the saddle the shore of a pale salt flat winds around a spur.
  hills(
    [
      [0, 212],
      [192, 271],
      [247, 211],
      [411, 314],
      [495, 310],
      [585, 235],
      [694, 281],
      [813, 177],
      [1000, 263],
    ],
    grad(205, 369, "#312f51", "#525478", "#a47a85"),
    14,
  );
  hills(
    [
      [0, 311],
      [238, 362],
      [395, 323],
      [479, 347],
      [552, 330],
      [705, 344],
      [934, 268],
      [1000, 316],
    ],
    grad(313, 387, "#55516a", "#af7c81"),
    7,
  );
  rect(grad(345, 425, "#ffdfaa", "#afc1c8", "#7f87aa"), 0, 345, 1000, 88);
  for (let i = 0; i < 460; i++) {
    const x = roll() * 1000,
      y = 345 + roll() * 72;
    rect("#fff9ea69", x, y, roll() * 72, roll() * 1.1);
  }
  for (let i = 0; i < 30; i++) {
    const x = 373 + rand(36),
      y = 359 + rand(9),
      r = roll() * 1.8 + 1.6;
    disc("#69658980", x - 5, y, r * 3, r * 0.4);
    disc(i % 2 ? "#df5421" : "#343251", x, y - r, r);
    disc("#ffe7ce", x + 0.5, y - r - 1, r * 0.47);
  }
  hills(
    [
      [0, 286],
      [203, 293],
      [352, 379],
      [442, 380],
      [672, 333],
      [767, 263],
      [880, 231],
      [1000, 211],
    ],
    grad(255, 422, "#303854", "#54567a", "#d67e6c"),
    11,
  );
  // Windward and leeward faces of the dunes.
  for (let i = 0; i < 6; i++) {
    const y = 431 + i * 17;
    for (let j = -1; j < 5; j++) {
      const x = j * 293 + rand(69) + i * 49,
        dy = rand(15);
      g.save();
      g.translate(x, y + dy);
      path(grad(-48, 48, "#f5a86c", "#d97c58", "#67374e"), "M-290 42C-112 16 -49 -42 5 -41Q111 4 317 50L-290 160Z");
      path(grad(-42, 48, "#733847", "#56314d", "#cb675e"), "M5 -41C83 -19 183 7 317 50Q113 13 -172 61Q-31 12 5 -41");
      path("#ffcc84", "M-256 36C-112 16 -49 -42 5 -41C-27 -44 -100 9 -256 36");
      g.restore();
    }
  }
  // The gallery: miniature sails, stelae and a cube.
  for (let i = 0; i < 5; i++) {
    const x = 615 + 24 * i,
      y = 432 + rand(4);
    path("#3929449a", `M${x} ${y}l29 5 18 0 -32 -5`);
    if (i === 0) {
      path("#773f49", `M${x} ${y}v-13l6 -4 8 3v12l-6 4z`);
      path("#ffd397", `M${x} ${y}v-13l8 3v12z`);
      path("#fff3b3", `M${x} ${y - 13}l6 -4 8 3 -6 4z`);
    } else {
      path("#ffe9ba", `M${x} ${y}l3 -36q0 19 13 34z`);
      rect("#46344e", x + 2, y - 39, 1, 39);
    }
  }
  hills(
    [
      [0, 295],
      [100, 366],
      [280, 460],
      [432, 495],
      [518, 512],
      [662, 482],
      [739, 404],
      [855, 336],
      [1000, 275],
    ],
    grad(339, 592, "#232d48", "#533b5e", "#906279"),
    19,
  );
  const pine = (x, y, s, color, lit) => {
    g.save();
    g.translate(x, y);
    g.scale(s, s);
    rect(color, -0.026, -1, 0.052, 1);
    for (let i = 0; i < 9; i++) {
      const h = -1 + 0.089 * i,
        w = 0.055 + i * 0.021;
      const side = () => [w * (1 + rand(0.25)), h + 0.17 + rand(0.07)];
      const a = side(),
        b = side();
      poly(color, [[0, h], a, [0.045, h + 0.142], [0, h + 0.216], [-b[0], b[1]]]);
      if (lit)
        poly(lit, [
          [0, h],
          [a[0] * 0.62, a[1] - 0.067],
          [0.012, h + 0.084],
        ]);
    }
    g.restore();
  };
  function forest(y, skew, c, s, n = 510) {
    const pts = hills(
      [
        [0, y - 120],
        [195, y - 60 + skew],
        [440, y - 9],
        [598, y + 7],
        [725, y - 14 - skew],
        [960, y - 111],
        [1000, y - 123],
      ],
      c,
      9,
    );
    for (let i = 0; i < n; i++) {
      const [x, h] = pts[Math.floor(roll() * (pts.length - 3))];
      pine(x, h + 5, s * (0.28 + roll() * 0.83), c, "#eda27624");
    }
  }
  forest(553, 31, "#413654", 31);
  const mound = (x, y, w, color) => {
    disc(color, x, y, w, 17);
    disc("#ffd2942e", x, y - 5, w * 0.7, 4);
  };
  mound(397, 538, 137, "#794057");
  // Tile mural on a terrace.
  g.save();
  g.translate(354, 522);
  g.transform(1, 0.16, 0, 1, 0, 0);
  rect("#291f37", -36, -38, 68, 41);
  rect("#ffaa79", -35, -39, 66, 1);
  glow("#fa825185", 0, -17, 64);
  for (let x = -14; x <= 14; x++)
    for (let y = -7; y <= 7; y++) {
      const rad = Math.hypot(x, y);
      rect(rad < 6 && rad > 3 ? "#ffe2a4" : roll() < 0.3 ? "#e56e49" : "#bf5446", x * 2.2, y * 2.2 - 19, 1.9, 1.9);
    }
  g.restore();
  forest(597, -27, "#322f50", 37);
  mound(603, 622, 125, "#533656");
  path("#37243a", "M619 617V570L685 562V609Z");
  path(grad(564, 604, "#ffe4a5", "#ff9977"), "M622 605V573L682 565V597Z");
  path("#b36063", "M622 605L639 590L648 595L667 574L682 593V597Z");
  path("#fff6c1", "M645 581l0 12 10 -7Z");
  for (let i = 0; i < 4; i++) {
    const y = 619 + i * 5;
    path("#221e39", `M626 ${y}l60 -8`, 3);
  }
  forest(688, 24, "#232e49", 45);
  forest(751, -23, "#16283d", 58);
  const lake = grad(745, 1000, "#204465", "#236078", "#10283d", "#091d33");
  rect(lake, 0, 745, 1000, 255);
  for (let i = 0; i < 5200; i++) {
    const x = roll() * 1000,
      y = 745 + roll() * 260;
    rect(roll() < 0.4 ? "#07132e42" : "#b5ecf71f", x, y, roll() * 49, roll() * 1.1);
  }
  const bank = hills(
    [
      [0, 669],
      [176, 674],
      [312, 704],
      [430, 707],
      [650, 741],
      [736, 725],
      [892, 630],
      [1000, 567],
    ],
    grad(697, 800, "#18283f", "#1e2236", "#071c31"),
    7,
    786,
  );
  for (let i = 0; i < 245; i++) {
    const [x, y] = bank[Math.floor(roll() * bank.length)];
    if (Math.abs(x - 497) > 100) pine(x, y + 5, 22 + roll() * 47, "#132236", "#f3c5772e");
  }
  for (let i = 0; i < 550; i++) {
    const x = rand(252) + 514;
    disc("#142139", x, 785 + rand(3), roll() * 24, roll() * 5);
  }
  const tent = (x, y, r) => {
    g.save();
    g.translate(x, y);
    g.scale(r, r);
    glow("#ff94399c", 0, -13, 61);
    path(grad(-26, 0, "#ffecd5", "#ffb541", "#d25728"), "M-24 1Q-20 -28 -2 -27Q18 -27 23 0Z");
    path("#ab3e2d", "M-16 0 Q-12 -21 -3 -24 Q-9 -14 -7 0Z");
    path("#89343a", "M-22 0Q-17 -39 2 -22Q9 -16 9 0", 1);
    path("#ffd591", "M-31 0L-13 -21M16 -18L30 0", 0.7);
    g.restore();
  };
  tent(635, 755, 0.96);
  tent(686, 771, 1.15);
  tent(530, 758, 0.69);
  tent(343, 757, 1.17);
  for (let i = 0; i < 1160; i++) {
    const y = roll() ** 2 * 178;
    const x = [343, 530, 608, 635, 686][i % 5] + rand(18 + y * 0.16);
    if (y < roll() * 110) rect(roll() < 0.32 ? "#ffb952bd" : "#ffa4475e", x, 790 + y, roll() * 10, 0.65 + roll());
  }
  glow("#fd622ac0", 602, 766, 58);
  glow("#ffc838df", 602, 766, 25);
  path("#fff8a3", "M601 773Q591 770 595 756L600 763Q606 756 601 746Q621 777 601 773");
  for (let i = 0; i < 28; i++) disc("#ffb240", 602 + rand(7), 746 + rand(20), roll());
  for (let i = 0; i < 80; i++) {
    const x = 100 + roll() * 790;
    if (Math.abs(x - 507) > 238) pine(x, 854 + roll() * 112, roll() * 196 + 62, "#08192b", "#32718347");
  }
  // The jetty and a brass lantern.
  path("#281f32", "M333 1000L416 897H456L490 1000Z");
  for (let i = 0; i < 16; i++) {
    const y = 897 + i * 3 + 0.31 * i * i;
    rect("#956755", 416 - (y - 897) * 0.804, y, 40 + (y - 897) * 1.13, 1 + i * 0.1);
  }
  for (const s of [-1, 1])
    for (let i = 0; i < 4; i++) {
      const x = s === -1 ? 414 - i * 24 : 458 + i * 10,
        y = 893 + i * 30;
      rect("#1a1726", x - 3, y - 14, 7, 26);
      disc("#da9260", x, y - 14, 4, 1.7);
    }
  glow("#ffa02bba", 414, 872, 52);
  glow("#ffc65ed6", 414, 872, 19);
  rect("#fffaac", 411, 867, 6, 10);
  path("#2c2230", "M408 867l6 -6 6 6Z");
  for (let i = 0; i < 78; i++) {
    const x = 500 + rand(520);
    if (Math.abs(x - 450) < 207) continue;
    pine(x, 1052 + roll() * 72, roll() * 230 + 88, "#071625", "#45728630");
  }
  // Fine screen-print tooth, at the final output density.
  const pixels = g.getImageData(0, 0, 2000, 2000);
  for (let i = 0; i < pixels.data.length; i += 4) {
    const noise = rand(3.7);
    for (let j = i; j < i + 3; j++) pixels.data[j] += noise;
  }
  g.putImageData(pixels, 0, 0);
  return paper.toDataURL("image/webp", 0.81);
}
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH });
try {
  const page = await browser.newPage();
  const data = await page.evaluate(paint);
  await writeFile(process.env.ATLAS_PATH || "client/public/scenes/atlas.webp", Buffer.from(data.split(",")[1], "base64"));
} finally {
  await browser.close();
}
