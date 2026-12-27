// Bakes the clouds and the distant peaks of the first screen into one atlas of light: what the sun reaches
// from the right, what the open sky reaches, what the sun reaches from the left, and coverage.
//   g++ -O3 -march=native -ffast-math -fopenmp scripts/bake-clouds.cpp -lz -o bake-clouds && ./bake-clouds <folder>
// writes clouds.png (encode with cwebp -q 55 -m 6), clouds.json and preview.png. With PEAKS=1 only the peaks are drawn, for drafts.
#include "bake.h"
#include <array>

struct Texel { float r = 0, g = 0, b = 0, a = 0; };
struct Tile { std::string name; int w, h, x, y; vector<Texel> px; };
constexpr int AW = 1280, AH = 1008, PEAKS = 640; // width, height, first row of the peaks

// ---------- clouds: volumes marched slice by slice towards the viewer while three lights travel along ----------
constexpr int N = 96;
vector<Texel> field; // three sizes of billows and one soft noise, repeating
Texel look(V p) {
  p = V{p.x - std::floor(p.x), p.y - std::floor(p.y), p.z - std::floor(p.z)} * N;
  int i = p.x, j = p.y, k = p.z; float u = p.x - i, v = p.y - j, w = p.z - k; Texel o;
  for (int c = 0; c < 8; c++) {
    const Texel& t = field[((size_t((k + (c >> 2)) % N) * N + (j + (c >> 1 & 1)) % N)) * N + (i + (c & 1)) % N];
    float q = (c & 1 ? u : 1 - u) * (c & 2 ? v : 1 - v) * (c & 4 ? w : 1 - w); o.r += t.r * q; o.g += t.g * q; o.b += t.b * q; o.a += t.a * q;
  }
  return o;
}
void noises() {
  field.resize(size_t(N) * N * N);
  auto wrap = [](int v, int n) { return (v % n + n) % n; };
  auto billow = [&](V p, int n, int s) {
    p = p * n; int i = std::floor(p.x), j = std::floor(p.y), k = std::floor(p.z); float d = 9;
    for (int c = -1; c <= 1; c++) for (int b = -1; b <= 1; b++) for (int a = -1; a <= 1; a++) {
      int x = wrap(i + a, n), y = wrap(j + b, n), z = wrap(k + c, n);
      V r = V{i + a + hash(x, y, z, s), j + b + hash(x, y, z, s + 1), k + c + hash(x, y, z, s + 2)} - p; d = min(d, dot(r, r));
    }
    return sat(1 - d * 1.15f);
  };
  auto soft = [&](V p, int n) {
    p = p * n; int i = std::floor(p.x), j = std::floor(p.y), k = std::floor(p.z); V f = p - V{float(i), float(j), float(k)}, u = f * f * (V{3, 3, 3} - f * 2); float o = 0;
    for (int c = 0; c < 8; c++) { int a = c & 1, b = c >> 1 & 1, d = c >> 2, x = wrap(i + a, n), y = wrap(j + b, n), z = wrap(k + d, n); V g{hash(x, y, z, 5) * 2 - 1, hash(x, y, z, 6) * 2 - 1, hash(x, y, z, 7) * 2 - 1}; o += dot(g, f - V{float(a), float(b), float(d)}) * (a ? u.x : 1 - u.x) * (b ? u.y : 1 - u.y) * (d ? u.z : 1 - u.z); }
    return o;
  };
#pragma omp parallel for
  for (int k = 0; k < N; k++) for (int j = 0; j < N; j++) for (int i = 0; i < N; i++) {
    V p = V{i + .5f, j + .5f, k + .5f} * (1.f / N);
    field[(size_t(k) * N + j) * N + i] = {billow(p, 4, 10), billow(p, 8, 20), billow(p, 16, 30), sat(.5f + .55f * soft(p, 3) + .3f * soft(p, 6) + .18f * soft(p, 12))};
  }
}
struct Dice { uint32_t s; float operator()() { s += 0x6d2b79f5u; uint32_t t = (s ^ (s >> 15)) * (1 | s); t = (t + (t ^ (t >> 7)) * (61 | t)) ^ t; return (t ^ (t >> 14)) / 4294967296.f; } };
struct Heap { vector<std::array<float, 4>> balls; float smooth, torn; };
vector<Heap> heaps() {
  Dice r{77}; vector<Heap> out;
  auto row = [&](int n, float x0, float x1, auto y, auto rad, float jy, float jz) { vector<std::array<float, 4>> v; for (int i = 0; i < n; i++) { float u = n > 1 ? float(i) / (n - 1) : .5f, a = mix(x0, x1, u) + (r() - .5f) * .16f, b = y(u) + (r() - .5f) * jy, c = (r() - .5f) * jz; v.push_back({a, b, c, rad(u) * (.86f + r() * .28f)}); } return v; };
  auto arch = [](float u) { return std::sin(u * PI); };
  auto with = [](vector<std::array<float, 4>> a, std::initializer_list<std::array<float, 4>> b) { a.insert(a.end(), b); return a; };
  // Broad bank, tower, rolling swell, one long back, small lobes, torn veil.
  out.push_back({with(row(6, -1.35f, 1.35f, [](float) { return .36f; }, [&](float u) { return .38f + .16f * arch(u); }, .1f, .5f), {{-.66f, .74f, -.1f, .46f}, {.16f, .98f, 0, .54f}, {.84f, .66f, .12f, .42f}, {-.16f, .6f, .35f, .42f}, {.46f, .5f, .4f, .36f}}), 0, 0});
  out.push_back({with(row(5, -1.2f, 1.25f, [](float) { return .32f; }, [&](float u) { return .34f + .18f * arch(u); }, .08f, .5f), {{.05f, .84f, 0, .58f}, {-.38f, 1.12f, -.1f, .38f}, {.36f, 1.24f, .02f, .34f}, {.04f, 1.46f, -.05f, .28f}, {.66f, .7f, .2f, .38f}, {-.74f, .62f, .16f, .36f}}), 0, 0});
  out.push_back({with(row(7, -1.4f, 1.4f, [](float u) { return .42f + .1f * std::sin(u * 7); }, [&](float u) { return .42f + .14f * arch(u); }, .08f, .6f), {{-.7f, .8f, 0, .5f}, {.05f, .72f, .2f, .46f}, {.72f, .88f, -.1f, .5f}}), .75f, 0});
  out.push_back({with(row(7, -1.35f, 1.35f, [&](float u) { return .46f + .3f * arch(u); }, [&](float u) { return .42f + .26f * arch(u); }, .05f, .4f), {{.3f, .86f, .1f, .56f}, {-.42f, .8f, -.1f, .5f}}), 1, 0});
  out.push_back({with(row(7, -1.4f, 1.4f, [](float) { return .36f; }, [&](float u) { return .34f + .12f * arch(u); }, .16f, .7f), {{-.86f, .72f, .1f, .34f}, {-.34f, .92f, -.1f, .38f}, {.12f, .74f, .22f, .33f}, {.52f, .96f, 0, .36f}, {.98f, .64f, .05f, .32f}}), .25f, 0});
  out.push_back({row(8, -1.6f, 1.6f, [](float u) { return .75f + .3f * std::sin(u * 5 + 1); }, [&](float u) { return .34f + .24f * arch(u); }, .3f, .4f), 1, 1});
  return out;
}
float density(const Heap& h, V p, float v, int kind) {
  float e = -4; for (auto& b : h.balls) { V q = (p - V{b[0], b[1], b[2]}) * V{1, 1.12f, 1}; float d = b[3] - len(q), k = max(.16f - std::fabs(e - d), 0.f) / .16f; e = max(e, d) + k * k * .04f; }
  if (e < -.42f) return 0;
  V s{kind * .37f + .13f, kind * .61f, kind * .23f + .4f}, q = p * mix(V{.5f, .5f, .5f}, V{.17f, .62f, .4f}, h.torn) + s;
  float w = look(q * .8f + V{.21f, .21f, .21f}).a; q = q + V{1, 1, 1} * ((w - .5f) * .09f);
  Texel n = look(q), m = look(q * 2.63f + V{.37f, .37f, .37f}), l = look(q * 6.1f + V{.11f, .11f, .11f});
  float b = .30f * (n.r - .62f) + .17f * (n.g - .6f) + .085f * (n.b - .55f) + .055f * (m.g - .6f) + .036f * (m.b - .55f) + .02f * (l.g - .6f) + .012f * (l.b - .5f);
  b = mix(b, .34f * (n.r - .6f) + .10f * (n.g - .6f) + .03f * (m.r - .6f), h.smooth * .9f);
  float d = e + b * mix(1, 1.9f, h.torn), soft = mix(mix(mix(.035f, .2f, smooth(.42f, .72f, w)), .24f, h.smooth), .5f, h.torn), r = sat(d / soft);
  r = r * r * (3 - 2 * r) * smooth(.06f, .66f, v * 2 + (n.a - .5f) * .45f); // undersides dissolve into the haze
  return r * smooth(2, 1.72f, std::fabs(p.x)) * smooth(1.98f, 1.8f, p.y) * mix(1, .55f, h.smooth) * mix(1, .4f, h.torn);
}
void cloud(Tile& t, const Heap& h, int kind) {
  const int W = 896, T = W / 2, S = 60; const float dz = 2.f / S, spread = std::sqrt(S / 44.f);
  vector<Texel> C(W * T), L(W * T, Texel{1, 1, 1, 1}), K(W * T);
  auto at = [&](const vector<Texel>& s, float u, float v) { // light from the slice before
    float x = clamp(u * W - .5f, 1.f, W - 2.01f), y = clamp(v * T - .5f, 1.f, T - 2.01f); int i = x, j = y; x -= i; y -= j; const Texel* q = &s[size_t(j) * W + i];
    auto m = [&](float a, float b, float c, float d) { return mix(mix(a, b, x), mix(c, d, x), y); };
    return Texel{m(q[0].r, q[1].r, q[W].r, q[W + 1].r), m(q[0].g, q[1].g, q[W].g, q[W + 1].g), m(q[0].b, q[1].b, q[W].b, q[W + 1].b), 0};
  };
  for (int k = 0; k < S; k++) {
    float z = -1 + (k + .5f) * dz, sx = .25f * dz, sy = .5f * dz; bool odd = k & 1;
    float ax = (odd ? -.45f : 1.7f) * sx * spread, ay = (odd ? 1.7f : .45f) * sy * spread;
#pragma omp parallel for schedule(dynamic, 8)
    for (int j = 0; j < T; j++) for (int i = 0; i < W; i++) {
      float u = (i + .5f) / W, v = (j + .5f) / T, r = density(h, {(u - .5f) * 4, v * 2 + z * .16f, z}, v, kind);
      auto lamp = [&](float ox, float oy, float Texel::*c) { float a = u + ox * sx, b = v + oy * sy; return at(L, a, b).*c * .36f + (at(L, a + ax, b + ay).*c + at(L, a - ax, b - ay).*c) * .32f; };
      Texel l{lamp(.75f, .2f, &Texel::r) * std::exp(-4.2f * r * dz), lamp(0, 1.9f, &Texel::g) * std::exp(-3.f * r * dz), lamp(-.75f, .2f, &Texel::b) * std::exp(-4.2f * r * dz), 1};
      float al = 1 - std::exp(-19 * r * dz); Texel& c = C[size_t(j) * W + i];
      c = {c.r * (1 - al) + l.r * al, c.g * (1 - al) + l.g * al, c.b * (1 - al) + l.b * al, c.a * (1 - al) + al}; K[size_t(j) * W + i] = l;
    }
    std::swap(L, K);
  }
  for (int j = 0; j < t.h; j++) for (int i = 0; i < t.w; i++) { // resolve, top row first
    Texel s; float n = 0; float x0 = float(i) * W / t.w, x1 = float(i + 1) * W / t.w, y0 = float(t.h - 1 - j) * T / t.h, y1 = float(t.h - j) * T / t.h;
    for (int b = y0; b < y1; b++) for (int a = x0; a < x1; a++) { float q = (min(x1, a + 1.f) - max(x0, float(a))) * (min(y1, b + 1.f) - max(y0, float(b))); const Texel& c = C[size_t(b) * W + a]; s.r += c.r * q; s.g += c.g * q; s.b += c.b * q; s.a += c.a * q; n += q; }
    s = {s.r / n, s.g / n, s.b / n, s.a / n}; float k = 1 / max(s.a, 1e-4f);
    auto side = [&](float v) { return std::pow(sat(v * k * 1.12f), 1.25f); };
    t.px[size_t(j) * t.w + i] = {side(s.r), smooth(0, 1, std::pow(sat(s.g * k * 1.05f), 1.1f)), side(s.b), s.a};
  }
}

// ---------- peaks: a crest drawn by hand, aretes that grow from it, gullies cut along the slope ----------
struct Peak { float tall; vector<std::array<float, 2>> crest; V sun; int seed; float snow, base, slope, rough; int firs; }; // crest on a grid 512 wide and `tall` high
void peak(Tile& t, Peak k) {
  for (auto& c : k.crest) c = {c[0] * t.w / 512, c[1] * t.h / k.tall};
  k.base *= t.h / k.tall;
  float top = 0; for (auto& c : k.crest) top = max(top, c[1]);
  const float depth = top * 3.2f, z0 = -depth * .42f, unit = float(t.w) / 1100; const int W = 1100, D = depth / unit;
  Random r(k.seed); struct Line { V a, b; }; vector<Line> lines; vector<V> knots;
  for (auto& c : k.crest) knots.push_back({c[0], c[1], (r() - .5f) * depth * .18f});
  for (size_t i = 0; i + 1 < knots.size(); i++) lines.push_back({knots[i], knots[i + 1]});
  std::function<void(V, float, float, float, int)> arete = [&](V p, float angle, float reach, float end, int level) {
    V q{p.x + std::sin(angle) * reach, end, p.z + std::cos(angle) * reach}, m{mix(p.x, q.x, .5f) + (r() - .5f) * reach * .22f, mix(p.y, q.y, .46f + r() * .12f), mix(p.z, q.z, .5f)};
    lines.push_back({p, m}); lines.push_back({m, q});
    if (level < 2) for (int s : {-1, 1}) if (r() < .8f) arete(m, angle + s * (.5f + r() * .5f), reach * (.42f + r() * .2f), max(end * .4f, m.y * .3f), level + 1);
  };
  for (size_t i = 0; i < knots.size(); i++) {
    V p = knots[i]; if (p.y < top * .12f) continue; bool high = i && i + 1 < knots.size() && p.y > knots[i - 1].y && p.y > knots[i + 1].y;
    if (high || r() < .7f) arete(p, (r() - .5f) * 1.5f, p.y * (high ? 1.35f : 1.05f), p.y * .08f, high ? 0 : 1);
    if (high) arete(p, PI + (r() - .5f), p.y * 1.1f, p.y * .1f, 2);
  }
  vector<float> H(size_t(W) * D), G(H.size());
  auto put = [&](const vector<float>& f, float x, float z) { x = clamp(x, 0.f, W - 1.01f); z = clamp(z, 0.f, D - 1.01f); int i = x, j = z; x -= i; z -= j; const float* q = &f[size_t(j) * W + i]; return mix(mix(q[0], q[1], x), mix(q[W], q[W + 1], x), z); };
#pragma omp parallel for schedule(dynamic, 8)
  for (int j = 0; j < D; j++) for (int i = 0; i < W; i++) {
    V p{i * unit, 0, z0 + j * unit}, q = p * (2.2f / top); float s = k.seed * .173f;
    p.x += .24f * top * fbm(q + V{s, 0, 0}, 4, 1); p.z += .24f * top * fbm(q + V{s, 0, 0}, 4, 2); float h = -1e4f;
    for (auto& l : lines) {
      float ex = l.b.x - l.a.x, ez = l.b.z - l.a.z, u = sat(((p.x - l.a.x) * ex + (p.z - l.a.z) * ez) / (ex * ex + ez * ez)), d = std::hypot(p.x - l.a.x - ex * u, p.z - l.a.z - ez * u) / top;
      float v = mix(l.a.y, l.b.y, u) - k.slope * top * d * (1 - .32f * std::exp(-d * 5)), m = max(top * .018f - std::fabs(h - v), 0.f) / (top * .018f); h = max(h, v) + m * m * top * .0045f;
    }
    // No mountain ends at the edge of its picture: it runs out in spurs before.
    float rim = min(i, W - 1 - i) / (W * (k.tall > 200 ? .36f : .24f)); rim += .9f * (1 - sat(rim * .7f)) * smooth(.08f, .5f, rim) * fbm(q * 2.6f + V{s, 0, 4}, 4, 5); h -= top * 1.2f * sq(1 - smooth(0, 1, rim));
    H[size_t(j) * W + i] = h + top * k.rough * (.07f * ridged(p * (3.2f / top) + V{s, 0, 0}, 4, 9) - .035f);
  }
  float wave = top * .52f, amp = .17f * k.rough;
  for (int oct = 0; oct < 5; oct++, wave *= .5f, amp *= .74f) {
    int step = max(1, int(wave / unit * .1f));
#pragma omp parallel for schedule(dynamic, 8)
    for (int j = 0; j < D; j++) for (int i = 0; i < W; i++) {
      float h = H[size_t(j) * W + i], gx = (put(H, i + step, j) - put(H, i - step, j)) / (2 * step * unit), gz = (put(H, i, j + step) - put(H, i, j - step)) / (2 * step * unit), sl = std::hypot(gx, gz), sx = -gz / max(sl, 1e-4f), sz = gx / max(sl, 1e-4f);
      float px = i * unit / wave + k.seed, pz = j * unit / wave + k.seed, fx = px - std::floor(px), fz = pz - std::floor(pz), c = 0, s = 0, all = 0; int ix = std::floor(px), iz = std::floor(pz);
      for (int b = -1; b <= 2; b++) for (int a = -1; a <= 2; a++) { float vx = fx - a - (hash(ix + a, iz + b, oct, 3) * .9f - .45f), vz = fz - b - (hash(ix + a, iz + b, oct, 4) * .9f - .45f), w = max(std::exp(-2 * (vx * vx + vz * vz)) - .011f, 0.f), f = (vx * sx + vz * sz) * 2 * PI * .82f; c += std::cos(f) * w; s += std::sin(f) * w; all += w; }
      c /= all; s /= all; c /= max(std::hypot(c, s), .35f);
      G[size_t(j) * W + i] = h + ((1 - 2 * std::sqrt(sat((1 - c) * .5f))) - .12f) * amp * wave * smooth(.12f, .75f, sl) * smooth(-.05f, .25f, h / top);
    }
    std::swap(H, G);
  }
  // Snow lies on the lie of the land, not on every rib of it.
  vector<float> S = H; const int R = 5;
  for (int pass = 0; pass < 4; pass++) {
    vector<float> T(S.size()); const int64_t step = pass & 1 ? W : 1;
#pragma omp parallel for
    for (int j = 0; j < D; j++) for (int i = 0; i < W; i++) { int at = pass & 1 ? j : i, n = pass & 1 ? D : W; float q = 0; for (int r = -R; r <= R; r++) q += S[size_t(j) * W + i + step * (clamp(at + r, 0, n - 1) - at)]; T[size_t(j) * W + i] = q / (2 * R + 1); }
    std::swap(S, T);
  }
  // Firs stand on the gentler ground.
  struct Fir { float x, y, h; int z; float s; }; vector<Fir> firs;
  for (int i = 0; i < k.firs; i++) { float x = r() * W, z = (.30f + r() * .45f) * D, h = put(H, x, z), n = std::hypot(put(H, x + 3, z) - put(H, x - 3, z), put(H, x, z + 3) - put(H, x, z - 3)) / (6 * unit), tall = (7 + 15 * r() * r()) * t.w / 512; if (n < 1.9f && h > k.base + 2 && h < top * (.35f + .7f * r())) firs.push_back({x, h, tall / unit, int(z), r()}); }

  const int AA = 3; vector<std::array<float, 5>> sum(size_t(t.w) * t.h);
#pragma omp parallel for schedule(dynamic, 4)
  for (int i = 0; i < t.w * AA; i++) {
    float x = (i + .5f) / AA / t.w * W; // walks up the picture while the ground recedes
    int j = D - 1; auto h = [&](float a, float b) { return put(H, a, b); };
    for (int y = 0; y < t.h * AA; y++) {
      float Y = (y + .5f) / AA; while (j >= 0 && h(x, j) < Y) j--;
      const Fir* tree = nullptr;
      for (auto& f : firs) { float dx = std::fabs(f.x - x), dy = (Y - f.y) / unit; if (dy < -2 || dy > f.h || dx > f.h * .2f || f.z < j) continue; float u = dy / f.h, w = (1 - u) * (.50f + .42f * std::fmod(4 + -u * (6 + 3 * f.s) + f.s, 1.f)); if (dx < f.h * .30f * max(w, .05f) && (!tree || f.z > tree->z)) tree = &f; }
      auto& o = sum[size_t(t.h - 1 - y / AA) * t.w + i / AA];
      if (j < 0 && !tree) continue;
      float e = 1.4f, z = tree ? tree->z : j, gx = (h(x + e, z) - h(x - e, z)) / (2 * e * unit), gz = (h(x, z + e) - h(x, z - e)) / (2 * e * unit); V n = norm({-gx, 1, -gz}), p{x * unit, tree ? Y : h(x, z), z0 + z * unit};
      float ao = 0; for (int a = 0; a < 8; a++) { float c = std::cos(a * .785f), s = std::sin(a * .785f), m = 0; for (float d : {2.f, 5.f, 11.f, 24.f}) { float q = h(x + c * d, z + s * d) - h(x, z); m = max(m, q / std::hypot(q, d * unit)); } ao += 1 - m; } ao /= 8;
      float seen = 1; for (float d = 1.5f; d < 420 && seen > 0; d *= 1.09f) { float q = h(x + k.sun.x * d, z + k.sun.z * d) - (p.y + k.sun.y * d * unit); seen = min(seen, .5f - q / (d * unit * .035f + .02f)); } seen = sat(seen);
      float bx = (put(S, x + 3, z) - put(S, x - 3, z)) / (6 * unit), bz = (put(S, x, z + 3) - put(S, x, z - 3)) / (6 * unit), lie = 1 / std::sqrt(1 + bx * bx + bz * bz), hollow = (put(S, x, z) - h(x, z)) / (top * .02f);
      V c = p * (1 / top); float n1 = fbm(c * 5.2f, 4, 21), n2 = fbm(c * 21.f, 3, 22), beds = noise({c.x * 2.2f, c.y * 26.f, c.z * 2.2f}, 23) * .6f + noise({c.x * 5.f, c.y * 60.f, c.z * 5.f}, 24) * .4f, high = p.y / top;
      float snow = smooth(.44f, .60f, mix(lie, n.y, .35f) + n1 * .16f + n2 * .07f + (high - .5f) * .16f + clamp(hollow, -1.f, 1.f) * .07f) * k.snow * smooth(.05f, .30f, high + n1 * .2f);
      float rock = .80f + beds * .30f + n2 * .22f, light = smooth(-.02f, .50f, dot(norm({mix(n.x, -bx * lie, .5f), mix(n.y, lie, .5f), mix(n.z, -bz * lie, .5f)}), k.sun)) * seen, cup = clamp(ao * 1.15f - .1f, .30f, 1.1f);
      if (tree) { snow = 0; light *= .1f; rock = .55f + .25f * tree->s; cup = .8f; }
      float fog = std::exp(-max(p.y - k.base + n1 * top * .14f, 0.f) / (top * .26f));
      float shade = 1 - rock * cup * (.70f + .42f * n.y); // darker than the plain colour of the rock
      float sky = mix(snow * .86f * mix(1, cup, .55f), (1 - snow) * .55f, light), sun = light * mix(.34f * rock, 1, snow), dark = max(0.f, shade) * (1 - light * .8f) * (1 - snow * .55f);
      // One tone for the side in shade: below the middle it is darker than the rock, above it takes light from the sky.
      o[0] += .5f + .5f * mix(sky, .84f, fog) - .5f * dark * (1 - fog); o[1] += mix(sun, .16f, fog); o[3] += 1;
    }
  }
  for (size_t i = 0; i < sum.size(); i++) {
    float n = sum[i][3], up = (t.h - 1 - float(i / t.w)) / t.h; if (!n) continue;
    // The foot dissolves in the haze it stands in.
    t.px[i] = {sum[i][0] / n, sum[i][1] / n, sum[i][2] / n, n / (AA * AA) * smooth(0, .13f, up)};
  }
}

/** Eight points around the visible part, as shares of the tile from its lower left corner. */
vector<std::array<float, 2>> outline(const Tile& t) {
  vector<std::array<float, 2>> pts; const float A = .02f;
  for (int j = 0; j < t.h; j++) { int a = -1, b = -1; for (int i = 0; i < t.w; i++) if (t.px[size_t(j) * t.w + i].a > A) { if (a < 0) a = i; b = i; } if (a >= 0) for (int y : {j, j + 1}) { pts.push_back({float(a), float(t.h - y)}); pts.push_back({b + 1.f, float(t.h - y)}); } }
  if (pts.empty()) return vector<std::array<float, 2>>(8, {0.f, 0.f});
  std::sort(pts.begin(), pts.end()); vector<std::array<float, 2>> h; auto turn = [](auto& a, auto& b, auto& c) { return (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]); };
  for (int pass = 0; pass < 2; pass++) { size_t base = h.size(); for (auto& p : pts) { while (h.size() >= base + 2 && turn(h[h.size() - 2], h.back(), p) <= 0) h.pop_back(); h.push_back(p); } h.pop_back(); std::reverse(pts.begin(), pts.end()); }
  while (h.size() > 8) { // drop the side whose removal adds the least area
    int best = -1; float least = 1e9f; std::array<float, 2> at{}; int n = h.size();
    for (int i = 0; i < n; i++) { auto &a = h[(i + n - 1) % n], &b = h[i], &c = h[(i + 1) % n], &d = h[(i + 2) % n]; float ux = b[0] - a[0], uy = b[1] - a[1], vx = c[0] - d[0], vy = c[1] - d[1], den = ux * vy - uy * vx; if (std::fabs(den) < 1e-6f) continue; float s = ((d[0] - a[0]) * vy - (d[1] - a[1]) * vx) / den; std::array<float, 2> p{a[0] + ux * s, a[1] + uy * s}; if (s < 1 || p[0] < 0 || p[1] < 0 || p[0] > t.w || p[1] > t.h) continue; float area = std::fabs((c[0] - b[0]) * (p[1] - b[1]) - (c[1] - b[1]) * (p[0] - b[0])); if (area < least) { least = area; best = i; at = p; } }
    if (best < 0) { h.erase(h.begin()); continue; }
    h[best] = at; h.erase(h.begin() + (best + 1) % h.size());
  }
  while (h.size() < 8) h.push_back(h.back());
  for (auto& p : h) p = {p[0] / t.w, p[1] / t.h};
  return h;
}

int main(int argc, char** argv) {
  std::string dir = argc > 1 ? argv[1] : "."; noises();
  vector<Tile> tiles = {{"bank", 640, 320, 0, 0}, {"tower", 640, 320, 640, 0}, {"swell", 320, 160, 640, 320}, {"back", 320, 160, 960, 320}, {"lobes", 640, 320, 0, 320}, {"veil", 320, 160, 640, 480},
    {"range", 448, 144, 0, 640}, {"massif", 448, 144, 448, 640}, {"horn", 384, 144, 896, 640}, {"flank", 448, 224, 0, 784}, {"cliff", 448, 224, 448, 784}, {"wood", 384, 224, 896, 784}};
  auto set = heaps(); const bool quick = getenv("PEAKS");
  for (auto& t : tiles) t.px.assign(size_t(t.w) * t.h, {});
  if (!quick) for (int i = 0; i < 6; i++) cloud(tiles[i], set[i], i);
  // The sun hangs behind the name: far ranges are lit from the side, near ones from behind.
  peak(tiles[6], {160, {{8, -26}, {52, 66}, {104, 104}, {150, 84}, {196, 134}, {236, 96}, {292, 116}, {356, 70}, {430, 44}, {504, -26}}, norm({.86f, .42f, -.30f}), 9, 1, 14, .80f, 1, 0});
  peak(tiles[7], {160, {{8, -26}, {66, 48}, {132, 92}, {172, 82}, {226, 140}, {270, 114}, {314, 134}, {388, 78}, {452, 60}, {504, -26}}, norm({-.84f, .44f, -.32f}), 14, 1, 14, .80f, 1, 0});
  peak(tiles[8], {160, {{36, -24}, {128, 40}, {196, 86}, {244, 148}, {278, 122}, {322, 82}, {372, 60}, {420, 30}, {486, -24}}, norm({.62f, .46f, -.62f}), 23, 1, 12, .92f, 1.05f, 0});
  peak(tiles[9], {256, {{8, -30}, {34, 22}, {66, 82}, {100, 136}, {134, 206}, {170, 236}, {214, 196}, {256, 170}, {300, 176}, {346, 122}, {394, 84}, {440, 52}, {474, 24}, {504, -30}}, norm({.52f, .42f, -.74f}), 31, .75f, 16, .86f, 1.1f, 0});
  peak(tiles[10], {256, {{8, -30}, {44, 30}, {84, 60}, {130, 78}, {176, 124}, {214, 168}, {254, 160}, {300, 214}, {340, 238}, {380, 184}, {414, 136}, {446, 70}, {478, 24}, {504, -30}}, norm({-.52f, .42f, -.74f}), 47, .75f, 16, .86f, 1.1f, 0});
  peak(tiles[11], {256, {{8, -26}, {70, 62}, {128, 98}, {172, 130}, {216, 124}, {262, 168}, {306, 150}, {350, 184}, {392, 138}, {426, 96}, {466, 38}, {504, -26}}, norm({-.10f, .40f, -.90f}), 64, .12f, 18, .80f, .8f, 620});

  vector<Texel> atlas(size_t(AW) * AH);
  for (auto& t : tiles) for (int j = 0; j < t.h; j++) for (int i = 0; i < t.w; i++) atlas[size_t(t.y + j) * AW + t.x + i] = t.px[size_t(j) * t.w + i];
  // Colour runs on under the soft edges, so scaling never drags in black.
  for (auto& t : tiles) for (int round = 0; round < 24; round++) {
    auto src = atlas; bool any = false;
    for (int j = 0; j < t.h; j++) for (int i = 0; i < t.w; i++) { size_t o = size_t(t.y + j) * AW + t.x + i; if (src[o].a > .012f || src[o].r + src[o].g + src[o].b > 0) continue; Texel s; int n = 0;
      for (int b = max(0, j - 1); b <= min(t.h - 1, j + 1); b++) for (int a = max(0, i - 1); a <= min(t.w - 1, i + 1); a++) { const Texel& q = src[size_t(t.y + b) * AW + t.x + a]; if (q.r + q.g + q.b > 0) { s.r += q.r; s.g += q.g; s.b += q.b; n++; } }
      if (n) { atlas[o] = {s.r / n, s.g / n, s.b / n, src[o].a}; any = true; } }
    if (!any) break;
  }
  auto byte = [](float v) { return uint8_t(std::lround(sat(v) * 255)); };
  // Sheet: sky light, coverage, and below them the two sides at half the size.
  vector<uint8_t> sheet(size_t(AW) * (AH * 2 + AH / 2)), look(size_t(AW) * AH * 3);
  for (int j = 0; j < AH; j++) for (int i = 0; i < AW; i++) {
    const Texel& c = atlas[size_t(j) * AW + i]; sheet[size_t(j) * AW + i] = byte(c.g); sheet[size_t(AH + j) * AW + i] = byte(c.a);
    bool rock = j >= PEAKS; V body = rock ? V{.16f, .30f, .38f} * (1 - max(0.f, 1 - c.r * 2) * .9f) : V{.18f, .40f, .44f}, rim{1, .90f, .70f}, top{.55f, .74f, .72f}, bg = mix(V{.62f, .80f, .74f}, V{.30f, .55f, .56f}, float(j) / AH);
    V p = rock ? body + (rim - body) * c.g + (top - body) * max(0.f, c.r * 2 - 1) : body + (rim - body) * min(1.f, c.r * .55f + c.b * .3f) + (top - body) * (c.g * .5f); p = mix(bg, p, c.a);
    look[(size_t(j) * AW + i) * 3] = byte(p.x); look[(size_t(j) * AW + i) * 3 + 1] = byte(p.y); look[(size_t(j) * AW + i) * 3 + 2] = byte(p.z);
  }
  // Light from the side is soft inside a cloud; anything finer than that is noise and would only cost bytes.
  for (int j = 0; j < AH / 2; j++) for (int i = 0; i < AW / 2; i++) {
    float r = 0, b = 0, n = 0; const int reach = j * 2 < PEAKS ? 5 : 0;
    for (int y = max(0, j * 2 - reach); y <= min(AH - 1, j * 2 + 1 + reach); y++) for (int x = max(0, i * 2 - reach); x <= min(AW - 1, i * 2 + 1 + reach); x++) {
      if (reach && ((x / 320 != i * 2 / 320) || (y / 160 != j * 2 / 160)) && (j >= 160 && i >= 320)) continue; // small tiles sit close together
      const Texel& c = atlas[size_t(y) * AW + x]; float d = reach ? std::exp(-(sq(x - i * 2 - .5f) + sq(y - j * 2 - .5f)) / 14) : 1, k = (c.a + .02f) * d; r += c.r * k; b += c.b * k; n += k;
    } sheet[size_t(AH * 2 + j) * AW + i] = byte(r / n); sheet[size_t(AH * 2 + j) * AW + AW / 2 + i] = byte(b / n); }
  png(dir + "/clouds.png", AW, AH * 5 / 2, 1, sheet); png(dir + "/preview.png", AW, AH, 3, look);
  FILE* f = fopen((dir + "/clouds.json").c_str(), "w"); fprintf(f, "{\"size\":[%d,%d],\n\"tiles\":[", AW, AH);
  for (size_t i = 0; i < tiles.size(); i++) fprintf(f, "%s[%.6f,%.6f,%.6f,%.6f]", i ? "," : "", float(tiles[i].x) / AW, 1 - float(tiles[i].y + tiles[i].h) / AH, float(tiles[i].w) / AW, float(tiles[i].h) / AH);
  fprintf(f, "],\n\"hulls\":["); for (size_t i = 0; i < tiles.size(); i++) { fprintf(f, "%s[", i ? ",\n" : ""); auto h = outline(tiles[i]); for (int q = 0; q < 8; q++) fprintf(f, "%s[%.3f,%.3f]", q ? "," : "", h[q][0], h[q][1]); fprintf(f, "]"); }
  fprintf(f, "]}\n"); fclose(f);
}
