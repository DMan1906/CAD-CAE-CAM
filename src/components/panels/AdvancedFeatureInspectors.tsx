import { useMemo } from 'react';
import { Box, Compass, Layers, Spline, Variable } from 'lucide-react';
import { useCadStore } from '../../store/useCadStore';
import type {
  Curve3DFeature,
  CustomScriptFeature,
  DecalFeature,
  DeleteFaceFeature,
  DerivedFeature,
  FaceBlendFeature,
  FillPatternFeature,
  FrameFeature,
  FrameProfileKind,
  MateConnectorFeature,
  ModifyFilletFeature,
  QueryVariableFeature,
  ReplaceFaceFeature,
  SheetMetalEdgeId,
  SheetMetalFeature,
  SketchFeature,
  SpurGearFeature,
  SurfaceFeature,
  TagProfileFeature,
  WrapFeature,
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
  const allFeatures = useCadStore((s) => s.history.present.features);
  const sketches = useMemo(
    () => allFeatures.filter((f): f is SketchFeature => f.type === 'sketch'),
    [allFeatures],
  );
  const isPicking = pickingFacesForFeatureId === feature.id;

  return (
    <div className="space-y-3">
      <div className="rounded border border-sky-500/30 bg-sky-600/10 p-2 text-[11px] font-medium text-sky-200 flex items-center gap-1.5">
        <Layers className="h-3.5 w-3.5" />
        <span>Surface Modeling ({feature.mode})</span>
      </div>
      <div className="grid grid-cols-3 gap-1 rounded border border-[#2a303c] bg-[#0f1115] p-0.5">
        {(
          [
            'offset',
            'ruled',
            'fill',
            'boundary',
            'move-boundary',
            'mutual-trim',
            'constrained',
          ] as const
        ).map((m) => (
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

      {feature.mode === 'move-boundary' && (
        <label className="flex items-center justify-between text-[11px] text-slate-300">
          <span>Boundary Extension (mm)</span>
          <input
            type="number"
            step={0.5}
            value={feature.extensionMm ?? 2}
            onFocus={snapshotForUndo}
            onChange={(e) =>
              updateFeature(
                feature.id,
                { extensionMm: parseFloat(e.target.value) || 0 },
                { recordHistory: false },
              )
            }
            className="w-20 rounded border border-[#2a303c] bg-[#0f1115] px-2 py-0.5 text-right text-[11px] text-slate-100"
          />
        </label>
      )}

      {feature.mode === 'constrained' && (
        <label className="flex items-center justify-between text-[11px] text-slate-300">
          <span>Surface Thickness (mm)</span>
          <input
            type="number"
            min={0.2}
            step={0.2}
            value={feature.thicknessMm}
            onFocus={snapshotForUndo}
            onChange={(e) =>
              updateFeature(
                feature.id,
                { thicknessMm: Math.max(0.2, parseFloat(e.target.value) || 0.2) },
                { recordHistory: false },
              )
            }
            className="w-20 rounded border border-[#2a303c] bg-[#0f1115] px-2 py-0.5 text-right text-[11px] text-slate-100"
          />
        </label>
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
                sketchIds: feature.sketchIds[1]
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
          {(feature.mode === 'ruled' ||
            feature.mode === 'boundary' ||
            feature.mode === 'mutual-trim') && (
            <select
              value={feature.sketchIds[1] ?? feature.sketchIds[0] ?? ''}
              onChange={(e) =>
                updateFeature(feature.id, {
                  sketchIds: [
                    feature.sketchIds[0] ?? sketches[0]?.id ?? '',
                    e.target.value,
                  ],
                })
              }
              className="h-7 w-full rounded border border-[#2a303c] bg-[#0f1115] px-2 text-[11px] text-slate-200"
            >
              {sketches.map((sk) => (
                <option key={sk.id} value={sk.id}>
                  2nd: {sk.name}
                </option>
              ))}
            </select>
          )}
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
            { id: 'projected', label: 'Proj' },
            { id: 'composite', label: 'Comp' },
            { id: 'intersection', label: 'Int' },
            { id: 'trim', label: 'Trim' },
            { id: 'offset', label: 'Off' },
            { id: 'isocline', label: 'Isocl' },
            { id: 'isoparametric', label: 'IsoUV' },
            { id: 'edit-curve', label: 'Edit' },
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
      {(feature.mode === 'offset' ||
        feature.mode === 'composite' ||
        feature.mode === 'trim') && (
        <label className="flex items-center justify-between text-[11px] text-slate-300">
          <span>Curve Offset (mm)</span>
          <input
            type="number"
            step={0.5}
            value={feature.offsetMm ?? 2}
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
      )}
      {feature.mode === 'trim' && (
        <div className="grid grid-cols-2 gap-2">
          <label className="flex flex-col gap-0.5 text-[10px] text-slate-400">
            <span>t Start</span>
            <input
              type="number"
              min={0}
              max={0.95}
              step={0.05}
              value={feature.tStart ?? 0}
              onFocus={snapshotForUndo}
              onChange={(e) =>
                updateFeature(
                  feature.id,
                  { tStart: Math.max(0, Math.min(0.95, parseFloat(e.target.value) || 0)) },
                  { recordHistory: false },
                )
              }
              className="rounded border border-[#2a303c] bg-[#0f1115] px-1.5 py-0.5 text-right text-[11px] text-slate-100"
            />
          </label>
          <label className="flex flex-col gap-0.5 text-[10px] text-slate-400">
            <span>t End</span>
            <input
              type="number"
              min={0.05}
              max={1}
              step={0.05}
              value={feature.tEnd ?? 1}
              onFocus={snapshotForUndo}
              onChange={(e) =>
                updateFeature(
                  feature.id,
                  { tEnd: Math.max(0.05, Math.min(1, parseFloat(e.target.value) || 1)) },
                  { recordHistory: false },
                )
              }
              className="rounded border border-[#2a303c] bg-[#0f1115] px-1.5 py-0.5 text-right text-[11px] text-slate-100"
            />
          </label>
        </div>
      )}
      {feature.mode === 'isocline' && (
        <label className="flex items-center justify-between text-[11px] text-slate-300">
          <span>Draft Angle (°)</span>
          <input
            type="number"
            min={0}
            max={85}
            step={1}
            value={feature.draftAngleDeg ?? 5}
            onFocus={snapshotForUndo}
            onChange={(e) =>
              updateFeature(
                feature.id,
                { draftAngleDeg: Math.max(0, Math.min(85, parseFloat(e.target.value) || 0)) },
                { recordHistory: false },
              )
            }
            className="w-20 rounded border border-[#2a303c] bg-[#0f1115] px-2 py-0.5 text-right text-[11px] text-slate-100"
          />
        </label>
      )}
      {feature.mode === 'isoparametric' && (
        <label className="flex items-center justify-between text-[11px] text-slate-300">
          <span>UV Parameter (0..1)</span>
          <input
            type="number"
            min={0}
            max={1}
            step={0.05}
            value={feature.uvParam ?? 0.5}
            onFocus={snapshotForUndo}
            onChange={(e) =>
              updateFeature(
                feature.id,
                { uvParam: Math.max(0, Math.min(1, parseFloat(e.target.value) || 0.5)) },
                { recordHistory: false },
              )
            }
            className="w-20 rounded border border-[#2a303c] bg-[#0f1115] px-2 py-0.5 text-right text-[11px] text-slate-100"
          />
        </label>
      )}
      {(feature.mode === 'projected' || feature.mode === 'intersection') && (
        <label className="flex items-center justify-between text-[11px] text-slate-300">
          <span>Projection Radius (mm)</span>
          <input
            type="number"
            min={2}
            step={1}
            value={feature.cylinderRadius ?? 20}
            onFocus={snapshotForUndo}
            onChange={(e) =>
              updateFeature(
                feature.id,
                { cylinderRadius: Math.max(2, parseFloat(e.target.value) || 20) },
                { recordHistory: false },
              )
            }
            className="w-20 rounded border border-[#2a303c] bg-[#0f1115] px-2 py-0.5 text-right text-[11px] text-slate-100"
          />
        </label>
      )}
      <div className="space-y-1">
        <div className="flex items-center justify-between">
          <span className="text-[10px] uppercase tracking-wider text-slate-500">
            3D Points ({feature.points.length})
          </span>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => {
                const last = feature.points[feature.points.length - 1] ?? [0, 0, 0];
                updateFeature(feature.id, {
                  points: [...feature.points, [last[0] + 10, last[1], last[2] + 5]],
                });
              }}
              className="rounded border border-[#2a303c] bg-[#1c2029] px-1.5 py-0.5 text-[10px] text-emerald-300 hover:text-white cursor-pointer"
            >
              + Pt
            </button>
            <button
              type="button"
              disabled={feature.points.length <= 2}
              onClick={() =>
                updateFeature(feature.id, {
                  points: feature.points.slice(0, -1),
                })
              }
              className="rounded border border-[#2a303c] bg-[#1c2029] px-1.5 py-0.5 text-[10px] text-rose-300 hover:text-white disabled:opacity-40 cursor-pointer"
            >
              - Pt
            </button>
          </div>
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
      <div className="space-y-1">
        <div className="text-[10px] uppercase tracking-wider text-slate-500">
          Joint Trim Mode
        </div>
        <div className="grid grid-cols-4 gap-1">
          {(['none', 'miter', 'butt', 'trim-to-face'] as const).map((tm) => (
            <button
              key={tm}
              type="button"
              onClick={() => updateFeature(feature.id, { trimMode: tm })}
              className={`rounded border py-0.5 text-[9px] font-medium cursor-pointer ${
                (feature.trimMode ?? 'none') === tm
                  ? 'border-amber-400/60 bg-amber-600/25 text-amber-200'
                  : 'border-[#2a303c] bg-[#0f1115] text-slate-400 hover:text-slate-200'
              }`}
            >
              {tm === 'trim-to-face' ? 'to-face' : tm}
            </button>
          ))}
        </div>
      </div>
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
      <div className="space-y-1">
        <div className="text-[10px] uppercase tracking-wider text-slate-500">
          Sheet Metal / Flex PCB Op
        </div>
        <div className="grid grid-cols-3 gap-1">
          {(
            [
              'standard',
              'bend',
              'jog',
              'form',
              'sm-loft',
              'make-joint',
              'corner',
              'bend-relief',
              'flex-pcb',
            ] as const
          ).map((sm) => (
            <button
              key={sm}
              type="button"
              onClick={() => updateFeature(feature.id, { subMode: sm })}
              className={`rounded border py-0.5 text-[9px] font-medium cursor-pointer ${
                (feature.subMode ?? 'standard') === sm
                  ? 'border-cyan-400/60 bg-cyan-600/25 text-cyan-200'
                  : 'border-[#2a303c] bg-[#0f1115] text-slate-400 hover:text-slate-200'
              }`}
            >
              {sm}
            </button>
          ))}
        </div>
        <label className="flex items-center justify-between text-[11px] text-slate-300 cursor-pointer">
          <span>Finish Sheet Metal / Flex PCB</span>
          <input
            type="checkbox"
            checked={Boolean(feature.finished)}
            onChange={(e) => updateFeature(feature.id, { finished: e.target.checked })}
            className="accent-emerald-500"
          />
        </label>
        {feature.subMode === 'jog' && (
          <label className="flex items-center justify-between text-[11px] text-slate-300">
            <span>Jog Height (mm)</span>
            <input
              type="number"
              min={1}
              step={1}
              value={feature.jogHeightMm ?? 8}
              onFocus={snapshotForUndo}
              onChange={(e) =>
                updateFeature(
                  feature.id,
                  { jogHeightMm: Math.max(1, parseFloat(e.target.value) || 8) },
                  { recordHistory: false },
                )
              }
              className="w-20 rounded border border-[#2a303c] bg-[#0f1115] px-2 py-0.5 text-right text-[11px] text-slate-100"
            />
          </label>
        )}
        {feature.subMode === 'bend-relief' && (
          <label className="flex items-center justify-between text-[11px] text-slate-300">
            <span>Bend Relief (mm)</span>
            <input
              type="number"
              min={0.5}
              step={0.5}
              value={feature.bendReliefMm ?? 2}
              onFocus={snapshotForUndo}
              onChange={(e) =>
                updateFeature(
                  feature.id,
                  { bendReliefMm: Math.max(0.5, parseFloat(e.target.value) || 2) },
                  { recordHistory: false },
                )
              }
              className="w-20 rounded border border-[#2a303c] bg-[#0f1115] px-2 py-0.5 text-right text-[11px] text-slate-100"
            />
          </label>
        )}
        {feature.subMode === 'flex-pcb' && (
          <label className="flex items-center justify-between text-[11px] text-slate-300">
            <span>Copper Flex Layers</span>
            <input
              type="number"
              min={1}
              max={8}
              step={1}
              value={feature.flexLayers ?? 2}
              onFocus={snapshotForUndo}
              onChange={(e) =>
                updateFeature(
                  feature.id,
                  { flexLayers: Math.max(1, Math.min(8, parseInt(e.target.value, 10) || 2)) },
                  { recordHistory: false },
                )
              }
              className="w-20 rounded border border-[#2a303c] bg-[#0f1115] px-2 py-0.5 text-right text-[11px] text-slate-100"
            />
          </label>
        )}
        {feature.finished && (
          <div className="rounded border border-emerald-500/40 bg-emerald-600/15 px-2 py-1 text-[10px] font-medium text-emerald-300">
            Finished &amp; Locked Flat Pattern
          </div>
        )}
      </div>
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


export function DirectEditFeatureInspector({
  feature,
}: {
  feature:
    | FaceBlendFeature
    | WrapFeature
    | DecalFeature
    | ModifyFilletFeature
    | DeleteFaceFeature
    | ReplaceFaceFeature;
}) {
  const updateFeature = useCadStore((s) => s.updateFeature);
  const snapshotForUndo = useCadStore((s) => s.snapshotForUndo);
  const allFeatures = useCadStore((s) => s.history.present.features);
  const sketches = useMemo(
    () => allFeatures.filter((f): f is SketchFeature => f.type === 'sketch'),
    [allFeatures],
  );
  const pickingFacesForFeatureId = useCadStore((s) => s.pickingFacesForFeatureId);
  const startPickingFacesForFeature = useCadStore((s) => s.startPickingFacesForFeature);
  const stopPickingFacesForFeature = useCadStore((s) => s.stopPickingFacesForFeature);
  const pickingEdgesForFeatureId = useCadStore((s) => s.pickingEdgesForFeatureId);
  const startPickingEdgesForFeature = useCadStore((s) => s.startPickingEdgesForFeature);
  const stopPickingEdgesForFeature = useCadStore((s) => s.stopPickingEdgesForFeature);
  const isPickingFaces = pickingFacesForFeatureId === feature.id;
  const isPickingEdges = pickingEdgesForFeatureId === feature.id;

  return (
    <div className="space-y-2.5">
      <div className="rounded border border-cyan-500/30 bg-cyan-600/10 p-2 text-[11px] font-medium text-cyan-200">
        Direct / Detailing Feature ({feature.type})
      </div>
      {feature.type === 'face-blend' && (
        <>
          <button
            type="button"
            onClick={() =>
              isPickingFaces
                ? stopPickingFacesForFeature()
                : startPickingFacesForFeature(feature.id)
            }
            className="w-full rounded border border-cyan-500/40 bg-cyan-600/15 py-1.5 text-[11px] font-medium text-cyan-200 hover:bg-cyan-600/30 cursor-pointer"
          >
            {isPickingFaces
              ? `Done Picking Faces (${feature.faceIndicesA.length})`
              : `Pick Blend Faces (${feature.faceIndicesA.length})`}
          </button>
          <label className="flex items-center justify-between text-[11px] text-slate-300">
            <span>Blend Radius (mm)</span>
            <input
              type="number"
              min={0.2}
              step={0.5}
              value={feature.radius}
              onFocus={snapshotForUndo}
              onChange={(e) =>
                updateFeature(feature.id, { radius: Math.max(0.2, parseFloat(e.target.value) || 0.2) }, { recordHistory: false })
              }
              className="w-20 rounded border border-[#2a303c] bg-[#0f1115] px-2 py-0.5 text-right text-[11px] text-slate-100"
            />
          </label>
        </>
      )}
      {feature.type === 'wrap' && (
        <>
          {sketches.length > 0 && (
            <label className="flex items-center justify-between text-[11px] text-slate-300">
              <span>Sketch</span>
              <select
                value={feature.sketchId}
                onChange={(e) => updateFeature(feature.id, { sketchId: e.target.value })}
                className="h-7 w-32 rounded border border-[#2a303c] bg-[#0f1115] px-2 text-[11px] text-slate-200"
              >
                {sketches.map((sk) => (
                  <option key={sk.id} value={sk.id}>
                    {sk.name}
                  </option>
                ))}
              </select>
            </label>
          )}
          <div className="grid grid-cols-3 gap-1">
            {(['new', 'union', 'cut'] as const).map((op) => (
              <button
                key={op}
                type="button"
                onClick={() => updateFeature(feature.id, { operation: op })}
                className={`rounded border py-1 text-[10px] font-medium uppercase cursor-pointer ${
                  feature.operation === op
                    ? 'border-cyan-400/60 bg-cyan-600/25 text-cyan-200'
                    : 'border-[#2a303c] bg-[#0f1115] text-slate-400 hover:text-slate-200'
                }`}
              >
                {op}
              </button>
            ))}
          </div>
          <label className="flex items-center justify-between text-[11px] text-slate-300">
            <span>Cylinder Radius (mm)</span>
            <input
              type="number"
              min={5}
              step={1}
              value={feature.cylinderRadius}
              onFocus={snapshotForUndo}
              onChange={(e) =>
                updateFeature(feature.id, { cylinderRadius: Math.max(5, parseFloat(e.target.value) || 5) }, { recordHistory: false })
              }
              className="w-20 rounded border border-[#2a303c] bg-[#0f1115] px-2 py-0.5 text-right text-[11px] text-slate-100"
            />
          </label>
          <label className="flex items-center justify-between text-[11px] text-slate-300">
            <span>Thickness (mm)</span>
            <input
              type="number"
              min={0.4}
              step={0.5}
              value={feature.thickness}
              onFocus={snapshotForUndo}
              onChange={(e) =>
                updateFeature(feature.id, { thickness: Math.max(0.4, parseFloat(e.target.value) || 0.4) }, { recordHistory: false })
              }
              className="w-20 rounded border border-[#2a303c] bg-[#0f1115] px-2 py-0.5 text-right text-[11px] text-slate-100"
            />
          </label>
        </>
      )}
      {feature.type === 'decal' && (
        <>
          <button
            type="button"
            onClick={() =>
              isPickingFaces
                ? stopPickingFacesForFeature()
                : startPickingFacesForFeature(feature.id)
            }
            className="w-full rounded border border-emerald-500/40 bg-emerald-600/15 py-1.5 text-[11px] font-medium text-emerald-200 hover:bg-emerald-600/30 cursor-pointer"
          >
            {isPickingFaces
              ? `Done Picking Face (#${feature.faceIndex + 1})`
              : `Pick Target Face (#${feature.faceIndex + 1})`}
          </button>
          <label className="flex items-center justify-between text-[11px] text-slate-300">
            <span>Decal Label</span>
            <input
              type="text"
              value={feature.label}
              onChange={(e) => updateFeature(feature.id, { label: e.target.value })}
              className="w-28 rounded border border-[#2a303c] bg-[#0f1115] px-2 py-0.5 text-[11px] text-slate-100"
            />
          </label>
          <div className="grid grid-cols-3 gap-1.5">
            <label className="flex flex-col gap-0.5 text-[10px] text-slate-400">
              <span>W (mm)</span>
              <input
                type="number"
                min={2}
                step={2}
                value={feature.width}
                onFocus={snapshotForUndo}
                onChange={(e) =>
                  updateFeature(
                    feature.id,
                    { width: Math.max(2, parseFloat(e.target.value) || 2) },
                    { recordHistory: false },
                  )
                }
                className="rounded border border-[#2a303c] bg-[#0f1115] px-1.5 py-0.5 text-right text-[11px] text-slate-100"
              />
            </label>
            <label className="flex flex-col gap-0.5 text-[10px] text-slate-400">
              <span>H (mm)</span>
              <input
                type="number"
                min={2}
                step={2}
                value={feature.height}
                onFocus={snapshotForUndo}
                onChange={(e) =>
                  updateFeature(
                    feature.id,
                    { height: Math.max(2, parseFloat(e.target.value) || 2) },
                    { recordHistory: false },
                  )
                }
                className="rounded border border-[#2a303c] bg-[#0f1115] px-1.5 py-0.5 text-right text-[11px] text-slate-100"
              />
            </label>
            <label className="flex flex-col gap-0.5 text-[10px] text-slate-400">
              <span>Rot (°)</span>
              <input
                type="number"
                step={15}
                value={feature.rotationDeg ?? 0}
                onFocus={snapshotForUndo}
                onChange={(e) =>
                  updateFeature(
                    feature.id,
                    { rotationDeg: parseFloat(e.target.value) || 0 },
                    { recordHistory: false },
                  )
                }
                className="rounded border border-[#2a303c] bg-[#0f1115] px-1.5 py-0.5 text-right text-[11px] text-slate-100"
              />
            </label>
          </div>
          <div className="flex items-center justify-between gap-2 text-[10px]">
            <label className="flex-1 rounded border border-[#2a303c] bg-[#1c2029] px-2 py-1 text-center text-slate-200 hover:border-emerald-500/40 cursor-pointer">
              {feature.imageDataUrl ? 'Replace Image…' : 'Upload Decal Image…'}
              <input
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (!file) return;
                  const reader = new FileReader();
                  reader.onload = () => {
                    if (typeof reader.result === 'string') {
                      updateFeature(feature.id, { imageDataUrl: reader.result });
                    }
                  };
                  reader.readAsDataURL(file);
                }}
              />
            </label>
            {feature.imageDataUrl && (
              <button
                type="button"
                onClick={() => updateFeature(feature.id, { imageDataUrl: undefined })}
                className="rounded border border-rose-500/40 bg-rose-600/15 px-2 py-1 text-rose-300 hover:bg-rose-600/30 cursor-pointer"
              >
                Clear
              </button>
            )}
          </div>
        </>
      )}
      {feature.type === 'modify-fillet' && (
        <>
          <button
            type="button"
            onClick={() =>
              isPickingEdges
                ? stopPickingEdgesForFeature()
                : startPickingEdgesForFeature(feature.id)
            }
            className="w-full rounded border border-amber-500/40 bg-amber-600/15 py-1.5 text-[11px] font-medium text-amber-200 hover:bg-amber-600/30 cursor-pointer"
          >
            {isPickingEdges
              ? `Done Picking Edges (${feature.edgeIndices.length})`
              : `Pick Edges (${feature.edgeIndices.length})`}
          </button>
          <label className="flex items-center justify-between text-[11px] text-slate-300">
            <span>New Radius (mm)</span>
            <input
              type="number"
              min={0.2}
              step={0.5}
              value={feature.newRadius}
              onFocus={snapshotForUndo}
              onChange={(e) =>
                updateFeature(feature.id, { newRadius: Math.max(0.2, parseFloat(e.target.value) || 0.2) }, { recordHistory: false })
              }
              className="w-20 rounded border border-[#2a303c] bg-[#0f1115] px-2 py-0.5 text-right text-[11px] text-slate-100"
            />
          </label>
          <label className="flex items-center justify-between text-[11px] text-slate-300">
            <span>Replace with Chamfer</span>
            <input
              type="checkbox"
              checked={Boolean(feature.removeFillet)}
              onChange={(e) => updateFeature(feature.id, { removeFillet: e.target.checked })}
              className="accent-cyan-500"
            />
          </label>
        </>
      )}
      {feature.type === 'delete-face' && (
        <>
          <button
            type="button"
            onClick={() =>
              isPickingFaces
                ? stopPickingFacesForFeature()
                : startPickingFacesForFeature(feature.id)
            }
            className="w-full rounded border border-rose-500/40 bg-rose-600/15 py-1.5 text-[11px] font-medium text-rose-200 hover:bg-rose-600/30 cursor-pointer"
          >
            {isPickingFaces
              ? `Done Picking Faces (${feature.faceIndices.length})`
              : `Pick Faces to Delete (${feature.faceIndices.length})`}
          </button>
          <label className="flex items-center justify-between text-[11px] text-slate-300">
            <span>Heal Surrounding Faces</span>
            <input
              type="checkbox"
              checked={feature.heal}
              onChange={(e) => updateFeature(feature.id, { heal: e.target.checked })}
              className="accent-cyan-500"
            />
          </label>
        </>
      )}
      {feature.type === 'replace-face' && (
        <>
          <button
            type="button"
            onClick={() =>
              isPickingFaces
                ? stopPickingFacesForFeature()
                : startPickingFacesForFeature(feature.id)
            }
            className="w-full rounded border border-cyan-500/40 bg-cyan-600/15 py-1.5 text-[11px] font-medium text-cyan-200 hover:bg-cyan-600/30 cursor-pointer"
          >
            {isPickingFaces
              ? `Done Picking Face (#${feature.faceIndex + 1})`
              : `Pick Face to Replace (#${feature.faceIndex + 1})`}
          </button>
          <label className="flex items-center justify-between text-[11px] text-slate-300">
            <span>Reference Plane</span>
            <select
              value={feature.planeId}
              onChange={(e) =>
                updateFeature(feature.id, {
                  planeId: e.target.value as ReplaceFaceFeature['planeId'],
                })
              }
              className="h-7 w-24 rounded border border-[#2a303c] bg-[#0f1115] px-2 text-[11px] text-slate-200"
            >
              <option value="XY">XY</option>
              <option value="XZ">XZ</option>
              <option value="YZ">YZ</option>
            </select>
          </label>
          <label className="flex items-center justify-between text-[11px] text-slate-300">
            <span>Replacement Offset (mm)</span>
            <input
              type="number"
              step={1}
              value={feature.offsetMm}
              onFocus={snapshotForUndo}
              onChange={(e) =>
                updateFeature(feature.id, { offsetMm: parseFloat(e.target.value) || 0 }, { recordHistory: false })
              }
              className="w-20 rounded border border-[#2a303c] bg-[#0f1115] px-2 py-0.5 text-right text-[11px] text-slate-100"
            />
          </label>
        </>
      )}
    </div>
  );
}


export function DerivedAndTagInspector({
  feature,
}: {
  feature: DerivedFeature | TagProfileFeature;
}) {
  const updateFeature = useCadStore((s) => s.updateFeature);
  const snapshotForUndo = useCadStore((s) => s.snapshotForUndo);
  return (
    <div className="space-y-2.5">
      <div className="rounded border border-indigo-500/30 bg-indigo-600/10 p-2 text-[11px] font-medium text-indigo-200">
        {feature.type === 'derived' ? 'Derived Part' : 'Tag Structural Profile'}
      </div>
      {feature.type === 'derived' ? (
        <>
          <select
            value={feature.sourcePartId}
            onChange={(e) =>
              updateFeature(feature.id, {
                sourcePartId: e.target.value as DerivedFeature['sourcePartId'],
              })
            }
            className="h-7 w-full rounded border border-[#2a303c] bg-[#0f1115] px-2 text-[11px] text-slate-200"
          >
            <option value="lib-shaft">Stepped Shaft</option>
            <option value="lib-plate">Cover Plate</option>
            <option value="lib-spacer">Spacer Ring</option>
          </select>
          <div className="grid grid-cols-3 gap-1">
            {(['new', 'union', 'cut'] as const).map((op) => (
              <button
                key={op}
                type="button"
                onClick={() => updateFeature(feature.id, { operation: op })}
                className={`rounded border py-1 text-[10px] font-medium uppercase cursor-pointer ${
                  feature.operation === op
                    ? 'border-indigo-400/60 bg-indigo-600/25 text-indigo-200'
                    : 'border-[#2a303c] bg-[#0f1115] text-slate-400 hover:text-slate-200'
                }`}
              >
                {op}
              </button>
            ))}
          </div>
          <label className="flex items-center justify-between text-[11px] text-slate-300">
            <span>Scale</span>
            <input
              type="number"
              min={0.2}
              step={0.1}
              value={feature.scale}
              onFocus={snapshotForUndo}
              onChange={(e) =>
                updateFeature(
                  feature.id,
                  { scale: Math.max(0.2, parseFloat(e.target.value) || 1) },
                  { recordHistory: false },
                )
              }
              className="w-20 rounded border border-[#2a303c] bg-[#0f1115] px-2 py-0.5 text-right text-[11px] text-slate-100"
            />
          </label>
          <div className="grid grid-cols-3 gap-1.5">
            {(
              [
                { key: 'offsetX', label: 'X' },
                { key: 'offsetY', label: 'Y' },
                { key: 'offsetZ', label: 'Z' },
              ] as const
            ).map((ax) => (
              <label key={ax.key} className="flex flex-col gap-0.5 text-[10px] text-slate-400">
                <span>Offset {ax.label}</span>
                <input
                  type="number"
                  step={2}
                  value={feature[ax.key]}
                  onFocus={snapshotForUndo}
                  onChange={(e) =>
                    updateFeature(
                      feature.id,
                      { [ax.key]: parseFloat(e.target.value) || 0 },
                      { recordHistory: false },
                    )
                  }
                  className="rounded border border-[#2a303c] bg-[#0f1115] px-1.5 py-0.5 text-right text-[11px] text-slate-100"
                />
              </label>
            ))}
          </div>
        </>
      ) : (
        <>
          <label className="flex items-center justify-between text-[11px] text-slate-300">
            <span>Standard</span>
            <select
              value={feature.standard}
              onChange={(e) => updateFeature(feature.id, { standard: e.target.value })}
              className="h-7 w-28 rounded border border-[#2a303c] bg-[#0f1115] px-2 text-[11px] text-slate-200"
            >
              <option value="AISC">AISC</option>
              <option value="DIN">DIN</option>
              <option value="ISO">ISO</option>
              <option value="Metric">Metric</option>
            </select>
          </label>
          <label className="flex items-center justify-between text-[11px] text-slate-300">
            <span>Profile Standard</span>
            <input
              type="text"
              value={feature.profileName}
              onChange={(e) => updateFeature(feature.id, { profileName: e.target.value })}
              className="w-28 rounded border border-[#2a303c] bg-[#0f1115] px-2 py-0.5 text-[11px] text-slate-100"
            />
          </label>
          <label className="flex items-center justify-between text-[11px] text-slate-300">
            <span>Material</span>
            <input
              type="text"
              value={feature.material}
              onChange={(e) => updateFeature(feature.id, { material: e.target.value })}
              className="w-28 rounded border border-[#2a303c] bg-[#0f1115] px-2 py-0.5 text-[11px] text-slate-100"
            />
          </label>
        </>
      )}
    </div>
  );
}
