// Mi caja: dos modos.
//  · Caja rápida: fondo + 4 paredes + cierre paramétrico.
//  · Red avanzada: cualquier árbol de caras, solapas y piezas independientes.
// Cualquier plantilla de la biblioteca se puede abrir aquí como red avanzada (templateToNet).
import React, { useEffect, useRef, useState } from 'react';
import * as Tooltip from '@radix-ui/react-tooltip';
import {
  IconScissors, IconFold, IconSeparator, IconCopy, IconTrash, IconUnlink, IconFocusCentered, IconStar,
  IconArrowBarUp, IconArrowBarDown, IconArrowBarLeft, IconArrowBarRight, IconLock, IconWand, IconLineDashed, IconPlus, IconCircle, IconVector,
  IconFlipHorizontal, IconArrowsMove
} from '@tabler/icons-react';
import { store, useStore } from '../state/store.js';
import { useT } from '../i18n/index.js';
import { geomOf } from '../dieline/geom.js';
import {
  normalizeCustom, customLayout, applyCustomPreset, CUSTOM_PRESETS,
  WALL_IDS, WALL_NAMES, BUILD_OPTIONS, LID_WALL_OPTIONS,
  toNetCustom, templateToNet, applyNetPreset, NET_PRESETS, EDGE_OPTIONS, LOCK_TYPES,
  addNetPanel, updateNetPanel, deleteNetPanel, duplicateNetPanel, mirrorNetPanel, moveNetPanelToEdge, edgeFree, addLock,
  mapLocal, addNetLine, updateNetLine, deleteNetLine, wrapCustom,
  panelEdgeList, BUILDER_SHAPES, attachShape, startFromShape, toFreeForm, editVertex,
  panelSideList, setEdgeType, setEdgeBulge, setVertexRadius, isCurved, linePts, lineMid, ctrlThrough,
  drawTab, tabSides, setTabSide, tabAngles, setTabAngles, tabRadii, setTabRadii,
  tabBulge, setTabBulge, setTabDepth, setTabWidth, applyTabPreset,
  copyPanel as copyPanelC, pastePanel as pastePanelC, mirrorPanel as mirrorPanelC, duplicatePanel as duplicatePanelC,
  mirrorLine, copyLine, pasteLine
} from '../dieline/custom.js';
import { SHAPE_OPTIONS, FLAP_SHAPES, shapePath, shapePoints } from '../dieline/shapes.js';
import { preflightOf, LEVEL_DOT } from '../dieline/checks.js';
import { MATS, TPLS } from '../dieline/templates.js';
import { reflowLayersToContainers } from '../design/containers.js';
import { BoxPreview, boxPreviewContextOf } from '../render3d/BoxPreview.jsx';
import { makePieces } from '../render3d/fold.js';
import { exportLaserSVG } from '../export/svg.js';
import { exportPDF } from '../export/pdf.js';
import { SheetCanvas, SHAPE_MIME } from './SheetCanvas.jsx';
import { readReferenceFile } from '../dieline/reference.js';
import { ST, Block, ToggleRow, CmField, MmField, Note, KV, selectSt, btnSt, inputSt } from './widgets.jsx';
import { fmtCm, fmtMm, SHEETS, sheetOf } from '../units.js';
import { ask, notify, notifyError } from './dialogs.jsx';

const EDGE_ICON = { far: IconArrowBarUp, near: IconArrowBarDown, xmin: IconArrowBarLeft, xmax: IconArrowBarRight };
const lbl = { fontSize: 10.5, color: '#8a8071', marginBottom: 3 };
const LINE_OPTS = [{ id: 'cut', name: 'Corte' }, { id: 'crease', name: 'Pliegue' }, { id: 'perf', name: 'Punteado' }, { id: 'none', name: 'Sin línea' }];
const hint = { fontSize: 10.5, color: '#a59a85', lineHeight: 1.55 };
const TAB_PRESETS = [
  { id: 'recta', name: 'Recta', path: shapePath('rect', 40, 24) },
  { id: 'trapecio', name: 'Trapecio', path: 'M0 24 L40 24 L34 0 L6 0 Z' },
  { id: 'redondeada', name: 'Redondeada', path: shapePath('round', 40, 24) },
  { id: 'asymIzq', name: 'Asimétrica (izquierda corta)', path: 'M0 24 L40 24 L40 0 L14 10 Z' },
  { id: 'asymDer', name: 'Asimétrica (derecha corta)', path: 'M0 24 L40 24 L26 10 L0 0 Z' },
  { id: 'mediaLuna', name: 'Media luna', path: 'M0 24 L40 24 C40 -2 0 -2 0 24 Z' }
];

function TabField({ label, value, unit = 'mm', min, max, step = 0.1, onChange }) {
  return (
    <div>
      <div style={lbl}>{label} <span style={{ opacity: 0.65 }}>{unit}</span></div>
      <input type="number" value={Math.round(value * 10) / 10} min={min} max={max} step={step} aria-label={label}
        onChange={e => { const v = parseFloat(e.target.value); if (!Number.isNaN(v)) onChange(Math.round(Math.min(max, Math.max(min, v)) * 10) / 10); }} style={inputSt} />
    </div>
  );
}

// Botón de icono con tooltip (paleta de herramientas de la cara).
function Tool({ icon: I, tip, onClick, disabled, color = '#3d3830', active }) {
  return (
    <Tooltip.Root>
      <Tooltip.Trigger asChild>
        <button onClick={onClick} disabled={disabled} aria-label={tip} style={{
          ...btnSt, width: 30, height: 28, padding: 0, display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
          color, opacity: disabled ? 0.35 : 1, background: active ? '#f7efe2' : '#fff', borderColor: active ? '#9a5b1f' : '#d8d0c2'
        }}><I size={16} stroke={1.8} /></button>
      </Tooltip.Trigger>
      <Tooltip.Portal>
        <Tooltip.Content sideOffset={6} style={{ background: '#211d18', color: '#fff', fontSize: 11, padding: '4px 8px', borderRadius: 4, zIndex: 50 }}>{tip}</Tooltip.Content>
      </Tooltip.Portal>
    </Tooltip.Root>
  );
}

// Rejilla de siluetas: miniaturas SVG generadas con shapePoints (bisagra abajo, en verde).
function ShapeGrid({ items, value, onPick }) {
  const t = useT();
  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3,1fr)', gap: 4 }}>
      {items.map(o => {
        const on = value === o.id;
        return (
          <button key={o.id} onClick={() => onPick(o.id)} title={t(o.name)} aria-pressed={on} style={{
            ...btnSt, padding: '4px 2px 3px', border: '1px solid ' + (on ? '#9a5b1f' : '#e2dac9'), background: on ? '#f7efe2' : '#fff'
          }}>
            <svg viewBox="-2 -2 48 30" width="100%" height="28" aria-hidden="true">
              <path d={shapePath(o.id === 'wall' ? 'rect' : o.id)} fill={on ? '#ecd9b8' : '#f3eee2'} stroke="#211d18" strokeWidth="1.2" strokeLinejoin="round" />
              <line x1="0" y1="26" x2="44" y2="26" stroke="#2E7D46" strokeWidth="1.4" strokeDasharray="3 2" />
            </svg>
            <div style={{ fontSize: 9.5, color: on ? '#9a5b1f' : '#5c554a', fontWeight: on ? 700 : 400, lineHeight: 1.2, whiteSpace: 'normal' }}>{t(o.name)}</div>
          </button>
        );
      })}
    </div>
  );
}

// Miniatura de una forma de la paleta (cara o solapa), escalada a la casilla.
function paletteThumb(def) {
  const w = 40, h = def.kind === 'flap' ? 18 : def.id === 'triangle' ? 34.6 : def.id === 'rect' ? 26 : def.id === 'trapezoid' ? 20 : 40;
  const pts = shapePoints(def.shape, def.maxW ? 22 : w, h, { hinge: true, n: def.n, corner: def.corner || (def.id === 'trapezoid' ? 8 : undefined), mL: def.kind === 'flap' && !def.maxW ? 45 : 0, mR: def.kind === 'flap' && !def.maxW ? 45 : 0 });
  const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]);
  const x0 = Math.min(...xs), y1 = Math.max(...ys), sc = 26 / Math.max(Math.max(...xs) - x0, y1 - Math.min(...ys), 1);
  return 'M' + pts.map(p => ((p[0] - x0) * sc + 2).toFixed(1) + ' ' + ((y1 - p[1]) * sc + 2).toFixed(1)).join('L') + 'Z';
}

// Paleta «Formas y solapas» tipo Photoshop: clic = herramienta activa (luego clic en un borde verde);
// también se arrastra directamente a un borde del plano. Soltar en vacío crea una pieza nueva.
function ShapePalette({ armed, active, onArm }) {
  const t = useT();
  const tile = def => {
    const on = armed === def.id, sel = active === def.id;
    return (
      <button key={def.id} draggable aria-pressed={on} title={t(def.name)}
        onDragStart={e => { e.dataTransfer.setData(SHAPE_MIME, def.id); e.dataTransfer.effectAllowed = 'copy'; }}
        onClick={() => onArm(on ? null : def.id)}
        style={{ ...btnSt, padding: '4px 2px 3px', cursor: 'grab', border: '1px solid ' + (on ? '#28a7a1' : sel ? '#9a5b1f' : '#e2dac9'), background: on ? '#e3f4f2' : sel ? '#f7efe2' : '#fff' }}>
        <svg viewBox="0 0 30 30" width="100%" height="26" aria-hidden="true">
          <path d={paletteThumb(def)} fill={def.kind === 'flap' ? '#efe3cc' : '#f3eee2'} stroke="#211d18" strokeWidth="1.1" strokeLinejoin="round" />
        </svg>
        <div style={{ fontSize: 9.5, color: on ? '#1d7a75' : '#5c554a', fontWeight: on || sel ? 700 : 400, lineHeight: 1.2, whiteSpace: 'normal' }}>{t(def.name)}</div>
      </button>
    );
  };
  return (<>
    <div style={lbl}>{t('Caras')}</div>
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4,1fr)', gap: 4, marginBottom: 8 }}>{BUILDER_SHAPES.filter(d => d.kind === 'face').map(tile)}</div>
    <div style={lbl}>{t('Solapas y pestañas')}</div>
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4,1fr)', gap: 4 }}>{BUILDER_SHAPES.filter(d => d.kind === 'flap').map(tile)}</div>
  </>);
}

export function DesignerView() {
  const t = useT();
  const s = useStore();
  const m = store.mat();
  const g = geomOf(s, m.t);
  const c = normalizeCustom(s.custom);
  const lay = customLayout(s, m.t);
  const isNet = c.mode === 'net';
  const [histPastN, histFutureN] = store.histDepth();
  const [fold, setFold] = useState(100);
  const [netSel, setNetSel] = useState(null);
  const [addEdge, setAddEdge] = useState('far');
  const [addShape, setAddShape] = useState('wall');
  const [selLine, setSelLine] = useState(null);
  const [selLineKey, setSelLineKey] = useState(null); // línea elegida en el plano (bisagra, borde o línea libre)
  const [tabDraw, setTabDraw] = useState(null);  // borde (de la cara elegida) donde se dibuja una lengüeta a mano
  const [tabSym, setTabSym] = useState(false);   // editar izquierda aplica también a la derecha
  const [hoverVertex, setHoverVertex] = useState(null); // vértice resaltado en el plano desde la tabla de vértices
  const [vertsOpen, setVertsOpen] = useState(false);     // tabla de vértices plegable
  const [armed, setArmed] = useState(null);        // forma de la paleta armada como herramienta (clic en un borde)
  const [palShape, setPalShape] = useState('flap'); // forma que ponen los botones «+»
  const [hoverSide, setHoverSide] = useState(null);
  // Plantilla de referencia bajo la red (se guarda en el proyecto, no se exporta).
  const [refEdit, setRefEdit] = useState(false);
  const refInput = useRef(null);
  const bref = s.builderRef || null;
  const r2 = v => (typeof v === 'number' ? Math.round(v * 100) / 100 : v); // centésimas de mm
  const setRef = patch => store.set(st => ({ builderRef: st.builderRef ? { ...st.builderRef, ...Object.fromEntries(Object.entries(patch).map(([k, v]) => [k, r2(v)])) } : null }));
  const loadRef = async file => {
    try {
      const r = await readReferenceFile(file), b = geomOf(store.get(), m.t).sbb;
      const w = r2(r.w), h = r2(r.h);
      store.set({ builderRef: { ...r, w, h, w0: w, h0: h, x: r2((b[0] + b[2]) / 2 - w / 2), y: r2((b[1] + b[3]) / 2 - h / 2), opacity: 0.4, visible: true, locked: false } });
      setRefEdit(true);
    } catch (err) { notifyError(err); }
  };  // lado resaltado en el plano desde la lista «Bordes»
  const [step, setStep] = useState(1);
  const [lockType, setLockType] = useState('slot');
  const [lockLen, setLockLen] = useState(0);
  const [lockTarget, setLockTarget] = useState('');
  const [declined, setDeclined] = useState(false);
  const askedRef = useRef(false);
  const lineOrig = useRef(null);
  const lineOrigQ = useRef(undefined); // punto de control al empezar a arrastrar una línea
  const engRef = useRef(null);
  const previewS = { ...s, fold };
  const preview = boxPreviewContextOf(previewS, m);
  const sw = g.sbb[2] - g.sbb[0], sh = g.sbb[3] - g.sbb[1];

  // Si vienes de la Envolvente, abre su red exacta como caja editable.
  useEffect(() => {
    const st = store.get();
    if (st.tpl !== 'wrap') return;
    const next = toNetCustom(st);
    store.set({
      tpl: 'custom', custom: next, fitNonce: st.fitNonce + 1,
      layers: reflowLayersToContainers(st.layers, geomOf(st, m.t), geomOf({ ...st, custom: next }, m.t))
    });
  }, []);

  // Mantén una cara seleccionada válida en el editor de red.
  useEffect(() => {
    const ids = new Set(c.panels.map(p => p.id));
    if (!netSel || !ids.has(netSel)) setNetSel(lay.roots[0] ? lay.roots[0].id : (c.panels[0] ? c.panels[0].id : null));
  }, [s.custom, lay.roots.length]);

  // Handle de depuración: permite inspeccionar el render 3D del constructor.
  useEffect(() => {
    window.__designerEngine = engRef.current;
    return () => { if (window.__designerEngine === engRef.current) window.__designerEngine = null; };
  }, [s.custom]);

  const sheet = c.sheet === 'custom' ? c.sheetCustom : sheetOf(c.sheet);
  const sheetW = sheet.w || 0, sheetH = sheet.h || 0;
  const needW = sw + 2 * c.margin, needH = sh + 2 * c.margin;
  const fits = !sheetW || (needW <= sheetW && needH <= sheetH) || (needW <= sheetH && needH <= sheetW);
  const pf = preflightOf(s, m, g, lay);

  const patchCustom = (fn, extra = {}) => store.set(st => {
    const nextCustom = fn(normalizeCustom(st.custom));
    const oldG = geomOf(st, m.t);
    const provisional = { ...st, custom: nextCustom };
    return { custom: nextCustom, layers: reflowLayersToContainers(st.layers, oldG, geomOf(provisional, m.t)), ...extra };
  });

  const setDim = (key, mm) => store.set(st => {
    const next = { ...st, [key]: Math.min(3000, Math.max(10, mm)) };
    return { [key]: next[key], layers: reflowLayersToContainers(st.layers, geomOf(st, m.t), geomOf(next, m.t)) };
  });

  const usePreset = id => store.set(st => {
    const nextCustom = applyCustomPreset(id, st.custom);
    const provisional = { ...st, tpl: 'custom', custom: nextCustom };
    return {
      tpl: 'custom', custom: nextCustom, ovr: {}, typeOvr: {}, selSeg: null, fitNonce: st.fitNonce + 1,
      layers: reflowLayersToContainers(st.layers, geomOf(st, m.t), geomOf(provisional, m.t))
    };
  });

  const switchMode = mode => {
    if (mode === c.mode) return;
    if (mode === 'net') {
      const nextCustom = toNetCustom(s);
      store.set(st => ({
        custom: nextCustom, tpl: 'custom', fitNonce: st.fitNonce + 1,
        layers: reflowLayersToContainers(st.layers, geomOf(st, m.t), geomOf({ ...st, custom: nextCustom }, m.t))
      }));
      const root = nextCustom.panels.find(p => !p.parent);
      setNetSel(root ? root.id : null);
    } else {
      patchCustom(cc => ({ ...cc, mode: 'box' }), { fitNonce: s.fitNonce + 1 });
    }
  };

  const useNetPreset = id => {
    const nextCustom = applyNetPreset(id, s.custom, s);
    store.set(st => ({
      custom: nextCustom, tpl: 'custom', fitNonce: st.fitNonce + 1,
      layers: reflowLayersToContainers(st.layers, geomOf(st, m.t), geomOf({ ...st, custom: nextCustom }, m.t))
    }));
    const root = nextCustom.panels.find(p => !p.parent);
    setNetSel(root ? root.id : null);
  };

  const setWrapParam = (key, value) => store.set({ wrap: { ...(s.wrap || {}), [key]: value } });
  const regenerateWrap = () => {
    const nextCustom = wrapCustom({ ...s, custom: s.custom, wrap: s.wrap });
    store.set(st => ({
      custom: nextCustom, tpl: 'custom', fitNonce: st.fitNonce + 1,
      layers: reflowLayersToContainers(st.layers, geomOf(st, m.t), geomOf({ ...st, custom: nextCustom }, m.t))
    }));
  };

  const regenerateNet = async () => {
    if (!(await ask(t('¿Regenerar la red desde los parámetros de caja rápida? Se perderán las caras y solapas añadidas en la red.'), { danger: true }))) return;
    const nextCustom = toNetCustom(s, true);
    store.set(st => ({
      custom: nextCustom, tpl: 'custom', fitNonce: st.fitNonce + 1,
      layers: reflowLayersToContainers(st.layers, geomOf(st, m.t), geomOf({ ...st, custom: nextCustom }, m.t))
    }));
    const root = nextCustom.panels.find(p => !p.parent);
    setNetSel(root ? root.id : null);
  };

  // Plantilla de la biblioteca → red editable (mode 'net'); deshacer vuelve a la plantilla.
  const convertTemplate = () => {
    const next = templateToNet(store.get(), m.t, makePieces);
    store.set(st => ({
      tpl: 'custom', custom: next, ovr: {}, typeOvr: {}, selSeg: null, fitNonce: st.fitNonce + 1,
      layers: reflowLayersToContainers(st.layers, geomOf(st, m.t), geomOf({ ...st, tpl: 'custom', custom: next }, m.t))
    }));
    const root = next.panels.find(p => !p.parent);
    setNetSel(root ? root.id : null);
  };
  const tplName = t((TPLS.find(x => x.id === s.tpl) || TPLS[0]).name);
  const askConvert = () => ask(t('¿Abrir «{name}» como red editable en «Mi caja»? La plantilla de la biblioteca dejará de estar activa; la forma se conserva y puedes deshacerlo con Ctrl+Z.', { name: tplName }));
  useEffect(() => {
    if (s.tpl === 'custom' || s.tpl === 'wrap') { askedRef.current = false; return; }
    if (askedRef.current) return;
    askedRef.current = true; // evita preguntar dos veces (StrictMode) y tras rechazar
    askConvert().then(ok => { if (ok) convertTemplate(); else setDeclined(true); });
  }, [s.tpl]);

  const setWall = (id, patch) => patchCustom(cc => ({ ...cc, walls: { ...cc.walls, [id]: { ...cc.walls[id], ...patch } } }));
  const setShapeAll = (shape, corner) => patchCustom(cc => {
    const walls = { ...cc.walls };
    for (const id of WALL_IDS) walls[id] = { ...walls[id], shape, corner };
    return { ...cc, walls };
  });
  const wallH = id => c.walls[id].h > 0 ? c.walls[id].h : s.H;

  const setMaterial = id => {
    const nm = MATS.find(x => x.id === id);
    store.set(st => {
      const om = MATS.find(x => x.id === st.matId) || MATS[0];
      const next = { ...st, matId: nm.id, bleed: nm.bleed };
      return { matId: nm.id, bleed: nm.bleed, layers: reflowLayersToContainers(st.layers, geomOf(st, om.t), geomOf(next, nm.t)) };
    });
  };

  // —— Red libre ——
  const netRows = [];
  const walk = (n, depth) => {
    netRows.push({ n, depth });
    for (const ch of (lay.childrenOf[n.id] || [])) walk(ch, depth + 1);
  };
  for (const r of lay.roots) walk(r, 0);
  const netPanel = c.panels.find(p => p.id === netSel) || null;
  const netPanelNode = netSel ? lay.byId.get(netSel) : null;
  const edgeLabel = e => t(e.name, { n: e.nameN }) + ' · ' + fmtMm(e.len);
  const freeEdges = netPanel ? panelEdgeList(netPanel).filter(e => edgeFree(c, netPanel.id, e.id)) : [];
  // Bordes libres de todas las caras, en coordenadas del plano (para «+», herramienta armada y arrastrar).
  const LOCAL_EDGE = { far: (n) => [[0, n.h], [n.w, n.h]], near: (n) => [[0, 0], [n.w, 0]], xmin: (n) => [[0, 0], [0, n.h]], xmax: (n) => [[n.w, 0], [n.w, n.h]] };
  const edgeTargets = isNet ? c.panels.flatMap(p => {
    const node = lay.byId.get(p.id);
    if (!node) return [];
    return panelEdgeList(p).filter(e => edgeFree(c, p.id, e.id)).map(e => {
      const [a, b] = e.a ? [e.a, e.b] : LOCAL_EDGE[e.id](node);
      return { key: p.id + '|' + e.id, panelId: p.id, edge: e.id, len: e.len, a: mapLocal(node, ...a), b: mapLocal(node, ...b) };
    });
  }) : [];
  const attachAt = (tg, shapeId) => {
    const nextCustom = attachShape(c, s, tg.panelId, tg.edge, shapeId);
    if (nextCustom.panels.length === c.panels.length) return;
    patchCustom(() => nextCustom);
    setNetSel(tg.panelId); // la cara madre sigue elegida: así se pueden añadir varias solapas seguidas
  };
  const armShape = id => { setArmed(id); if (id) setPalShape(id); };
  const dropShape = (id, tg, pt) => {
    setPalShape(id);
    if (tg) { attachAt(tg, id); return; }
    // Soltada lejos de un borde: cara nueva como pieza independiente.
    const def = BUILDER_SHAPES.find(x => x.id === id);
    if (!def || def.kind !== 'face') { notify(t('Suelta las solapas sobre un borde libre (se marca en verde).')); return; }
    const piece = startFromShape(c, s, id).panels[0];
    const nextCustom = normalizeCustom({ ...c, panels: [...c.panels, { ...piece, id: 'p' + (Date.now() % 1e7), name: t(def.name), role: 'design' }] });
    patchCustom(() => nextCustom, { fitNonce: s.fitNonce + 1 });
    setNetSel(nextCustom.panels[nextCustom.panels.length - 1].id);
  };
  const newFromScratch = async id => {
    if (c.panels.length > 1 && !(await ask(t('¿Empezar una caja nueva desde cero? Se reemplazan las caras actuales (puedes deshacerlo con Ctrl+Z).')))) return;
    const nextCustom = startFromShape(c, s, id);
    store.set(st => ({
      tpl: 'custom', custom: nextCustom, fitNonce: st.fitNonce + 1,
      layers: reflowLayersToContainers(st.layers, geomOf(st, m.t), geomOf({ ...st, tpl: 'custom', custom: nextCustom }, m.t))
    }));
    setNetSel('p1');
    setPalShape('flap');
  };
  // Líneas editables de la cara: las añadidas a mano, más las ranuras y pliegues que ya trae la cara.
  const lineItems = netPanel ? [
    ...(c.lines || []).filter(l => l.panelId === netPanel.id).map(l => ({ key: l.id, src: 'line', kind: l.kind, id: l.id, w: l.w, round: l.round, q: isCurved(l) ? [l.qx, l.qy] : null, p: [[l.x1, l.y1], [l.x2, l.y2]] })),
    ...(netPanel.slits || []).map((q, i) => ({ key: 'slit:' + i, src: 'slit', kind: 'slot', i, w: q.w, round: q.round, q: isCurved(q) ? [q.qx, q.qy] : null, p: [[q.x1, q.y1], [q.x2, q.y2]] })),
    ...(netPanel.folds || []).map((q, i) => ({ key: 'fold:' + i, src: 'fold', kind: 'crease', i, p: q }))
  ] : [];
  const typeName = kind => t((LINE_OPTS.find(o => o.id === kind) || LINE_OPTS[0]).name);
  const lineLabel = it => it.kind === 'slot' ? t('Ranura') : it.kind === 'hole' ? t('Agujero circular') : typeName(it.kind);
  // Líneas del plano: extremos, la curva muestreada (si tiene punto de control) y el tirador del centro para curvarla.
  const lineObj = it => ({ x1: it.p[0][0], y1: it.p[0][1], x2: it.p[1][0], y2: it.p[1][1], ...(it.q ? { qx: it.q[0], qy: it.q[1] } : {}) });
  const lineWorld = netPanelNode ? lineItems.map(it => ({
    id: it.key, kind: it.kind, label: lineLabel(it), r: it.kind === 'hole' ? (it.w || 0) / 2 : undefined, w: it.w, round: it.round,
    pts: [mapLocal(netPanelNode, ...it.p[0]), mapLocal(netPanelNode, ...it.p[1])],
    curve: it.q ? linePts(lineObj(it)).map(p => mapLocal(netPanelNode, ...p)) : null,
    mid: it.src !== 'fold' && it.kind !== 'hole' ? mapLocal(netPanelNode, ...lineMid(lineObj(it))) : null
  })) : [];
  // Bisagras y bordes de cada cara como objetivo de clic: la bisagra va la última para ganar al borde que la solapa.
  const lineTargets = isNet ? c.panels.flatMap(p => {
    const node = lay.byId.get(p.id);
    if (!node) return [];
    const edges = panelSideList({ ...p, w: node.w, h: node.h }).map(sd => ({
      id: p.id + '|' + sd.key, panelId: p.id, key: sd.key, kind: sd.type,
      pts: [mapLocal(node, ...sd.a), mapLocal(node, ...sd.b)],
      label: t(sd.name, { n: sd.nameN }) + ' · ' + typeName(sd.type)
    }));
    if (!p.parent) return edges;
    const kindH = p.hingeType || 'crease';
    return [...edges, {
      id: p.id + '|hinge', panelId: p.id, key: 'hinge', kind: kindH,
      pts: [mapLocal(node, 0, 0), mapLocal(node, node.w, 0)],
      label: t('Bisagra de {name}', { name: t(p.name) }) + ' · ' + typeName(kindH)
    }];
  }) : [];
  // Forma libre: vértices editables en el plano (arrastrar, «+» en el centro de un lado para insertar, doble clic para borrar).
  const vertexEdit = isNet && netPanel && netPanel.shape === 'poly' && netPanel.pts && netPanelNode ? {
    id: netPanel.id,
    pts: netPanel.pts.map(q => mapLocal(netPanelNode, q[0], q[1])),
    fixed: netPanel.pts.map(q => !!netPanel.parent && Math.abs(q[1]) < 1e-6 && (Math.abs(q[0]) < 1e-6 || Math.abs(q[0] - netPanel.w) < 1e-6)),
    highlight: hoverVertex,
    onMove: (i, wp) => patchCustom(cc => editVertex(cc, netPanel.id, 'move', i, localOf(netPanelNode, wp))),
    onInsert: (i, wp) => patchCustom(cc => editVertex(cc, netPanel.id, 'insert', i, localOf(netPanelNode, wp))),
    onDelete: i => patchCustom(cc => editVertex(cc, netPanel.id, 'delete', i))
  } : null;
  const selItem = lineItems.find(it => it.key === selLine) || null;
  const parentNode = netPanel && netPanel.parent ? lay.byId.get(netPanel.parent) : null;
  // Sentido en que crece `shift` (desplazamiento a lo largo del borde de unión): siempre +x de la madre en bordes far/near, +y en xmin/xmax.
  const shiftInfo = id => {
    const p = c.panels.find(x => x.id === id), par = p && p.parent ? lay.byId.get(p.parent) : null;
    // En los lados de un polígono (eN) el desplazamiento crece a lo largo del eje x propio de la hija.
    return par ? { dir: /^e\d+$/.test(p.edge) ? lay.byId.get(id).ex : p.edge === 'far' || p.edge === 'near' ? par.ex : par.ey, shift: p.shift || 0 } : null;
  };
  const parentPanel = netPanel && netPanel.parent ? c.panels.find(p => p.id === netPanel.parent) : null;
  const parentEdges = parentPanel ? panelEdgeList(parentPanel) : [];
  const selFrame = netPanelNode ? {
    id: netPanelNode.id, O: netPanelNode.O, ex: netPanelNode.ex, ey: netPanelNode.ey, w: netPanelNode.w, h: netPanelNode.h,
    snapW: parentNode ? ((parentEdges.find(e => e.id === netPanel.edge) || {}).len ?? (netPanel.edge === 'far' || netPanel.edge === 'near' ? parentNode.w : parentNode.h)) : null,
    // Tiradores sobre la silueta real: profundidad en el punto más lejano, ancho en los extremos (no en la caja envolvente).
    hp: (() => {
      const P = netPanelNode.shapePts || [], ext = (f, pick) => { const v = pick(...P.map(f)), q = P.filter(p => Math.abs(f(p) - v) < 0.01); return [q.reduce((a, p) => a + p[0], 0) / q.length, q.reduce((a, p) => a + p[1], 0) / q.length]; };
      return P.length ? { h: ext(p => p[1], Math.max), wl: ext(p => p[0], Math.min), wr: ext(p => p[0], Math.max) } : null;
    })(),
    noResize: !!vertexEdit
  } : null;

  useEffect(() => {
    if (freeEdges.length && !freeEdges.some(e => e.id === addEdge)) setAddEdge(freeEdges[0].id);
  }, [netSel, s.custom]);
  useEffect(() => { setTabDraw(null); setHoverVertex(null); setVertsOpen(false); }, [netSel]);
  // «Dibujar lengüeta»: los clics del plano se convierten en una hija de forma libre unida al borde elegido.
  const tabTarget = isNet && tabDraw && netPanel ? edgeTargets.find(tg => tg.key === netPanel.id + '|' + tabDraw) : null;
  const drawTool = tabTarget ? {
    a: tabTarget.a, b: tabTarget.b,
    onCancel: () => setTabDraw(null),
    onFinish: pts => {
      const next = drawTab(c, s, netPanel.id, tabDraw, pts);
      if (next.panels.length === c.panels.length) { notify(t('La lengüeta necesita al menos 3 clics: dos junto al borde (los extremos de la bisagra) y uno fuera.')); return; }
      patchCustom(() => next);
      setNetSel(next.panels[next.panels.length - 1].id);
      setTabDraw(null);
    }
  } : null;
  const tabS = netPanel && netPanel.parent ? tabSides(netPanel, netPanelNode && netPanelNode.w) : null;
  const tabW = netPanelNode ? netPanelNode.w : (netPanel ? netPanel.w : 0);
  const tabA = netPanel && netPanel.parent ? tabAngles(netPanel, tabW) : null;
  const tabR = netPanel && netPanel.parent ? tabRadii(netPanel) : null;
  const tabB = netPanel && netPanel.parent ? tabBulge(netPanel, tabW) : 0;
  const putTabSide = (which, value) => patchCustom(cc => {
    const s = tabS || [netPanel.h, netPanel.h];
    const left = which === 'left' ? value : (tabSym ? value : s[0]);
    const right = which === 'right' ? value : (tabSym ? value : s[1]);
    return setTabSide(setTabSide(cc, netPanel.id, 'left', left, tabW), netPanel.id, 'right', right, tabW);
  });
  const putTabAngle = (which, value) => patchCustom(cc => {
    const a = tabA || [0, 0];
    return setTabAngles(cc, netPanel.id, which === 'left' ? value : (tabSym ? value : a[0]), which === 'right' ? value : (tabSym ? value : a[1]), tabW);
  });
  const putTabRadius = (which, value) => patchCustom(cc => {
    const r = tabR || [0, 0];
    return setTabRadii(cc, netPanel.id, which === 'left' ? value : (tabSym ? value : r[0]), which === 'right' ? value : (tabSym ? value : r[1]));
  });

  const addChild = edgeArg => {
    if (!netPanel) return;
    if (!freeEdges.length) { notify(t('Esta cara ya tiene una unión en todos sus bordes. Elimina una cara o crea otra pieza.')); return; }
    const edge = edgeArg || (freeEdges.some(e => e.id === addEdge) ? addEdge : freeEdges[0].id);
    attachAt({ panelId: netPanel.id, edge }, palShape);
  };
  const addRoot = () => {
    const nextCustom = addNetPanel(c, s, null, 'far', 'rect');
    const added = nextCustom.panels[nextCustom.panels.length - 1];
    patchCustom(() => nextCustom, { fitNonce: s.fitNonce + 1 });
    setNetSel(added ? added.id : netSel);
  };
  const removePanel = id => {
    const nextCustom = deleteNetPanel(c, id);
    patchCustom(() => nextCustom, { fitNonce: s.fitNonce + 1 });
    const root = nextCustom.panels.find(p => !p.parent);
    setNetSel(root ? root.id : null);
  };
  const setPanel = (patch) => { if (netPanel) patchCustom(cc => updateNetPanel(cc, netPanel.id, patch)); };
  const makeIndependent = () => {
    if (!netPanel || !netPanel.parent) return;
    patchCustom(cc => updateNetPanel(cc, netPanel.id, { parent: null }), { fitNonce: s.fitNonce + 1 });
  };
  const clipRef = useRef(null); // portapapeles: { kind: 'panel' | 'line', ... } (Ctrl+C / Ctrl+V)
  const opsRef = useRef({});     // operaciones de cara para los atajos de teclado
  const freeLineSel = selItem && selItem.src === 'line' ? selItem : null;
  const copySel = () => {
    const clip = freeLineSel ? copyLine(c, freeLineSel.id) : netPanel ? copyPanelC(c, netPanel.id) : null;
    if (!clip) { notify(t('No hay nada que copiar.')); return; }
    clipRef.current = clip;
  };
  const pasteAt = (parentId, edge, mirror) => {
    const clip = clipRef.current;
    if (!clip) { notify(t('No hay ninguna cara copiada.')); return; }
    if (clip.kind === 'line') { if (netPanel) patchCustom(cc => pasteLine(cc, clip, netPanel.id, { mirror })); return; }
    const next = pastePanelC(c, clip, parentId, edge, { mirror });
    if (next.panels.length === c.panels.length) { notify(t('Ese borde ya está ocupado. Elige otro borde o elimina la cara que lo ocupa.')); return; }
    patchCustom(() => next, { fitNonce: s.fitNonce + 1 });
    setNetSel(next.panels[c.panels.length].id);
  };
  const pasteSel = mirror => {
    const clip = clipRef.current;
    if (clip && clip.kind === 'panel' && netPanel) {
      if (!freeEdges.length) { notify(t('Esta cara ya tiene una unión en todos sus bordes. Elimina una cara o crea otra pieza.')); return; }
      pasteAt(netPanel.id, freeEdges[0].id, mirror);
    } else pasteAt(null, null, mirror);
  };
  const pastePanel = () => pasteSel(false);
  const duplicatePanel = () => {
    if (!netPanel) return;
    if (freeLineSel) { patchCustom(cc => pasteLine(cc, copyLine(cc, freeLineSel.id), netPanel.id)); return; }
    const r = duplicatePanelC(c, netPanel.id);
    if (!r.id) { notify(t('No hay un borde libre para duplicar aquí.')); return; }
    patchCustom(() => r.custom, { fitNonce: s.fitNonce + 1 });
    setNetSel(r.id);
  };
  const mirrorPanel = () => {
    if (freeLineSel) patchCustom(cc => mirrorLine(cc, freeLineSel.id));
    else if (netPanel) patchCustom(cc => mirrorPanelC(cc, netPanel.id));
  };
  const moveToEdge = (parentId, edge) => { if (netPanel) patchCustom(cc => moveNetPanelToEdge(cc, netPanel.id, parentId, edge), { fitNonce: s.fitNonce + 1 }); };
  const shiftPanel = (id, shift) => patchCustom(cc => updateNetPanel(cc, id, { shift: Math.round(shift * 100) / 100 }));
  const addLine = kind => {
    if (!netPanel) return;
    const next = addNetLine(c, netPanel.id, kind);
    patchCustom(() => next);
    setSelLine(next.lines[next.lines.length - 1].id);
  };
  const otherPanels = netPanel ? c.panels.filter(p => p.id !== netPanel.id) : [];
  const applyLock = () => {
    if (!netPanel) return;
    const target = lockTarget && lockTarget !== netPanel.id && c.panels.some(p => p.id === lockTarget) ? lockTarget : (otherPanels[0] || {}).id;
    patchCustom(() => addLock(c, netPanel.id, lockType, { len: lockLen > 0 ? lockLen : undefined, target, slotW: Math.max(1.2, m.t) }), { fitNonce: s.fitNonce + 1 });
  };

  // Vector/punto del plano ↔ coordenadas locales de la cara seleccionada.
  const localOf = (node, p, vec) => {
    const det = node.ex[0] * node.ey[1] - node.ex[1] * node.ey[0];
    const dx = p[0] - (vec ? 0 : node.O[0]), dy = p[1] - (vec ? 0 : node.O[1]);
    return [(dx * node.ey[1] - dy * node.ey[0]) / det, (node.ex[0] * dy - node.ex[1] * dx) / det];
  };
  const clampN = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const r1 = v => Math.round(v * 10) / 10;
  // q: undefined = conserva la curva; null = recta; [x, y] = nuevo punto de control.
  const setItemPts = (key, p0, p1, q) => {
    const it = lineItems.find(x => x.key === key);
    if (!it || !netPanel) return;
    const [x1, y1, x2, y2] = [p0[0], p0[1], p1[0], p1[1]].map(r1);
    const qp = q === undefined ? {} : q === null ? { qx: undefined, qy: undefined } : { qx: r1(q[0]), qy: r1(q[1]) };
    patchCustom(cc => {
      if (it.src === 'line') return updateNetLine(cc, it.id, { x1, y1, x2, y2, ...qp });
      const panels = cc.panels.map(p => p.id !== netPanel.id ? p : it.src === 'slit'
        ? { ...p, slits: p.slits.map((sl, i) => i === it.i ? { ...sl, x1, y1, x2, y2, ...qp } : sl) }
        : { ...p, folds: p.folds.map((q, i) => i === it.i ? [[x1, y1], [x2, y2]] : q) });
      return normalizeCustom({ ...cc, panels });
    });
  };
  // Mueve la línea entera (dx, dy en coordenadas locales) manteniéndola dentro de la cara.
  const moveItem = (it, o, dx, dy) => {
    const node = netPanelNode;
    const xs = [o[0][0], o[1][0]], ys = [o[0][1], o[1][1]];
    dx = clampN(dx, -Math.min(...xs), node.w - Math.max(...xs));
    dy = clampN(dy, -Math.min(...ys), node.h - Math.max(...ys));
    const q0 = lineOrigQ.current !== undefined && it.key === selLine ? lineOrigQ.current : it.q; // la curva se mueve con la línea
    setItemPts(it.key, [o[0][0] + dx, o[0][1] + dy], [o[1][0] + dx, o[1][1] + dy], q0 ? [q0[0] + dx, q0[1] + dy] : undefined);
  };
  const onLineDrag = ev => {
    const it = lineItems.find(x => x.key === ev.id), node = netPanelNode;
    if (!it || !node) return;
    if (ev.phase === 'start') { lineOrig.current = it.p.map(q => q.slice()); lineOrigQ.current = it.q ? it.q.slice() : null; setSelLine(ev.id); setSelLineKey(ev.id); return; }
    const o = lineOrig.current; if (!o) return;
    const lp = localOf(node, ev.pt);
    if (ev.index === 'mid') {
      // Tirador del centro: la curva pasa por el punto arrastrado (Bézier cuadrática); muy cerca de la recta, se endereza.
      const m = [clampN(lp[0], 0, node.w), clampN(lp[1], 0, node.h)], ln = { x1: o[0][0], y1: o[0][1], x2: o[1][0], y2: o[1][1] };
      const mid0 = [(ln.x1 + ln.x2) / 2, (ln.y1 + ln.y2) / 2];
      if (!ev.alt && Math.hypot(m[0] - mid0[0], m[1] - mid0[1]) < ev.thr) { setItemPts(it.key, o[0], o[1], null); return; }
      const cq = ctrlThrough(ln, m);
      setItemPts(it.key, o[0], o[1], [cq.qx, cq.qy]);
      return;
    }
    if (ev.index === 'body') {
      const ls = localOf(node, ev.start);
      let dx = lp[0] - ls[0], dy = lp[1] - ls[1];
      if (ev.shift) { if (Math.abs(dx) >= Math.abs(dy)) dy = 0; else dx = 0; }
      moveItem(it, o, dx, dy);
      return;
    }
    let x = clampN(lp[0], 0, node.w), y = clampN(lp[1], 0, node.h);
    const other = o[1 - ev.index];
    if (!ev.alt) { // imán a bordes, centro y al otro extremo; Alt = libre
      const tx = [0, node.w / 2, node.w, other[0]].find(v => Math.abs(x - v) < ev.thr);
      const ty = [0, node.h / 2, node.h, other[1]].find(v => Math.abs(y - v) < ev.thr);
      if (tx != null) x = tx;
      if (ty != null) y = ty;
    }
    if (ev.shift) { if (Math.abs(x - other[0]) >= Math.abs(y - other[1])) y = other[1]; else x = other[0]; }
    setItemPts(ev.id, ...(ev.index === 0 ? [[x, y], other] : [other, [x, y]]));
  };
  // Ajuste fino con flechas / botones: dx, dy en mm sobre el plano (y hacia abajo).
  const nudge = (dx, dy) => {
    if (selItem && netPanelNode) {
      const l = localOf(netPanelNode, [dx, dy], true);
      moveItem(selItem, selItem.p, l[0], l[1]);
    } else if (netPanel) {
      const info = shiftInfo(netPanel.id);
      if (info) shiftPanel(netPanel.id, (netPanel.shift || 0) + dx * info.dir[0] + dy * info.dir[1]);
    }
  };
  const delItem = it => {
    setSelLine(null); setSelLineKey(null);
    patchCustom(cc => it.src === 'line' ? deleteNetLine(cc, it.id)
      : normalizeCustom({ ...cc, panels: cc.panels.map(p => p.id !== netPanel.id ? p : it.src === 'slit' ? { ...p, slits: p.slits.filter((_, i) => i !== it.i) } : { ...p, folds: p.folds.filter((_, i) => i !== it.i) }) }));
  };
  // Clic en una línea del plano: la elige y muestra la barra flotante de tipo.
  const onLinePick = l => {
    setSelLineKey(l.id);
    if (l.panelId) setNetSel(l.panelId);
    else {
      const it = lineItems.find(x => x.key === l.id);
      if (it) setSelLine(it.key);
    }
  };
  // Quitar (Supr/Retroceso): 'none' en bisagras y bordes; borrar las líneas añadidas a mano.
  const removeLine = key => {
    const it = lineItems.find(x => x.key === key);
    if (it) { delItem(it); return; }
    const tg = lineTargets.find(x => x.id === key);
    if (!tg) return;
    setSelLineKey(null);
    patchCustom(cc => setEdgeType(cc, tg.panelId, tg.key, 'none'));
  };
  // Barra flotante: reutiliza setEdgeType para bisagras/bordes y updateNetLine para las líneas libres.
  const setLineType = (key, kind) => {
    const it = lineItems.find(x => x.key === key);
    if (it) {
      if (it.src === 'line') { patchCustom(cc => updateNetLine(cc, it.id, { kind })); return; }
      if (kind === 'none') { delItem(it); return; }
      // Ranura o pliegue de la cara → línea libre editable con el mismo trazado.
      const next = addNetLine(c, netPanel.id, kind);
      const added = next.lines[next.lines.length - 1];
      const withPts = updateNetLine(next, added.id, { x1: it.p[0][0], y1: it.p[0][1], x2: it.p[1][0], y2: it.p[1][1], w: it.w || 0, round: it.round,
        ...(it.q ? { qx: it.q[0], qy: it.q[1] } : {}) });
      patchCustom(() => normalizeCustom({ ...withPts, panels: withPts.panels.map(p => p.id !== netPanel.id ? p
        : it.src === 'slit' ? { ...p, slits: p.slits.filter((_, i) => i !== it.i) } : { ...p, folds: p.folds.filter((_, i) => i !== it.i) }) }));
      setSelLine(added.id); setSelLineKey(added.id);
      return;
    }
    const tg = lineTargets.find(x => x.id === key);
    if (tg) patchCustom(cc => setEdgeType(cc, tg.panelId, tg.key, kind));
  };
  const nudgeRef = useRef(null);
  nudgeRef.current = nudge;
  const selLineRef = useRef(null);
  selLineRef.current = selLine;
  const selLineKeyRef = useRef(null);
  selLineKeyRef.current = selLineKey;
  const stepRef = useRef(1);
  stepRef.current = step;
  useEffect(() => setSelLine(null), [netSel]);
  // Flechas: mueven la línea o cara seleccionada (paso elegido; Shift ×10; Ctrl ×0,1). Esc deselecciona la línea.
  useEffect(() => {
    const kd = e => {
      if (store.get().view !== 'designer') return;
      const tag = (document.activeElement || {}).tagName;
      if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return;
      if (e.key === 'Escape') { setSelLine(null); setSelLineKey(null); setArmed(null); return; }
      const mod = e.metaKey || e.ctrlKey;
      const low = e.key.length === 1 ? e.key.toLowerCase() : e.key;
      if (mod) {
        if (low === 'z') { e.preventDefault(); if (e.shiftKey) store.redo(); else store.undo(); return; }
        if (low === 'y') { e.preventDefault(); store.redo(); return; }
        if (low === 'd') { e.preventDefault(); if (opsRef.current.netPanel) opsRef.current.duplicatePanel(); return; }
        if (low === 'c') { e.preventDefault(); opsRef.current.copySel(); return; }
        if (low === 'v') { e.preventDefault(); opsRef.current.pasteSel(e.shiftKey); return; }
        if (e.key === '0') { e.preventDefault(); store.set(st => ({ fitNonce: st.fitNonce + 1 })); return; }
        if (e.key === '=' || e.key === '+' || e.key === '-') {
          e.preventDefault();
          const f = e.key === '-' ? 1 / 1.25 : 1.25;
          store.set(st => { const k2 = Math.min(40, Math.max(0.05, st.k * f)), rf = k2 / st.k, cx = window.innerWidth / 2, cy = window.innerHeight / 2; return { k: k2, tx: cx - (cx - st.tx) * rf, ty: cy - (cy - st.ty) * rf }; });
          return;
        }
      }
      if (e.key === 'Delete' || e.key === 'Backspace') {
        const lineKey = selLineKeyRef.current || selLineRef.current;
        if (lineKey) { e.preventDefault(); opsRef.current.removeLine(lineKey); return; }
        if (opsRef.current.netPanel && !opsRef.current.noDelete) { e.preventDefault(); opsRef.current.removePanel(opsRef.current.netPanel.id); }
        return;
      }
      if (low === 'm' && !mod && opsRef.current.netPanel) { e.preventDefault(); opsRef.current.mirrorPanel(); return; }
      const dir = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
      if (!dir) return;
      e.preventDefault();
      const k = stepRef.current * (e.shiftKey ? 10 : e.ctrlKey || e.metaKey ? 0.1 : 1);
      nudgeRef.current(dir[0] * k, dir[1] * k);
    };
    window.addEventListener('keydown', kd);
    return () => window.removeEventListener('keydown', kd);
  }, []);
  const resizePanel = (id, which, v) => patchCustom(cc => {
    const p = cc.panels.find(x => x.id === id);
    if (!p) return cc;
    v = r1(v);
    if (which === 'h') return updateNetPanel(cc, id, { h: v });
    const patch = { w: v, fit: undefined }; // ancho fijado a mano: deja de seguir el borde
    if (p.parent) {
      // Mantiene fijo el lado opuesto: compensa el desplazamiento según cómo reparte el layout el borde.
      const dw = v - p.w, lowMoves = (which === 'wl') === (p.edge === 'far' || p.edge === 'xmin' || /^e\d+$/.test(p.edge));
      const base = p.shift || 0;
      patch.shift = Math.round((p.align === 'start' ? base - (lowMoves ? dw : 0)
        : p.align === 'end' ? base + (lowMoves ? 0 : dw)
          : base + (lowMoves ? -dw / 2 : dw / 2)) * 100) / 100;
    }
    return updateNetPanel(cc, id, patch);
  });

  const changeParentEdge = edge => {
    if (!netPanel || !netPanel.parent) return;
    if (!edgeFree(c, netPanel.parent, edge, netPanel.id)) { notify(t('Ese borde ya está ocupado. Elige otro borde o elimina la cara que lo ocupa.')); return; }
    setPanel({ edge });
  };

  const runExport = async fn => { try { await fn(); } catch (e) { notifyError(e); } };

  const startOwnBox = async () => {
    if (!(await ask(t('¿Crear una caja propia desde cero? La plantilla actual dejará de estar activa.')))) return;
    store.set(st => {
      const next = { ...st, tpl: 'custom' };
      return {
        tpl: 'custom', fitNonce: st.fitNonce + 1,
        layers: reflowLayersToContainers(st.layers, geomOf(st, m.t), geomOf(next, m.t))
      };
    });
  };

  if (s.tpl === 'wrap') {
    return (
      <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', background: '#f0ebe0', fontSize: 13, color: '#6d6557' }}>
        {t('Abriendo la Envolvente como red editable…')}
      </div>
    );
  }

  // Plantilla de la biblioteca: se abre sola como red editable tras confirmar; si se rechaza, queda esta tarjeta.
  if (s.tpl !== 'custom') {
    return (
      <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', background: '#f0ebe0', padding: 30 }}>
        <div style={{ maxWidth: 560, background: '#fdfcf7', border: '1px solid #ded5c4', borderRadius: 12, padding: '26px 30px' }}>
          <div style={{ fontSize: 10.5, letterSpacing: '0.18em', color: '#8a8071', fontWeight: 700, marginBottom: 8 }}>{t('CONSTRUCTOR DE CAJAS PROPIAS')}</div>
          <h2 style={{ margin: '0 0 10px', fontSize: 20, color: '#211d18' }}>{t('Estás trabajando con «{name}»', { name: tplName })}</h2>
          <p style={{ margin: '0 0 16px', fontSize: 13, lineHeight: 1.7, color: '#5c554a' }}>
            {t('Puedes abrir esta plantilla en «Mi caja» como red avanzada: cada cara, solapa y pestaña pasa a ser editable. Las imágenes y textos de cada cara se ponen en «Diseño».')}
          </p>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button onClick={async () => { if (await askConvert()) convertTemplate(); }} style={{ ...btnSt, padding: '9px 16px', border: '1px solid #9a5b1f', background: '#9a5b1f', color: '#fff', fontWeight: 700, fontSize: 13 }}>{t('Editar en Mi caja')}</button>
            <button onClick={() => store.set({ view: 'design' })} style={{ ...btnSt, padding: '9px 16px', fontSize: 13 }}>{t('Ir a Diseño')}</button>
            <button onClick={() => store.set({ view: 'structure' })} style={{ ...btnSt, padding: '9px 16px', fontSize: 13 }}>{t('Volver a Estructura')}</button>
            <button onClick={startOwnBox} style={{ ...btnSt, padding: '9px 16px', fontSize: 13, color: '#8a8071' }}>{t('Crear una caja propia desde cero')}</button>
          </div>
          {declined && <div style={{ marginTop: 14, fontSize: 11, color: '#8a8071', lineHeight: 1.6 }}>{t('No se ha cambiado nada: tu plantilla sigue activa.')}</div>}
        </div>
      </div>
    );
  }

  const modeBtn = (id, label) => (
    <button onClick={() => switchMode(id)} style={{
      ...btnSt, flex: 1, padding: '7px 0',
      background: c.mode === id ? '#211d18' : '#fff',
      color: c.mode === id ? '#fff' : '#5c554a',
      border: '1px solid ' + (c.mode === id ? '#211d18' : '#d8d0c2'),
      fontWeight: c.mode === id ? 700 : 400
    }}>{label}</button>
  );
  const nameOf = (list, id) => t((list.find(o => o.id === id) || {}).name || '');
  const noDelete = !netPanel || (lay.roots.length === 1 && !netPanel.parent);
  opsRef.current = { netPanel, noDelete, duplicatePanel, removePanel, mirrorPanel, pastePanel, copySel, pasteSel, removeLine };

  return (<>
    <div style={{ width: 286, flex: 'none', background: '#faf7f0', borderRight: '1px solid #ded5c4', overflowY: 'auto' }}>
      <div style={{ position: 'sticky', top: 0, zIndex: 2, display: 'flex', gap: 6, alignItems: 'center', padding: '8px 14px', background: '#faf7f0', borderBottom: '1px solid #e7e0d4' }}>
        <button onClick={() => store.undo()} disabled={!histPastN} title={t('Deshacer (Ctrl+Z)')} style={{ ...btnSt, flex: 1, padding: '5px 0', opacity: histPastN ? 1 : 0.4 }}>{t('↶ Deshacer')}</button>
        <button onClick={() => store.redo()} disabled={!histFutureN} title={t('Rehacer (Ctrl+Shift+Z / Ctrl+Y)')} style={{ ...btnSt, flex: 1, padding: '5px 0', opacity: histFutureN ? 1 : 0.4 }}>{t('↷ Rehacer')}</button>
        <span style={{ fontFamily: "'JetBrains Mono',monospace", fontSize: 10, color: '#a59a85' }}>{histPastN}</span>
      </div>
      <Block>
        <ST>{t('Modo de diseño')}</ST>
        <div style={{ display: 'flex', gap: 6 }}>
          {modeBtn('box', t('Caja rápida'))}
          {modeBtn('net', t('Red avanzada'))}
        </div>
        <div style={{ ...hint, marginTop: 7 }}>
          {isNet
            ? t('Editor libre: añade, quita y mueve caras, solapas y piezas independientes.')
            : t('Caja paramétrica: cuatro paredes, tapa, solapas y pestañas automáticas.')}
        </div>
      </Block>

      <Block>
        <ST>{t('Empezar desde cero')}</ST>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4,1fr)', gap: 4 }}>
          {BUILDER_SHAPES.filter(d => d.kind === 'face').map(d => (
            <button key={d.id} onClick={() => newFromScratch(d.id)} title={t('Base: {name}', { name: t(d.name) })} style={{ ...btnSt, padding: '4px 2px 3px' }}>
              <svg viewBox="0 0 30 30" width="100%" height="24" aria-hidden="true"><path d={paletteThumb(d)} fill="#f3eee2" stroke="#211d18" strokeWidth="1.1" strokeLinejoin="round" /></svg>
              <div style={{ fontSize: 9.5, color: '#5c554a', lineHeight: 1.2, whiteSpace: 'normal' }}>{t(d.name)}</div>
            </button>
          ))}
        </div>
        <div style={{ ...hint, marginTop: 7 }}>{t('Elige la forma de la base y después pega caras y solapas en sus bordes.')}</div>
      </Block>

      {isNet && (
        <Block>
          <ST>{t('Formas y solapas')}</ST>
          <ShapePalette armed={armed} active={palShape} onArm={armShape} />
          <div style={{ ...hint, marginTop: 8, lineHeight: 1.6 }}>
            {armed === '@paste' || armed === '@pasteM'
              ? t('Pegar: haz clic en un borde verde del plano. Esc para salir.')
              : armed
              ? t('Herramienta activa: haz clic en un borde verde del plano para pegarla. Esc para salir.')
              : t('Arrastra una forma hasta un borde del plano y se pega sola. También puedes elegirla y usar los «+» de la cara seleccionada. Las solapas se recortan en inglete para no pisarse en las esquinas.')}
          </div>
        </Block>
      )}

      {!isNet && (<>
        <Block>
          <ST>{t('Empezar una caja')}</ST>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 7 }}>
            {CUSTOM_PRESETS.map(p => (
              <div key={p.id} onClick={() => usePreset(p.id)}
                style={{ cursor: 'pointer', border: '1px solid #e2dac9', background: '#fff', borderRadius: 6, padding: '8px 9px' }}>
                <div style={{ fontSize: 12, fontWeight: 700, color: '#3d3830' }}>{t(p.name)}</div>
                <div style={{ fontSize: 10, color: '#8a8071', marginTop: 2 }}>{t(p.sub)}</div>
              </div>
            ))}
          </div>
          <button onClick={() => switchMode('net')} style={{ ...btnSt, width: '100%', marginTop: 9, padding: '8px 0', border: '1px solid #9a5b1f', color: '#9a5b1f', fontWeight: 700 }}>{t('Convertir en red editable')}</button>
        </Block>
        <Block>
          <ST>{t('Medidas interiores · cm')}</ST>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 7 }}>
            <CmField label={t('Largo L')} mm={s.L} min={20} max={3000} onChange={v => setDim('L', v)} />
            <CmField label={t('Ancho W')} mm={s.W} min={15} max={3000} onChange={v => setDim('W', v)} />
            <CmField label={t('Alto H')} mm={s.H} min={15} max={3000} onChange={v => setDim('H', v)} />
          </div>
          <div style={{ ...hint, marginTop: 7 }}>{t('L y W forman el fondo. H es la altura base de las cuatro paredes.')}</div>
        </Block>
        <Block>
          <ST>{t('Construcción')}</ST>
          <div style={lbl}>{t('Cierre superior')}</div>
          <select value={c.build} onChange={e => patchCustom(cc => ({ ...cc, build: e.target.value }))} style={{ ...selectSt, marginBottom: 8 }}>
            {BUILD_OPTIONS.map(o => <option key={o.id} value={o.id}>{t(o.name)}</option>)}
          </select>
          {c.build !== 'open' && c.build !== 'dust' && (<>
            <div style={lbl}>{t('Cara que lleva la tapa')}</div>
            <select value={c.lidWall} onChange={e => patchCustom(cc => ({ ...cc, lidWall: e.target.value }))} style={{ ...selectSt, marginBottom: 8 }}>
              {LID_WALL_OPTIONS.map(o => <option key={o.id} value={o.id}>{t(o.name)}</option>)}
            </select>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 7, marginBottom: 8 }}>
              <MmField label={t('Profundidad tapa')} mm={c.lidDepth} min={0} max={1200} step={1} onChange={v => patchCustom(cc => ({ ...cc, lidDepth: v }))} />
              <div style={{ fontSize: 10, color: '#a59a85', display: 'flex', alignItems: 'flex-end', paddingBottom: 7 }}>{t('0 = automática')}</div>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 7, marginBottom: 8 }}>
              <MmField label={t('Lengüeta')} mm={c.tongue} min={2} max={120} step={0.5} onChange={v => patchCustom(cc => ({ ...cc, tongue: v }))} />
              <MmField label={t('Solapa polvo')} mm={c.dust} min={2} max={120} step={0.5} onChange={v => patchCustom(cc => ({ ...cc, dust: v }))} />
            </div>
            <ToggleRow label={t('Incluir solapas guardapolvo')} on={c.dustOn !== false} onClick={() => patchCustom(cc => ({ ...cc, dustOn: cc.dustOn === false }))} />
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 7 }}>
              <div>
                <div style={lbl}>{t('Silueta tapa')}</div>
                <select value={c.lidShape} onChange={e => patchCustom(cc => ({ ...cc, lidShape: e.target.value }))} style={selectSt}>
                  {SHAPE_OPTIONS.map(o => <option key={o.id} value={o.id}>{t(o.name)}</option>)}
                </select>
              </div>
              <MmField label={t('Radio/chaflán')} mm={c.lidCorner} min={0} max={200} step={0.5} onChange={v => patchCustom(cc => ({ ...cc, lidCorner: v }))} />
            </div>
          </>)}
          <div style={{ height: 1, background: '#e7e0d4', margin: '10px 0' }} />
          <ToggleRow label={t('Pestañas de esquina')} on={c.cornerTabs} onClick={() => patchCustom(cc => ({ ...cc, cornerTabs: !cc.cornerTabs }))} />
          {c.cornerTabs && <MmField label={t('Profundidad pestaña')} mm={c.tabDepth} min={2} max={120} step={0.5} onChange={v => patchCustom(cc => ({ ...cc, tabDepth: v }))} />}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 7, marginTop: 8 }}>
            <div>
              <div style={lbl}>{t('Silueta del fondo')}</div>
              <select value={c.baseShape} onChange={e => patchCustom(cc => ({ ...cc, baseShape: e.target.value }))} style={selectSt}>
                {SHAPE_OPTIONS.map(o => <option key={o.id} value={o.id}>{t(o.name)}</option>)}
              </select>
            </div>
            <MmField label={t('Radio/chaflán')} mm={c.baseCorner} min={0} max={200} step={0.5} onChange={v => patchCustom(cc => ({ ...cc, baseCorner: v }))} />
          </div>
        </Block>
      </>)}

      {isNet && (<>
        <Block>
          <ST>{t('Redes de ejemplo')}</ST>
          <div style={{ display: 'grid', gap: 7 }}>
            {NET_PRESETS.map(p => (
              <div key={p.id} onClick={() => useNetPreset(p.id)}
                style={{ cursor: 'pointer', border: '1px solid #e2dac9', background: '#fff', borderRadius: 6, padding: '8px 9px' }}>
                <div style={{ fontSize: 12, fontWeight: 700, color: '#3d3830' }}>{t(p.name)}</div>
                <div style={{ fontSize: 10, color: '#8a8071', marginTop: 2 }}>{t(p.sub)}</div>
              </div>
            ))}
          </div>
          <button onClick={addRoot} style={{ ...btnSt, width: '100%', marginTop: 9, padding: '8px 0', border: '1px solid #9a5b1f', color: '#9a5b1f', fontWeight: 700 }}>{t('+ Añadir pieza independiente')}</button>
          <button onClick={() => switchMode('box')} style={{ ...btnSt, width: '100%', marginTop: 7, padding: '7px 0' }}>{t('Volver a caja rápida')}</button>
          <button onClick={regenerateNet} style={{ ...btnSt, width: '100%', marginTop: 7, padding: '7px 0', fontSize: 11, color: '#8a8071' }}>{t('Regenerar desde caja rápida')}</button>
          {lay.roots.length === 2 && (
            <ToggleRow label={t('Montar las 2 piezas en 3D')} on={c.joinPreview} onClick={() => patchCustom(cc => ({ ...cc, joinPreview: !cc.joinPreview }))} />
          )}
          <div style={{ ...hint, marginTop: 9, lineHeight: 1.6 }}>
            {t('En 3D puedes ver las piezas separadas para revisar el corte o montadas: la segunda pieza se coloca encima y pliega sus paredes hacia abajo.')}
          </div>
        </Block>
        {c.wrapStyle && (
          <Block>
            <ST>{t('Medidas de la envolvente · cm')}</ST>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 7, marginBottom: 7 }}>
              <CmField label={t('Trasera L')} mm={s.L} min={20} max={3000} onChange={v => store.set({ L: v })} />
              <CmField label={t('Fondo W')} mm={s.W} min={10} max={1000} onChange={v => store.set({ W: v })} />
              <CmField label={t('Alto H')} mm={s.H} min={20} max={3000} onChange={v => store.set({ H: v })} />
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 7, marginBottom: 7 }}>
              <CmField label={t('Cara exterior')} mm={s.wrap?.outer || 0} min={0} max={800} onChange={v => setWrapParam('outer', v)} />
              <CmField label={t('Cara interior')} mm={s.wrap?.inner || 0} min={0} max={800} onChange={v => setWrapParam('inner', v)} />
              <CmField label={t('Solapa')} mm={s.wrap?.flap || 0} min={0} max={300} onChange={v => setWrapParam('flap', v)} />
              <MmField label={t('Pestaña lateral')} mm={s.wrap?.sideTab || 0} min={0} max={80} onChange={v => setWrapParam('sideTab', v)} />
              <MmField label={t('Pestaña frontal')} mm={s.wrap?.tab || 15} min={3} max={60} onChange={v => setWrapParam('tab', v)} />
              <MmField label={t('Ranura')} mm={s.wrap?.slot || 55} min={3} max={120} onChange={v => setWrapParam('slot', v)} />
              <MmField label={t('Ancho ranura')} mm={s.wrap?.slotW || 1.5} min={0} max={10} step={0.1} onChange={v => setWrapParam('slotW', v)} />
            </div>
            <button onClick={regenerateWrap} style={{ ...btnSt, width: '100%', padding: '8px 0', border: '1px solid #9a5b1f', color: '#9a5b1f', fontWeight: 700 }}>{t('Aplicar medidas y regenerar red')}</button>
            <div style={{ ...hint, marginTop: 7 }}>{t('Regenerar sustituye las caras por la red base de la Envolvente. Para retoques finos, edita cada cara en «Red de caras».')}</div>
          </Block>
        )}
        <Block>
          <ST>{t('Reglas de red')}</ST>
          <div style={{ fontSize: 10.5, color: '#6d6557', lineHeight: 1.7 }}>
            {[
              'Cada cara hija se une a un borde libre de su madre.',
              'El borde de bisagra no se corta: se marca como pliegue.',
              'Varias raíces = varias piezas en el mismo archivo.',
              'El ángulo de plegado permite cajas inclinadas o formas raras.',
              'Puedes quitar cualquier solapa o pestaña sin tocar el resto.'
            ].map(k => <div key={k}>• {t(k)}</div>)}
          </div>
        </Block>
      </>)}

      <Block>
        <ST>{t('Plantilla de referencia')}</ST>
        <input ref={refInput} type="file" accept=".dxf,.svg,.png,.jpg,.jpeg,.webp,image/svg+xml,image/png,image/jpeg" style={{ display: 'none' }}
          onChange={async e => { const f = e.target.files && e.target.files[0]; e.target.value = ''; if (f) await loadRef(f); }} />
        <button onClick={() => refInput.current && refInput.current.click()} style={{ ...btnSt, width: '100%', padding: '7px 0', border: '1px solid #1c6ee0', color: '#1c6ee0', fontWeight: 700 }}>
          {bref ? t('Cambiar plantilla…') : t('Cargar plantilla (DXF, SVG, PNG, JPG)')}
        </button>
        {bref ? (<>
          <div style={{ fontSize: 10.5, color: '#5c554a', margin: '7px 0 6px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={bref.name}>{bref.name} · {fmtMm(bref.w)} × {fmtMm(bref.h)} · {Math.round(bref.w / (bref.w0 || bref.w) * 100)}%</div>
          <ToggleRow label={t('Mostrar')} on={bref.visible !== false} onClick={() => setRef({ visible: bref.visible === false })} />
          <ToggleRow label={t('Bloquear')} on={!!bref.locked} onClick={() => { setRef({ locked: !bref.locked }); setRefEdit(false); }} />
          <ToggleRow label={t('Ajustar en el plano (mover / escalar)')} on={refEdit && !bref.locked} onClick={() => !bref.locked && setRefEdit(v => !v)} />
          <div style={lbl}>{t('Opacidad')} · {Math.round(bref.opacity * 100)}%</div>
          <input type="range" min="0.05" max="1" step="0.05" value={bref.opacity} aria-label={t('Opacidad')} onChange={e => setRef({ opacity: +e.target.value })} style={{ width: '100%', accentColor: '#1c6ee0', marginBottom: 6 }} />
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6, marginBottom: 6 }}>
            <MmField label="X" mm={bref.x} min={-5000} max={5000} step={0.5} onChange={v => setRef({ x: v })} />
            <MmField label="Y" mm={bref.y} min={-5000} max={5000} step={0.5} onChange={v => setRef({ y: v })} />
            <MmField label={t('Ancho')} mm={bref.w} min={1} max={10000} step={0.5} onChange={v => setRef({ w: v, h: bref.h * v / bref.w })} />
            <MmField label={t('Escala %')} mm={Math.round(bref.w / (bref.w0 || bref.w) * 1000) / 10} min={1} max={2000} step={1} onChange={v => setRef({ w: (bref.w0 || bref.w) * v / 100, h: (bref.h0 || bref.h) * v / 100 })} />
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 5 }}>
            <button onClick={() => setRef({ w: bref.w0 || bref.w, h: bref.h0 || bref.h })} title={t('Tamaño real del archivo (DXF/SVG en mm; imágenes a 96 ppp)')} style={{ ...btnSt, padding: '5px 0', fontSize: 10.5 }}>1:1</button>
            <button onClick={() => { const b = g.sbb; setRef({ x: (b[0] + b[2]) / 2 - bref.w / 2, y: (b[1] + b[3]) / 2 - bref.h / 2 }); }} style={{ ...btnSt, padding: '5px 0', fontSize: 10.5 }}>{t('Centrar')}</button>
            <button onClick={() => { store.set({ builderRef: null }); setRefEdit(false); }} style={{ ...btnSt, padding: '5px 0', fontSize: 10.5, color: '#c0492b' }}>{t('Quitar')}</button>
          </div>
        </>) : <div style={{ ...hint, marginTop: 7 }}>{t('Pon un troquel o un dibujo debajo de la red para calcar encima. Se guarda con el proyecto y no sale en el corte ni en la impresión.')}</div>}
      </Block>

      <Block>
        <ST>{t('Material')}</ST>
        <select value={s.matId} onChange={e => setMaterial(e.target.value)} style={selectSt}>
          {MATS.map(mm => <option key={mm.id} value={mm.id}>{mm.name}</option>)}
        </select>
        <div style={{ fontSize: 11, color: '#8a8071', marginTop: 7 }}>{t('Espesor t =')} <b style={{ color: '#9a5b1f', fontFamily: "'JetBrains Mono',monospace" }}>{fmtMm(m.t)}</b> · {m.note}</div>
      </Block>

      <Block>
        <ST>{t('Preparación láser')}</ST>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 7, marginBottom: 8 }}>
          <MmField label={t('Kerf')} mm={c.kerf} min={0} max={1} step={0.01} onChange={v => patchCustom(cc => ({ ...cc, kerf: v }))} />
          <MmField label={t('Margen')} mm={c.margin} min={0} max={100} step={1} onChange={v => patchCustom(cc => ({ ...cc, margin: v }))} />
        </div>
        <div style={lbl}>{t('Placa / cama')}</div>
        <select value={c.sheet} onChange={e => patchCustom(cc => ({ ...cc, sheet: e.target.value }))} style={{ ...selectSt, marginBottom: 8 }}>
          {SHEETS.map(x => <option key={x.id} value={x.id}>{t(x.name)}</option>)}
        </select>
        {c.sheet === 'custom' && (
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 7, marginBottom: 8 }}>
            <CmField label={t('Ancho')} mm={c.sheetCustom.w} min={50} max={5000} step={0.5} onChange={v => patchCustom(cc => ({ ...cc, sheetCustom: { ...cc.sheetCustom, w: v } }))} />
            <CmField label={t('Alto')} mm={c.sheetCustom.h} min={50} max={5000} step={0.5} onChange={v => patchCustom(cc => ({ ...cc, sheetCustom: { ...cc.sheetCustom, h: v } }))} />
          </div>
        )}
        <ToggleRow label={t('Mostrar contorno de placa')} on={c.showPage} onClick={() => patchCustom(cc => ({ ...cc, showPage: !cc.showPage }))} />
        <div style={{ marginTop: 8, fontSize: 10.5, lineHeight: 1.6, color: '#a59a85' }}>{t('El SVG sale a escala 1:1 en mm. El kerf se guarda como dato de máquina para compensarlo en LightBurn / RDWorks.')}</div>
      </Block>
      <div style={{ padding: 14 }}>
        <Note><b style={{ color: '#211d18' }}>{t('Regla de oro')}</b><br />{t('Las medidas que escribes son interiores. La caja compensa el espesor del material en los pliegues y el 3D se arma con esa misma geometría.')}</Note>
      </div>
    </div>

    <SheetCanvas view="structure" g={g}
      highlight={isNet ? netSel : null}
      onPanelClick={isNet ? (panelId) => { setNetSel(panelId); setSelLine(null); setSelLineKey(null); } : undefined}
      extraLines={isNet ? lineWorld : undefined}
      selLineId={selLine}
      lineTargets={isNet && !armed ? lineTargets : undefined}
      selLineKey={selLineKey}
      onLinePick={isNet ? onLinePick : undefined}
      onLineType={isNet ? setLineType : undefined}
      onLineDrag={isNet ? onLineDrag : undefined}
      panelShiftInfo={isNet ? shiftInfo : undefined}
      onPanelShift={isNet ? shiftPanel : undefined}
      selFrame={isNet ? selFrame : undefined}
      onPanelResize={isNet ? resizePanel : undefined}
      edgeTargets={isNet ? edgeTargets : undefined}
      armedShape={isNet ? armed : null}
      onEdgePick={isNet ? (tg => { if (armed === '@paste' || armed === '@pasteM') { pasteAt(tg.panelId, tg.edge, armed === '@pasteM'); setArmed(null); } else attachAt(tg, armed || palShape); }) : undefined}
      onShapeDrop={isNet ? dropShape : undefined}
      refLayer={bref} refEdit={refEdit} onRefChange={setRef}
      vertexEdit={vertexEdit}
      drawTool={drawTool}
      tabIds={isNet ? c.panels.filter(p => p.tab).map(p => p.id) : undefined}
      sideHighlight={hoverSide && netPanelNode ? [mapLocal(netPanelNode, ...hoverSide.a), mapLocal(netPanelNode, ...hoverSide.b)] : null} />

    <div style={{ width: 344, flex: 'none', background: '#faf7f0', borderLeft: '1px solid #ded5c4', overflowY: 'auto' }}>
      <Block style={{ padding: 12 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 7 }}>
          <ST style={{ marginBottom: 0 }}>{t('Vista 3D en vivo')}</ST>
          <span style={{ fontFamily: "'JetBrains Mono',monospace", fontSize: 11, color: '#9a5b1f' }}>{Math.round(fold)}%</span>
        </div>
        <div style={{ position: 'relative', height: 280, borderRadius: 8, overflow: 'hidden', background: 'radial-gradient(ellipse at 50% 40%, #efe9db 0%, #ddd4c0 68%, #cfc4ab 100%)', border: '1px solid #ded5c4' }}>
          <BoxPreview s={previewS} m={m} context={preview} engineRef={engRef} onPanelSelect={isNet ? (panelId) => setNetSel(panelId) : undefined} />
        </div>
        <input type="range" min="0" max="100" value={fold} aria-label={t('Plegado 3D')} onChange={e => setFold(+e.target.value)} style={{ width: '100%', accentColor: '#9a5b1f', margin: '9px 0 0' }} />
        <div style={{ display: 'flex', gap: 7, marginTop: 7 }}>
          <button onClick={() => store.set({ view: 'three' })} style={{ ...btnSt, flex: 1, padding: '7px 0' }}>{t('Abrir en 3D')}</button>
          <button onClick={() => setFold(0)} style={{ ...btnSt, flex: 1, padding: '7px 0' }}>{t('Desplegar')}</button>
          <button onClick={() => setFold(100)} style={{ ...btnSt, flex: 1, padding: '7px 0' }}>{t('Montar')}</button>
        </div>
      </Block>

      {!isNet && (
        <Block>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 9 }}>
            <ST style={{ marginBottom: 0 }}>{t('Cara a cara')}</ST>
            <button onClick={() => setShapeAll(c.walls.front.shape, c.walls.front.corner)} title={t('Copiar forma de la cara frontal a las cuatro paredes')} style={{ ...btnSt, padding: '3px 8px', fontSize: 10.5 }}>{t('Copiar forma')}</button>
          </div>
          <div style={{ display: 'grid', gap: 7 }}>
            {WALL_IDS.map(id => {
              const w = c.walls[id];
              const h = wallH(id);
              return (
                <div key={id} style={{ border: '1px solid #e7e0d4', borderRadius: 7, background: '#fff', padding: '8px 9px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 }}>
                    <b style={{ fontSize: 12 }}>{t(WALL_NAMES[id])}</b>
                    <button onClick={() => setWall(id, { h: 0 })} title={t('Usar la altura H general')} style={{ border: 'none', background: w.h > 0 ? '#f7efe2' : '#efe9dc', color: w.h > 0 ? '#9a5b1f' : '#8a8071', borderRadius: 4, cursor: 'pointer', fontSize: 10, padding: '2px 6px' }}>{w.h > 0 ? t('Auto H') : t('Auto ✓')}</button>
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1.25fr', gap: 7 }}>
                    <CmField label={t('Alto')} mm={h} min={1} max={300} step={0.1} onChange={v => setWall(id, { h: v })} />
                    <div>
                      <div style={lbl}>{t('Silueta')}</div>
                      <select value={w.shape} onChange={e => setWall(id, { shape: e.target.value })} style={selectSt}>
                        {SHAPE_OPTIONS.map(o => <option key={o.id} value={o.id}>{t(o.name)}</option>)}
                      </select>
                    </div>
                  </div>
                  {w.shape !== 'rect' && <div style={{ marginTop: 6 }}><MmField label={t('Radio / chaflán')} mm={w.corner} min={0} max={200} step={0.5} onChange={v => setWall(id, { corner: v })} /></div>}
                </div>
              );
            })}
          </div>
          <div style={{ marginTop: 9 }}>
            <div style={lbl}>{t('Cara principal (C)')}</div>
            <select value={c.heroWall} onChange={e => patchCustom(cc => ({ ...cc, heroWall: e.target.value }))} style={selectSt}>
              {LID_WALL_OPTIONS.map(o => <option key={o.id} value={o.id}>{t(o.name)}</option>)}
            </select>
          </div>
          <div style={{ ...hint, marginTop: 9, lineHeight: 1.6 }}>{t('Para añadir o quitar solapas concretas, pasa a «Red avanzada». Ahí cada cara y cada pestaña es una pieza editable.')}</div>
        </Block>
      )}

      {isNet && (
        <Block>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 9 }}>
            <ST style={{ marginBottom: 0 }}>{t('Red de caras')}</ST>
            <span style={{ fontFamily: "'JetBrains Mono',monospace", fontSize: 10.5, color: '#8a8071' }}>{t('{r} pieza(s) · {n} cara(s)', { r: lay.roots.length, n: lay.nodes.length })}</span>
          </div>
          <div style={{ display: 'grid', gap: 4, maxHeight: 270, overflowY: 'auto', paddingRight: 2 }}>
            {netRows.map(({ n, depth }) => (
              <div key={n.id} onClick={() => setNetSel(n.id)}
                style={{
                  display: 'flex', alignItems: 'center', gap: 6, minWidth: 0,
                  padding: '5px 7px', paddingLeft: 7 + depth * 13, borderRadius: 5, cursor: 'pointer',
                  border: '1px solid ' + (netSel === n.id ? '#9a5b1f' : '#e7e0d4'),
                  background: netSel === n.id ? '#f7efe2' : '#fff'
                }}>
                <span style={{ width: 12, flex: 'none', textAlign: 'center', color: n.role === 'hero' ? '#C9A227' : '#d8d0c2', fontSize: 11 }}>{n.role === 'hero' ? '★' : (n.parent ? '└' : '■')}</span>
                <span style={{ flex: 1, minWidth: 0, fontSize: 11.5, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{t(n.name)}</span>
                <span style={{ fontFamily: "'JetBrains Mono',monospace", fontSize: 9.5, color: '#8a8071', flex: 'none' }}>{fmtCm(n.w)}×{fmtCm(n.h)}</span>
              </div>
            ))}
          </div>
          <div style={{ display: 'flex', gap: 6, marginTop: 8 }}>
            <button onClick={addRoot} style={{ ...btnSt, flex: 1, padding: '6px 0', fontSize: 11 }}>{t('+ Pieza')}</button>
            <button onClick={() => netPanel && removePanel(netPanel.id)} disabled={noDelete} style={{ ...btnSt, flex: 1, padding: '6px 0', fontSize: 11, color: '#c0492b', opacity: noDelete ? 0.4 : 1 }}>{t('Eliminar')}</button>
          </div>
        </Block>
      )}

      {isNet && netPanel && (
        <Block>
          <ST>{t('Cara seleccionada')}</ST>
          <Tooltip.Provider delayDuration={200}>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, alignItems: 'center', marginBottom: 9 }}>
              <Tool icon={IconScissors} tip={t('Añadir línea de corte')} onClick={() => addLine('cut')} color="#C8102E" />
              <Tool icon={IconFold} tip={t('Añadir línea de pliegue')} onClick={() => addLine('crease')} color="#2E7D46" />
              <Tool icon={IconLineDashed} tip={t('Añadir línea de punteado (perforación)')} onClick={() => addLine('perf')} color="#C8102E" />
              <Tool icon={IconSeparator} tip={t('Añadir ranura')} onClick={() => addLine('slot')} color="#9a5b1f" />
              <Tool icon={IconCircle} tip={t('Añadir agujero circular')} onClick={() => addLine('hole')} color="#C8102E" />
              <Tool icon={IconVector} tip={netPanel.shape === 'poly' ? t('Forma libre activa: arrastra los vértices en el plano') : t('Convertir en forma libre (editar vértices)')} active={netPanel.shape === 'poly'} onClick={() => patchCustom(cc => toFreeForm(cc, netPanel.id, netPanelNode && netPanelNode.w))} color="#1d7a75" />
              <span style={{ width: 1, height: 20, background: '#e7e0d4', margin: '0 2px' }} />
              <Tool icon={IconFocusCentered} tip={selItem ? t('Centrar la línea en la cara') : t('Centrar la cara en su borde')}
                disabled={!selItem && !netPanel.parent}
                onClick={() => {
                  if (selItem) { const [a, b] = selItem.p; moveItem(selItem, selItem.p, netPanel.w / 2 - (a[0] + b[0]) / 2, netPanel.h / 2 - (a[1] + b[1]) / 2); }
                  else setPanel({ shift: 0 });
                }} />
              <Tool icon={IconStar} tip={t('Marcar como cara principal')} onClick={() => setPanel({ role: 'hero' })} active={netPanel.role === 'hero'} color="#C9A227" />
              <Tool icon={IconUnlink} tip={t('Hacer pieza independiente')} onClick={makeIndependent} disabled={!netPanel.parent} />
              <Tool icon={IconCopy} tip={t('Duplicar cara')} onClick={duplicatePanel} />
              <Tool icon={IconFlipHorizontal} tip={t('Espejar lengüeta')} onClick={mirrorPanel} />
              <Tool icon={IconTrash} tip={t('Eliminar cara')} onClick={() => removePanel(netPanel.id)} disabled={noDelete} color="#c0492b" />
            </div>
          </Tooltip.Provider>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, alignItems: 'center', marginBottom: 9 }}>
            <span style={{ ...lbl, marginBottom: 0 }}>{t('Portapapeles')}</span>
            {[
              [t('Copiar'), t('Copiar (Ctrl+C)'), copySel, false],
              [t('Pegar en borde…'), t('Pegar en un borde: haz clic en un borde libre del plano'), () => setArmed('@paste'), armed === '@paste'],
              [t('Pegar reflejado'), t('Pegar reflejado (Ctrl+Mayús+V)'), () => pasteSel(true), false],
              [t('Duplicar'), t('Duplicar (Ctrl+D)'), duplicatePanel, false],
              [t('Reflejar'), t('Reflejar la selección (M)'), mirrorPanel, false]
            ].map(([label, tip, fn, on]) => (
              <button key={label} title={tip} onClick={fn} style={{ ...btnSt, padding: '4px 7px', fontSize: 11, background: on ? '#f7efe2' : '#fff', borderColor: on ? '#9a5b1f' : '#d8d0c2' }}>{label}</button>
            ))}
          </div>
          <input aria-label={t('Nombre de cara')} value={netPanel.name} onChange={e => setPanel({ name: e.target.value })} style={{ ...inputSt, fontFamily: 'inherit', marginBottom: 8 }} />
          <div style={{ display: 'flex', gap: 5, alignItems: 'center', marginBottom: 8 }}>
            <IconArrowsMove size={14} color="#8a8071" style={{ flex: 'none' }} />
            <select value="" aria-label={t('Mover a otra cara')} onChange={e => { const v = e.target.value; if (v === 'root') moveToEdge(null, 'far'); else { const [pid, ed] = v.split('|'); if (pid && ed) moveToEdge(pid, ed); } }} style={{ ...selectSt, flex: 1, minWidth: 0 }}>
              <option value="">{t('Mover a otra cara…')}</option>
              {edgeTargets.filter(tg => tg.panelId !== netPanel.id).map(tg => {
                const tpn = c.panels.find(p => p.id === tg.panelId);
                const en = ['far', 'near', 'xmin', 'xmax'].includes(tg.edge) ? { far: t('Borde exterior'), near: t('Borde inferior'), xmin: t('Borde izquierdo'), xmax: t('Borde derecho') }[tg.edge] : t('Lado {n}', { n: parseInt(tg.edge.slice(1)) + 1 });
                return <option key={tg.key} value={tg.panelId + '|' + tg.edge}>{(tpn ? tpn.name : tg.panelId) + ' · ' + en + ' · ' + fmtMm(tg.len)}</option>;
              })}
              {netPanel.parent && <option value="root">{t('Hacer pieza independiente')}</option>}
            </select>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 7, marginBottom: 8 }}>
            <CmField label={t('Ancho bisagra')} mm={netPanelNode ? netPanelNode.w : netPanel.w} min={2} max={3000} step={0.01} onChange={v => setPanel({ w: v, fit: undefined })} />
            <CmField label={t('Profundidad')} mm={netPanel.h} min={2} max={3000} step={0.01} onChange={v => setPanel({ h: v })} />
          </div>
          <div style={lbl}>{t('Forma de la cara (selector de lengüetas)')}</div>
          <div style={{ marginBottom: 8 }}>
            <ShapeGrid items={FLAP_SHAPES} value={netPanel.shape} onPick={id => setPanel({ shape: id })} />
          </div>
          <div style={{ marginBottom: 8 }}>
            <MmField label={t('Radio/chaflán')} mm={netPanel.corner} min={0} max={200} step={0.5} onChange={v => setPanel({ corner: v })} />
          </div>
          {!netPanel.parent && netPanel.shape !== 'poly' && (
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 7, marginBottom: 8 }}>
              <MmField label={t('Redondeo esquina izq.')} mm={netPanel.roundL || 0} min={0} max={500} step={0.5} onChange={v => setPanel({ roundL: v })} />
              <MmField label={t('Redondeo esquina der.')} mm={netPanel.roundR || 0} min={0} max={500} step={0.5} onChange={v => setPanel({ roundR: v })} />
            </div>
          )}
          {!netPanel.parent && netPanel.shape !== 'poly' && (
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 7, marginBottom: 8 }}>
              {[['miterL', t('Inglete izq. °')], ['miterR', t('Inglete der. °')]].map(([key, label]) => (
                <div key={key}>
                  <div style={lbl}>{label}</div>
                  <input type="number" min="0" max="85" step="1" value={Math.round((netPanel[key] || 0) * 10) / 10} aria-label={label}
                    onChange={e => { const v = parseFloat(e.target.value); if (!isNaN(v)) setPanel({ [key]: Math.min(85, Math.max(0, v)) }); }} style={inputSt} />
                </div>
              ))}
            </div>
          )}
          {netPanel.parent && (
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 7, marginBottom: 8 }}>
              <div>
                <div style={lbl}>{t('Borde de unión')}</div>
                <select value={netPanel.edge} onChange={e => changeParentEdge(e.target.value)} style={selectSt}>
                  {parentEdges.map(o => <option key={o.id} value={o.id}>{edgeLabel(o)}</option>)}
                </select>
              </div>
              <div>
                <div style={lbl}>{t('Línea de la bisagra')}</div>
                <select value={netPanel.hingeType || 'crease'} onChange={e => patchCustom(cc => setEdgeType(cc, netPanel.id, 'hinge', e.target.value))} style={selectSt}>
                  {LINE_OPTS.map(o => <option key={o.id} value={o.id}>{t(o.name)}</option>)}
                </select>
              </div>
            </div>
          )}
          {netPanel.parent && (() => {
            // Plegado: sentido (V = valle, como el resto de la pieza; M = monte, al revés) y ángulo respecto de la madre.
            const rev = (() => { let v = netPanel.sign, cur = netPanel; while (v == null && cur && cur.parent) { cur = c.panels.find(p => p.id === cur.parent); v = cur && cur.sign; } return v === 1; })(), ang = netPanel.angle == null ? 90 : netPanel.angle;
            return (
              <div style={{ background: '#f0ebe0', border: '1px solid #e2dac9', borderRadius: 6, padding: 8, marginBottom: 8 }}>
                <div style={{ ...lbl, display: 'flex', justifyContent: 'space-between' }}><span>{t('Plegado en 3D')}</span><b style={{ color: '#9a5b1f', fontFamily: "'JetBrains Mono',monospace" }}>{rev ? 'M' : 'V'} {Math.round(ang)}°</b></div>
                <div style={{ display: 'flex', gap: 5, marginBottom: 6 }}>
                  {[[false, t('Hacia dentro (valle)')], [true, t('Hacia fuera (monte)')]].map(([r, lb]) => (
                    <button key={lb} onClick={() => setPanel({ sign: r ? 1 : -1 })} aria-pressed={rev === r} style={{ ...btnSt, flex: 1, padding: '5px 2px', fontSize: 10.5, background: rev === r ? '#211d18' : '#fff', color: rev === r ? '#fff' : '#3d3830' }}>{lb}</button>
                  ))}
                </div>
                <input type="range" min="0" max="180" step="1" value={ang} aria-label={t('Ángulo de plegado °')} onChange={e => setPanel({ angle: +e.target.value })} style={{ width: '100%', accentColor: '#9a5b1f' }} />
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(6,1fr)', gap: 3, marginTop: 4 }}>
                  {[0, 45, 90, 120, 135, 180].map(v => <button key={v} onClick={() => setPanel({ angle: v })} style={{ ...btnSt, padding: '3px 0', fontSize: 10, background: ang === v ? '#f7efe2' : '#fff', borderColor: ang === v ? '#9a5b1f' : '#d8d0c2' }}>{v}°</button>)}
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 6 }}>
                  <span style={{ ...lbl, marginBottom: 0, flex: 1 }}>{t('Orden de plegado')}</span>
                  <select value={netPanel.step || 0} aria-label={t('Orden de plegado')} onChange={e => setPanel({ step: +e.target.value || undefined })} style={{ ...selectSt, width: 110 }}>
                    <option value={0}>{t('Automático')}</option>
                    {Array.from({ length: 12 }, (_, i) => <option key={i} value={i + 1}>{t('Paso {n}', { n: i + 1 })}</option>)}
                  </select>
                </div>
                <div style={{ fontSize: 10, color: '#a59a85', marginTop: 5, lineHeight: 1.5 }}>{t('El ángulo es respecto de la cara madre. Usa la vista 3D y el regulador de plegado para comprobarlo; en el plano cada bisagra muestra V/M y su ángulo.')}</div>
              </div>
            );
          })()}
          <div style={{ marginBottom: 8 }}>
            <MmField label={t('Separación de capa (3D)')} mm={netPanel.zOff || 0} min={-5} max={5} step={0.05} onChange={v => setPanel({ zOff: v })} />
            <div style={{ fontSize: 10, color: '#a59a85', marginTop: 3 }}>{t('Si dos caras plegadas parpadean en 3D, sepáralas 0,2–1 mm (negativo = hacia dentro).')}</div>
            <label style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 6, fontSize: 11, color: '#3d3830', cursor: 'pointer' }}>
              <input type="checkbox" checked={!!netPanel.rest} style={{ accentColor: '#9a5b1f' }}
                onChange={e => { const on = e.target.checked; patchCustom(cc => ({ ...cc, panels: cc.panels.map(p => ({ ...p, rest: p.id === netPanel.id ? (on || undefined) : undefined })) })); }} />
              {t('Apoyar la caja sobre esta cara en 3D')}
            </label>
          </div>
          {netPanel.parent && (
            <div style={{ background: '#f4eefa', border: '1px solid #e0d3ee', borderRadius: 6, padding: 8, marginBottom: 8 }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
                <ST style={{ marginBottom: 0, color: '#7a3fb0' }}>{t('Lengüeta')}</ST>
                <label style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 10.5, color: '#5c554a', cursor: 'pointer' }}>
                  <input type="checkbox" checked={!!netPanel.tab} style={{ accentColor: '#7a3fb0' }} onChange={e => setPanel({ tab: e.target.checked || undefined })} />
                  {t('Es lengüeta (se mete por dentro)')}
                </label>
              </div>
              <div style={lbl}>{t('Formas rápidas')}</div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(6,1fr)', gap: 4, marginBottom: 8 }}>
                {TAB_PRESETS.map(pres => (
                  <button key={pres.id} title={t(pres.name)} aria-label={t(pres.name)} onClick={() => patchCustom(cc => applyTabPreset(cc, netPanel.id, pres.id, tabW))}
                    style={{ ...btnSt, padding: '3px 1px 2px' }}>
                    <svg viewBox="-2 -4 44 32" width="100%" height="24" aria-hidden="true"><path d={pres.path} fill="#efe3cc" stroke="#7a3fb0" strokeWidth="1.4" strokeLinejoin="round" /></svg>
                    <div style={{ fontSize: 8.5, color: '#5c554a', lineHeight: 1.1, whiteSpace: 'normal' }}>{t(pres.name)}</div>
                  </button>
                ))}
              </div>
              <ToggleRow label={t('Simetría (izq. = der.)')} on={tabSym} onClick={() => setTabSym(v => !v)} />
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 7, marginTop: 6 }}>
                <TabField label={t('Profundidad')} value={Math.round(netPanel.h * 100) / 100} min={2} max={3000} onChange={v => patchCustom(cc => setTabDepth(cc, netPanel.id, v, tabW))} />
                <TabField label={t('Ancho')} value={Math.round(tabW * 100) / 100} min={2} max={3000} onChange={v => patchCustom(cc => setTabWidth(cc, netPanel.id, v))} />
                <TabField label={t('Lado izquierdo')} value={Math.round((tabS || [netPanel.h, netPanel.h])[0] * 100) / 100} min={1} max={3000} onChange={v => putTabSide('left', v)} />
                <TabField label={t('Lado derecho')} value={Math.round((tabS || [netPanel.h, netPanel.h])[1] * 100) / 100} min={1} max={3000} onChange={v => putTabSide('right', v)} />
                <TabField label={t('Ángulo izquierdo')} value={(tabA || [0, 0])[0]} unit="°" min={0} max={85} onChange={v => putTabAngle('left', v)} />
                <TabField label={t('Ángulo derecho')} value={(tabA || [0, 0])[1]} unit="°" min={0} max={85} onChange={v => putTabAngle('right', v)} />
                <TabField label={t('Radio esquina izquierda')} value={(tabR || [0, 0])[0]} min={0} max={500} onChange={v => putTabRadius('left', v)} />
                <TabField label={t('Radio esquina derecha')} value={(tabR || [0, 0])[1]} min={0} max={500} onChange={v => putTabRadius('right', v)} />
                <TabField label={t('Curva del borde exterior')} value={Math.round(tabB * 100) / 100} min={-500} max={500} onChange={v => patchCustom(cc => setTabBulge(cc, netPanel.id, v, tabW))} />
                <TabField label={t('Desplazar en el borde')} value={Math.round((netPanel.shift || 0) * 100) / 100} min={-1000} max={1000} onChange={v => setPanel({ shift: v })} />
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5,1fr)', gap: 4, marginTop: 5 }}>
                {[[-1, '−1'], [-0.1, '−0,1'], [0, t('Centrar')], [0.1, '+0,1'], [1, '+1']].map(([d, lb]) => (
                  <button key={lb} onClick={() => setPanel({ shift: d === 0 ? 0 : Math.round(((netPanel.shift || 0) + d) * 100) / 100 })} style={{ ...btnSt, padding: '4px 0', fontSize: 10.5 }}>{lb}</button>
                ))}
              </div>
              <div style={{ fontSize: 10, color: '#a59a85', marginTop: 4, lineHeight: 1.5 }}>{t('Arrastra la cara seleccionada en el plano (imán al centro; Alt = libre). Con el cuadrado rojo de cada borde cambias ancho y profundidad.')}</div>
              <div style={{ ...lbl, marginTop: 8 }}>{t('Dibujar lengüeta')}</div>
              <div style={{ display: 'flex', gap: 5 }}>
                <select value={tabDraw || (freeEdges.some(e => e.id === addEdge) ? addEdge : '')} aria-label={t('Borde de la lengüeta')} disabled={!!tabDraw || !freeEdges.length} onChange={e => setAddEdge(e.target.value)} style={{ ...selectSt, flex: 1, minWidth: 0 }}>
                  {freeEdges.map(o => <option key={o.id} value={o.id}>{edgeLabel(o)}</option>)}
                </select>
                <button disabled={!tabDraw && !freeEdges.length} onClick={() => setTabDraw(tabDraw ? null : (freeEdges.some(e => e.id === addEdge) ? addEdge : freeEdges[0].id))}
                  style={{ ...btnSt, padding: '5px 8px', fontSize: 10.5, background: tabDraw ? '#7a3fb0' : '#fff', color: tabDraw ? '#fff' : '#3d3830', opacity: !tabDraw && !freeEdges.length ? 0.4 : 1 }}>{tabDraw ? t('Cancelar dibujo') : t('Dibujar')}</button>
              </div>
              <div style={{ fontSize: 10, color: '#a59a85', marginTop: 4, lineHeight: 1.5 }}>{t('Haz clic en el plano, fuera del borde elegido: cada clic añade un vértice (0,5 mm; Mayús = ángulos de 15°). El primero y el último se proyectan sobre el borde, así un lado puede quedar más corto. Intro o doble clic termina, Retroceso borra el último, Esc cancela.')}</div>
              {netPanel.shape === 'poly' && netPanel.pts && (
                <div style={{ marginTop: 8, border: '1px solid #e0d3ee', borderRadius: 5, background: '#fff' }}>
                  <button onClick={() => setVertsOpen(v => !v)} aria-expanded={vertsOpen} style={{ ...btnSt, width: '100%', border: 'none', background: 'transparent', textAlign: 'left', padding: '5px 6px', fontSize: 10.5 }}>
                    {vertsOpen ? '▾' : '▸'} {t('Vértices ({n})', { n: netPanel.pts.length })}
                  </button>
                  {vertsOpen && (
                    <div style={{ padding: '0 6px 6px' }}>
                      <div style={{ display: 'grid', gridTemplateColumns: '20px 1fr 1fr 1fr', gap: 3, ...lbl, marginBottom: 2 }}>
                        <span />
                        <span>X</span><span>Y</span><span>R</span>
                      </div>
                      {netPanel.pts.map((q, i) => {
                        const fixed = !!netPanel.parent && Math.abs(q[1]) < 1e-6 && (Math.abs(q[0]) < 1e-6 || Math.abs(q[0] - tabW) < 1e-6);
                        return (
                          <div key={i} onMouseEnter={() => setHoverVertex(i)} onMouseLeave={() => setHoverVertex(null)}
                            style={{ display: 'grid', gridTemplateColumns: '20px 1fr 1fr 1fr', gap: 3, alignItems: 'center', padding: '2px 0', borderRadius: 3, background: hoverVertex === i ? '#f0e8f8' : 'transparent' }}>
                            <span style={{ fontSize: 9.5, color: '#8a8071' }}>{i + 1}</span>
                            {[0, 1].map(axis => (
                              <input key={axis} type="number" step={0.1} disabled={fixed} value={Math.round(q[axis] * 100) / 100}
                                aria-label={t('Vértice {n} {axis}', { n: i + 1, axis: axis ? 'Y' : 'X' })}
                                onChange={e => { const v = parseFloat(e.target.value); if (!Number.isNaN(v)) { const moved = q.slice(); moved[axis] = v; patchCustom(cc => editVertex(cc, netPanel.id, 'move', i, moved)); } }}
                                style={{ ...inputSt, padding: '3px 4px', fontSize: 10.5 }} />
                            ))}
                            <input type="number" step={0.1} min={0} max={500} value={Math.round(((netPanel.ptsR && netPanel.ptsR[i]) || 0) * 100) / 100}
                              aria-label={t('Radio del vértice {n}', { n: i + 1 })}
                              onChange={e => { const v = parseFloat(e.target.value); if (!Number.isNaN(v)) patchCustom(cc => setVertexRadius(cc, netPanel.id, i, v)); }}
                              style={{ ...inputSt, padding: '3px 4px', fontSize: 10.5 }} />
                          </div>
                        );
                      })}
                      <div style={{ fontSize: 9.5, color: '#a59a85', marginTop: 4 }}>{t('X/Y en mm locales de la lengüeta; los vértices de la bisagra no se mueven.')}</div>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
          <div style={{ height: 1, background: '#e7e0d4', margin: '10px 0' }} />
          <ST style={{ marginBottom: 6 }}>{t('Bordes de esta cara')}</ST>
          <div style={{ display: 'grid', gap: 4, marginBottom: 6 }}>
            {panelSideList({ ...netPanel, w: netPanelNode ? netPanelNode.w : netPanel.w }).map(sd => (
              <div key={sd.key} onMouseEnter={() => setHoverSide(sd)} onMouseLeave={() => setHoverSide(null)}
                style={{ border: '1px solid ' + (hoverSide && hoverSide.key === sd.key ? '#1c6ee0' : '#e7e0d4'), borderRadius: 5, background: '#fff', padding: '5px 6px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <span style={{ flex: 1, fontSize: 10.5, color: '#3d3830' }}>{t(sd.name, { n: sd.nameN })} · {fmtMm(sd.len)}</span>
                  <select value={sd.type} aria-label={t('Tipo de línea')} onChange={e => patchCustom(cc => setEdgeType(cc, netPanel.id, sd.key, e.target.value))} style={{ ...selectSt, width: 112, padding: '3px 4px', fontSize: 10.5 }}>
                    {LINE_OPTS.map(o => <option key={o.id} value={o.id}>{t(o.name)}</option>)}
                  </select>
                </div>
                {sd.bulge !== undefined && (
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 5, marginTop: 5 }}>
                    <MmField label={t('Curva (+ fuera / − dentro)')} mm={sd.bulge} min={-500} max={500} step={0.5} onChange={v => patchCustom(cc => setEdgeBulge(cc, netPanel.id, sd.i, v))} />
                    <MmField label={t('Radio esquina inicial')} mm={sd.radiusA} min={0} max={500} step={0.5} onChange={v => patchCustom(cc => setVertexRadius(cc, netPanel.id, sd.i, v))} />
                  </div>
                )}
              </div>
            ))}
          </div>
          <div style={{ ...hint, marginBottom: 8 }}>{netPanel.shape === 'poly'
            ? t('Cada lado puede ser corte, pliegue, punteado o no llevar línea, curvarse hacia fuera o hacia dentro, y cada esquina tener su propio radio.')
            : t('Cada lado puede ser corte, pliegue, punteado o no llevar línea. Para curvar lados o redondear una sola esquina, pasa la cara a forma libre (botón de vértices).')}</div>
          <div style={{ ...hint, marginBottom: 8 }}>{t('Haz clic en una línea del plano para elegir su tipo; Supr la quita. Las líneas quitadas se ven punteadas y no se exportan.')}</div>

          <div style={{ fontSize: 10.5, color: '#8a8071', marginBottom: 8 }}>
            {netPanel.parent
              ? t('Unida a: {name} · {edge}', { name: t(parentPanel?.name || netPanel.parent), edge: (() => { const e = parentEdges.find(x => x.id === netPanel.edge); return e ? edgeLabel(e) : nameOf(EDGE_OPTIONS, netPanel.edge); })() })
              : t('Pieza raíz independiente')}
          </div>

          <div style={{ height: 1, background: '#e7e0d4', margin: '10px 0' }} />
          <ST style={{ marginBottom: 6 }}>{t('Líneas de esta cara')}</ST>
          {lineItems.length > 0 && (
            <div style={{ display: 'grid', gap: 4, marginBottom: 7 }}>
              {lineItems.map(it => (
                <div key={it.key} onClick={() => { const key = it.key === selLine ? null : it.key; setSelLine(key); setSelLineKey(key); }} style={{ display: 'flex', alignItems: 'center', gap: 6, background: selLine === it.key ? '#e8f0fc' : '#fff', border: '1px solid ' + (selLine === it.key ? '#1c6ee0' : '#e7e0d4'), borderRadius: 4, padding: '4px 6px', cursor: 'pointer' }}>
                  <span style={{ width: 7, height: 7, borderRadius: 99, flex: 'none', background: it.kind === 'none' ? '#a59a85' : it.kind === 'crease' ? '#2E7D46' : it.kind === 'slot' ? '#9a5b1f' : '#C8102E', outline: it.kind === 'perf' ? '1px dashed #C8102E' : undefined, outlineOffset: 1 }} />
                  <span style={{ flex: 1, fontSize: 10.5, color: '#5c554a' }}>{it.kind === 'none' ? t('Sin línea') : it.kind === 'slot' ? t('Ranura') : it.kind === 'hole' ? t('Agujero circular') : it.kind === 'crease' ? t('Pliegue') : it.kind === 'perf' ? t('Punteado') : t('Corte')}{it.src === 'line' ? '' : ' ' + t('(de la cara)')}</span>
                  <span onClick={e => { e.stopPropagation(); delItem(it); }} title={t('Eliminar (se puede deshacer con Ctrl+Z)')} style={{ cursor: 'pointer', color: '#c0492b', fontSize: 11 }}>×</span>
                </div>
              ))}
            </div>
          )}
          {selItem && (
            <div style={{ background: '#f0ebe0', border: '1px solid #e2dac9', borderRadius: 6, padding: 8, marginBottom: 7 }}>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6, marginBottom: 6 }}>
                {(selItem.kind === 'hole' ? [[t('Centro X'), 0, 0], [t('Centro Y'), 0, 1]] : [['X1', 0, 0], ['Y1', 0, 1], ['X2', 1, 0], ['Y2', 1, 1]]).map(([lb, pi, ci]) => (
                  <MmField key={lb} label={lb} mm={selItem.p[pi][ci]} min={0} max={ci ? netPanel.h : netPanel.w} step={0.1}
                    onChange={v => { const q = selItem.p.map(a => a.slice()); q[pi][ci] = v; if (selItem.kind === 'hole') q[1][ci] = v; setItemPts(selItem.key, q[0], q[1]); }} />
                ))}
              </div>
              {(() => {
                const [a, b] = selItem.p, len = Math.hypot(b[0] - a[0], b[1] - a[1]);
                const cx = (a[0] + b[0]) / 2, cy = (a[1] + b[1]) / 2;
                const setLen = v => { // cambia el largo manteniendo el centro y la dirección, dentro de la cara
                  const ux = len > 1e-6 ? (b[0] - a[0]) / len : 1, uy = len > 1e-6 ? (b[1] - a[1]) / len : 0;
                  let h = v / 2;
                  if (Math.abs(ux) > 1e-6) h = Math.min(h, Math.min(cx, netPanel.w - cx) / Math.abs(ux));
                  if (Math.abs(uy) > 1e-6) h = Math.min(h, Math.min(cy, netPanel.h - cy) / Math.abs(uy));
                  setItemPts(selItem.key, [cx - ux * h, cy - uy * h], [cx + ux * h, cy + uy * h]);
                };
                const w0 = selItem.src === 'line' ? (c.lines.find(l => l.id === selItem.id) || {}).w : (netPanel.slits[selItem.i] || {}).w;
                const setW = v => patchCustom(cc => {
                  if (selItem.src === 'line') return updateNetLine(cc, selItem.id, { w: v });
                  return normalizeCustom({ ...cc, panels: cc.panels.map(p => p.id !== netPanel.id ? p : { ...p, slits: p.slits.map((q, i) => i === selItem.i ? { ...q, w: v } : q) }) });
                });
                return (<>
                  {selItem.kind === 'hole' ? (
                    <div style={{ marginBottom: 6 }}><MmField label={t('Diámetro')} mm={w0 || 0} min={0.5} max={Math.min(netPanel.w, netPanel.h)} step={0.1} onChange={setW} /></div>
                  ) : (
                    <div style={{ display: 'grid', gridTemplateColumns: selItem.kind === 'slot' ? '1fr 1fr' : '1fr', gap: 6, marginBottom: 6 }}>
                      <MmField label={t('Largo')} mm={Math.round(len * 100) / 100} min={0.5} max={Math.hypot(netPanel.w, netPanel.h)} step={0.1} onChange={setLen} />
                      {selItem.kind === 'slot' && <MmField label={t('Ancho ranura')} mm={w0 || 0} min={0} max={20} step={0.1} onChange={setW} />}
                    </div>
                  )}
                  {selItem.kind === 'slot' && (
                    <ToggleRow label={t('Extremos redondeados')} on={!!selItem.round} onClick={() => patchCustom(cc => {
                      const v = !selItem.round || undefined;
                      if (selItem.src === 'line') return updateNetLine(cc, selItem.id, { round: v });
                      return normalizeCustom({ ...cc, panels: cc.panels.map(p => p.id !== netPanel.id ? p : { ...p, slits: p.slits.map((q, i) => i === selItem.i ? { ...q, round: v } : q) }) });
                    })} />
                  )}
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 5, marginBottom: 6 }}>
                    <button onClick={() => moveItem(selItem, selItem.p, netPanel.w / 2 - cx, 0)} style={{ ...btnSt, padding: '4px 0', fontSize: 10.5 }}>{t('Centrar ↔ en la cara')}</button>
                    <button onClick={() => moveItem(selItem, selItem.p, 0, netPanel.h / 2 - cy)} style={{ ...btnSt, padding: '4px 0', fontSize: 10.5 }}>{t('Centrar ↕ en la cara')}</button>
                  </div>
                  {selItem.src !== 'fold' && selItem.kind !== 'hole' && (
                    // Curva: el rombo del centro en el plano la ajusta; estos botones la crean o la quitan.
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 5, marginBottom: 6 }}>
                      <button onClick={() => {
                        const ln = { x1: a[0], y1: a[1], x2: b[0], y2: b[1] }, ux = len > 1e-6 ? (b[0] - a[0]) / len : 1, uy = len > 1e-6 ? (b[1] - a[1]) / len : 0;
                        const m = [cx - uy * len * 0.2, cy + ux * len * 0.2], cq = ctrlThrough(ln, m);
                        setItemPts(selItem.key, a, b, [cq.qx, cq.qy]);
                      }} style={{ ...btnSt, padding: '4px 0', fontSize: 10.5, borderColor: selItem.q ? '#9a5b1f' : '#d8d0c2' }}>{selItem.q ? t('Curva activa · arrastra el rombo') : t('Curvar')}</button>
                      <button onClick={() => setItemPts(selItem.key, a, b, null)} disabled={!selItem.q} style={{ ...btnSt, padding: '4px 0', fontSize: 10.5, opacity: selItem.q ? 1 : 0.45 }}>{t('Enderezar')}</button>
                    </div>
                  )}
                </>);
              })()}
              <div style={lbl}>{t('Mover la línea · paso mm')}</div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4,1fr)', gap: 4, marginBottom: 5 }}>
                {[0.1, 0.5, 1, 5].map(v => (
                  <button key={v} onClick={() => setStep(v)} style={{ ...btnSt, padding: '3px 0', fontSize: 10.5, background: step === v ? '#211d18' : '#fff', color: step === v ? '#fff' : '#3d3830' }}>{('' + v).replace('.', ',')}</button>
                ))}
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4,1fr)', gap: 4 }}>
                {[['←', -1, 0], ['→', 1, 0], ['↑', 0, -1], ['↓', 0, 1]].map(([lb, dx, dy]) => (
                  <button key={lb} onClick={() => nudge(dx * step, dy * step)} style={{ ...btnSt, padding: '4px 0' }}>{lb}</button>
                ))}
              </div>
            </div>
          )}
          <div style={{ fontSize: 10, color: '#a59a85', marginBottom: 8, lineHeight: 1.5 }}>{t('Arrastra la línea o sus círculos en el plano (imán a bordes/centro; Shift = recta; Alt = libre). Con una línea elegida, las flechas del teclado la mueven (Shift ×10, Ctrl ×0,1). Las ranuras se exportan como encaje de corte.')}</div>

          <div style={{ height: 1, background: '#e7e0d4', margin: '10px 0' }} />
          <ST style={{ marginBottom: 6 }}><IconLock size={12} stroke={2} style={{ verticalAlign: -1, marginRight: 4 }} />{t('Encajes')}</ST>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 4, marginBottom: 7 }}>
            {LOCK_TYPES.map(o => (
              <button key={o.id} onClick={() => setLockType(o.id)} aria-pressed={lockType === o.id} style={{
                ...btnSt, padding: '5px 4px', fontSize: 10.5, whiteSpace: 'normal',
                border: '1px solid ' + (lockType === o.id ? '#9a5b1f' : '#e2dac9'), background: lockType === o.id ? '#f7efe2' : '#fff',
                color: lockType === o.id ? '#9a5b1f' : '#5c554a', fontWeight: lockType === o.id ? 700 : 400
              }}>{t(o.name)}</button>
            ))}
          </div>
          {lockType !== 'locktab' && lockType !== 'pair' && (
            <div style={{ marginBottom: 7 }}><MmField label={t('Largo de la ranura (0 = automático)')} mm={lockLen} min={0} max={500} step={0.5} onChange={setLockLen} /></div>
          )}
          {lockType === 'tabslot' && (<>
            <div style={lbl}>{t('Cara que recibe la pestaña')}</div>
            <select value={lockTarget} onChange={e => setLockTarget(e.target.value)} style={{ ...selectSt, marginBottom: 7 }}>
              <option value="">{otherPanels.length ? t(otherPanels[0].name) + ' (' + t('por defecto') + ')' : t('No hay otras caras')}</option>
              {otherPanels.slice(1).map(p => <option key={p.id} value={p.id}>{t(p.name)}</option>)}
            </select>
          </>)}
          <button onClick={applyLock} disabled={lockType === 'tabslot' && !otherPanels.length} style={{ ...btnSt, width: '100%', padding: '7px 0', border: '1px solid #9a5b1f', color: '#9a5b1f', fontWeight: 700 }}>{t('Añadir encaje a esta cara')}</button>
          <div style={{ ...hint, marginTop: 6 }}>{t('Las ranuras se añaden como líneas editables; la pestaña de «Pestaña y ranura» sale con el mismo ancho en la otra cara.')}</div>

          <div style={{ height: 1, background: '#e7e0d4', margin: '10px 0' }} />
          <ST style={{ marginBottom: 6 }}>{t('Añadir cara o solapa')}</ST>
          <div style={{ fontSize: 11, color: '#5c554a', marginBottom: 6 }}>
            {t('Forma activa:')} <b style={{ color: '#9a5b1f' }}>{t((BUILDER_SHAPES.find(d => d.id === palShape) || BUILDER_SHAPES[0]).name)}</b>
          </div>
          {freeEdges.length ? (
            <div style={{ display: 'grid', gap: 4 }}>
              {freeEdges.map(e => (
                <div key={e.id} style={{ display: 'flex', alignItems: 'center', gap: 6, border: '1px solid #e7e0d4', borderRadius: 5, background: '#fff', padding: '4px 4px 4px 8px' }}>
                  <span style={{ flex: 1, fontSize: 11, color: '#3d3830' }}>{edgeLabel(e)}</span>
                  <button onClick={() => addChild(e.id)} title={t('Añadir la forma activa en este borde')} style={{ ...btnSt, padding: '3px 8px', display: 'inline-flex', alignItems: 'center', gap: 3, border: '1px solid #28a7a1', color: '#1d7a75', fontWeight: 700, fontSize: 11 }}><IconPlus size={13} stroke={2.2} />{t('Añadir')}</button>
                </div>
              ))}
            </div>
          ) : <div style={{ fontSize: 11, color: '#a59a85' }}>{t('Todos los bordes de esta cara ya están ocupados.')}</div>}
          <div style={{ ...hint, marginTop: 7 }}>{t('La forma toma el largo del borde. Luego puedes cambiar su ancho, profundidad, silueta y ángulo.')}</div>
        </Block>
      )}

      <Block>
        <ST>{t('Resumen')}</ST>
        <KV k={t('Modo')} v={isNet ? t('Red avanzada') : t('Caja rápida')} />
        {isNet && <KV k={t('Piezas')} v={'' + lay.roots.length} />}
        {isNet && <KV k={t('Caras')} v={'' + lay.nodes.length} />}
        <KV k={t('Desplegado')} v={fmtCm(sw) + ' × ' + fmtCm(sh)} />
        <KV k={t('Con márgenes')} v={fmtCm(needW) + ' × ' + fmtCm(needH)} />
        <KV k={t('Placa')} v={sheetW ? fmtCm(sheetW) + ' × ' + fmtCm(sheetH) : t('Ajustada')} />
        <KV k={t('Cabe en placa')} v={fits ? t('Sí') : t('No · gira o cambia de placa')} />
        <KV k={t('Corte')} v={fmtMm(g.cutLen) + ' · ' + t('{n} tramos', { n: g.cutN })} />
        <KV k={t('Pliegue')} v={fmtMm(g.creaseLen) + ' · ' + t('{n} tramos', { n: g.creaseN })} />
        {g.slotN > 0 && <KV k={t('Encajes')} v={g.slotN + ' · ' + fmtMm(g.slotLen)} />}
        <KV k={t('Preflight')} v={pf.errors ? t('{n} error(es)', { n: pf.errors }) : pf.warnings ? t('{n} aviso(s)', { n: pf.warnings }) : t('Correcto')} />
        <div style={{ marginTop: 8, color: pf.blocking ? '#c0492b' : pf.warnings ? '#b2831f' : '#2E7D46', fontSize: 11.5, fontWeight: 700 }}>
          {pf.blocking ? t('Hay que corregir el modelo') : pf.warnings ? t('Listo, con avisos de preparación') : t('Listo para cortar')}
        </div>
        <div style={{ marginTop: 7, display: 'grid', gap: 4 }}>
          {pf.rows.filter(r => r.level !== 'ok').map(r => (
            <div key={r.label} style={{ display: 'flex', gap: 7, alignItems: 'flex-start', fontSize: 10.5, color: '#6d6557', lineHeight: 1.45 }}>
              <span style={{ width: 6, height: 6, borderRadius: 99, background: LEVEL_DOT[r.level], flex: 'none', marginTop: 4 }} />
              <span style={{ flex: 1 }}>{r.label}</span>
              {r.fix && (
                <button onClick={() => patchCustom(cc => normalizeCustom({ ...cc, ...r.fix() }))} title={t('Corregir automáticamente (se puede deshacer con Ctrl+Z)')}
                  style={{ ...btnSt, flex: 'none', padding: '2px 7px', fontSize: 10.5, color: '#9a5b1f', border: '1px solid #9a5b1f', display: 'inline-flex', alignItems: 'center', gap: 3 }}>
                  <IconWand size={12} stroke={2} />{t('Corregir')}
                </button>
              )}
            </div>
          ))}
        </div>
      </Block>

      <Block>
        <ST>{t('Exportar')}</ST>
        <div style={{ display: 'grid', gap: 8 }}>
          <button onClick={() => runExport(() => exportLaserSVG(s, m))} style={{ ...btnSt, padding: '9px 0', border: '1px solid #9a5b1f', fontSize: 13, fontWeight: 700, color: '#9a5b1f' }}>{t('Exportar SVG para láser')}</button>
          <button onClick={() => runExport(() => exportPDF(s, m, s.pdfMode))} style={{ ...btnSt, padding: '9px 0' }}>{t('Exportar PDF 1:1')}</button>
        </div>
        <div style={{ marginTop: 10, fontSize: 10.5, lineHeight: 1.6, color: '#8a8071' }}>{t('El SVG incluye capas separadas de corte y pliegue, a escala real y en milímetros. El PDF conserva sangrado y tintas directas para imprenta.')}</div>
      </Block>
    </div>
  </>);
}
