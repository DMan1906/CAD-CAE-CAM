import { Box, Compass, Layers, Spline, Variable } from 'lucide-react';
import { useCadStore } from '../../store/useCadStore';
import type {
  Curve3DFeature,
  CustomScriptFeature,
  FillPatternFeature,
  FrameFeature,
  FrameProfileKind,
  MateConnectorFeature,
  QueryVariableFeature,
  SheetMetalEdgeId,
  SheetMetalFeature,
  SketchFeature,
  SpurGearFeature,
  SurfaceFeature,
} from '../../types/cad';

export function SurfaceInspector({ feature }: { feature: SurfaceFeature }) {
  const updateFeature = useCadStore((s) => s.updateFeature);
  const snapshotForUndo = useCadStore((s) => s.snapshotForUndo);
  const pickingFacesForFeatureId = useCadStore(
    (s) => s.pickingFacesForFeatureId,
  );
  const startPickingFacesForFeature = useCadStore(
    (s) => s.startPickingFacesForFeature,
  );
  const stopPickingFacesForFeature = useCadStore(
    (s) => s.stopPickingFacesForFeature,
  );
  const sketches = useCadStore((s) =>
    s.history.present.features.filter((f): f is SketchFeature => f.type === 'sketch'),
  );
  const isPicking = pickingFacesForFeatureId === feature.id;

  return (
    <div className="space-y-3">
      <div className="rounded border border-sky-500/30 bg-sky-600/10 p-2 text-[11px] font-medium text-sky-200 flex items-center gap-1.5">
        <Layers className="h-3.5 w-3.5" />
        <span>Surface Modeling ({feature.mode})</span>
      </div>
      <div className="grid grid-cols-3 gap-1 rounded border border-[#2a303c] bg-[#0f1115] p-0.5">
        {(['offset', 'ruled', 'fill'] as const).map((m) => (
          <button
            key={m}
            type="button"
            onClick={() => updateFeature(feature.id, { mode: m })}
            className={`rounded py-1 text-[11px] font-medium capitalize cursor-pointer ${
              feature.mode === m
                ? 'bg-sky-600/30 text-sky-200 border border-sky-500/40'
                : 'border border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            {m}
          </button>
        ))}
      </div>

      {feature.mode === 'offset' && (
        <>
          <button
            type="button"
            onClick={() =>
              isPicking
                ? stopPickingFacesForFeature()
                : startPickingFacesForFeature(feature.id)
            }
            className="w-full rounded border border-sky-500/40 bg-sky-600/15 py-1.5 text-[11px] font-medium text-sky-200 hover:bg-sky-600/30 cursor-pointer"
          >
            {isPicking
              ? `Done Picking (${feature.faceIndices.length})`
              : `Pick Source Face (${feature.faceIndices.length})`}
          </button>
          <label className="flex items-center justify-between text-[11px] text-slate-300">
            <span>Offset (mm)</span>
            <input
              type="number"
              step={0.5}
              value={feature.offsetMm}
              onFocus={snapshotForUndo}
              onChange={(e) =>
                updateFeature(
                  feature.id,
                  { offsetMm: parseFloat(e.target.value) || 0 },
                  { recordHistory: false },
                )
              }
              className="w-20 rounded border border-[#2a303c] bg-[#0f1115] px-2 py-0.5 text-right text-[11px] text-slate-100"
            />
          </label>
        </>
      )}

      {feature.mode !== 'offset' && sketches.length > 0 && (
        <div className="space-y-1.5">
          <div className="text-[10px] uppercase tracking-wider text-slate-500">
            Boundary / Section Sketch
          </div>
          <select
            value={feature.sketchIds[0] ?? ''}
            onChange={(e) =>
              updateFeature(feature.id, {
                sketchIds:
                  feature.mode === 'ruled' && feature.sketchIds[1]
                    ? [e.target.value, feature.sketchIds[1]]
                    : [e.target.value],
              })
            }
            className="h-7 w-full rounded border border-[#2a303c] bg-[#0f1115] px-2 text-[11px] text-slate-200"
          >
            {sketches.map((sk) => (
              <option key={sk.id} value={sk.id}>
                {sk.name}
              </option>
            ))}
          </select>
        </div>
      )}
    </div>
  );
}

export function Curve3DInspector({ feature }: { feature: Curve3DFeature }) {
  const updateFeature = useCadStore((s) => s.updateFeature);
  const snapshotForUndo = useCadStore((s) => s.snapshotForUndo);

  return (
    <div className="space-y-3">
      <div className="rounded border border-pink-500/30 bg-pink-600/10 p-2 text-[11px] font-medium text-pink-200 flex items-center gap-1.5">
        <Spline className="h-3.5 w-3.5" />
        <span>3D Curve ({feature.mode})</span>
      </div>
      <div className="grid grid-cols-3 gap-1 rounded border border-[#2a303c] bg-[#0f1115] p-0.5">
        {(
          [
            { id: 'fit-spline', label: 'Fit' },
            { id: 'bridging', label: 'Bridge' },
            { id: 'routing', label: 'Route' },
          ] as const
        ).map((m) => (
          <button
            key={m.id}
            type="button"
            onClick={() => updateFeature(feature.id, { mode: m.id })}
            className={`rounded py-1 text-[11px] font-medium cursor-pointer ${
              feature.mode === m.id
                ? 'bg-pink-600/30 text-pink-200 border border-pink-500/40'
                : 'border border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            {m.label}
          </button>
        ))}
      </div>
      <label className="flex items-center justify-between text-[11px] text-slate-300">
        <span>Pipe Radius (mm)</span>
        <input
          type="number"
          min={0.3}
          step={0.2}
          value={feature.pipeRadius}
          onFocus={snapshotForUndo}
          onChange={(e) =>
            updateFeature(
              feature.id,
              { pipeRadius: Math.max(0.3, parseFloat(e.target.value) || 0.3) },
              { recordHistory: false },
            )
          }
          className="w-20 rounded border border-[#2a303c] bg-[#0f1115] px-2 py-0.5 text-right text-[11px] text-slate-100"
        />
      </label>
      <div className="space-y-1">
        <div className="text-[10px] uppercase tracking-wider text-slate-500">
          3D Points ({feature.points.length})
        </div>
        {feature.points.map((pt, idx) => (
          <div key={idx} className="grid grid-cols-3 gap-1">
            {([0, 1, 2] as const).map((ax) => (
              <input
                key={ax}
                type="number"
                step={2}
                value={pt[ax]}
                onFocus={snapshotForUndo}
                onChange={(e) => {
                  const val = parseFloat(e.target.value) || 0;
                  const nextPts = feature.points.map((p, pIdx) =>
                    pIdx === idx
                      ? (p.map((v, cIdx) => (cIdx === ax ? val : v)) as [
                          number,
                          number,
                          number,
                        ])
                      : p,
                  );
                  updateFeature(
                    feature.id,
                    { points: nextPts },
                    { recordHistory: false },
                  );
                }}
                className="rounded border border-[#2a303c] bg-[#0f1115] px-1.5 py-0.5 text-right text-[10px] text-slate-200 tabular-nums"
              />
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}

export function MateConnectorInspector({
  feature,
}: {
  feature: MateConnectorFeature;
}) {
  const updateFeature = useCadStore((s) => s.updateFeature);
  const snapshotForUndo = useCadStore((s) => s.snapshotForUndo);

  return (
    <div className="space-y-3">
      <div className="rounded border border-cyan-500/30 bg-cyan-600/10 p-2 text-[11px] font-medium text-cyan-200 flex items-center gap-1.5">
        <Compass className="h-3.5 w-3.5" />
        <span>Part Studio Mate Connector</span>
      </div>
      {(
        [
          { key: 'offsetX', label: 'Offset X (mm)' },
          { key: 'offsetY', label: 'Offset Y (mm)' },
          { key: 'offsetZ', label: 'Offset Z (mm)' },
          { key: 'rotZDeg', label: 'Rotate Z (°)' },
        ] as const
      ).map((item) => (
        <label
          key={item.key}
          className="flex items-center justify-between text-[11px] text-slate-300"
        >
          <span>{item.label}</span>
          <input
            type="number"
            step={item.key === 'rotZDeg' ? 15 : 1}
            value={feature[item.key]}
            onFocus={snapshotForUndo}
            onChange={(e) =>
              updateFeature(
                feature.id,
                { [item.key]: parseFloat(e.target.value) || 0 },
                { recordHistory: false },
              )
            }
            className="w-20 rounded border border-[#2a303c] bg-[#0f1115] px-2 py-0.5 text-right text-[11px] text-slate-100"
          />
        </label>
      ))}
    </div>
  );
}

export function QueryVariableInspector({
  feature,
}: {
  feature: QueryVariableFeature;
}) {
  const updateFeature = useCadStore((s) => s.updateFeature);
  const bodies = useCadStore((s) => s.bodies);
  const targetBody =
    bodies.find((b) => b.id === feature.targetBodyId) ?? bodies[0];

  let liveVal: number | undefined;
  if (targetBody) {
    if (feature.metric === 'volume') liveVal = targetBody.summary.volume;
    else if (feature.metric === 'area') liveVal = targetBody.summary.area;
    else {
      const bb = targetBody.summary.boundingBox;
      liveVal =
        feature.metric === 'bbox-x'
          ? bb.max[0] - bb.min[0]
          : feature.metric === 'bbox-y'
            ? bb.max[1] - bb.min[1]
            : bb.max[2] - bb.min[2];
    }
  }

  return (
    <div className="space-y-3">
      <div className="rounded border border-emerald-500/30 bg-emerald-600/10 p-2 text-[11px] font-medium text-emerald-200 flex items-center gap-1.5">
        <Variable className="h-3.5 w-3.5" />
        <span>Query Variable (#{feature.variableName})</span>
      </div>
      <label className="block space-y-1 text-[11px] text-slate-300">
        <span className="text-[10px] uppercase tracking-wider text-slate-500">
          Variable Name
        </span>
        <input
          type="text"
          value={feature.variableName}
          onChange={(e) =>
            updateFeature(feature.id, {
              variableName: e.target.value.replace(/\s+/g, '_'),
            })
          }
          className="w-full rounded border border-[#2a303c] bg-[#0f1115] px-2 py-1 text-[11px] text-slate-100"
        />
      </label>
      <div className="space-y-1">
        <div className="text-[10px] uppercase tracking-wider text-slate-500">
          Measured Quantity
        </div>
        <select
          value={feature.metric}
          onChange={(e) =>
            updateFeature(feature.id, {
              metric: e.target.value as QueryVariableFeature['metric'],
            })
          }
          className="h-7 w-full rounded border border-[#2a303c] bg-[#0f1115] px-2 text-[11px] text-slate-200"
        >
          <option value="bbox-x">Bounding Box X</option>
          <option value="bbox-y">Bounding Box Y</option>
          <option value="bbox-z">Bounding Box Z</option>
          <option value="volume">B-Rep Volume (mm³)</option>
          <option value="area">B-Rep Surface Area (mm²)</option>
        </select>
      </div>
      {liveVal !== undefined && (
        <div className="rounded border border-[#2a303c] bg-[#0f1115] px-2.5 py-1.5 text-[11px] flex justify-between tabular-nums">
          <span className="text-slate-400">Live Value</span>
          <span className="font-semibold text-emerald-300">
            {liveVal.toFixed(2)}
          </span>
        </div>
      )}
    </div>
  );
}

export function FrameInspector({ feature }: { feature: FrameFeature }) {
  const updateFeature = useCadStore((s) => s.updateFeature);
  const snapshotForUndo = useCadStore((s) => s.snapshotForUndo);
  const bodies = useCadStore((s) => s.bodies);
  const profiles: Array<{ id: FrameProfileKind; label: string }> = [
    { id: 'square-tube', label: 'Square Tube' },
    { id: 'rect-tube', label: 'Rect Tube' },
    { id: 'round-pipe', label: 'Round Pipe' },
    { id: 'c-channel', label: 'C-Channel' },
    { id: 'l-angle', label: 'L-Angle' },
    { id: 'i-beam', label: 'I-Beam' },
  ];
  const cutBody = bodies.find((b) => b.name.includes(feature.name));

  return (
    <div className="space-y-3">
      <div className="rounded border border-amber-500/30 bg-amber-600/10 p-2 text-[11px] font-medium text-amber-200 flex items-center gap-1.5">
        <Box className="h-3.5 w-3.5" />
        <span>Structural Frame / Weldment</span>
      </div>
      <div className="grid grid-cols-2 gap-1">
        {profiles.map((p) => (
          <button
            key={p.id}
            type="button"
            onClick={() => updateFeature(feature.id, { profile: p.id })}
            className={`rounded border py-1 text-[10px] font-medium cursor-pointer ${
              feature.profile === p.id
                ? 'border-amber-400/60 bg-amber-600/25 text-amber-200'
                : 'border-[#2a303c] bg-[#0f1115] text-slate-400 hover:text-slate-200'
            }`}
          >
            {p.label}
          </button>
        ))}
      </div>
      {(
        [
          { key: 'width', label: 'Profile Width (mm)', min: 3 },
          { key: 'height', label: 'Profile Height (mm)', min: 3 },
          { key: 'wallThickness', label: 'Wall Thickness (mm)', min: 0.5 },
        ] as const
      ).map((item) => (
        <label
          key={item.key}
          className="flex items-center justify-between text-[11px] text-slate-300"
        >
          <span>{item.label}</span>
          <input
            type="number"
            min={item.min}
            step={0.5}
            value={feature[item.key]}
            onFocus={snapshotForUndo}
            onChange={(e) =>
              updateFeature(
                feature.id,
                { [item.key]: Math.max(item.min, parseFloat(e.target.value) || item.min) },
                { recordHistory: false },
              )
            }
            className="w-20 rounded border border-[#2a303c] bg-[#0f1115] px-2 py-0.5 text-right text-[11px] text-slate-100"
          />
        </label>
      ))}
      <label className="flex items-center justify-between text-[11px] text-slate-300 cursor-pointer">
        <span>End Caps</span>
        <input
          type="checkbox"
          checked={feature.addEndCaps}
          onChange={(e) =>
            updateFeature(feature.id, { addEndCaps: e.target.checked })
          }
          className="h-3.5 w-3.5 rounded accent-amber-500 cursor-pointer"
        />
      </label>
      <label className="flex items-center justify-between text-[11px] text-slate-300 cursor-pointer">
        <span>Corner Gussets</span>
        <input
          type="checkbox"
          checked={feature.addGussets}
          onChange={(e) =>
            updateFeature(feature.id, { addGussets: e.target.checked })
          }
          className="h-3.5 w-3.5 rounded accent-amber-500 cursor-pointer"
        />
      </label>
      {cutBody && (
        <div className="rounded border border-[#2a303c] bg-[#0f1115] px-2.5 py-1.5 text-[10px] text-amber-300 flex justify-between">
          <span className="text-slate-400">Cut List Tag</span>
          <span>{cutBody.name}</span>
        </div>
      )}
    </div>
  );
}

export function SheetMetalInspector({
  feature,
}: {
  feature: SheetMetalFeature;
}) {
  const updateFeature = useCadStore((s) => s.updateFeature);
  const snapshotForUndo = useCadStore((s) => s.snapshotForUndo);

  const bendAngleRad = ((feature.flangeAngleDeg || 90) * Math.PI) / 180;
  const bendAllowance =
    bendAngleRad * (feature.bendRadius + feature.kFactor * feature.thickness);
  const xFlanges =
    (feature.flangeEdges.includes('left') ? 1 : 0) +
    (feature.flangeEdges.includes('right') ? 1 : 0);
  const yFlanges =
    (feature.flangeEdges.includes('front') ? 1 : 0) +
    (feature.flangeEdges.includes('back') ? 1 : 0);
  const flatW =
    feature.width +
    xFlanges * (feature.flangeHeight + bendAllowance - feature.thickness) +
    feature.tabLength;
  const flatD =
    feature.depth +
    yFlanges * (feature.flangeHeight + bendAllowance - feature.thickness);

  const toggleEdge = (edge: SheetMetalEdgeId) => {
    const next = feature.flangeEdges.includes(edge)
      ? feature.flangeEdges.filter((e) => e !== edge)
      : [...feature.flangeEdges, edge];
    updateFeature(feature.id, { flangeEdges: next });
  };

  return (
    <div className="space-y-3">
      <div className="rounded border border-slate-500/40 bg-slate-700/20 p-2 text-[11px] font-medium text-slate-200 flex items-center gap-1.5">
        <Layers className="h-3.5 w-3.5 text-cyan-400" />
        <span>Sheet Metal Model</span>
      </div>
      {(
        [
          { key: 'width', label: 'Base Width (mm)', min: 5, step: 2 },
          { key: 'depth', label: 'Base Depth (mm)', min: 5, step: 2 },
          { key: 'thickness', label: 'Thickness t (mm)', min: 0.4, step: 0.25 },
          { key: 'bendRadius', label: 'Bend Radius R (mm)', min: 0.5, step: 0.5 },
          { key: 'kFactor', label: 'K-Factor', min: 0.1, step: 0.02 },
          { key: 'flangeHeight', label: 'Flange Height (mm)', min: 3, step: 1 },
          { key: 'flangeAngleDeg', label: 'Flange Angle (°)', min: 15, step: 5 },
          { key: 'cornerBreakMm', label: 'Corner Break (mm)', min: 0, step: 0.5 },
          { key: 'tabLength', label: 'Tab Length (mm)', min: 0, step: 1 },
        ] as const
      ).map((item) => (
        <label
          key={item.key}
          className="flex items-center justify-between text-[11px] text-slate-300"
        >
          <span>{item.label}</span>
          <input
            type="number"
            min={item.min}
            step={item.step}
            value={feature[item.key]}
            onFocus={snapshotForUndo}
            onChange={(e) =>
              updateFeature(
                feature.id,
                {
                  [item.key]: Math.max(
                    item.min,
                    parseFloat(e.target.value) || item.min,
                  ),
                },
                { recordHistory: false },
              )
            }
            className="w-20 rounded border border-[#2a303c] bg-[#0f1115] px-2 py-0.5 text-right text-[11px] text-slate-100"
          />
        </label>
      ))}
      <div className="space-y-1">
        <div className="text-[10px] uppercase tracking-wider text-slate-500">
          Flange Edges
        </div>
        <div className="grid grid-cols-4 gap-1">
          {(['front', 'back', 'left', 'right'] as SheetMetalEdgeId[]).map(
            (edge) => (
              <button
                key={edge}
                type="button"
                onClick={() => toggleEdge(edge)}
                className={`rounded border py-1 text-[10px] font-medium capitalize cursor-pointer ${
                  feature.flangeEdges.includes(edge)
                    ? 'border-cyan-400/60 bg-cyan-600/25 text-cyan-200'
                    : 'border-[#2a303c] bg-[#0f1115] text-slate-400 hover:text-slate-200'
                }`}
              >
                {edge}
              </button>
            ),
          )}
        </div>
      </div>
      <label className="flex items-center justify-between text-[11px] text-slate-300 cursor-pointer">
        <span>Folded Hem Lip</span>
        <input
          type="checkbox"
          checked={feature.addHem}
          onChange={(e) =>
            updateFeature(feature.id, { addHem: e.target.checked })
          }
          className="h-3.5 w-3.5 rounded accent-cyan-500 cursor-pointer"
        />
      </label>
      <div className="rounded border border-cyan-500/30 bg-[#0f1115] p-2 text-[10px] space-y-1 tabular-nums">
        <div className="flex justify-between">
          <span className="text-slate-400">Bend Allowance (BA)</span>
          <span className="text-cyan-300">{bendAllowance.toFixed(2)} mm</span>
        </div>
        <div className="flex justify-between">
          <span className="text-slate-400">Flat Pattern Blank</span>
          <span className="text-emerald-300">
            {flatW.toFixed(1)} × {flatD.toFixed(1)} mm
          </span>
        </div>
      </div>
    </div>
  );
}

export function SpurGearInspector({ feature }: { feature: SpurGearFeature }) {
  const updateFeature = useCadStore((s) => s.updateFeature);
  const snapshotForUndo = useCadStore((s) => s.snapshotForUndo);
  const pitchD = feature.moduleMm * feature.teeth;

  return (
    <div className="space-y-3">
      <div className="rounded border border-amber-500/30 bg-amber-600/10 p-2 text-[11px] font-medium text-amber-200 flex items-center justify-between">
        <span>Involute Spur Gear</span>
        <span className="text-[10px] text-amber-300">PD Ø{pitchD.toFixed(1)} mm</span>
      </div>
      {(
        [
          { key: 'moduleMm', label: 'Module m (mm)', min: 0.5, step: 0.25 },
          { key: 'teeth', label: 'Teeth (z)', min: 6, step: 1 },
          { key: 'pressureAngleDeg', label: 'Pressure Angle (°)', min: 14.5, step: 0.5 },
          { key: 'thickness', label: 'Gear Width (mm)', min: 1, step: 1 },
          { key: 'boreDiameter', label: 'Center Bore Ø (mm)', min: 0, step: 1 },
        ] as const
      ).map((item) => (
        <label
          key={item.key}
          className="flex items-center justify-between text-[11px] text-slate-300"
        >
          <span>{item.label}</span>
          <input
            type="number"
            min={item.min}
            step={item.step}
            value={feature[item.key]}
            onFocus={snapshotForUndo}
            onChange={(e) =>
              updateFeature(
                feature.id,
                {
                  [item.key]: Math.max(
                    item.min,
                    parseFloat(e.target.value) || item.min,
                  ),
                },
                { recordHistory: false },
              )
            }
            className="w-20 rounded border border-[#2a303c] bg-[#0f1115] px-2 py-0.5 text-right text-[11px] text-slate-100"
          />
        </label>
      ))}
    </div>
  );
}

export function FillPatternInspector({
  feature,
}: {
  feature: FillPatternFeature;
}) {
  const updateFeature = useCadStore((s) => s.updateFeature);
  const snapshotForUndo = useCadStore((s) => s.snapshotForUndo);

  return (
    <div className="space-y-3">
      <div className="rounded border border-sky-500/30 bg-sky-600/10 p-2 text-[11px] font-medium text-sky-200">
        Fill Pattern ({feature.layout.toUpperCase()} / {feature.cellShape})
      </div>
      <div className="grid grid-cols-3 gap-1 rounded border border-[#2a303c] bg-[#0f1115] p-0.5">
        {(['hex', 'grid', 'staggered'] as const).map((l) => (
          <button
            key={l}
            type="button"
            onClick={() => updateFeature(feature.id, { layout: l })}
            className={`rounded py-1 text-[10px] font-medium capitalize cursor-pointer ${
              feature.layout === l
                ? 'bg-sky-600/30 text-sky-200 border border-sky-500/40'
                : 'border border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            {l}
          </button>
        ))}
      </div>
      <div className="grid grid-cols-3 gap-1 rounded border border-[#2a303c] bg-[#0f1115] p-0.5">
        {(['hex', 'circle', 'square'] as const).map((s) => (
          <button
            key={s}
            type="button"
            onClick={() => updateFeature(feature.id, { cellShape: s })}
            className={`rounded py-1 text-[10px] font-medium capitalize cursor-pointer ${
              feature.cellShape === s
                ? 'bg-cyan-600/30 text-cyan-200 border border-cyan-500/40'
                : 'border border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            {s}
          </button>
        ))}
      </div>
      {(
        [
          { key: 'boundaryWidth', label: 'Boundary W (mm)', min: 6 },
          { key: 'boundaryHeight', label: 'Boundary H (mm)', min: 6 },
          { key: 'cellDiameter', label: 'Cell Size Ø (mm)', min: 2 },
          { key: 'spacing', label: 'Pitch Spacing (mm)', min: 3 },
          { key: 'depth', label: 'Extrude/Cut Depth (mm)', min: 1 },
        ] as const
      ).map((item) => (
        <label
          key={item.key}
          className="flex items-center justify-between text-[11px] text-slate-300"
        >
          <span>{item.label}</span>
          <input
            type="number"
            min={item.min}
            step={1}
            value={feature[item.key]}
            onFocus={snapshotForUndo}
            onChange={(e) =>
              updateFeature(
                feature.id,
                {
                  [item.key]: Math.max(
                    item.min,
                    parseFloat(e.target.value) || item.min,
                  ),
                },
                { recordHistory: false },
              )
            }
            className="w-20 rounded border border-[#2a303c] bg-[#0f1115] px-2 py-0.5 text-right text-[11px] text-slate-100"
          />
        </label>
      ))}
    </div>
  );
}

export function CustomScriptInspector({
  feature,
}: {
  feature: CustomScriptFeature;
}) {
  const updateFeature = useCadStore((s) => s.updateFeature);
  const snapshotForUndo = useCadStore((s) => s.snapshotForUndo);

  return (
    <div className="space-y-3">
      <div className="rounded border border-purple-500/30 bg-purple-600/10 p-2 text-[11px] font-medium text-purple-200">
        Custom Feature Generator ({feature.scriptKind})
      </div>
      <div className="grid grid-cols-2 gap-1">
        {(
          [
            { id: 'torus', label: 'Torus Ring' },
            { id: 'cone', label: 'Frustum Cone' },
            { id: 'prism-shell', label: 'Prism Shell' },
            { id: 'ribbed-flange', label: 'Flange Disk' },
          ] as const
        ).map((k) => (
          <button
            key={k.id}
            type="button"
            onClick={() => updateFeature(feature.id, { scriptKind: k.id })}
            className={`rounded border py-1 text-[10px] font-medium cursor-pointer ${
              feature.scriptKind === k.id
                ? 'border-purple-400/60 bg-purple-600/25 text-purple-200'
                : 'border-[#2a303c] bg-[#0f1115] text-slate-400 hover:text-slate-200'
            }`}
          >
            {k.label}
          </button>
        ))}
      </div>
      {(
        [
          { key: 'paramA', label: 'Param A (R / Major)' },
          { key: 'paramB', label: 'Param B (r / Sides)' },
          { key: 'paramC', label: 'Param C (Height)' },
        ] as const
      ).map((item) => (
        <label
          key={item.key}
          className="flex items-center justify-between text-[11px] text-slate-300"
        >
          <span>{item.label}</span>
          <input
            type="number"
            min={1}
            step={1}
            value={feature[item.key]}
            onFocus={snapshotForUndo}
            onChange={(e) =>
              updateFeature(
                feature.id,
                { [item.key]: Math.max(1, parseFloat(e.target.value) || 1) },
                { recordHistory: false },
              )
            }
            className="w-20 rounded border border-[#2a303c] bg-[#0f1115] px-2 py-0.5 text-right text-[11px] text-slate-100"
          />
        </label>
      ))}
    </div>
  );
}
