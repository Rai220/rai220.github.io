// Offline artwork for the portfolio. The site only loads the encoded WebP.
// Build instructions are in README.md.

#include <algorithm>
#include <cmath>
#include <cstdint>
#include <cstdio>
#include <utility>
#include <vector>
#include <webp/encode.h>
using namespace std;
namespace {
constexpr int W = 2160, H = W / 2, AA = 3;
// Keep these in sync with the projection in demo/scene.js.
constexpr double tilt = .08, angle = -.36, scale = W / 10.;
constexpr double PI = 3.141592653589793, critical = 2.598076211;
double sq(double x) { return x * x; }
double sat(double x) { return min(max(x, 0.), 1.); }
double smooth(double a, double b, double x) {
  x = sat((x - a) / (b - a));
  return x * x * (3 - 2 * x);
}
double lerp1(double a, double b, double x) { return a + (b - a) * x; }

// Reproducible value noise for grain, gas and turbulent disk filaments.
double hash2(int i, int j) {
  uint32_t x = (uint32_t)i * 1897234973u + (uint32_t)j * 3813901097u;
  x ^= x >> 16;
  x *= 0x7feb352d;
  x ^= x >> 15;
  x *= 0x846ca68b;
  x ^= x >> 16;
  return double(x) / 2147483648. - 1.;
}
double noise(double x, double y) {
  int i = floor(x), j = floor(y);
  double u = smooth(0, 1, x - i), v = smooth(0, 1, y - j);
  return lerp1(lerp1(hash2(i, j), hash2(i + 1, j), u),
               lerp1(hash2(i, j + 1), hash2(i + 1, j + 1), u), v);
}
double fbm(double x, double y, int oct = 6, double gain = .57) {
  double h = 0, w = 1;
  while (oct--) {
    h += noise(x, y) * w;
    w *= gain;
    double xx = x * 1.72 - y * 1.12;
    y = 1.12 * x + 1.72 * y;
    x = xx + 5;
  }
  return h;
}

// Schwarzschild light paths. b is the impact parameter relative to the
// critical radius. Densify the grid around b=1, where the angle changes fast.
// Integrate inverse radius u with a 0.01-radian leapfrog step.
constexpr int N = 8192, M = 1200;
float rays[N + 1][M + 1];
double key(double b) { return .5 + asinh((b - 1) * 80) / 14; }
void traceRays() {
#pragma omp parallel for
  for (int i = 0; i <= N; i++) {
    double b = 1 + sinh(14 * (double(i) / N - .5)) / 80;
    double u = 0, v = 1. / (critical * b);
    for (int j = 0; j <= M; j++) {
      rays[i][j] = u;
      v += .005 * u * (1.5 * u - 1);
      u += .01 * v;
      v += .005 * u * (1.5 * u - 1);
      if (u < 0 || u >= 1 || b <= 0) {
        for (int k = j + 1; k <= M; k++)
          rays[i][k] = (u >= 1 ? 1 : 0);
        break;
      }
    }
  }
}
double radius(double b, double psi) {
  double x = key(b) * N, y = psi * 100;
  int i = floor(x), j = floor(y);
  if (i < 0 || i >= N || j >= M || b < .014)
    return 0;
  double u = lerp1(lerp1(rays[i][j], rays[i + 1][j], x - i),
                   lerp1(rays[i][j + 1], rays[i + 1][j + 1], x - i), y - j);
  return u > 0 ? 1 / (critical * u) : 0;
}

double tex(double r, double xx, double zz) {
  double d = log(r), u = xx / r, v = zz / r;
  double s = sin(d * 4.1), c = cos(d * 4.1);
  double x = c * u - s * v, y = c * v + s * u;
  double q = fbm(x * 4, y * 4), f = fbm(x * 16 + q, y * 16 + q),
         t = d + .008 * q + .002 * f;
  double n = fbm(t * 23, 6 * u + 2 * v) + .71 * fbm(74 * t, 10 * v + 4 * u) +
             .55 * fbm(t * 261, 15 * x + 7 * y, 4) +
             .23 * noise(t * 800, 9 * v);
  return exp(.62 * n + .47 * f + .46 * q);
}

// Each additional half-turn can bring another image of the disk into view.
// The emission, beaming and narrow ring are artistic approximations.
double radiance(double x, double y) {
  double b = hypot(x, y);
  double psi = atan2(sin(tilt) * b, cos(tilt) * y);
  double sum = 0;
  for (int k = 0; k < 3; k++, psi += PI) {
    double r = radius(b, psi);
    if (r < 1.04 || r > 14)
      continue;
    double t = tex(r, x / b * r * sin(psi), cos(psi) * r / cos(tilt));
    double bright =
        2.4 * pow(1.24 / r, 3.05) * smooth(.82, 1.35, r) * smooth(10, 5, r);
    bright *= pow(1 + .41 * x / pow(r, 1.5), 2.5);
    sum += t * bright * (k == 0 ? 1 : k == 1 ? .34 : .25);
  }
  sum += 6 * exp(-abs(b - 1) * 310) * (1 + .53 * x / max(b, .01));
  return sum;
}

// Three box passes approximate a Gaussian bloom at each scale.
using mapf = vector<float>;
mapf blur(mapf a, int r) {
  if (!r)
    return a;
  mapf b(W * H);
  for (int pass = 0; pass < 3; pass++) {
#pragma omp parallel for
    for (int y = 0; y < H; y++) {
      double acc = 0;
      int i = y * W;
      for (int j = -r; j <= r; j++)
        acc += a[i + max(j, 0)];
      for (int x = 0; x < W; x++) {
        b[i + x] = acc / (2 * r + 1);
        acc += a[i + min(x + r + 1, W - 1)] - a[i + max(x - r, 0)];
      }
    }
#pragma omp parallel for
    for (int x = 0; x < W; x++) {
      double acc = 0;
      for (int j = -r; j <= r; j++)
        acc += b[x + W * max(j, 0)];
      for (int y = 0; y < H; y++) {
        a[x + W * y] = acc / (2 * r + 1);
        acc += b[x + W * min(y + r + 1, H - 1)] - b[x + W * max(y - r, 0)];
      }
    }
  }
  return a;
}
} // namespace

int main() {
  traceRays();
  vector<uint8_t> rgb(W * H * 3);
  mapf light(W * H), bloom(W * H);
#pragma omp parallel for
  for (int y = 0; y < H; y++)
    for (int x = 0; x < W; x++) {
      double value = 0;
      for (int j = 0; j < AA; j++)
        for (int i = 0; i < AA; i++) {
          double u = (x - W * .5 + (i + .5) / AA) / scale,
                 v = (y - H * .5 + (j + .5) / AA) / scale;
          double a = u * cos(angle) + v * sin(angle),
                 b = v * cos(angle) - u * sin(angle);
          value += min(16., radiance(a, b));
        }
      light[y * W + x] = value / (AA * AA);
    }
  for (auto p : vector<pair<double, double>>{{.008, .36},
                                             {.02, .32},
                                             {.05, .25},
                                             {.13, .28},
                                             {.32, .24},
                                             {.8, .1}}) {
    auto t = blur(light, round(scale * p.first));
    for (int i = 0; i < W * H; i++)
      bloom[i] += p.second * t[i];
  }
#pragma omp parallel for
  for (int y = 0; y < H; y++)
    for (int x = 0; x < W; x++) {
      int i = y * W + x;
      double u = (x - W * .5) / scale, v = (y - H * .5) / scale;
      double a = u * cos(angle) + v * sin(angle),
             b = v * cos(angle) - u * sin(angle);
      double r = hypot(u, v);
      double cloud = fbm(2 * a, 6 * b);
      double warmth = exp(-sq(b * .82) - sq(a * .36)) * smooth(.90, 1.60, r);
      double scatter =
          bloom[i] * (.66 + .17 * cloud) + .07 * warmth * (1 + .67 * cloud);
      double flare = .45 * exp(-abs((b - .1) * 24) - abs(a - 1.4) * .87);
      double e = light[i] + max(0., scatter) + flare;
      double grain = hash2(x, y) * 2.4;
      double haze = exp(-sq(.58 * r)) * smooth(1., 1.7, r);
      double gas = haze * .055 * exp(.7 * cloud + .55 * fbm(a * 3, b * 4));
      double red = 255 * (1 - exp(-1.8 * e - gas));
      double green = 255 * (1 - exp(-.65 * e - gas * .55));
      double blue = 255 * (1 - exp(-.31 * e - gas * .7));
      rgb[i * 3 + 0] = clamp(red + grain, 0., 255.);
      rgb[i * 3 + 1] = clamp(green + grain, 0., 255.);
      rgb[i * 3 + 2] = clamp(blue + grain, 0., 255.);
    }
  uint8_t *out;
  size_t bytes = WebPEncodeRGB(rgb.data(), W, H, W * 3, 82, &out);
  if (!bytes)
    return 1;
  const bool ok = fwrite(out, 1, bytes, stdout) == bytes;
  WebPFree(out);
  return ok ? 0 : 1;
}
