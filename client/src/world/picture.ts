import type { View } from "./engine";
import { abs, cross, dot, hypot, norm, PI, sub, type V3 } from "./math";

/** Tells what a camera can see before the picture is drawn: is any part of a ball around `p` in the frame? */
export function picture(v: View, ratio: number) {
  const z = norm(sub(v.eye, v.at)),
    x = norm(cross([0, 1, 0], z)),
    y = cross(z, x),
    f = 1 / Math.tan((v.fov * PI) / 360),
    [sx = 0, sy = 0] = v.shift ?? [];
  return (p: V3, radius = 0) => {
    const d = sub(p, v.eye),
      far = -dot(d, z),
      w = f / ratio;
    if (far < -radius) return false;
    // Distance from the four sides of the pyramid, whose slopes the shift makes uneven.
    const a = dot(d, x) * w + sx * far,
      b = dot(d, y) * f + sy * far;
    return abs(a) - far < radius * hypot(w, 1 + abs(sx)) && abs(b) - far < radius * hypot(f, 1 + abs(sy));
  };
}
