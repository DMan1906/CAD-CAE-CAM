import type { EdgeInfo, SketchEntity, SketchPlaneFrame } from '../types/cad';
import { computeArcFromThreePoints, worldToPlane2D } from './planeMath';

type Pt = [number, number];
type LineEnt = Extract<SketchEntity, { kind: 'line' }>;
type ArcEnt = Extract<SketchEntity, { kind: 'arc' }>;
type CircleEnt = Extract<SketchEntity, { kind: 'circle' }>;

let idCounter = 0;
export function newSketchEntityId(prefix = 'ent'): string {
  idCounter += 1;
  return `${prefix}-${Date.now().toString(36)}-${idCounter}-${Math.random()
    .toString(36)
    .slice(2, 6)}`;
}

function mkLine(a: Pt, b: Pt, base?: { construction?: boolean }): LineEnt {
  return {
    id: newSketchEntityId('line'),
    kind: 'line',
    x1: a[0],
    y1: a[1],
    x2: b[0],
    y2: b[1],
    construction: base?.construction,
  };
}

/** Parameters t (on the line, 0..1 inside the segment) where other geometry crosses the line. */
export function lineIntersectionParams(
  line: LineEnt,
  others: SketchEntity[],
): number[] {
  const dx = line.x2 - line.x1;
  const dy = line.y2 - line.y1;
  const len2 = dx * dx + dy * dy;
  if (len2 < 1e-12) return [];
  const ts: number[] = [];
  for (const o of others) {
    if (o.id === line.id) continue;
    if (o.kind === 'line') {
      const ex = o.x2 - o.x1;
      const ey = o.y2 - o.y1;
      const den = dx * ey - dy * ex;
      if (Math.abs(den) < 1e-12) continue;
      const t = ((o.x1 - line.x1) * ey - (o.y1 - line.y1) * ex) / den;
      const s = ((o.x1 - line.x1) * dy - (o.y1 - line.y1) * dx) / den;
      if (s >= -1e-9 && s <= 1 + 1e-9) ts.push(t);
    } else if (o.kind === 'circle') {
      const fx = line.x1 - o.cx;
      const fy = line.y1 - o.cy;
      const a = len2;
      const b = 2 * (fx * dx + fy * dy);
      const c = fx * fx + fy * fy - o.radius * o.radius;
      const disc = b * b - 4 * a * c;
      if (disc < 0) continue;
      const sq = Math.sqrt(disc);
      ts.push((-b - sq) / (2 * a), (-b + sq) / (2 * a));
    }
  }
  return ts;
}

/** Trim: remove the segment of `lineId` containing the picked parameter between neighbouring intersections. */
export function trimSketchLine(
  entities: SketchEntity[],
  lineId: string,
  pickU: number,
  pickV: number,
): SketchEntity[] | null {
  const line = entities.find(
    (e): e is LineEnt => e.id === lineId && e.kind === 'line',
  );
  if (!line) return null;
  const dx = line.x2 - line.x1;
  const dy = line.y2 - line.y1;
  const len2 = dx * dx + dy * dy;
  const tPick = Math.min(
    1,
    Math.max(0, ((pickU - line.x1) * dx + (pickV - line.y1) * dy) / len2),
  );
  const cuts = lineIntersectionParams(line, entities)
    .filter((t) => t > 1e-6 && t < 1 - 1e-6)
    .sort((a, b) => a - b);
  if (cuts.length === 0) {
    return entities.filter((e) => e.id !== lineId);
  }
  let lo = 0;
  let hi = 1;
  for (const t of cuts) {
    if (t <= tPick) lo = t;
    else {
      hi = t;
      break;
    }
  }
  const at = (t: number): Pt => [line.x1 + dx * t, line.y1 + dy * t];
  const out: SketchEntity[] = entities.filter((e) => e.id !== lineId);
  if (lo > 1e-6) out.push(mkLine(at(0), at(lo), line));
  if (hi < 1 - 1e-6) out.push(mkLine(at(hi), at(1), line));
  return out;
}

/** Extend: move the endpoint nearer to the pick to the first intersection beyond it. */
export function extendSketchLine(
  entities: SketchEntity[],
  lineId: string,
  pickU: number,
  pickV: number,
): SketchEntity[] | null {
  const line = entities.find(
    (e): e is LineEnt => e.id === lineId && e.kind === 'line',
  );
  if (!line) return null;
  const dx = line.x2 - line.x1;
  const dy = line.y2 - line.y1;
  const d1 = Math.hypot(pickU - line.x1, pickV - line.y1);
  const d2 = Math.hypot(pickU - line.x2, pickV - line.y2);
  const extendEnd = d2 <= d1;
  const ts = lineIntersectionParams(
    // test against infinite extensions of other lines is not needed: only segments/circles
    line,
    entities,
  );
  let best: number | null = null;
  for (const t of ts) {
    if (extendEnd && t > 1 + 1e-6 && (best === null || t < best)) best = t;
    if (!extendEnd && t < -1e-6 && (best === null || t > best)) best = t;
  }
  if (best === null) return null;
  return entities.map((e) =>
    e.id !== lineId
      ? e
      : extendEnd
        ? { ...line, x2: line.x1 + dx * best!, y2: line.y1 + dy * best! }
        : { ...line, x1: line.x1 + dx * best!, y1: line.y1 + dy * best! },
  );
}

function arcMidFrom(c: Pt, p1: Pt, p2: Pt, ccw: boolean, r: number): Pt {
  const a1 = Math.atan2(p1[1] - c[1], p1[0] - c[0]);
  let a2 = Math.atan2(p2[1] - c[1], p2[0] - c[0]);
  if (ccw) while (a2 <= a1) a2 += Math.PI * 2;
  else while (a2 >= a1) a2 -= Math.PI * 2;
  const m = (a1 + a2) / 2;
  return [c[0] + r * Math.cos(m), c[1] + r * Math.sin(m)];
}

/** Split a line (at midpoint/param t), arc (at its mid point) or circle (into two half arcs). */
export function splitSketchEntity(
  entities: SketchEntity[],
  entityId: string,
  t = 0.5,
): SketchEntity[] | null {
  const ent = entities.find((e) => e.id === entityId);
  if (!ent) return null;
  const rest = entities.filter((e) => e.id !== entityId);
  if (ent.kind === 'line') {
    const p: Pt = [ent.x1 + (ent.x2 - ent.x1) * t, ent.y1 + (ent.y2 - ent.y1) * t];
    return [...rest, mkLine([ent.x1, ent.y1], p, ent), mkLine(p, [ent.x2, ent.y2], ent)];
  }
  if (ent.kind === 'arc') {
    const m: Pt = [ent.mx, ent.my];
    const arc = computeArcFromThreePoints(ent.x1, ent.y1, ent.mx, ent.my, ent.x2, ent.y2);
    if (!arc) return null;
    const c: Pt = [arc.cx, arc.cy];
    const ccw = arc.ccw;
    const m1 = arcMidFrom(c, [ent.x1, ent.y1], m, ccw, arc.radius);
    const m2 = arcMidFrom(c, m, [ent.x2, ent.y2], ccw, arc.radius);
    const a1: ArcEnt = { ...ent, id: newSketchEntityId('arc'), x2: m[0], y2: m[1], mx: m1[0], my: m1[1] };
    const a2: ArcEnt = { ...ent, id: newSketchEntityId('arc'), x1: m[0], y1: m[1], mx: m2[0], my: m2[1] };
    return [...rest, a1, a2];
  }
  if (ent.kind === 'circle') {
    const c: CircleEnt = ent;
    const mk = (s: Pt, e: Pt, m: Pt): ArcEnt => ({
      id: newSketchEntityId('arc'),
      kind: 'arc',
      x1: s[0],
      y1: s[1],
      x2: e[0],
      y2: e[1],
      mx: m[0],
      my: m[1],
      construction: c.construction,
    });
    const r = c.radius;
    const R: Pt = [c.cx + r, c.cy];
    const L: Pt = [c.cx - r, c.cy];
    return [
      ...rest,
      mk(R, L, [c.cx, c.cy + r]),
      mk(L, R, [c.cx, c.cy - r]),
    ];
  }
  return null;
}

function intersectInfinite(a: LineEnt, b: LineEnt): Pt | null {
  const dx = a.x2 - a.x1;
  const dy = a.y2 - a.y1;
  const ex = b.x2 - b.x1;
  const ey = b.y2 - b.y1;
  const den = dx * ey - dy * ex;
  if (Math.abs(den) < 1e-12) return null;
  const t = ((b.x1 - a.x1) * ey - (b.y1 - a.y1) * ex) / den;
  return [a.x1 + dx * t, a.y1 + dy * t];
}

/** Move the endpoint of `l` nearest to `corner` onto `target`; returns the new line and the far end. */
function moveNearEnd(l: LineEnt, corner: Pt, target: Pt): { line: LineEnt; far: Pt } {
  const d1 = Math.hypot(l.x1 - corner[0], l.y1 - corner[1]);
  const d2 = Math.hypot(l.x2 - corner[0], l.y2 - corner[1]);
  if (d1 <= d2) {
    return { line: { ...l, x1: target[0], y1: target[1] }, far: [l.x2, l.y2] };
  }
  return { line: { ...l, x2: target[0], y2: target[1] }, far: [l.x1, l.y1] };
}

/** Sketch fillet / chamfer between two lines meeting (or extended to meet) at a corner. */
export function applyCornerBetweenLines(
  entities: SketchEntity[],
  idA: string,
  idB: string,
  mode: 'fillet' | 'chamfer',
  size: number,
): SketchEntity[] | null {
  const A = entities.find((e): e is LineEnt => e.id === idA && e.kind === 'line');
  const B = entities.find((e): e is LineEnt => e.id === idB && e.kind === 'line');
  if (!A || !B || size <= 0) return null;
  const corner = intersectInfinite(A, B);
  if (!corner) return null;

  const farOf = (l: LineEnt): Pt => {
    const d1 = Math.hypot(l.x1 - corner[0], l.y1 - corner[1]);
    const d2 = Math.hypot(l.x2 - corner[0], l.y2 - corner[1]);
    return d1 >= d2 ? [l.x1, l.y1] : [l.x2, l.y2];
  };
  const fa = farOf(A);
  const fb = farOf(B);
  const ua: Pt = [fa[0] - corner[0], fa[1] - corner[1]];
  const ub: Pt = [fb[0] - corner[0], fb[1] - corner[1]];
  const la = Math.hypot(ua[0], ua[1]);
  const lb = Math.hypot(ub[0], ub[1]);
  if (la < 1e-9 || lb < 1e-9) return null;
  ua[0] /= la; ua[1] /= la; ub[0] /= lb; ub[1] /= lb;
  const cosT = Math.max(-1, Math.min(1, ua[0] * ub[0] + ua[1] * ub[1]));
  const theta = Math.acos(cosT);
  if (theta < 1e-3 || Math.PI - theta < 1e-3) return null;

  const dist = mode === 'chamfer' ? size : size / Math.tan(theta / 2);
  if (dist >= la - 1e-9 || dist >= lb - 1e-9) return null;
  const t1: Pt = [corner[0] + ua[0] * dist, corner[1] + ua[1] * dist];
  const t2: Pt = [corner[0] + ub[0] * dist, corner[1] + ub[1] * dist];

  const newA = moveNearEnd(A, corner, t1).line;
  const newB = moveNearEnd(B, corner, t2).line;
  const out = entities.map((e) => (e.id === idA ? newA : e.id === idB ? newB : e));
  if (mode === 'chamfer') {
    out.push(mkLine(t1, t2, A));
  } else {
    const bis: Pt = [ua[0] + ub[0], ua[1] + ub[1]];
    const bl = Math.hypot(bis[0], bis[1]);
    const centerDist = size / Math.sin(theta / 2);
    const c: Pt = [corner[0] + (bis[0] / bl) * centerDist, corner[1] + (bis[1] / bl) * centerDist];
    const midDir: Pt = [corner[0] - c[0], corner[1] - c[1]];
    const ml = Math.hypot(midDir[0], midDir[1]);
    const mid: Pt = [c[0] + (midDir[0] / ml) * size, c[1] + (midDir[1] / ml) * size];
    out.push({
      id: newSketchEntityId('arc'),
      kind: 'arc',
      x1: t1[0],
      y1: t1[1],
      x2: t2[0],
      y2: t2[1],
      mx: mid[0],
      my: mid[1],
      construction: A.construction,
    });
  }
  return out;
}

function xf(p: Pt, c: Pt, cos: number, sin: number, dx: number, dy: number): Pt {
  const x = p[0] - c[0];
  const y = p[1] - c[1];
  return [c[0] + x * cos - y * sin + dx, c[1] + x * sin + y * cos + dy];
}

/** Transform 2D: rotate (deg, about the selection centroid) then translate selected entities. */
export function transformSketchEntities(
  entities: SketchEntity[],
  ids: string[],
  dx: number,
  dy: number,
  rotDeg: number,
): SketchEntity[] {
  const sel = new Set(ids);
  const rad = (rotDeg * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const anchors: Pt[] = [];
  for (const e of entities) {
    if (!sel.has(e.id)) continue;
    if ('cx' in e && 'cy' in e && e.kind !== 'conic') anchors.push([e.cx, e.cy]);
    else if (e.kind === 'point' || e.kind === 'text') anchors.push([e.x, e.y]);
    else if ('x1' in e) anchors.push([(e.x1 + e.x2) / 2, (e.y1 + e.y2) / 2]);
    else if ('points' in e) anchors.push(...e.points.map((p) => p as Pt));
  }
  const c: Pt = anchors.length
    ? [
        anchors.reduce((s, p) => s + p[0], 0) / anchors.length,
        anchors.reduce((s, p) => s + p[1], 0) / anchors.length,
      ]
    : [0, 0];
  const T = (p: Pt) => xf(p, c, cos, sin, dx, dy);

  return entities.map((e): SketchEntity => {
    if (!sel.has(e.id)) return e;
    switch (e.kind) {
      case 'line': {
        const a = T([e.x1, e.y1]);
        const b = T([e.x2, e.y2]);
        return { ...e, x1: a[0], y1: a[1], x2: b[0], y2: b[1] };
      }
      case 'arc': {
        const a = T([e.x1, e.y1]);
        const b = T([e.x2, e.y2]);
        const m = T([e.mx, e.my]);
        return { ...e, x1: a[0], y1: a[1], x2: b[0], y2: b[1], mx: m[0], my: m[1] };
      }
      case 'slot': {
        const a = T([e.x1, e.y1]);
        const b = T([e.x2, e.y2]);
        return { ...e, x1: a[0], y1: a[1], x2: b[0], y2: b[1] };
      }
      case 'conic': {
        const a = T([e.x1, e.y1]);
        const b = T([e.x2, e.y2]);
        const k = T([e.cx, e.cy]);
        return { ...e, x1: a[0], y1: a[1], x2: b[0], y2: b[1], cx: k[0], cy: k[1] };
      }
      case 'circle': {
        const p = T([e.cx, e.cy]);
        return { ...e, cx: p[0], cy: p[1] };
      }
      case 'rectangle':
      case 'polygon':
      case 'ellipse':
      case 'elliptical-arc': {
        const p = T([e.cx, e.cy]);
        return { ...e, cx: p[0], cy: p[1], rotationDeg: (e.rotationDeg ?? 0) + rotDeg };
      }
      case 'spline':
      case 'bezier':
        return { ...e, points: e.points.map((p) => T(p as Pt)) };
      case 'point': {
        const p = T([e.x, e.y]);
        return { ...e, x: p[0], y: p[1] };
      }
      case 'text': {
        const p = T([e.x, e.y]);
        return { ...e, x: p[0], y: p[1] };
      }
      default:
        return e;
    }
  });
}

/** Use / Project: convert B-Rep edges (world space) into sketch-plane entities. */
export function projectBRepEdgesToSketch(
  frame: SketchPlaneFrame,
  edgeInfos: EdgeInfo[],
  edgeIndices: number[],
  meshLines: number[],
  edgeGroups: Array<{ start: number; count: number; edgeId: number }> | undefined,
): SketchEntity[] {
  const out: SketchEntity[] = [];
  for (const idx of edgeIndices) {
    const info = edgeInfos.find((e) => e.edgeIndex === idx);
    if (!info) continue;
    // edgeGroups are ordered like edgeInfos (edgeId is an OCC hash, not the index)
    const group = edgeGroups?.[idx];
    if (info.geomType.toUpperCase().includes('LINE') || !group) {
      const a = worldToPlane2D(frame, info.startPoint);
      const b = worldToPlane2D(frame, info.endPoint);
      if (Math.hypot(a[0] - b[0], a[1] - b[1]) > 1e-6) out.push(mkLine(a, b));
      continue;
    }
    for (let i = group.start; i + 1 < group.start + group.count; i += 2) {
      const p = worldToPlane2D(frame, [meshLines[i * 3], meshLines[i * 3 + 1], meshLines[i * 3 + 2]]);
      const q = worldToPlane2D(frame, [meshLines[(i + 1) * 3], meshLines[(i + 1) * 3 + 1], meshLines[(i + 1) * 3 + 2]]);
      if (Math.hypot(p[0] - q[0], p[1] - q[1]) > 1e-6) out.push(mkLine(p, q));
    }
  }
  return out;
}

/** Insert DXF: parse LINE / CIRCLE / ARC / POINT / LWPOLYLINE entities (ASCII DXF). */
export function parseDxfToSketchEntities(dxf: string): SketchEntity[] {
  const raw = dxf.split(/\r?\n/);
  const pairs: Array<[number, string]> = [];
  for (let i = 0; i + 1 < raw.length; i += 2) {
    pairs.push([parseInt(raw[i].trim(), 10), raw[i + 1].trim()]);
  }
  const out: SketchEntity[] = [];
  let i = 0;
  const num = (s: string | undefined) => (s === undefined ? 0 : parseFloat(s));
  while (i < pairs.length) {
    const [code, val] = pairs[i];
    if (code !== 0) {
      i++;
      continue;
    }
    const type = val;
    const data = new Map<number, string[]>();
    i++;
    while (i < pairs.length && pairs[i][0] !== 0) {
      const arr = data.get(pairs[i][0]) ?? [];
      arr.push(pairs[i][1]);
      data.set(pairs[i][0], arr);
      i++;
    }
    const g = (c: number, k = 0) => data.get(c)?.[k];
    if (type === 'LINE') {
      out.push(mkLine([num(g(10)), num(g(20))], [num(g(11)), num(g(21))]));
    } else if (type === 'CIRCLE') {
      out.push({
        id: newSketchEntityId('circle'),
        kind: 'circle',
        cx: num(g(10)),
        cy: num(g(20)),
        radius: num(g(40)),
      });
    } else if (type === 'ARC') {
      const cx = num(g(10));
      const cy = num(g(20));
      const r = num(g(40));
      const a1 = (num(g(50)) * Math.PI) / 180;
      let a2 = (num(g(51)) * Math.PI) / 180;
      while (a2 <= a1) a2 += Math.PI * 2;
      const am = (a1 + a2) / 2;
      out.push({
        id: newSketchEntityId('arc'),
        kind: 'arc',
        x1: cx + r * Math.cos(a1),
        y1: cy + r * Math.sin(a1),
        x2: cx + r * Math.cos(a2),
        y2: cy + r * Math.sin(a2),
        mx: cx + r * Math.cos(am),
        my: cy + r * Math.sin(am),
      });
    } else if (type === 'POINT') {
      out.push({
        id: newSketchEntityId('point'),
        kind: 'point',
        x: num(g(10)),
        y: num(g(20)),
      });
    } else if (type === 'LWPOLYLINE') {
      const xs = data.get(10) ?? [];
      const ys = data.get(20) ?? [];
      const closed = (parseInt(g(70) ?? '0', 10) & 1) === 1;
      const n = Math.min(xs.length, ys.length);
      for (let k = 0; k + 1 < n; k++) {
        out.push(mkLine([num(xs[k]), num(ys[k])], [num(xs[k + 1]), num(ys[k + 1])]));
      }
      if (closed && n > 2) {
        out.push(mkLine([num(xs[n - 1]), num(ys[n - 1])], [num(xs[0]), num(ys[0])]));
      }
    }
  }
  return out;
}

/** Intersection: slice every B-Rep mesh triangle with the sketch plane and project 2D segments. */
export function intersectBodyMeshWithSketchPlane(
  frame: SketchPlaneFrame,
  vertices: number[],
  triangles: number[],
): SketchEntity[] {
  const n = frame.normal;
  const o = frame.origin;
  const signedDist = (vIdx: number): number => {
    const x = vertices[vIdx * 3] - o[0];
    const y = vertices[vIdx * 3 + 1] - o[1];
    const z = vertices[vIdx * 3 + 2] - o[2];
    return x * n[0] + y * n[1] + z * n[2];
  };
  const pt3 = (vIdx: number): [number, number, number] => [
    vertices[vIdx * 3],
    vertices[vIdx * 3 + 1],
    vertices[vIdx * 3 + 2],
  ];
  const lerp3 = (
    a: [number, number, number],
    b: [number, number, number],
    t: number,
  ): [number, number, number] => [
    a[0] + (b[0] - a[0]) * t,
    a[1] + (b[1] - a[1]) * t,
    a[2] + (b[2] - a[2]) * t,
  ];

  const out: SketchEntity[] = [];
  const seen = new Set<string>();
  const key = (a: Pt, b: Pt) => {
    const ka = `${a[0].toFixed(2)},${a[1].toFixed(2)}`;
    const kb = `${b[0].toFixed(2)},${b[1].toFixed(2)}`;
    return ka < kb ? `${ka}|${kb}` : `${kb}|${ka}`;
  };

  for (let i = 0; i + 2 < triangles.length; i += 3) {
    const i0 = triangles[i];
    const i1 = triangles[i + 1];
    const i2 = triangles[i + 2];
    const d0 = signedDist(i0);
    const d1 = signedDist(i1);
    const d2 = signedDist(i2);
    const cross: Pt[] = [];
    const pairs: Array<[number, number, number, number]> = [
      [i0, d0, i1, d1],
      [i1, d1, i2, d2],
      [i2, d2, i0, d0],
    ];
    for (const [ia, da, ib, db] of pairs) {
      if ((da > 1e-5 && db < -1e-5) || (da < -1e-5 && db > 1e-5)) {
        const t = da / (da - db);
        cross.push(worldToPlane2D(frame, lerp3(pt3(ia), pt3(ib), t)));
      } else if (Math.abs(da) <= 1e-5 && Math.abs(db) <= 1e-5) {
        cross.push(worldToPlane2D(frame, pt3(ia)), worldToPlane2D(frame, pt3(ib)));
      }
    }
    if (cross.length >= 2) {
      const a = cross[0];
      const b = cross[1];
      if (Math.hypot(a[0] - b[0], a[1] - b[1]) > 0.05) {
        const k = key(a, b);
        if (!seen.has(k)) {
          seen.add(k);
          out.push(mkLine(a, b));
        }
      }
    }
  }
  return out;
}
