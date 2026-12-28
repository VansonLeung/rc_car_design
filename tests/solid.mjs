import assert from "node:assert/strict";
// A closed, consistently oriented binary STL has a reverse edge for every
// triangle edge, no zero-area faces and positive signed volume.
export function checkSolid(name, data) {
  const count = data.readUInt32LE(80);
  assert.equal(data.length, 84 + 50 * count);
  const edges = new Set();
  let volume = 0;
  for (let i = 0; i < count; i++) {
    const [a, b, c] = [0, 1, 2].map((j) =>
      [0, 1, 2].map((k) => data.readFloatLE(96 + 50 * i + 12 * j + 4 * k)),
    );
    const cross = (u, v) => [
      u[1] * v[2] - u[2] * v[1],
      u[2] * v[0] - u[0] * v[2],
      u[0] * v[1] - u[1] * v[0],
    ];
    const normal = cross(
      b.map((v, j) => v - a[j]),
      c.map((v, j) => v - a[j]),
    );
    assert.ok(Math.hypot(...normal) > 1e-8, name + " degenerate face " + i);
    volume += normal.reduce((sum, x, k) => sum + x * a[k], 0) / 6;
    for (const [p, q] of [
      [a, b],
      [b, c],
      [c, a],
    ]) {
      const edge = p + "|" + q;
      assert.ok(!edges.has(edge), name + " repeated edge " + edge);
      edges.add(edge);
    }
  }
  for (const edge of edges)
    assert.ok(
      edges.has(edge.split("|").reverse().join("|")),
      name + " unmatched edge " + edge,
    );
  assert.ok(volume > 0, name + " reversed solid");
}
