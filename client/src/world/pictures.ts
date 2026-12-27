import { UNITS, type GL } from "./gl";
import { cos, PI, sin } from "./math";

/** Stills of his own videos, 160 x 90, named by YouTube id. A new video needs one more file here. */
const STILLS = Object.entries(import.meta.glob<string>("./stills/*.webp", { eager: true, query: "?url", import: "default" })).map(
  ([path, url]) => ({ id: path.slice(9, -5), url }),
);
const W = 160,
  H = 90;

type Pen = CanvasRenderingContext2D;
/** Rays of two blues, greens or reds around the middle, so that a sign is a mosaic too. */
function rays(c: Pen, dark: string, light: string, glow: string) {
  c.fillStyle = dark;
  c.fillRect(0, 0, W, H);
  c.fillStyle = light;
  for (let k = 0; k < 14; k++) {
    const a = (k / 14) * 2 * PI + 0.1;
    c.beginPath();
    c.moveTo(80, 45);
    c.lineTo(80 + 130 * cos(a), 45 + 130 * sin(a));
    c.lineTo(80 + 130 * cos(a + 0.2), 45 + 130 * sin(a + 0.2));
    c.fill();
  }
  const g = c.createRadialGradient(80, 45, 8, 80, 45, 74);
  g.addColorStop(0, glow);
  g.addColorStop(1, glow + "00");
  c.fillStyle = g;
  c.fillRect(0, 0, W, H);
}
const shape = (c: Pen, fill: string, path: string) => {
  c.fillStyle = fill;
  c.fill(new Path2D(path));
};
const stroke = (c: Pen, color: string, width: number, path: string) => {
  c.strokeStyle = color;
  c.lineWidth = width;
  c.stroke(new Path2D(path));
};
/** What a row without a video shows: whoever published a text gets a sign of its own, and so does every early idea. */
const SIGNS: [source: string, draw: (c: Pen) => void][] = [
  ["NeurIPS", (c) => {
    // A paper with a falling curve in it.
    rays(c, "#1b1350", "#2c1f78", "#7a4fd0");
    shape(c, "#0d0a2c", "M52 9h42l20 20v56H52z");
    shape(c, "#fff6e2", "M48 5h42l20 20v56H48z");
    shape(c, "#f2b13c", "M90 5l20 20H90z");
    stroke(c, "#8d86b8", 4, "M56 16h26M56 25h26");
    stroke(c, "#2c1f78", 4, "M57 34v39h45");
    stroke(c, "#e4421d", 5.5, "M61 38c4 24 14 30 38 31");
  }],
  ["Habr", (c) => {
    // A conversation about code.
    rays(c, "#0b3a4c", "#12586c", "#3aa3b4");
    shape(c, "#062533", "M34 13h100v50H86L66 84V63H34z");
    shape(c, "#fff6e2", "M29 8h100v50H81L61 79V58H29z");
    stroke(c, "#11798a", 7.5, "M59 20 45 33l14 13M99 20l14 13-14 13");
    stroke(c, "#e4421d", 7.5, "M86 16 72 50");
  }],
  ["Sber Labs", (c) => {
    // A flask with something green in it.
    rays(c, "#0b3b24", "#136339", "#3fc26a");
    shape(c, "#06210f", "M69 9h30v26l26 50H43l26-50z");
    shape(c, "#fff6e2", "M65 5h30v26l26 50H39l26-50z");
    shape(c, "#0f7f43", "M72 10h16v23l9 17H63l9-17z");
    shape(c, "#5fe07f", "M60 55h40l11 21H49z");
    shape(c, "#fff6e2", "M69 62h8v8h-8zM86 58h7v7h-7z");
    shape(c, "#f2b13c", "M60 3h40v7H60z");
  }],
  ["Telegram", (c) => {
    rays(c, "#124f94", "#1b6cbd", "#6cc4f5");
    stroke(c, "#a9dcf8", 4.5, "M8 78c10-3 18-8 25-15M42 55l5-5");
    shape(c, "#0c3a70", "M142 13 28 47l28 11 9 28 17-17 27 19z");
    shape(c, "#fff6e2", "M138 7 24 41l28 11z");
    shape(c, "#b9d8ea", "M138 7 52 52l9 28 10-19z");
    shape(c, "#fff6e2", "M138 7 71 61l34 21z");
  }],
  ["Speaker", (c) => {
    // Cubic: a white cube with a black face and a ring of light.
    rays(c, "#1a1446", "#2b2170", "#8f7bff");
    shape(c, "#0c0a26", "M44 12h64l16 9v60H60l-16-9z");
    shape(c, "#fff6e2", "M38 8h66l14 8v60H52l-14-8z");
    shape(c, "#d9cfba", "M104 8l14 8v60l-14-8z");
    shape(c, "#14121c", "M43 13h56v50H43z");
    for (let k = 0; k < 20; k++) {
      const a = (k / 20) * 2 * PI;
      stroke(c, k % 5 ? "#a99bff" : "#fff6e2", 2.6, `M${71 + 13 * cos(a)} ${38 + 13 * sin(a)}L${71 + 20 * cos(a)} ${38 + 20 * sin(a)}`);
    }
  }],
  ["Game", (c) => {
    // A corridor seen by a player, and the nodes that draw it.
    rays(c, "#3d0f0a", "#6b1d10", "#ff8a3c");
    shape(c, "#23100c", "M22 8h116v74H22z");
    shape(c, "#8d3b1f", "M27 13l34 20v24L27 77z");
    shape(c, "#6f2c18", "M133 13 99 33v24l34 20z");
    shape(c, "#c7683a", "M27 13h106L99 33H61z");
    shape(c, "#4d231a", "M27 77h106L99 57H61z");
    shape(c, "#f2b13c", "M61 33h38v24H61z");
    stroke(c, "#fff6e2", 3.5, "M80 38v14M73 45h14");
    for (const [x, y] of [[27, 13], [133, 13], [61, 33], [99, 33], [61, 57], [99, 57], [27, 77], [133, 77]]) {
      c.fillStyle = "#fff6e2";
      c.beginPath();
      c.arc(x, y, 4.2, 0, 7);
      c.fill();
    }
  }],
  ["Robot", (c) => {
    // A small one on wheels, with a screen for a face.
    rays(c, "#0b3a4c", "#12586c", "#3aa3b4");
    shape(c, "#062533", "M50 16h64v36H92v12h26v16H46V64h26V52H50z");
    shape(c, "#fff6e2", "M46 11h64v36H88v12h26v16H42V59h26V47H46z");
    shape(c, "#10202a", "M52 17h52v24H52z");
    shape(c, "#8fe3ff", "M64 23h7v11h-7zM85 23h7v11h-7z");
    for (const x of [54, 102]) {
      c.fillStyle = "#10202a";
      c.beginPath();
      c.arc(x, 77, 9, 0, 7);
      c.fill();
    }
    shape(c, "#e4421d", "M60 64h36v5H60z");
  }],
  ["Code", (c) => {
    // A terminal that has just run what it wrote.
    rays(c, "#0b3b24", "#136339", "#3fc26a");
    shape(c, "#06210f", "M32 12h104v70H32z");
    shape(c, "#fff6e2", "M27 7h104v70H27z");
    shape(c, "#10231a", "M32 19h94v53H32z");
    for (const [i, x] of [34, 42, 50].entries()) shape(c, ["#e4421d", "#f2b13c", "#3fc26a"][i], `M${x} 10h5v5h-5z`);
    stroke(c, "#5fe07f", 5.5, "M42 30l12 10-12 10M62 51h20");
    stroke(c, "#f2b13c", 6.5, "M90 45l9 10 18-22");
  }],
  ["Bridge", (c) => {
    // What engineers draw.
    rays(c, "#124f94", "#1b6cbd", "#6cc4f5");
    stroke(c, "#0c3a70", 7, "M8 66h144M48 22v56M112 22v56");
    stroke(c, "#fff6e2", 5, "M8 62h144M48 16v58M112 16v58");
    stroke(c, "#f2b13c", 3.2, "M8 58C24 50 38 34 48 18c14 30 50 30 64 0 10 16 24 32 40 40");
    stroke(c, "#b9d8ea", 2.2, "M28 48v13M60 34v27M72 41v20M80 42v19M88 41v20M100 34v27M132 48v13");
  }],
  ["", (c) => {
    // A video nobody has stored a still for.
    rays(c, "#3d0a12", "#6d121a", "#d0402a");
    shape(c, "#fff6e2", "M40 14h80v62H40z");
    shape(c, "#c5251a", "M46 20h68v50H46z");
    shape(c, "#fff6e2", "M70 29l28 16-28 16z");
  }],
];

/** The back of the tiles: every picture the wall can show, in one array texture. */
export class Pictures {
  private begun = false;
  constructor(private gl: GL) {}

  /** Paints the signs and fetches the stills, once, when the reader comes near. */
  load() {
    if (this.begun) return;
    this.begun = true;
    const { gl } = this,
      bind = () => {
        gl.activeTexture(gl.TEXTURE0 + UNITS.tScreen);
        gl.bindTexture(gl.TEXTURE_2D_ARRAY, map);
      },
      put = (layer: number, image: TexImageSource) => {
        bind();
        gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, layer, W, H, 1, gl.RGBA, gl.UNSIGNED_BYTE, image);
      },
      map = gl.createTexture();
    bind();
    gl.texStorage3D(gl.TEXTURE_2D_ARRAY, 1, gl.SRGB8_ALPHA8, W, H, SIGNS.length + STILLS.length);
    for (const side of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D_ARRAY, side, gl.CLAMP_TO_EDGE);
    for (const filter of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D_ARRAY, filter, gl.LINEAR);
    const canvas = Object.assign(document.createElement("canvas"), { width: W, height: H }),
      pen = canvas.getContext("2d")!;
    pen.lineJoin = pen.lineCap = "round";
    SIGNS.forEach(([, draw], i) => {
      draw(pen);
      put(i, canvas);
      // Until its still has arrived a video shows the sign for videos.
      if (i === SIGNS.length - 1) STILLS.forEach((_, k) => put(SIGNS.length + k, canvas));
    });
    STILLS.forEach(async ({ url }, k) => {
      const blob = await (await fetch(url)).blob();
      put(SIGNS.length + k, await createImageBitmap(blob));
    });
  }

  /** Layer for a row of the list, or -1 for the mosaic itself. */
  find(still: string | null, source: string) {
    if (still) {
      const k = STILLS.findIndex((s) => s.id === still);
      return k < 0 ? SIGNS.length - 1 : SIGNS.length + k;
    }
    return SIGNS.findIndex(([name]) => name && source.startsWith(name));
  }
}
