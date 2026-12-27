// Bakes the crag of the first screen: geometry, light and a picture of its surface taken from the camera.
//   g++ -O3 -march=native -ffast-math -fopenmp scripts/bake-crag.cpp -lz -o bake-crag && ./bake-crag <folder>
// writes crag.png (encode with cwebp -q 58 -m 6), crag.bin and crag.json; preview.png is for looking at.
// More arguments, for drafts: width of the picture, rays per pixel, size of a voxel, triangles. A draft: 1008 20 0.013
#include "bake.h"
#include "mesh.h"

// ---------- what is where, in metres from the top of the crag; x right, y up, z towards the viewer ----------
const V EYE{-.2f, 1.88f, 6.7f}, SUN = norm({-.012f, .21f, -1.f});
struct Pad { float x, z, y, yaw; };
const Pad BOOT_R{.13f, .03f, .012f, -.12f}, BOOT_L{-.33f, -.30f, .185f, .38f};
const V STAFF{.50f, .004f, -.10f};

const V LO{-3.1f, -2.7f, -1.9f}, HI{6.1f, 1.15f, 4.3f};
float H = .010f; // voxel

/** Distance along the ground from the sole of a boot. */
float sole(float x, float z, Pad f) {
  float dx = x - f.x, dz = z - f.z, c = std::cos(f.yaw), s = std::sin(f.yaw), u = c * dx - s * dz, v = s * dx + c * dz + .045f;
  return max(std::hypot(u, v - clamp(v, -.10f, .10f)) - .055f, 0.f);
}
float hull(float x, float z, const vector<V>& planes) { float d = -9; for (V p : planes) d = max(d, p.x * x + p.y * z - p.z); return d; }
/** The broad plate he stands on. */
float plateShape(float x, float z) {
  V q{x, 0, z}; x += .05f * fbm(q * 2.3f, 3, 3) - .10f; z += .05f * fbm(q * 2.3f, 3, 4) - .20f;
  return hull(x, z, {{-.98f, .17f, .98f}, {.96f, .28f, 1.05f}, {.24f, .97f, 1.02f}, {-.62f, .78f, 1.08f}, {-.30f, -.95f, 1.0f}, {.66f, -.75f, 1.08f}});
}
float plateRelief(float x, float z) {
  V q{x, 0, z};
  float y = .012f - .015f * x + .022f * fbm(q * 1.7f, 3, 11) + .003f * fbm(q * 9.f, 3, 12);
  // Slate comes off in sheets: broad steps with a sharp edge.
  auto sheets = [&](float freq, float n, int seed) { float t = (fbm({x * freq + z * freq * .5f, 0, z * freq * 1.5f}, 4, seed) * .5f + .5f) * n, f = std::floor(t); return (f + smooth(0, .07f, t - f)) / n; };
  y += .050f * (sheets(1.15f, 5, 14) - .5f) + .014f * (sheets(2.9f, 6, 15) - .5f);
  auto crack = [&](float a, float b, float c, float w, float depth) { float d = std::fabs(a * x + b * z - c + .06f * fbm(q * 3.6f, 3, int(c * 99))); return depth * smooth(w, 0, d); };
  y -= crack(.82f, .57f, .77f, .016f, .022f) + crack(.35f, -.93f, -.68f, .011f, .016f) + crack(-.2f, .98f, .28f, .008f, .010f);
  float near = min({sole(x, z, BOOT_R), std::hypot(x - STAFF.x, z - STAFF.z), .5f});
  return mix(BOOT_R.y, y, smooth(.02f, .34f, near));
}
/** Slow functions of the ground plan, looked up from a table once it is filled. */
struct Plan {
  float (*f)(float, float); int nx = 0, nz = 0; vector<float> v; static constexpr float S = .004f;
  void fill() { nx = (HI.x - LO.x) / S + 2; nz = (HI.z - LO.z) / S + 2; v.resize(size_t(nx) * nz);
#pragma omp parallel for
    for (int j = 0; j < nz; j++) for (int i = 0; i < nx; i++) v[size_t(j) * nx + i] = f(LO.x + i * S, LO.z + j * S); }
  float operator()(float x, float z) const {
    float a = clamp((x - LO.x) / S, 0.f, nx - 1.001f), b = clamp((z - LO.z) / S, 0.f, nz - 1.001f); int i = a, j = b; a -= i; b -= j; const float* q = &v[size_t(j) * nx + i];
    return mix(mix(q[0], q[1], a), mix(q[nx], q[nx + 1], a), b);
  }
} plate{plateShape}, plateTop{plateRelief};
/** The stone under his left boot. */
float stoneShape(float x, float z) {
  V q{x, 0, z}; float u = x - BOOT_L.x + .02f, v = z - BOOT_L.z + .02f, c = std::cos(.38f), s = std::sin(.38f), a = c * u - s * v, b = s * u + c * v;
  a += .045f * fbm(q * 3.f, 3, 21); b += .045f * fbm(q * 3.f, 3, 22);
  return hull(a, b, {{-1.f, .06f, .25f}, {.98f, -.17f, .21f}, {.1f, .99f, .26f}, {-.64f, .77f, .26f}, {.75f, .66f, .25f}, {0.f, -1.f, .29f}});
}
/** Height the broken rock is piled up to: terraces towards the viewer, a slope on the left, a shoulder on the right. */
float pileShape(float x, float z) {
  float w = z + .35f * noise({x * .8f, 0, z * .8f}, 6), left = -1.0f - .06f * z, h = -.09f - .02f * x;
  // Broken blocks lie about as high as the plate all around it: anything lower would never see so low a sun.
  h -= .55f * smooth(2.05f, 2.35f, w) + .45f * smooth(2.8f, 3.05f, w) + .8f * softplus(w - 3.3f, .1f);
  h -= .72f * softplus(left - x, .12f) + .5f * softplus(left - .9f - x, .15f) + 2.6f * softplus(-1.05f - z, .06f);
  // A gully on his right, then a shoulder that closes the picture.
  h -= .75f * (softplus(x - 1.22f - .1f * z, .06f) - softplus(x - 1.52f - .1f * z, .06f));
  h += .44f * (softplus(x - 1.75f, .22f) - softplus(x - 2.9f, .22f)) * smooth(3.0f, .4f, z) * smooth(-1.6f, -.6f, z);
  h -= .75f * softplus(x - 4.7f, .2f);
  return max(h + .16f * noise({x * 1.1f, 0, z * 1.1f}, 5), -2.6f);
}
Plan stone{stoneShape}, pile{pileShape};
/** Loose stones: x, z, size, seed. */
const float RUBBLE[][4] = {{-.78f, .66f, .075f, 1}, {-.66f, .82f, .042f, 2}, {.98f, -.42f, .085f, 3}, {.86f, -.56f, .05f, 4}, {.80f, .92f, .05f, 5}, {-.84f, .10f, .05f, 7}, {1.04f, .34f, .045f, 8}, {.66f, -.70f, .035f, 11}};
float pebble(V p, const float* r) {
  V q = p - V{r[0], plateTop(r[0], r[1]) + r[2] * .42f, r[1]}; if (dot(q, q) > 9 * r[2] * r[2]) return len(q) - 2 * r[2];
  float d = -9; Random k(int(r[3]) * 97);
  for (int i = 0; i < 11; i++) { float y = 1 - (i + .5f) * 2 / 11, a = i * 2.39996f + k(), c = std::sqrt(1 - y * y); d = max(d, dot(q, norm({std::cos(a) * c, y * 1.3f, std::sin(a) * c})) - r[2] * (.62f + .5f * k())); }
  return d;
}

// ---------- fracture: a heap of blocks, then jittered cells with flat walls that break off its edges as a whole ----------
struct Joints {
  V size; float yaw, tilt, jitter; int seed;
  std::function<bool(V, float)> solid;
  vector<uint8_t> memo; int n[3], lo[3];
  V u, v, w; // axes
  void ready(V a, V b) {
    float c = std::cos(yaw), s = std::sin(yaw), ct = std::cos(tilt), st = std::sin(tilt);
    u = {c, 0, s}; v = {-s * st, ct, c * st}; w = {-s * ct, -st, c * ct};
    float r[2][3] = {{9e9f, 9e9f, 9e9f}, {-9e9f, -9e9f, -9e9f}};
    for (int k = 0; k < 8; k++) { V q = into({k & 1 ? a.x : b.x, k & 2 ? a.y : b.y, k & 4 ? a.z : b.z}); float e[3] = {q.x, q.y, q.z}; for (int i = 0; i < 3; i++) { r[0][i] = min(r[0][i], e[i]); r[1][i] = max(r[1][i], e[i]); } }
    for (int i = 0; i < 3; i++) { lo[i] = std::floor(r[0][i]) - 3; n[i] = std::ceil(r[1][i]) + 4 - lo[i]; }
    memo.assign(size_t(n[0]) * n[1] * n[2], 0);
#pragma omp parallel for schedule(dynamic)
    for (int k = 0; k < n[2]; k++) for (int j = 0; j < n[1]; j++) for (int i = 0; i < n[0]; i++) {
      int x = i + lo[0], y = j + lo[1], z = k + lo[2];
      memo[(size_t(k) * n[1] + j) * n[0] + i] = solid(outof(centre(x, y, z)), hash(x, y, z, seed + 9));
    }
  }
  V into(V p) const { return V{dot(p, u), dot(p, v), dot(p, w)} / size; }
  V outof(V q) const { q = q * size; return u * q.x + v * q.y + w * q.z; }
  V centre(int x, int y, int z) const { return {x + .5f + jitter * (hash(x, y, z, seed) - .5f), y + .5f + jitter * (hash(x, y, z, seed + 1) - .5f), z + .5f + jitter * (hash(x, y, z, seed + 2) - .5f)}; }
  bool kept(int x, int y, int z) const {
    int i = x - lo[0], j = y - lo[1], k = z - lo[2];
    return i >= 0 && j >= 0 && k >= 0 && i < n[0] && j < n[1] && k < n[2] && memo[(size_t(k) * n[1] + j) * n[0] + i];
  }
  /** Signed distance to the rock, and to the nearest joint inside it. */
  float at(V p, float& joint) const {
    V q = into(p); int ix = std::floor(q.x), iy = std::floor(q.y), iz = std::floor(q.z), bx = 0, by = 0, bz = 0; float best = 9e9f; V c0;
    for (int c = iz - 1; c <= iz + 1; c++) for (int b = iy - 1; b <= iy + 1; b++) for (int a = ix - 1; a <= ix + 1; a++) { V e = centre(a, b, c); float d = dot(q - e, q - e); if (d < best) { best = d; c0 = e; bx = a; by = b; bz = c; } }
    // Neighbours further away than this were not asked.
    const float ring = .9f * min({size.x, size.y, size.z});
    bool in = kept(bx, by, bz); float d = in ? -ring : ring; joint = ring;
    for (int c = bz - 1; c <= bz + 1; c++) for (int b = by - 1; b <= by + 1; b++) for (int a = bx - 1; a <= bx + 1; a++) {
      if (a == bx && b == by && c == bz) continue;
      V e = centre(a, b, c), g = (e - c0) / size; float t = (dot(q - (e + c0) * .5f, e - c0)) / len(g); // below zero on our side of the wall
      if (kept(a, b, c) == in) { if (in) joint = min(joint, -t); } else d = in ? max(d, t) : min(d, -t);
    }
    return d;
  }
};

/** A heap of broken slate: flat blocks with their corners knocked off, each lying at its own angle on the ones below. */
struct Heap {
  V size; int seed; float reach;
  struct Block { V at, x, y, z, half; std::array<V, 6> cut; std::array<float, 6> off; bool there; };
  vector<Block> all; int n[3], lo[3];
  void ready(V a, V b) {
    float p[3] = {a.x / size.x, a.y / size.y, a.z / size.z}, q[3] = {b.x / size.x, b.y / size.y, b.z / size.z};
    for (int i = 0; i < 3; i++) { lo[i] = std::floor(p[i]) - 2; n[i] = std::ceil(q[i]) + 3 - lo[i]; }
    all.resize(size_t(n[0]) * n[1] * n[2]);
    for (int k = 0; k < n[2]; k++) for (int j = 0; j < n[1]; j++) for (int i = 0; i < n[0]; i++) {
      Block& o = all[(size_t(k) * n[1] + j) * n[0] + i]; Random r(((k * 131 + j) * 131 + i) * 7 + seed);
      for (int w = 0; w < 5; w++) r();
      o.at = V{i + lo[0] + .5f + .7f * (r() - .5f), j + lo[1] + .5f + .7f * (r() - .5f), k + lo[2] + .5f + .7f * (r() - .5f)} * size;
      o.there = o.at.y < pile(o.at.x, o.at.z) - .10f + .22f * (r() - .5f);
      // The beds dip away to the right; every block has slid and tipped a little since.
      float yaw = r() * 2 * PI, dip = .16f + .5f * (r() - .5f), roll = .5f * (r() - .5f), c = std::cos(yaw), s_ = std::sin(yaw);
      o.y = norm({.22f * dip + roll * .5f, 1, dip}); o.x = norm(cross(o.y, V{s_, 0, c})); o.z = cross(o.x, o.y);
      o.half = V{.62f + .30f * r(), .50f + .34f * r(), .60f + .30f * r()} * size;
      for (int w = 0; w < 6; w++) {
        float a = (w + r()) * PI / 3, up = w % 2 ? .25f + .5f * r() : -.1f + .25f * r();
        V m = norm({std::cos(a), up, std::sin(a)}); o.cut[w] = m;
        o.off[w] = (std::fabs(m.x) * o.half.x + std::fabs(m.y) * o.half.y + std::fabs(m.z) * o.half.z) * (.60f + .24f * r());
      }
    }
    reach = 1.9f * max({size.x, size.y, size.z});
  }
  float at(V p) const {
    float best = .25f; int x = std::floor(p.x / size.x) - lo[0], y = std::floor(p.y / size.y) - lo[1], z = std::floor(p.z / size.z) - lo[2];
    for (int k = max(0, z - 2); k <= min(n[2] - 1, z + 2); k++) for (int j = max(0, y - 2); j <= min(n[1] - 1, y + 2); j++) for (int i = max(0, x - 2); i <= min(n[0] - 1, x + 2); i++) {
      const Block& o = all[(size_t(k) * n[1] + j) * n[0] + i]; if (!o.there) continue;
      V q = p - o.at; if (dot(q, q) > reach * reach) continue;
      q = {dot(q, o.x), dot(q, o.y), dot(q, o.z)};
      float d = max({std::fabs(q.x) - o.half.x, std::fabs(q.y) - o.half.y, std::fabs(q.z) - o.half.z});
      for (int w = 0; w < 6 && d < best; w++) d = max(d, dot(q, o.cut[w]) - o.off[w]);
      best = min(best, d);
    }
    return best;
  }
} heap{{.60f, .30f, .54f}, 5};

Joints mid{{.29f, .19f, .26f}, -.35f, -.12f, .66f, 11}, small{{.10f, .07f, .09f}, .8f, .1f, .7f, 23};

/** A little bending keeps the walls from looking cut by a machine. */
V bend(V p) { return p + V{noise(p * 1.3f, 31), noise(p * 1.3f, 32) * .5f, noise(p * 1.3f, 33)} * .05f; }
/** Open joints belong to the picture; the mesh is built without them. */
bool seams = true;
float blocks(V p) {
  // No light finds its way through the heap: there is solid rock not far below.
  float d = min(heap.at(bend(p)), .6f * (p.y - pile(p.x, p.z) + .42f));
  // Nothing lies on the plate: the pile is broken off along its rim.
  float rim = plate(p.x, p.z);
  d = max(d, -max(rim - .015f, -.05f - p.y));
  return min(d, max({rim + .16f * (p.y + .02f), p.y - .03f, -.8f - p.y}));
}
float chipped(V p) { float j, d = max(blocks(p), mid.at(bend(p), j)); return seams ? max(d, .0025f - j - .4f * sat(.3f + noise(p * 1.9f, 42))) : d; }
/** Share of the surroundings that is open air: a half on a flat face, more on edges and corners. */
float exposed(const std::function<float(V)>& f, V c, float r) {
  int open = 0; const int N = 48;
  for (int i = 0; i < N; i++) { float y = 1 - (i + .5f) * 2 / N, a = i * 2.39996f, s = std::sqrt(1 - y * y); open += f(c + V{std::cos(a) * s, y, std::sin(a) * s} * r) > 0; }
  return open / float(N);
}
/** Only edges and corners break off. A cell is judged by the nearest point of the surface, so flat faces stay flat. */
bool holds(const std::function<float(V)>& f, V c, float r, float limit) {
  float d = f(c); if (std::fabs(d) > r) return true;
  const float e = .004f; V g = norm({f(c + V{e, 0, 0}) - f(c - V{e, 0, 0}), f(c + V{0, e, 0}) - f(c - V{0, e, 0}), f(c + V{0, 0, e}) - f(c - V{0, 0, e})});
  return exposed(f, c - g * d, r * .8f) < limit;
}
float rough(V p) {
  float j, d = max(chipped(p), small.at(p + V{noise(p * 5.f, 51), noise(p * 5.f, 52), noise(p * 5.f, 53)} * .012f, j));
  return d;
}
float rock(V p) {
  float d = rough(p);
  // Where boot and staff rest nothing has broken off.
  d = min(d, max(min(sole(p.x, p.z, BOOT_R) - .03f, std::hypot(p.x - STAFF.x, p.z - STAFF.z) - .05f), -.3f - p.y));
  // The plate is one sound piece: it chips along its rim, never on its face.
  float rim = plate(p.x, p.z), top = p.y - plateTop(p.x, p.z);
  d = min(d, max({rim + .035f, top, -.3f - p.y}));
  if (rim < .04f) d = max(d, top);
  float st = stone(p.x, p.z), lid = BOOT_L.y + smooth(0, .10f, sole(p.x, p.z, BOOT_L)) * (.014f * fbm(p * 7.f, 3, 61) - .04f * smooth(-.09f, 0, st));
  d = min(d, max({st - .42f * (BOOT_L.y - p.y), p.y - lid, -.3f - p.y}));
  for (auto& r : RUBBLE) d = min(d, pebble(p, r));
  return d;
}

// ---------- voxels ----------
int NX, NY, NZ; vector<float> D;
inline size_t id(int i, int j, int k) { return (size_t(k) * NY + j) * NX + i; }
float sample(V p) {
  float x = clamp((p.x - LO.x) / H, 0.f, NX - 1.001f), y = clamp((p.y - LO.y) / H, 0.f, NY - 1.001f), z = clamp((p.z - LO.z) / H, 0.f, NZ - 1.001f);
  int i = x, j = y, k = z; x -= i; y -= j; z -= k; const float* a = &D[id(i, j, k)]; const float* b = a + size_t(NX) * NY;
  auto f = [&](const float* q) { return mix(mix(q[0], q[1], x), mix(q[NX], q[NX + 1], x), y); };
  return mix(f(a), f(b), z);
}
void voxels() {
  NX = (HI.x - LO.x) / H; NY = (HI.y - LO.y) / H; NZ = (HI.z - LO.z) / H; D.resize(size_t(NX) * NY * NZ);
  fprintf(stderr, "%d x %d x %d voxels\n", NX, NY, NZ);
#pragma omp parallel for schedule(dynamic)
  for (int k = 0; k < NZ; k++) {
    // Far from the surface a coarse look is enough.
    const int B = 6;
    for (int j = 0; j < NY; j += B) for (int i = 0; i < NX; i += B) {
      V c = LO + V{i + B * .5f, j + B * .5f, float(k)} * H; float d0 = rock(c); bool skip = std::fabs(d0) > H * B * 1.25f;
      for (int b = j; b < min(NY, j + B); b++) for (int a = i; a < min(NX, i + B); a++) D[id(a, b, k)] = skip ? d0 : rock(LO + V{float(a), float(b), float(k)} * H);
    }
  }
  // Weather has taken the sharpest edges off.
  const float W[3] = {.80f, .10f, .00f};
  vector<float> T(D.size());
  for (int axis = 0; axis < 3; axis++) {
    int64_t step = axis == 0 ? 1 : axis == 1 ? NX : int64_t(NX) * NY;
#pragma omp parallel for
    for (int k = 0; k < NZ; k++) for (int j = 0; j < NY; j++) for (int i = 0; i < NX; i++) {
      int at = axis == 0 ? i : axis == 1 ? j : k, n = axis == 0 ? NX : axis == 1 ? NY : NZ; size_t o = id(i, j, k); float s = D[o] * W[0];
      for (int r = 1; r < 3; r++) s += W[r] * (D[at >= r ? o - step * r : o] + D[at + r < n ? o + step * r : o]);
      T[o] = s;
    }
    std::swap(D, T);
  }
}
/** Relief finer than a voxel: foliation, grain, pits. */
float grain(V p) {
  V s = {p.x * .9f + p.z * .3f, p.y * 1.f - p.x * .18f + p.z * .1f, p.z * .9f - p.x * .3f};
  float beds = noise({s.x * 3.f, s.y * 34.f, s.z * 3.f}, 81) * .5f + noise({s.x * 6.f, s.y * 80.f, s.z * 6.f}, 82) * .3f;
  return .0036f * beds + .0016f * fbm(p * 15.f, 3, 83) + .0016f * fbm(p * 50.f, 3, 84);
}
float surface(V p) { return sample(p) + grain(p); }
bool hit(V o, V d, float far, float& t, bool fine) {
  for (int i = 0; i < 260 && t < far; i++) {
    V p = o + d * t;
    if (p.x < LO.x || p.x > HI.x || p.z < LO.z || p.z > HI.z || p.y < LO.y || p.y > HI.y) {
      if ((p.y > HI.y && d.y >= 0) || (p.x > HI.x && d.x >= 0) || (p.x < LO.x && d.x <= 0) || (p.z > HI.z && d.z >= 0) || (p.z < LO.z && d.z <= 0) || p.y < LO.y) return false;
      t += .06f; continue;
    }
    float s = sample(p); if (fine && s < .03f) s += grain(p);
    if (s < (fine ? .0006f : .001f)) return true;
    t += max(s * .75f, fine ? .0006f : .004f);
  }
  return false;
}
V normal(V p, float e, bool fine) {
  auto f = [&](V q) { return fine ? surface(q) : sample(q); };
  return norm({f(p + V{e, 0, 0}) - f(p - V{e, 0, 0}), f(p + V{0, e, 0}) - f(p - V{0, e, 0}), f(p + V{0, 0, e}) - f(p - V{0, 0, e})});
}

// ---------- light ----------
/** Brightness of the sky in the cool half (dusk behind us, zenith) and the warm half (sunrise, lit cloud). */
void sky(V d, float& cool, float& warm) {
  float front = smooth(-.35f, .8f, -d.z), up = smooth(-.12f, .35f, d.y), glow = std::exp(-6.f * len(d - SUN)) * 2.2f + std::exp(-2.2f * len(d - SUN)) * .55f;
  if (d.y > 0) { warm = front * (.10f + .95f * std::exp(-d.y * 3.2f)) + glow; cool = .42f + .10f * up + .20f * (1 - front) * std::exp(-d.y * 2.f); }
  else { warm = front * .55f * smooth(-.9f, 0, d.y) + .10f; cool = .22f + .16f * (1 - front); }
}
struct Light { float sun = 0, cool = 0, warm = 0; };
V around(V n, float a, float b) { // cosine-weighted
  V t = norm(cross(std::fabs(n.y) > .9f ? V{1, 0, 0} : V{0, 1, 0}, n)), s = cross(n, t); float r = std::sqrt(a), f = 2 * PI * b;
  return norm(t * (r * std::cos(f)) + s * (r * std::sin(f)) + n * std::sqrt(max(0.f, 1 - a)));
}
/** Boots and shins keep some of the sky from the rock beneath them. */
bool boots(V o, V d) {
  auto ball = [&](V c, float r) { V q = o - c; float b = dot(q, d), e = b * b - dot(q, q) + r * r; return e > 0 && -b + std::sqrt(e) > .01f && -b > 0; };
  for (Pad f : {BOOT_R, BOOT_L}) for (float s : {-.09f, -.03f, .03f}) { V c{f.x + s * std::sin(f.yaw), f.y + .045f, f.z + s * std::cos(f.yaw) - .02f}; if (ball(c, .05f)) return true; }
  for (Pad f : {BOOT_R, BOOT_L}) for (float y : {.14f, .22f, .30f}) if (ball({f.x, f.y + y, f.z}, .055f)) return true;
  return false;
}
/** Patches of ochre lichen on what looks up. */
float lichen(V p, V n) { return smooth(.10f, .32f, fbm(p * 4.3f, 4, 93)) * smooth(.30f, .85f, n.y); }
float albedo(V p, V n) {
  float a = .155f + .07f * fbm(p * 1.7f, 3, 91) + .06f * fbm(p * 9.f, 3, 92);
  // Trodden and weathered on top, rubbed pale along the edges: a step into the stone stays closer to the air there.
  a += .06f * smooth(.75f, .97f, n.y) + .08f * smooth(.004f, .010f, sample(p - n * .02f) + .02f);
  return clamp(mix(a, .30f, lichen(p, n) * .4f), .06f, .42f);
}
constexpr float SUN_SIZE = .022f, SUN_POWER = 6.4f;
Light trace(V p, V n, Random& r, int bounces) {
  Light out; V o = p + n * .006f; float a = albedo(p, n);
  V d = norm(SUN + around(SUN, r(), r()) * SUN_SIZE); float nl = dot(n, d), t = .004f;
  if (nl > 0 && !hit(o, d, 9, t, false)) out.sun += a * nl * SUN_POWER;
  d = around(n, r(), r()); t = .004f;
  if (boots(p, d)) return out;
  if (hit(o, d, 9, t, false)) {
    if (bounces) { V q = o + d * t; Light b = trace(q, normal(q, H, false), r, bounces - 1); out.sun += a * b.sun; out.cool += a * b.cool; out.warm += a * b.warm; }
  } else { float c, w; sky(d, c, w); out.cool += a * c; out.warm += a * w; }
  return out;
}


// ---------- surface ----------
/** One corner per voxel the surface passes through, joined where neighbours share an edge. */
Mesh net() {
  Mesh m; vector<int> now(size_t(NX) * NY, -1), was(now.size(), -1);
  for (int k = 0; k < NZ - 1; k++) {
    std::swap(now, was); std::fill(now.begin(), now.end(), -1);
    for (int j = 0; j < NY - 1; j++) for (int i = 0; i < NX - 1; i++) {
      float c[8]; int in = 0; for (int q = 0; q < 8; q++) { c[q] = D[id(i + (q & 1), j + (q >> 1 & 1), k + (q >> 2))]; in += c[q] < 0; }
      if (in == 0 || in == 8) continue;
      V s; int n = 0;
      for (int q = 0; q < 8; q++) for (int a : {1, 2, 4}) if (!(q & a) && (c[q] < 0) != (c[q | a] < 0)) { float t = c[q] / (c[q] - c[q | a]); s = s + V{(q & 1) + (a == 1 ? t : 0), (q >> 1 & 1) + (a == 2 ? t : 0), (q >> 2) + (a == 4 ? t : 0)}; n++; }
      now[size_t(j) * NX + i] = m.p.size(); m.p.push_back(LO + (V{float(i), float(j), float(k)} + s * (1.f / n)) * H);
      auto quad = [&](int a, int b, int c, int d, bool flip) { if (min({a, b, c, d}) < 0) return; if (flip) std::swap(b, d); if (len(m.p[a] - m.p[c]) < len(m.p[b] - m.p[d])) { m.f.push_back({a, b, c}); m.f.push_back({a, c, d}); } else { m.f.push_back({b, c, d}); m.f.push_back({b, d, a}); } };
      size_t o = size_t(j) * NX + i; bool s0 = c[0] < 0;
      if (i && j && s0 != (c[4] < 0)) quad(now[o - NX - 1], now[o - NX], now[o], now[o - 1], !s0);
      if (k && j && s0 != (c[1] < 0)) quad(was[o - NX], was[o], now[o], now[o - NX], !s0);
      if (k && i && s0 != (c[2] < 0)) quad(was[o - 1], was[o], now[o], now[o - 1], s0);
    }
  }
  return m;
}
/** The way the camera takes past the wanderer and over the edge. Whatever cannot be seen from it is left out. */
const V WAY[] = {{-.2f, 1.88f, 6.7f}, {-.54f, 1.98f, 6.7f}, {.14f, 1.78f, 6.7f}, {.14f, 2.0f, 6.7f}, {.1f, 1.94f, 5.2f}, {.42f, 1.98f, 3.7f}, {.75f, 2.0f, 2.1f}, {1.05f, 2.0f, .5f}, {1.12f, 1.6f, -.9f}, {1.1f, .9f, -2.0f}};
vector<uint8_t> LIT; // voxels a look from the way has touched: 2 from the resting place, 1 from further on
void cull(Mesh& m) {
  LIT.assign(D.size(), 0);
  for (int e = 0; e < int(std::size(WAY)); e++) {
    const int W = 1100, T = 900;
#pragma omp parallel for schedule(dynamic, 8)
    for (int j = 0; j < T; j++) for (int i = 0; i < W; i++) {
      V d = norm({mix(-1.f, 1.1f, (i + .5f) / W), mix(.05f, -1.6f, (j + .5f) / T), -1}); float t = .3f; if (!hit(WAY[e], d, 14, t, false)) continue;
      V q = (WAY[e] + d * t - LO) * (1 / H); int x = q.x, y = q.y, z = q.z;
      for (int c = -1; c <= 2; c++) for (int b = -1; b <= 2; b++) for (int a = -1; a <= 2; a++) if (x + a >= 0 && y + b >= 0 && z + c >= 0 && x + a < NX && y + b < NY && z + c < NZ) { uint8_t& l = LIT[id(x + a, y + b, z + c)]; l = max<uint8_t>(l, e < 4 ? 2 : 1); }
    }
  }
  vector<uint8_t> seen(m.p.size());
  auto cell = [&](V p) { V q = (p - LO) * (1 / H); return LIT[id(clamp(int(q.x), 0, NX - 1), clamp(int(q.y), 0, NY - 1), clamp(int(q.z), 0, NZ - 1))]; };
  for (size_t i = 0; i < m.p.size(); i++) seen[i] = cell(m.p[i]) > 0;
  for (int round = 0; round < 8; round++) { auto next = seen; for (auto& f : m.f) if (seen[f[0]] || seen[f[1]] || seen[f[2]]) for (int v : f) next[v] = 1; seen = next; }
  vector<std::array<int, 3>> kept;
  for (auto& f : m.f) if (seen[f[0]] && seen[f[1]] && seen[f[2]]) kept.push_back(f);
  // Crumbs that touch nothing are not worth a triangle.
  vector<int> root(m.p.size()), size(m.p.size()); for (size_t i = 0; i < root.size(); i++) root[i] = i;
  auto find = [&](int v) { while (root[v] != v) v = root[v] = root[root[v]]; return v; };
  for (auto& f : kept) { root[find(f[1])] = find(f[0]); root[find(f[2])] = find(f[0]); }
  for (auto& f : kept) size[find(f[0])]++;
  Mesh out; vector<int> to(m.p.size(), -1);
  for (auto& f : kept) if (size[find(f[0])] > 2500) { std::array<int, 3> g; for (int i = 0; i < 3; i++) { int& k = to[f[i]]; if (k < 0) { k = out.p.size(); out.p.push_back(m.p[f[i]]); } g[i] = k; } out.f.push_back(g); }
  m = std::move(out);
}

// ---------- picture ----------
// The part of the picture plane that shows rock in any window, and how it is stored.
constexpr float X0 = -.46f, X1 = .84f, Y0 = -.76f, Y1 = -.14f, FULL = .9f, STEP = .003f;
/** Light of a point to three bytes: brightness, share of sunlight, share of warm sky. */
struct Tone { float v, sun, warm; };
Tone tone(Light l, float lichen) { float a = l.cool + l.warm, t = a + l.sun; return {std::sqrt(sat(t / FULL)), t > 1e-5f ? l.sun / t : 0, a > 1e-5f ? sat(l.warm / a + lichen * .22f) : 0}; }
uint8_t byte(float v) { return uint8_t(std::lround(sat(v) * 255)); }

int main(int argc, char** argv) {
  std::string dir = argc > 1 ? argv[1] : ".";
  int w = argc > 2 ? atoi(argv[2]) : 1920, spp = argc > 3 ? atoi(argv[3]) : 56, target = argc > 5 ? atoi(argv[5]) : 15000, h = int(w * (Y1 - Y0) / (X1 - X0) / 16 + .5f) * 16;
  if (argc > 4) H = atof(argv[4]);
  auto say = [t0 = time(nullptr)](const char* what) { fprintf(stderr, "%4lds  %s\n", long(time(nullptr) - t0), what); };
  plate.fill(); plateTop.fill(); stone.fill(); pile.fill();
  heap.ready(LO, HI);
  mid.solid = [](V c, float r) { return holds(blocks, c, .20f, .63f + .24f * r); };
  mid.ready(LO, HI);
  small.solid = [](V c, float r) { return holds(chipped, c, .07f, .64f + .24f * r); };
  small.ready(LO, HI);
  say("fractured"); voxels(); say("voxels");

  // Light arriving at every pixel, kept apart from the colour of the stone so that only the light is smoothed.
  struct Pixel { Light in; float stone = 0, cover = 0, moss = 0; V n, p; };
  vector<Pixel> px(size_t(w) * h);
#pragma omp parallel for schedule(dynamic, 4)
  for (int j = 0; j < h; j++) for (int i = 0; i < w; i++) {
    Random r(j * 7919 + i); Pixel& o = px[size_t(j) * w + i]; int got = 0;
    for (int q = 0; q < spp; q++) {
      V d = norm({mix(X0, X1, (i + r()) / w), mix(Y1, Y0, (j + r()) / h), -1}); float t = 1.2f;
      if (!hit(EYE, d, 14, t, true)) continue;
      V p = EYE + d * t, n = normal(p, .0022f, true); float a = albedo(p, n); Light l = trace(p, n, r, 2);
      o.in.sun += l.sun / a; o.in.cool += l.cool / a; o.in.warm += l.warm / a; o.stone += a; o.moss += lichen(p, n); o.n = o.n + n; o.p = o.p + p; got++;
    }
    if (got) { float k = 1.f / got; o.in = {o.in.sun * k, o.in.cool * k, o.in.warm * k}; o.stone *= k; o.moss *= k; o.n = norm(o.n); o.p = o.p * k; }
    o.cover = float(got) / spp;
  }
  say("picture");
  for (int step : {1, 2, 4}) {
    auto src = px;
#pragma omp parallel for
    for (int j = 0; j < h; j++) for (int i = 0; i < w; i++) {
      Pixel& o = px[size_t(j) * w + i]; const Pixel& c = src[size_t(j) * w + i]; if (c.cover == 0) continue;
      Light s; float all = 0, allSun = 0, reach = .012f * step * len(c.p - EYE) / 6;
      for (int b = -2; b <= 2; b++) for (int a = -2; a <= 2; a++) {
        int x = i + a * step, y = j + b * step; if (x < 0 || y < 0 || x >= w || y >= h) continue;
        const Pixel& q = src[size_t(y) * w + x]; if (q.cover == 0) continue;
        float k = std::pow(max(0.f, dot(c.n, q.n)), 24.f) * std::exp(-sq(dot(q.p - c.p, c.n) / reach) * 2 - (a * a + b * b) * .25f), ks = k * std::exp(-sq((q.in.sun - c.in.sun) / (.10f + .35f * c.in.sun)) * 2);
        s.cool += q.in.cool * k; s.warm += q.in.warm * k; all += k; s.sun += q.in.sun * ks; allSun += ks;
      }
      o.in = {s.sun / allSun, s.cool / all, s.warm / all};
    }
  }
  vector<Tone> pic(px.size()); vector<uint8_t> known(px.size());
  for (size_t i = 0; i < px.size(); i++) if (px[i].cover > 0) { float a = px[i].stone; pic[i] = tone({px[i].in.sun * a, px[i].in.cool * a, px[i].in.warm * a}, px[i].moss); known[i] = 1; }
  // Continue the rock a little beyond its outline: the mesh never follows it to the pixel.
  for (int round = 0; round < 40; round++) {
    auto was = known; auto src = pic;
    for (int j = 0; j < h; j++) for (int i = 0; i < w; i++) {
      size_t o = size_t(j) * w + i; if (was[o]) continue; Tone s{0, 0, 0}; int n = 0;
      for (int b = max(0, j - 1); b <= min(h - 1, j + 1); b++) for (int a = max(0, i - 1); a <= min(w - 1, i + 1); a++) { size_t q = size_t(b) * w + a; if (was[q]) { s.v += src[q].v; s.sun += src[q].sun; s.warm += src[q].warm; n++; } }
      if (n) { pic[o] = {s.v / n, s.sun / n, s.warm / n}; known[o] = 1; }
    }
  }
  for (size_t i = 0; i < pic.size(); i++) if (!known[i]) pic[i] = {.3f, .3f, .4f};
  // Brightness in full, below it both shares at half the size.
  vector<uint8_t> sheet(size_t(w) * (h + h / 2));
  for (int j = 0; j < h; j++) for (int i = 0; i < w; i++) sheet[size_t(j) * w + i] = byte(pic[size_t(j) * w + i].v);
  for (int j = 0; j < h / 2; j++) for (int i = 0; i < w / 2; i++) {
    float sun = 0, warm = 0; for (int q = 0; q < 4; q++) { auto& t = pic[size_t(j * 2 + (q >> 1)) * w + i * 2 + (q & 1)]; sun += t.sun / 4; warm += t.warm / 4; }
    sheet[size_t(h + j) * w + i] = byte(sun); sheet[size_t(h + j) * w + w / 2 + i] = byte(warm);
  }
  png(dir + "/crag.png", w, h + h / 2, 1, sheet);
  vector<uint8_t> look(px.size() * 3);
  for (size_t i = 0; i < px.size(); i++) {
    Tone t = pic[i]; float l = t.v * t.v * FULL; V c = (V{1.f, .62f, .33f} * (t.sun * 1.6f) + mix(V{.52f, .84f, .92f}, V{1.05f, .70f, .62f}, t.warm) * (1 - t.sun)) * l;
    c = mix(V{.30f, .52f, .52f}, {c.x / (1 + c.x * .6f), c.y / (1 + c.y * .6f), c.z / (1 + c.z * .6f)}, px[i].cover);
    look[i * 3] = byte(std::pow(c.x, 1 / 2.2f)); look[i * 3 + 1] = byte(std::pow(c.y, 1 / 2.2f)); look[i * 3 + 2] = byte(std::pow(c.z, 1 / 2.2f));
  }
  png(dir + "/preview.png", w, h, 3, look);
  say("sheet");

  seams = false; voxels();
  Mesh m = net(); fprintf(stderr, "      %zu triangles\n", m.f.size()); cull(m); fprintf(stderr, "      %zu in sight\n", m.f.size());
  // Detail goes where the camera rests; what is only flown past stays coarse.
  simplify(m, target, [](V p) { V q = (p - LO) * (1 / H); bool rest = LIT[id(clamp(int(q.x), 0, NX - 1), clamp(int(q.y), 0, NY - 1), clamp(int(q.z), 0, NZ - 1))] == 2; return (rest ? 1.f : .35f) / max(2.5f, len(p - EYE)); }); fprintf(stderr, "      %zu kept\n", m.f.size()); say("mesh");
  // A coarse version of the same light at every corner, for sides the picture never saw.
  vector<vector<uint8_t>> corner(3, vector<uint8_t>(m.p.size())); constexpr float LEVELS = 63;
#pragma omp parallel for schedule(dynamic, 16)
  for (size_t i = 0; i < m.p.size(); i++) {
    Random r(i * 31 + 5); V p = m.p[i], n = normal(p, H, false); Light s; float spread = .03f; int count = 160;
    for (int q = 0; q < count; q++) { V o = p + around(n, r(), 0) * 0.f + V{r() - .5f, r() - .5f, r() - .5f} * spread; for (int g = 0; g < 3; g++) o = o - normal(o, H, false) * sample(o); Light l = trace(o, normal(o, H, false), r, 1); s.sun += l.sun / count; s.cool += l.cool / count; s.warm += l.warm / count; }
    Tone t = tone(s, lichen(p, n)); corner[0][i] = std::lround(sat(t.v) * LEVELS); corner[1][i] = std::lround(sat(t.sun) * LEVELS); corner[2][i] = std::lround(sat(t.warm) * LEVELS);
  }
  auto file = pack(m, LO, STEP, corner);
  FILE* f = fopen((dir + "/crag.bin").c_str(), "wb"); fwrite(file.data(), 1, file.size(), f); fclose(f);
  auto ground = [](float x, float z) { float t = 0; return hit({x, HI.y, z}, {0, -1, 0}, 4, t, false) ? HI.y - t : 0.f; };
  // Tufts of dry grass hold on where the wind has left a little soil.
  const float TUFTS[][3] = {{1.05f, -.50f, .15f}, {.78f, -.74f, .11f}, {1.24f, -.18f, .10f}, {-.72f, -.44f, .11f}, {-.96f, .10f, .13f}, {-.84f, .66f, .10f}, {.96f, .52f, .08f}, {1.12f, .98f, .11f}, {.24f, -.84f, .07f}, {-1.30f, .42f, .12f}, {1.95f, .12f, .13f}, {2.55f, -.30f, .14f}, {-.20f, 1.26f, .07f}, {3.3f, .1f, .13f}, {-1.75f, .9f, .11f}};
  f = fopen((dir + "/crag.json").c_str(), "w");
  fprintf(f, "{\"origin\":[%g,%g,%g],\"step\":%g,\"view\":[%g,%g,%g,%g],\"eye\":[%g,%g,%g],\"sun\":[%.5f,%.5f,%.5f],\"full\":%g,\"levels\":%g,\"size\":[%d,%d],\n", LO.x, LO.y, LO.z, STEP, X0, Y0, X1, Y1, EYE.x, EYE.y, EYE.z, SUN.x, SUN.y, SUN.z, FULL, LEVELS, w, h);
  fprintf(f, "\"boots\":[[%g,%.4f,%g,%g],[%g,%.4f,%g,%g]],\"staff\":[%g,%.4f,%g],\n\"tufts\":[", BOOT_L.x, ground(BOOT_L.x, BOOT_L.z), BOOT_L.z, BOOT_L.yaw, BOOT_R.x, ground(BOOT_R.x, BOOT_R.z), BOOT_R.z, BOOT_R.yaw, STAFF.x, ground(STAFF.x, STAFF.z), STAFF.z);
  bool first = true; for (auto& t : TUFTS) { fprintf(f, "%s[%g,%.3f,%g,%g]", first ? "" : ",", t[0], ground(t[0], t[1]), t[1], t[2]); first = false; }
  fprintf(f, "]}\n"); fclose(f);
  fprintf(stderr, "      crag.bin %zu bytes, %zu corners, %zu triangles\n", file.size(), m.p.size(), m.f.size()); say("done");
}
