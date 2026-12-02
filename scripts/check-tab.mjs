import assert from 'node:assert/strict';
import { normalizeCustom, customLayout, mapLocal, addNetPanel, drawTab, worldToLocal, tabSides, setTabSides, customPieces } from '../src/dieline/custom.js';

const state = { L: 100, W: 60, H: 40 };
const base = normalizeCustom({ mode: 'net', panels: [{ id: 'p1', name: 'Base', parent: null, edge: 'far', w: 100, h: 60, shape: 'rect', role: 'design' }] });
const near = (a, b, m) => assert.ok(Math.hypot(a[0] - b[0], a[1] - b[1]) < 0.01, m + ': ' + a + ' vs ' + b);

// Lengüeta asimétrica en 'far': lado derecho corto (10), izquierdo largo (30); clics dados en el marco de la base.
const root = () => customLayout({ ...state, custom: base }, 0).byId.get('p1');
const W = (x, y) => mapLocal(root(), x, y);
const c1 = drawTab(base, state, 'p1', 'far', [W(100, 60), W(95, 70), W(10, 90), W(5, 60)]);
const t1 = c1.panels[1];
assert.equal(t1.tab, true); assert.equal(t1.shape, 'poly'); assert.equal(t1.parent, 'p1');
assert.deepEqual(t1.pts, [[0, 0], [95, 0], [90, 10], [5, 30]]); assert.equal(t1.w, 95); assert.equal(t1.h, 30);
console.log('far pts', JSON.stringify(t1.pts));

// En cualquier borde (también los que invierten x local) los vértices caen donde se hizo clic, medido en el marco de la base.
const edgeCases = { far: [[100, 60], [95, 70], [10, 90], [5, 60]], xmax: [[100, 50], [110, 45], [115, 20], [100, 10]], xmin: [[0, 8], [-12, 15], [-9, 40], [0, 52]] };
for (const [edge, loc] of Object.entries(edgeCases)) {
  const c = drawTab(base, state, 'p1', edge, loc.map(p => W(...p))), t = c.panels[1];
  assert.ok(t && t.tab && t.pts.length === 4, edge);
  const lay = customLayout({ ...state, custom: c }, 0), r = lay.byId.get('p1'), k = lay.byId.get(t.id);
  const back = t.pts.map(q => worldToLocal(r, mapLocal(k, q[0], q[1]))); // [hinge0, hinge1, v1, v2] en el marco de la base
  const h = [back[0], back[1]], same = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]) < 0.01;
  assert.ok((same(h[0], loc[0]) && same(h[1], loc[3])) || (same(h[1], loc[0]) && same(h[0], loc[3])), edge + ' bisagra ' + JSON.stringify(back));
  // si el orden de los clics se invirtió, también el de los vértices interiores
  const fwd = same(h[1], loc[0]);
  near(back[2], loc[fwd ? 1 : 2], edge + ' v1'); near(back[3], loc[fwd ? 2 : 1], edge + ' v2');
  assert.equal(drawTab(c, state, 'p1', edge, loc.map(p => W(...p))).panels.length, 2, 'borde ocupado');
  console.log('ok', edge);
}

// Pasa a la pieza 3D y vuelve a normalizar.
assert.equal(normalizeCustom(c1).panels[1].tab, true);
const piece = customPieces({ ...state, custom: c1 })[0];
const kid = piece.tree.kids.find(k => k.panelId === t1.id);
assert.equal(kid.tab, true);

// Lados distintos en una lengüeta rectangular.
const cr = setTabSides(addNetPanel(base, state, 'p1', 'far', 'rect'), 'p2', 40, 15, 100), tr = cr.panels[1];
assert.deepEqual(tr.pts, [[0, 0], [100, 0], [100, 15], [0, 40]]); assert.deepEqual(tabSides(tr, 100), [40, 15]);
console.log('ok lados', JSON.stringify(tr.pts));
