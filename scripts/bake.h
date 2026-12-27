// Shared by the offline bakes of the first screen: vectors, noise, pictures and the range coder of client/src/world/codec.ts.
#pragma once
#include <algorithm>
#include <cmath>
#include <cstdint>
#include <cstdio>
#include <cstdlib>
#include <ctime>
#include <functional>
#include <string>
#include <vector>
#include <zlib.h>

using std::clamp;
using std::max;
using std::min;
using std::vector;
constexpr float PI = 3.14159265f;

struct V {
  float x = 0, y = 0, z = 0;
  V operator+(V b) const { return {x + b.x, y + b.y, z + b.z}; }
  V operator-(V b) const { return {x - b.x, y - b.y, z - b.z}; }
  V operator*(float k) const { return {x * k, y * k, z * k}; }
  V operator*(V b) const { return {x * b.x, y * b.y, z * b.z}; }
  V operator/(V b) const { return {x / b.x, y / b.y, z / b.z}; }
};
inline float dot(V a, V b) { return a.x * b.x + a.y * b.y + a.z * b.z; }
inline float len(V a) { return std::sqrt(dot(a, a)); }
inline V norm(V a) { float l = len(a); return a * (l > 0 ? 1 / l : 0); }
inline V cross(V a, V b) { return {a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x}; }
inline float mix(float a, float b, float t) { return a + (b - a) * t; }
inline V mix(V a, V b, float t) { return a + (b - a) * t; }
inline float sq(float x) { return x * x; }
inline float sat(float x) { return clamp(x, 0.f, 1.f); }
inline float smooth(float a, float b, float x) { float t = sat((x - a) / (b - a)); return t * t * (3 - 2 * t); }
inline float softplus(float x, float k) { return k * std::log(1 + std::exp(clamp(x / k, -30.f, 30.f))); }

inline uint32_t mangle(uint32_t h) { h ^= h >> 16; h *= 0x7feb352du; h ^= h >> 15; h *= 0x846ca68bu; h ^= h >> 16; return h; }
inline float hash(int x, int y, int z, int s) { return mangle(x * 374761393u ^ mangle(y * 668265263u ^ mangle(z * 2147483647u + s * 1274126177u))) / 4294967296.f; }
struct Random {
  uint32_t s;
  explicit Random(uint32_t seed) : s(mangle(seed) | 1) {}
  float operator()() { s ^= s << 13; s ^= s >> 17; s ^= s << 5; return s / 4294967296.f; }
};
/** Gradient noise in three dimensions, about -1 to 1. */
inline float noise(V p, int seed = 0) {
  int i = std::floor(p.x), j = std::floor(p.y), k = std::floor(p.z);
  V f = p - V{float(i), float(j), float(k)};
  auto e = [](float t) { return t * t * t * (t * (t * 6 - 15) + 10); };
  float u = e(f.x), v = e(f.y), w = e(f.z), out = 0;
  for (int c = 0; c < 8; c++) {
    int a = c & 1, b = c >> 1 & 1, d = c >> 2;
    float h = hash(i + a, j + b, k + d, seed) * 6.2831853f, t = hash(i + a, j + b, k + d, seed + 71) * 2 - 1, r = std::sqrt(1 - t * t);
    out += (a ? u : 1 - u) * (b ? v : 1 - v) * (d ? w : 1 - w) * (std::cos(h) * r * (f.x - a) + std::sin(h) * r * (f.y - b) + t * (f.z - d));
  }
  return out * 1.45f;
}
inline float fbm(V p, int octaves, int seed = 0, float gain = .5f) {
  float a = 1, s = 0, n = 0;
  for (int i = 0; i < octaves; i++) { s += a * noise(p, seed + i * 13); n += a; a *= gain; p = V{p.x * .8f - p.z * .6f, p.y, p.x * .6f + p.z * .8f} * 2.03f + V{7.1f, 3.3f, 5.7f}; }
  return s / n;
}
inline float ridged(V p, int octaves, int seed = 0) {
  float a = .5f, s = 0, w = 1;
  for (int i = 0; i < octaves; i++) { float r = 1 - std::fabs(noise(p, seed + i * 17)); r *= r * w; w = sat(r * 1.7f); s += a * r; a *= .5f; p = V{p.x * .8f - p.z * .6f, p.y, p.x * .6f + p.z * .8f} * 2.07f + V{3.7f, 1.9f, 8.3f}; }
  return s;
}

/** 8-bit PNG, 1 or 3 channels. */
inline void png(const std::string& path, int w, int h, int channels, const vector<uint8_t>& px) {
  vector<uint8_t> raw;
  raw.reserve((w * channels + 1) * h);
  for (int j = 0; j < h; j++) { raw.push_back(0); raw.insert(raw.end(), px.begin() + size_t(j) * w * channels, px.begin() + size_t(j + 1) * w * channels); }
  uLongf n = compressBound(raw.size());
  vector<uint8_t> z(n);
  compress2(z.data(), &n, raw.data(), raw.size(), 6);
  FILE* f = fopen(path.c_str(), "wb");
  auto big = [](uint32_t v) { return vector<uint8_t>{uint8_t(v >> 24), uint8_t(v >> 16), uint8_t(v >> 8), uint8_t(v)}; };
  auto chunk = [&](const char* type, const uint8_t* d, size_t size) {
    auto l = big(size); fwrite(l.data(), 1, 4, f);
    vector<uint8_t> b(type, type + 4); b.insert(b.end(), d, d + size); fwrite(b.data(), 1, b.size(), f);
    auto c = big(crc32(0, b.data(), b.size())); fwrite(c.data(), 1, 4, f);
  };
  fwrite("\x89PNG\r\n\x1a\n", 1, 8, f);
  auto head = big(w), hh = big(h); head.insert(head.end(), hh.begin(), hh.end());
  for (uint8_t v : {8, channels == 1 ? 0 : 2, 0, 0, 0}) head.push_back(v);
  chunk("IHDR", head.data(), head.size()); chunk("IDAT", z.data(), n); chunk("IEND", nullptr, 0);
  fclose(f);
}

/** Adaptive binary range coder. Every bit has a model that learns how likely it is. */
struct Encoder {
  uint64_t low = 0; uint32_t range = 0xffffffffu; uint8_t cache = 0; int64_t size = 1; vector<uint8_t> out;
  void shift() {
    if (low < 0xff000000ull || low > 0xffffffffull) { uint8_t carry = low > 0xffffffffull, c = cache; do { out.push_back(uint8_t(c + carry)); c = 255; } while (--size); cache = uint8_t(low >> 24); }
    size++; low = (low & 0xffffff) << 8;
  }
  void bit(uint16_t& p, int v) {
    uint32_t bound = (range >> 12) * p;
    if (!v) { range = bound; p += (4096 - p) >> 5; } else { low += bound; range -= bound; p -= p >> 5; }
    while (range < 0x1000000u) { range <<= 8; shift(); }
  }
  vector<uint8_t> end() { for (int i = 0; i < 5; i++) shift(); return {out.begin() + 1, out.end()}; }
};
/** Whole numbers of any size: how many bits, then the bits, each with its own model. Mirrors Reader.int in crag.ts. */
struct Numbers {
  vector<uint16_t> p;
  Numbers() : p(24 + 24 * 8 + 2, 2048) {}
  void put(Encoder& e, int v) {
    uint32_t u = v < 0 ? uint32_t(-v) * 2 - 1 : uint32_t(v) * 2, n = 0;
    while ((u + 1) >> (n + 1)) n++;
    for (uint32_t i = 0; i < n; i++) e.bit(p[i], 1);
    e.bit(p[n], 0);
    for (int i = int(n) - 1, k = 0, tree = 1; i >= 0; i--, k++) { int b = ((u + 1) >> i) & 1; e.bit(p[24 + n * 8 + (k < 3 ? tree & 7 : 0)], b); tree = tree * 2 + b; }
  }
};
