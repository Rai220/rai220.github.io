// Triangle meshes for the offline bakes: simplification by quadric error, and a compact file format.
#pragma once
#include "bake.h"
#include <array>
#include <map>
#include <queue>
#include <unordered_map>

struct Mesh { vector<V> p; vector<std::array<int, 3>> f; };

struct Quadric {
  double a[10] = {};
  void plane(double x, double y, double z, double w, double k) { double n[4] = {x, y, z, w}; int q = 0; for (int i = 0; i < 4; i++) for (int j = i; j < 4; j++) a[q++] += n[i] * n[j] * k; }
  void add(const Quadric& b) { for (int i = 0; i < 10; i++) a[i] += b.a[i]; }
  double at(V p) const {
    double x = p.x, y = p.y, z = p.z;
    return a[0] * x * x + 2 * a[1] * x * y + 2 * a[2] * x * z + 2 * a[3] * x + a[4] * y * y + 2 * a[5] * y * z + 2 * a[6] * y + a[7] * z * z + 2 * a[8] * z + a[9];
  }
  bool best(V& p) const {
    double A = a[0], B = a[1], C = a[2], D = a[4], E = a[5], F = a[7], x = -a[3], y = -a[6], z = -a[8];
    double c0 = D * F - E * E, c1 = C * E - B * F, c2 = B * E - C * D, det = A * c0 + B * c1 + C * c2;
    if (std::fabs(det) < 1e-9 * std::pow(std::fabs(A) + std::fabs(D) + std::fabs(F), 3)) return false;
    p = {float((c0 * x + c1 * y + c2 * z) / det), float((c1 * x + (A * F - C * C) * y + (B * C - A * E) * z) / det), float((c2 * x + (B * C - A * E) * y + (A * D - B * B) * z) / det)};
    return true;
  }
};

/** Collapses the edges that matter least, weighed by `weight`, until `target` triangles are left. */
inline void simplify(Mesh& m, int target, const std::function<float(V)>& weight) {
  int n = m.p.size(), left = m.f.size();
  vector<Quadric> q(n); vector<vector<int>> of(n); vector<int> stamp(n); vector<uint8_t> dead(m.f.size()), gone(n);
  auto face = [&](int t, V& nrm) { auto& f = m.f[t]; nrm = cross(m.p[f[1]] - m.p[f[0]], m.p[f[2]] - m.p[f[0]]); };
  std::map<std::pair<int, int>, int> edges;
  for (int t = 0; t < left; t++) {
    V nn; face(t, nn); float area = len(nn) * .5f; nn = norm(nn); V c = (m.p[m.f[t][0]] + m.p[m.f[t][1]] + m.p[m.f[t][2]]) * (1 / 3.f); double k = area * sq(weight(c));
    for (int i = 0; i < 3; i++) { int v = m.f[t][i], w = m.f[t][(i + 1) % 3]; q[v].plane(nn.x, nn.y, nn.z, -dot(nn, m.p[v]), k); of[v].push_back(t); edges[{min(v, w), max(v, w)}]++; }
  }
  for (auto& [e, count] : edges) if (count == 1) { // keep the rim where it is
    V a = m.p[e.first], b = m.p[e.second], s = norm(cross(b - a, V{.3f, 1, .2f})); double k = sq(len(b - a)) * sq(weight(a)) * 4;
    for (int v : {e.first, e.second}) { q[v].plane(s.x, s.y, s.z, -dot(s, a), k); V u = norm(cross(b - a, s)); q[v].plane(u.x, u.y, u.z, -dot(u, a), k); }
  }
  struct Item { double cost; int a, b, sa, sb; V p; bool operator<(const Item& o) const { return cost > o.cost; } };
  std::priority_queue<Item> heap;
  auto offer = [&](int a, int b) {
    Quadric s = q[a]; s.add(q[b]); V mid = (m.p[a] + m.p[b]) * .5f, p; double e = len(m.p[a] - m.p[b]);
    if (!s.best(p) || len(p - mid) > e * 1.5) { p = mid; for (V c : {m.p[a], m.p[b]}) if (s.at(c) < s.at(p)) p = c; }
    heap.push({max(0., s.at(p)) + 1e-12 * e, a, b, stamp[a], stamp[b], p});
  };
  for (auto& [e, count] : edges) offer(e.first, e.second);
  edges.clear();
  while (left > target && !heap.empty()) {
    Item it = heap.top(); heap.pop();
    if (gone[it.a] || gone[it.b] || stamp[it.a] != it.sa || stamp[it.b] != it.sb) continue;
    auto ring = [&](int v) { vector<int> r; for (int t : of[v]) if (!dead[t]) for (int u : m.f[t]) if (u != v) r.push_back(u); std::sort(r.begin(), r.end()); r.erase(std::unique(r.begin(), r.end()), r.end()); return r; };
    vector<int> ra = ring(it.a), rb = ring(it.b), both; std::set_intersection(ra.begin(), ra.end(), rb.begin(), rb.end(), std::back_inserter(both));
    int shared = 0; bool ok = true;
    for (int t : of[it.a]) if (!dead[t]) shared += m.f[t][0] == it.b || m.f[t][1] == it.b || m.f[t][2] == it.b;
    if (int(both.size()) != shared) continue; // would pinch the surface
    for (int v : {it.a, it.b}) for (int t : of[v]) if (!dead[t] && ok) {
      auto f = m.f[t]; bool gonna = false; V o, w[3]; face(t, o); for (int i = 0; i < 3; i++) { gonna |= f[i] == (v == it.a ? it.b : it.a); w[i] = f[i] == v ? it.p : m.p[f[i]]; }
      if (gonna) continue;
      V nn = cross(w[1] - w[0], w[2] - w[0]); float l = len(nn), e = max({len(w[1] - w[0]), len(w[2] - w[1]), len(w[0] - w[2])});
      if (dot(norm(o), nn) < .35f * l || l < .03f * e * e) ok = false;
    }
    if (!ok) continue;
    m.p[it.a] = it.p; q[it.a].add(q[it.b]); gone[it.b] = 1; stamp[it.a]++;
    for (int t : of[it.b]) if (!dead[t]) { auto& f = m.f[t]; bool has = f[0] == it.a || f[1] == it.a || f[2] == it.a; if (has) { dead[t] = 1; left--; } else { for (int& u : f) if (u == it.b) u = it.a; of[it.a].push_back(t); } }
    auto& l = of[it.a]; l.erase(std::remove_if(l.begin(), l.end(), [&](int t) { return dead[t]; }), l.end()); of[it.b].clear();
    for (int u : ring(it.a)) { offer(it.a, u); }
  }
  Mesh out; vector<int> to(n, -1);
  for (size_t t = 0; t < m.f.size(); t++) if (!dead[t]) { std::array<int, 3> f; for (int i = 0; i < 3; i++) { int& k = to[m.f[t][i]]; if (k < 0) { k = out.p.size(); out.p.push_back(m.p[m.f[t][i]]); } f[i] = k; } out.f.push_back(f); }
  m = std::move(out);
}

/**
 * Writes a mesh triangle by triangle, each growing from an edge that is known already. Mostly one symbol says
 * whether it brings a new corner or closes the gap to the edge on its left or right. Read by client/src/world/summit/mesh.ts.
 */
inline vector<uint8_t> pack(const Mesh& m, V origin, float step, const vector<vector<uint8_t>>& extra) {
  Encoder e; Numbers head, where, xyz[3]; vector<Numbers> more(extra.size()); vector<uint16_t> kind(4 * 5, 2048);
  std::unordered_map<uint64_t, int> side; auto key = [](int a, int b) { return uint64_t(uint32_t(a)) << 32 | uint32_t(b); };
  for (size_t t = 0; t < m.f.size(); t++) for (int i = 0; i < 3; i++) side[key(m.f[t][i], m.f[t][(i + 1) % 3])] = t;
  auto grid = [&](int v) { V q = (m.p[v] - origin) * (1 / step); return std::array<int, 3>{int(std::lround(q.x)), int(std::lround(q.y)), int(std::lround(q.z))}; };
  vector<int> rank(m.p.size(), -1); vector<uint8_t> done(m.f.size()); int next = 0; vector<std::array<int, 3>> old; vector<int> name;
  auto corner = [&](int v, int a, int b, int d) { // predicted from the parallelogram next door
    auto q = grid(v); std::array<int, 3> g{};
    for (int i = 0; i < 3; i++) g[i] = a < 0 ? (next ? old[next - 1][i] : 0) : old[a][i] + old[b][i] - old[d][i];
    for (int i = 0; i < 3; i++) xyz[i].put(e, q[i] - g[i]);
    for (size_t k = 0; k < extra.size(); k++) { int guess = a < 0 ? 0 : (extra[k][name[a]] + extra[k][name[b]]) >> 1; more[k].put(e, extra[k][v] - guess); }
    rank[v] = next++; old.push_back(q); name.push_back(v);
  };
  struct Edge { int a, b, d, prev, next; bool open; }; vector<Edge> es;
  auto symbol = [&](int ctx, int s) { for (int i = 0; i < 4; i++) { e.bit(kind[ctx * 4 + i], s > i); if (s <= i) break; } };
  head.put(e, m.p.size()); head.put(e, m.f.size());
  size_t coded = 0;
  for (size_t seed = 0; seed < m.f.size(); seed++) {
    if (done[seed]) continue;
    auto f = m.f[seed]; done[seed] = 1; coded++;
    for (int v : f) { bool known = rank[v] >= 0; where.put(e, known ? next - rank[v] : 0); if (!known) corner(v, -1, -1, -1); }
    int b0 = es.size(); for (int i = 0; i < 3; i++) es.push_back({rank[f[i]], rank[f[(i + 1) % 3]], rank[f[(i + 2) % 3]], b0 + (i + 2) % 3, b0 + (i + 1) % 3, true});
    int last = 0;
    for (size_t g = b0; g < es.size(); g++) {
      if (!es[g].open) continue;
      Edge c = es[g]; int va = name[c.a], vb = name[c.b]; auto it = side.find(key(vb, va)); int t = it == side.end() || done[it->second] ? -1 : it->second;
      es[g].open = false;
      if (t < 0) { symbol(last, 0); last = 0; continue; }
      int v = -1; for (int u : m.f[t]) if (u != va && u != vb) v = u;
      done[t] = 1; coded++; int L = c.prev, R = c.next, n = es.size();
      if (rank[v] < 0) { symbol(last, 1); last = 1; corner(v, c.a, c.b, c.d); }
      else if (es[L].open && es[L].a == rank[v]) { symbol(last, 2); last = 2; es[L].open = false; es.push_back({rank[v], c.b, c.a, es[L].prev, R, true}); es[es[L].prev].next = n; es[R].prev = n; continue; }
      else if (es[R].open && es[R].b == rank[v]) { symbol(last, 3); last = 3; es[R].open = false; es.push_back({c.a, rank[v], c.b, L, es[R].next, true}); es[es[R].next].prev = n; es[L].next = n; continue; }
      else { symbol(last, 4); last = 4; where.put(e, next - rank[v]); }
      es.push_back({c.a, rank[v], c.b, L, n + 1, true}); es.push_back({rank[v], c.b, c.a, n, R, true}); es[L].next = n; es[R].prev = n + 1;
    }
  }
  return e.end();
}
