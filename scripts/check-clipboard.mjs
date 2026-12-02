// Self-check for copy / paste / mirror / duplicate of faces, tabs and free lines in the box builder.
// Run: node scripts/check-clipboard.mjs
import assert from 'node:assert/strict';
import { normalizeCustom, startFromShape, attachShape, panelEdgeList, copyPanel, pastePanel, mirrorPanel, duplicatePanel, mirrorLine, copyLine, pasteLine } from '../src/dieline/custom.js';

const state = { L: 100, W: 60, H: 40 };
const geo = c => JSON.stringify(c.panels.map(p => ({ ...p, id: 0, name: 0 })).concat(c.lines.map(l => ({ ...l, id: 0 }))));

// Base rectangular + asymmetric poly tab on 'far' with miters, a sub-tab, curve data and a free line.
const base = normalizeCustom({
  mode: 'net',
  panels: [
    { id: 'p1', name: 'Base', parent: null, edge: 'far', w: 100, h: 60, shape: 'rect', role: 'design' },
    { id: 'p2', name: 'Tab', parent: 'p1', edge: 'far', w: 80, h: 30, shape: 'poly', tab: true, align: 'start', shift: 5,
      pts: [[0, 0], [80, 0], [70, 10], [10, 30]], ptsR: [0, 0, 4, 0], ptsB: [0, 0, 0, 3], edgeTypes: { e3: 'perf' }, miterL: 20, miterR: 5 },
    { id: 'p3', name: 'Sub', parent: 'p2', edge: 'e3', w: 40, h: 10, shape: 'rect' }
  ],
  lines: [{ id: 'l1', panelId: 'p2', kind: 'cut', x1: 10, y1: 5, x2: 30, y2: 8, qx: 20, qy: 12 }]
});

// 1. copy + paste re-ids and attaches (onto a free side of the base).
const clip = copyPanel(base, 'p2');
assert.equal(clip.panels.length, 2); assert.equal(clip.lines.length, 1); assert.equal(clip.panels[0].parent, null);
const pasted = pastePanel(base, clip, 'p1', 'xmax');
assert.equal(pasted.panels.length, 5); assert.equal(pasted.lines.length, 2);
assert.equal(new Set(pasted.panels.map(p => p.id)).size, 5);
const root = pasted.panels[3], kid = pasted.panels[4];
assert.equal(root.parent, 'p1'); assert.equal(root.edge, 'xmax'); assert.equal(root.w, 80, 'keeps absolute width'); assert.match(root.name, /\(copia\)$/);
assert.equal(kid.parent, root.id); assert.equal(pasted.lines[1].panelId, root.id);
// fit: width follows the edge (xmax of the 100x60 base is 60 long).
const fitClip = copyPanel(normalizeCustom({ ...base, panels: base.panels.map(p => p.id === 'p2' ? { ...p, fit: true } : p) }), 'p2');
assert.equal(pastePanel(base, fitClip, 'p1', 'xmax').panels[3].w, 60);

// 4. paste onto an occupied edge is refused.
assert.equal(pastePanel(base, clip, 'p1', 'far').panels.length, 3, 'far is occupied');
assert.equal(pastePanel(pasted, clip, 'p1', 'xmax').panels.length, 5, 'xmax now occupied');

// 3. mirror: expected pts, swapped miters, remapped per-vertex/side data, negated shift, swapped align.
const m = mirrorPanel(base, 'p2'), t = m.panels.find(p => p.id === 'p2');
assert.deepEqual(t.pts, [[70, 30], [10, 10], [0, 0], [80, 0]]);
assert.equal(t.miterL, 5); assert.equal(t.miterR, 20);
assert.deepEqual(t.ptsR, [0, 4, 0, 0]);
assert.deepEqual(t.ptsB, [0, 0, 0, 3]); // side 3 maps to (4-2-3+4)%4 = 3
assert.equal(t.shift, -5); assert.equal(t.align, 'end');
assert.equal(t.edgeTypes.e3, 'perf');
assert.equal(m.panels.find(p => p.id === 'p3').edge, 'e' + ((4 - 2 - 3 + 4) % 4));
assert.equal(m.lines[0].x1, 70); assert.equal(m.lines[0].x2, 50); assert.equal(m.lines[0].qx, 60);

// mirroring twice returns the original geometry.
assert.equal(geo(mirrorPanel(m, 'p2')), geo(base));

// 5. free lines: mirror and copy/paste.
assert.deepEqual([mirrorLine(base, 'l1').lines[0].x1, mirrorLine(base, 'l1').lines[0].x2], [70, 50]);
const lc = copyLine(base, 'l1'), lp = pasteLine(base, lc, 'p1', { mirror: true });
assert.equal(lp.lines.length, 2); assert.equal(lp.lines[1].panelId, 'p1'); assert.equal(lp.lines[1].x1, 90);
assert.equal(pasteLine(base, lc, 'p1').lines[1].x1, 10);

// 2/4. duplicate of a tab on a triangle face side lands on another side; on a rect face xmin -> xmax (mirrored).
let tri = startFromShape(normalizeCustom({ mode: 'net' }), state, 'triangle');
const triId = tri.panels[0].id, sides = panelEdgeList(tri.panels[0]).map(e => e.id);
tri = attachShape(tri, state, triId, sides[1], 'flap');
const tab = tri.panels.find(p => p.parent === triId);
const d = duplicatePanel(tri, tab.id);
assert.ok(d.id, 'duplicate placed'); const dp = d.custom.panels.find(p => p.id === d.id);
assert.equal(dp.parent, triId); assert.notEqual(dp.edge, tab.edge); assert.ok(sides.includes(dp.edge));
const rectTab = attachShape(startFromShape(normalizeCustom({ mode: 'net' }), state, 'rect'), state, 'p1', 'xmin', 'flap');
const d2 = duplicatePanel(rectTab, rectTab.panels[1].id);
assert.equal(d2.custom.panels.find(p => p.id === d2.id).edge, 'xmax');
console.log('check-clipboard ok');
