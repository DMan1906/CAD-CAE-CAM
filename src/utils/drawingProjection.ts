import type { SerializedBodyMesh } from '../kernel/protocol';

type ViewKind = 'front' | 'top' | 'right' | 'iso';

function projectPoint(p: [number, number, number], view: ViewKind): [number, number] {
  const [x, y, z] = p;
  if (view === 'front') return [x, -z];
  if (view === 'top') return [x, -y];
  if (view === 'right') return [y, -z];
  // Isometric 35.26° / 45°
  const cos45 = 0.70710678;
  const isoX = (x - y) * cos45;
  const isoY = (x + y) * 0.408248 - z * 0.816497;
  return [isoX, isoY];
}

function renderProjectedView(
  bodies: SerializedBodyMesh[],
  view: ViewKind,
  label: string,
  box: { x: number; y: number; w: number; h: number },
): string {
  const segs: Array<[number, number, number, number]> = [];
  let minU = Infinity;
  let minV = Infinity;
  let maxU = -Infinity;
  let maxV = -Infinity;

  for (const body of bodies) {
    const lines = body.edges.lines;
    for (let i = 0; i + 5 < lines.length; i += 6) {
      const a = projectPoint([lines[i], lines[i + 1], lines[i + 2]], view);
      const b = projectPoint([lines[i + 3], lines[i + 4], lines[i + 5]], view);
      if (Math.hypot(b[0] - a[0], b[1] - a[1]) < 1e-4) continue;
      segs.push([a[0], a[1], b[0], b[1]]);
      minU = Math.min(minU, a[0], b[0]);
      maxU = Math.max(maxU, a[0], b[0]);
      minV = Math.min(minV, a[1], b[1]);
      maxV = Math.max(maxV, a[1], b[1]);
    }
  }

  const spanU = Math.max(1, maxU - minU);
  const spanV = Math.max(1, maxV - minV);
  const pad = 42;
  const scale = Number.isFinite(minU)
    ? Math.min((box.w - pad * 2) / spanU, (box.h - pad * 2) / spanV)
    : 1;
  const cx = Number.isFinite(minU) ? (minU + maxU) * 0.5 : 0;
  const cy = Number.isFinite(minV) ? (minV + maxV) * 0.5 : 0;
  const midX = box.x + box.w * 0.5;
  const midY = box.y + box.h * 0.52;

  const lineXml = segs
    .map(([x1, y1, x2, y2]) => {
      const sx1 = (midX + (x1 - cx) * scale).toFixed(2);
      const sy1 = (midY + (y1 - cy) * scale).toFixed(2);
      const sx2 = (midX + (x2 - cx) * scale).toFixed(2);
      const sy2 = (midY + (y2 - cy) * scale).toFixed(2);
      return `<line x1="${sx1}" y1="${sy1}" x2="${sx2}" y2="${sy2}" />`;
    })
    .join('\n');

  const dimW = (maxU - minU).toFixed(1);
  const dimH = (maxV - minV).toFixed(1);
  const dimAnnotation =
    Number.isFinite(minU) && view !== 'iso'
      ? `<text x="${midX.toFixed(1)}" y="${(box.y + box.h - 14).toFixed(1)}" fill="#0284c7" font-size="11" font-family="monospace" text-anchor="middle">${dimW} × ${dimH} mm</text>`
      : '';

  return `<g>
  <rect x="${box.x}" y="${box.y}" width="${box.w}" height="${box.h}" fill="#ffffff" stroke="#cbd5e1" stroke-width="1" />
  <text x="${box.x + 12}" y="${box.y + 20}" fill="#334155" font-size="12" font-weight="bold" font-family="sans-serif">${label}</text>
  <g stroke="#0f172a" stroke-width="1.1" stroke-linecap="round">${lineXml}</g>
  ${dimAnnotation}
</g>`;
}

export function generateEngineeringDrawingSVG(
  bodies: SerializedBodyMesh[],
  title = 'VektorCAD Part Studio',
  materialLabel = 'Aluminum 6061',
): string {
  const W = 1188;
  const H = 840;

  let minX = Infinity;
  let minY = Infinity;
  let minZ = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  let maxZ = -Infinity;
  let totalVol = 0;

  for (const b of bodies) {
    const bb = b.summary.boundingBox;
    minX = Math.min(minX, bb.min[0]);
    minY = Math.min(minY, bb.min[1]);
    minZ = Math.min(minZ, bb.min[2]);
    maxX = Math.max(maxX, bb.max[0]);
    maxY = Math.max(maxY, bb.max[1]);
    maxZ = Math.max(maxZ, bb.max[2]);
    totalVol += b.summary.volume ?? 0;
  }

  const sizeW = Number.isFinite(minX) ? (maxX - minX).toFixed(1) : '0.0';
  const sizeD = Number.isFinite(minY) ? (maxY - minY).toFixed(1) : '0.0';
  const sizeH = Number.isFinite(minZ) ? (maxZ - minZ).toFixed(1) : '0.0';

  const views = [
    renderProjectedView(bodies, 'top', 'TOP VIEW (XY)', { x: 28, y: 28, w: 556, h: 355 }),
    renderProjectedView(bodies, 'iso', 'ISOMETRIC 3D', { x: 604, y: 28, w: 556, h: 355 }),
    renderProjectedView(bodies, 'front', 'FRONT VIEW (XZ)', { x: 28, y: 400, w: 556, h: 355 }),
    renderProjectedView(bodies, 'right', 'RIGHT VIEW (YZ)', { x: 604, y: 400, w: 556, h: 355 }),
  ].join('\n');

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">
  <rect x="0" y="0" width="${W}" height="${H}" fill="#f8fafc" />
  <rect x="16" y="16" width="${W - 32}" height="${H - 32}" fill="none" stroke="#0f172a" stroke-width="2" />
  ${views}
  <g transform="translate(28, 766)">
    <rect x="0" y="0" width="1132" height="50" fill="#ffffff" stroke="#0f172a" stroke-width="1.5" />
    <line x1="420" y1="0" x2="420" y2="50" stroke="#0f172a" stroke-width="1" />
    <line x1="780" y1="0" x2="780" y2="50" stroke="#0f172a" stroke-width="1" />
    <text x="14" y="21" font-size="14" font-weight="bold" fill="#0f172a" font-family="sans-serif">${title}</text>
    <text x="14" y="39" font-size="11" fill="#475569" font-family="monospace">ISO A3 Sheet 1/1 • Units: mm • Bodies: ${bodies.length}</text>
    <text x="434" y="21" font-size="11" fill="#334155" font-family="monospace">Envelope: ${sizeW} × ${sizeD} × ${sizeH} mm</text>
    <text x="434" y="39" font-size="11" fill="#334155" font-family="monospace">Total Volume: ${totalVol.toFixed(1)} mm³</text>
    <text x="796" y="21" font-size="11" fill="#334155" font-family="sans-serif">Material: ${materialLabel}</text>
    <text x="796" y="39" font-size="10" fill="#64748b" font-family="sans-serif">Third-Angle Projection • VektorCAD</text>
  </g>
</svg>`;
}
