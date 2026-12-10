import type { SketchFeature } from '../types/cad';
import {
  computeArcFromThreePoints,
  resolveSketchEntityDimensions,
  sampleEntityPoints2D,
} from './planeMath';

function fmt(n: number): string {
  return Number.isFinite(n) ? n.toFixed(6) : '0.000000';
}

function dxfLine(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  layer: string,
): string[] {
  return [
    '0',
    'LINE',
    '8',
    layer,
    '10',
    fmt(x1),
    '20',
    fmt(y1),
    '30',
    '0.0',
    '11',
    fmt(x2),
    '21',
    fmt(y2),
    '31',
    '0.0',
  ];
}

/**
 * Serializes a 2D SketchFeature (with resolved variable dimensions) to ASCII AutoCAD R12 DXF.
 */
export function serializeSketchToDXF(sketch: SketchFeature): string {
  const lines: string[] = [
    '0',
    'SECTION',
    '2',
    'HEADER',
    '9',
    '$INSUNITS',
    '70',
    '4', // millimeters
    '0',
    'ENDSEC',
    '0',
    'SECTION',
    '2',
    'TABLES',
    '0',
    'TABLE',
    '2',
    'LAYER',
    '70',
    '2',
    '0',
    'LAYER',
    '2',
    '0',
    '70',
    '0',
    '62',
    '7',
    '6',
    'CONTINUOUS',
    '0',
    'LAYER',
    '2',
    'CONSTRUCTION',
    '70',
    '0',
    '62',
    '8',
    '6',
    'DASHED',
    '0',
    'ENDTAB',
    '0',
    'ENDSEC',
    '0',
    'SECTION',
    '2',
    'ENTITIES',
  ];

  for (const raw of sketch.entities) {
    const ent = resolveSketchEntityDimensions(raw, sketch.variables);
    const layer = ent.construction ? 'CONSTRUCTION' : '0';

    if (ent.kind === 'line') {
      lines.push(...dxfLine(ent.x1, ent.y1, ent.x2, ent.y2, layer));
    } else if (ent.kind === 'rectangle') {
      if ((ent.cornerRadius ?? 0) > 0.05) {
        const pts = sampleEntityPoints2D(ent, 32);
        for (let i = 0; i < pts.length - 1; i++) {
          lines.push(
            ...dxfLine(pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1], layer),
          );
        }
      } else {
        const hw = ent.width / 2;
        const hh = ent.height / 2;
        const x0 = ent.cx - hw;
        const x1 = ent.cx + hw;
        const y0 = ent.cy - hh;
        const y1 = ent.cy + hh;
        lines.push(
          ...dxfLine(x0, y0, x1, y0, layer),
          ...dxfLine(x1, y0, x1, y1, layer),
          ...dxfLine(x1, y1, x0, y1, layer),
          ...dxfLine(x0, y1, x0, y0, layer),
        );
      }
    } else if (ent.kind === 'circle') {
      lines.push(
        '0',
        'CIRCLE',
        '8',
        layer,
        '10',
        fmt(ent.cx),
        '20',
        fmt(ent.cy),
        '30',
        '0.0',
        '40',
        fmt(ent.radius),
      );
    } else if (ent.kind === 'arc') {
      const arc = computeArcFromThreePoints(
        ent.x1,
        ent.y1,
        ent.mx,
        ent.my,
        ent.x2,
        ent.y2,
      );
      if (!arc) {
        lines.push(...dxfLine(ent.x1, ent.y1, ent.x2, ent.y2, layer));
      } else {
        const radToDeg = (rad: number) =>
          (((rad * 180) / Math.PI) % 360 + 360) % 360;
        // DXF ARC angles are always counter-clockwise from startAngle (50) to endAngle (51)
        const startDeg = arc.ccw
          ? radToDeg(arc.startAngle)
          : radToDeg(arc.endAngle);
        const endDeg = arc.ccw
          ? radToDeg(arc.endAngle)
          : radToDeg(arc.startAngle);
        lines.push(
          '0',
          'ARC',
          '8',
          layer,
          '10',
          fmt(arc.cx),
          '20',
          fmt(arc.cy),
          '30',
          '0.0',
          '40',
          fmt(arc.radius),
          '50',
          fmt(startDeg),
          '51',
          fmt(endDeg),
        );
      }
    } else if (ent.kind === 'point') {
      lines.push(
        '0',
        'POINT',
        '8',
        layer,
        '10',
        fmt(ent.x),
        '20',
        fmt(ent.y),
        '30',
        '0.0',
      );
    } else if (ent.kind === 'text') {
      lines.push(
        '0',
        'TEXT',
        '8',
        layer,
        '10',
        fmt(ent.x),
        '20',
        fmt(ent.y),
        '30',
        '0.0',
        '40',
        fmt(ent.fontSize),
        '1',
        ent.text || 'TEXT',
      );
    } else if (
      ent.kind === 'polygon' ||
      ent.kind === 'ellipse' ||
      ent.kind === 'elliptical-arc' ||
      ent.kind === 'slot' ||
      ent.kind === 'spline' ||
      ent.kind === 'bezier' ||
      ent.kind === 'conic'
    ) {
      const pts = sampleEntityPoints2D(ent, 48);
      for (let i = 0; i < pts.length - 1; i++) {
        lines.push(
          ...dxfLine(pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1], layer),
        );
      }
    }
  }

  lines.push('0', 'ENDSEC', '0', 'EOF');
  return lines.join('\n');
}

export function downloadSketchDXF(sketch: SketchFeature): void {
  const dxf = serializeSketchToDXF(sketch);
  const blob = new Blob([dxf], { type: 'application/dxf' });
  const safeName =
    sketch.name
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9-_]+/g, '-') || 'sketch';
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = `${safeName}.dxf`;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
}
