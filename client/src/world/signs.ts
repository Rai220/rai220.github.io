import { LABELS } from "./cast";
import { texture, UNITS, type GL } from "./gl";

const WIDE = 512,
  HIGH = 64;

/** Paints names in the display typeface, one per row, for the plates on the plinths. The last row is the name of the speaker, light on black. */
export async function signs(gl: GL, names: string[]) {
  const canvas = document.createElement("canvas"),
    ink = canvas.getContext("2d")!;
  canvas.width = WIDE;
  canvas.height = HIGH * LABELS;
  await document.fonts.load("840 40px Flex", names.join("")).catch(() => {});
  ink.fillStyle = "#fff";
  ink.textAlign = "center";
  ink.textBaseline = "alphabetic";
  names.forEach((name, i) => {
    // The widest cut that fits the board; the longest names are squeezed a little more.
    for (const stretch of ["expanded", "normal", "condensed", "extra-condensed"]) {
      ink.font = `840 ${stretch} 46px Flex, "Arial Black", sans-serif`;
      if (ink.measureText(name).width < WIDE - 24) break;
    }
    ink.fillText(name, WIDE / 2, HIGH * i + 45, WIDE - 24);
  });
  const y = HIGH * (LABELS - 1);
  ink.fillRect(0, y, WIDE, HIGH);
  ink.globalCompositeOperation = "destination-out";
  ink.font = '500 58px Geologica, "Segoe UI", sans-serif';
  ink.letterSpacing = "9px";
  ink.fillText("cubic", WIDE / 2, y + 45);
  const t = texture(gl, "tPrint", [gl.R8, gl.RED, gl.UNSIGNED_BYTE], 1, 1, new Uint8Array(1), { aniso: 4 });
  gl.activeTexture(gl.TEXTURE0 + UNITS.tPrint);
  gl.bindTexture(gl.TEXTURE_2D, t);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, gl.RED, gl.UNSIGNED_BYTE, canvas);
  gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
}
