import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Box,
  Check,
  CircleDot,
  Combine,
  Copy,
  Cylinder,
  Download,
  Edit3,
  FlipHorizontal2,
  FunctionSquare,
  GitBranch,
  Grid2x2,
  Info,
  Layers,
  MinusSquare,
  MousePointerClick,
  Move3d,
  PackageOpen,
  PencilRuler,
  Plus,
  RotateCw,
  Scissors,
  Sliders,
  SlidersHorizontal,
  Sparkles,
  Spline,
  Split,
  Square,
  Trash2,
  X,
} from 'lucide-react';
import { downloadSketchDXF } from '../../sketch/dxfExport';
import {
  Curve3DInspector,
  CustomScriptInspector,
  DerivedAndTagInspector,
  DirectEditFeatureInspector,
  FillPatternInspector,
  FrameInspector,
  MateConnectorInspector,
  QueryVariableInspector,
  SheetMetalInspector,
  SpurGearInspector,
  SurfaceInspector,
} from './AdvancedFeatureInspectors';
import { newtonSketchSolver } from '../../sketch/solver/newtonSolver';
import type { SolverDiagnostics } from '../../sketch/solver/types';
import { useCadStore } from '../../store/useCadStore';
import { evaluateExpression } from '../../utils/expressionEval';
import {
  computeMassGrams,
  MATERIAL_PRESETS,
  type MaterialPresetId,
} from '../../utils/materials';
import type {
  AxisId,
  BodyDraftFeature,
  BooleanFeature,
  BooleanOperation,
  BoxFeature,
  ChamferFeature,
  CircularPatternFeature,
  CompositePartFeature,
  CurvePatternFeature,
  CutFeature,
  CylinderFeature,
  DeletePartFeature,
  DraftFeature,
  EdgeSelectionMode,
  EncloseFeature,
  ExternalThreadFeature,
  ExtrudeFeature,
  FilletFeature,
  GlobalVariable,
  HelixFeature,
  HoleFeature,
  HoleType,
  ImportedBodyFeature,
  LinearPatternFeature,
  LoftFeature,
  MirrorFeature,
  MoveFaceFeature,
  OffsetPlaneFeature,
  OriginPlaneId,
  RevolveAxisKind,
  RevolveFeature,
  RibFeature,
  ShellFeature,
  SketchEntity,
  SketchFeature,
  SketchVariable,
  SplitFeature,
  SweepFeature,
  ThickenFeature,
  TransformFeature,
} from '../../types/cad';

interface NumberFieldProps {
  label: string;
  value: number;
  min?: number;
  max?: number;
  step?: number;
  unit?: string;
  disabled?: boolean;
  boundExpression?: string;
  globalVariables?: GlobalVariable[];
  globalScope?: Record<string, number>;
  onBindExpression?: (expr: string | undefined) => void;
  onFocusSnapshot: () => void;
  onChange: (next: number) => void;
}

function NumberField({
  label,
  value,
  min = -500,
  max = 500,
  step = 1,
  unit = 'mm',
  disabled = false,
  boundExpression,
  globalVariables,
  globalScope,
  onBindExpression,
  onFocusSnapshot,
  onChange,
}: NumberFieldProps) {
  const [editingFormula, setEditingFormula] = useState(false);
  const [draftFormula, setDraftFormula] = useState(boundExpression ?? '');
  const isBound = Boolean(boundExpression && boundExpression.trim());
  const evaluated = useMemo(() => {
    if (!isBound || !boundExpression) return null;
    return evaluateExpression(boundExpression, globalScope ?? {});
  }, [isBound, boundExpression, globalScope]);

  const effectiveVal =
    evaluated && 'value' in evaluated ? evaluated.value : value;

  return (
    <div className={`space-y-1 ${disabled ? 'opacity-45 pointer-events-none' : ''}`}>
      <div className="flex items-center justify-between gap-1 text-[11px]">
        <span className="truncate text-slate-400">{label}</span>
        <div className="flex shrink-0 items-center gap-1">
          {onBindExpression && (
            <button
              type="button"
              onClick={() => {
                setDraftFormula(boundExpression ?? String(value));
                setEditingFormula((v) => !v);
              }}
              title="Enter formula expression (e.g. plate_w / 2)"
              className={`rounded border px-1 py-0.5 text-[9px] font-mono cursor-pointer ${
                editingFormula || isBound
                  ? 'border-amber-500/50 bg-amber-500/20 text-amber-300'
                  : 'border-[#2a303c] bg-[#0f1115] text-slate-500 hover:text-slate-200'
              }`}
            >
              fx
            </button>
          )}
          {onBindExpression && globalVariables && globalVariables.length > 0 && (
            <select
              value={boundExpression ?? ''}
              onChange={(e) => {
                onBindExpression(e.target.value || undefined);
                setEditingFormula(false);
              }}
              title="Bind to Global Parameter (fx)"
              className={`h-5 max-w-20 rounded border px-1 text-[10px] outline-none cursor-pointer ${
                isBound
                  ? 'border-amber-500/50 bg-amber-500/15 text-amber-300'
                  : 'border-[#2a303c] bg-[#0f1115] text-slate-500 hover:text-slate-300'
              }`}
            >
              <option value="">Var</option>
              {globalVariables.map((gv) => (
                <option key={gv.id} value={gv.name}>
                  {gv.name} ({gv.value.toFixed(1)})
                </option>
              ))}
            </select>
          )}
          <input
            type="text"
            value={
              Number.isFinite(effectiveVal)
                ? Number(effectiveVal.toFixed(2))
                : 0
            }
            disabled={disabled || isBound}
            onFocus={onFocusSnapshot}
            onChange={(e) => {
              const raw = e.target.value;
              if (raw.startsWith('=') && onBindExpression) {
                setDraftFormula(raw.slice(1));
                setEditingFormula(true);
                return;
              }
              const parsed = parseFloat(raw);
              if (!Number.isNaN(parsed)) {
                onChange(parsed);
              }
            }}
            className={`w-14 rounded border px-1.5 py-0.5 text-right text-[11px] tabular-nums outline-none ${
              isBound
                ? 'border-amber-500/35 bg-[#11151d] text-amber-200'
                : 'border-[#2a303c] bg-[#0f1115] text-slate-100 focus:border-blue-500'
            }`}
          />
          <span className="w-5 text-[10px] text-slate-500">{unit}</span>
        </div>
      </div>
      {editingFormula && onBindExpression && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            onBindExpression(draftFormula.trim() || undefined);
            setEditingFormula(false);
          }}
          className="flex items-center gap-1"
        >
          <input
            autoFocus
            type="text"
            value={draftFormula}
            placeholder="e.g. plate_w / 2"
            onChange={(e) => setDraftFormula(e.target.value)}
            className="min-w-0 flex-1 rounded border border-amber-500/50 bg-[#0f1115] px-1.5 py-0.5 font-mono text-[10px] text-amber-200 outline-none"
          />
          <button
            type="submit"
            className="rounded bg-amber-600/30 px-1.5 py-0.5 text-[10px] text-amber-200 hover:bg-amber-600/50 cursor-pointer"
          >
            Set
          </button>
          {isBound && (
            <button
              type="button"
              onClick={() => {
                onBindExpression(undefined);
                setEditingFormula(false);
              }}
              className="rounded px-1 py-0.5 text-[10px] text-slate-400 hover:text-white cursor-pointer"
            >
              Unbind
            </button>
          )}
        </form>
      )}
      {!isBound ? (
        <input
          type="range"
          min={min}
          max={max}
          step={step}
          disabled={disabled}
          value={Math.min(max, Math.max(min, value))}
          onPointerDown={onFocusSnapshot}
          onChange={(e) => onChange(parseFloat(e.target.value))}
          className="h-1 w-full cursor-pointer appearance-none rounded bg-[#2a303c] accent-blue-500"
        />
      ) : (
        <div className="flex items-center gap-1 text-[10px] text-amber-300/85">
          <FunctionSquare className="h-2.5 w-2.5 shrink-0" />
          <span className="truncate font-mono">{boundExpression}</span>
          {evaluated && 'error' in evaluated && (
            <span className="text-rose-400">({evaluated.error})</span>
          )}
        </div>
      )}
    </div>
  );
}

const PLANE_INFO: Record<
  OriginPlaneId,
  { title: string; normal: string; axes: string }
> = {
  XY: { title: 'Top Plane (XY)', normal: '[0, 0, 1]', axes: 'U: +X, V: +Y' },
  XZ: { title: 'Front Plane (XZ)', normal: '[0, -1, 0]', axes: 'U: +X, V: +Z' },
  YZ: { title: 'Right Plane (YZ)', normal: '[1, 0, 0]', axes: 'U: +Y, V: +Z' },
};

export function PropertiesPanel() {
  const selection = useCadStore((s) => s.selection);
  const features = useCadStore((s) => s.history.present.features);
  const globalVariables = useCadStore((s) => s.history.present.globalVariables);
  const bodies = useCadStore((s) => s.bodies);
  const warnings = useCadStore((s) => s.warnings);
  const activeSketchId = useCadStore((s) => s.activeSketchId);
  const partMaterialId = useCadStore((s) => s.partMaterialId);
  const setPartMaterialId = useCadStore((s) => s.setPartMaterialId);

  const updateFeature = useCadStore((s) => s.updateFeature);
  const setFeatureParamBinding = useCadStore((s) => s.setFeatureParamBinding);
  const setSelection = useCadStore((s) => s.setSelection);
  const snapshotForUndo = useCadStore((s) => s.snapshotForUndo);
  const createSketchOnOriginPlane = useCadStore(
    (s) => s.createSketchOnOriginPlane,
  );
  const createSketchOnFace = useCadStore((s) => s.createSketchOnFace);
  const addFillet = useCadStore((s) => s.addFillet);
  const addChamfer = useCadStore((s) => s.addChamfer);

  const globalScope = useMemo(() => {
    const map: Record<string, number> = {};
    for (const gv of globalVariables) {
      if (!gv.error && gv.name.trim()) {
        map[gv.name.trim()] = gv.value;
      }
    }
    return map;
  }, [globalVariables]);

  const selectedFeature =
    selection?.kind === 'feature'
      ? features.find((f) => f.id === selection.featureId) ?? null
      : null;

  const selectedBody =
    selection?.kind === 'body' ||
    selection?.kind === 'face' ||
    selection?.kind === 'edges'
      ? bodies.find((b) => b.id === selection.bodyId) ?? null
      : null;

  const selectedFaceInfo =
    selection?.kind === 'face' && selectedBody
      ? selectedBody.faceInfos[selection.faceIndex] ?? null
      : null;

  const totalFaces = bodies.reduce((acc, b) => acc + b.summary.faceCount, 0);
  const totalEdges = bodies.reduce((acc, b) => acc + b.summary.edgeCount, 0);
  const totalVolumeMm3 = bodies.reduce(
    (acc, b) => acc + (b.summary.volume ?? 0),
    0,
  );
  const totalAreaMm2 = bodies.reduce(
    (acc, b) => acc + (b.summary.area ?? 0),
    0,
  );

  return (
    <aside className="flex h-full w-76 shrink-0 flex-col border-l border-[#2a303c] bg-[#15181e] text-xs">
      <div className="flex h-9 shrink-0 items-center justify-between border-b border-[#2a303c] px-3">
        <div className="flex items-center gap-2 font-semibold text-slate-200">
          <SlidersHorizontal className="h-3.5 w-3.5 text-blue-400" />
          <span>Properties</span>
        </div>
        {selectedFeature && (
          <span className="rounded bg-[#1c2029] px-1.5 py-0.5 text-[10px] uppercase text-slate-400">
            {selectedFeature.type}
          </span>
        )}
      </div>

      <div className="flex-1 overflow-y-auto p-3 space-y-4">
        {/* Box / Cylinder Inspector */}
        {selectedFeature &&
          (selectedFeature.type === 'box' ||
            selectedFeature.type === 'cylinder') && (
            <div className="space-y-4">
              <div className="space-y-2">
                <div className="flex items-center gap-2">
                  {selectedFeature.type === 'box' ? (
                    <Box className="h-4 w-4 text-blue-400" />
                  ) : (
                    <Cylinder className="h-4 w-4 text-cyan-400" />
                  )}
                  <input
                    type="text"
                    value={selectedFeature.name}
                    onFocus={snapshotForUndo}
                    onChange={(e) =>
                      updateFeature(
                        selectedFeature.id,
                        { name: e.target.value },
                        { recordHistory: false },
                      )
                    }
                    className="w-full rounded border border-[#2a303c] bg-[#0f1115] px-2 py-1 text-xs font-medium text-slate-100 outline-none focus:border-blue-500"
                  />
                </div>

                {/* Boolean Operation */}
                <div className="space-y-1">
                  <label className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                    Boolean Operation
                  </label>
                  <div className="grid grid-cols-3 gap-1 rounded border border-[#2a303c] bg-[#0f1115] p-0.5">
                    {(
                      [
                        { id: 'new', label: 'New' },
                        { id: 'union', label: 'Union' },
                        { id: 'cut', label: 'Cut' },
                      ] as Array<{ id: BooleanOperation; label: string }>
                    ).map((op) => (
                      <button
                        key={op.id}
                        type="button"
                        onClick={() =>
                          updateFeature(selectedFeature.id, {
                            operation: op.id,
                          })
                        }
                        className={`rounded py-1 text-[11px] font-medium cursor-pointer transition-colors ${
                          selectedFeature.operation === op.id
                            ? 'bg-blue-600/30 text-blue-200 border border-blue-500/40'
                            : 'border border-transparent text-slate-400 hover:text-slate-200'
                        }`}
                      >
                        {op.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="h-px bg-[#2a303c]" />

              {selectedFeature.type === 'box' ? (
                <BoxParameters
                  feature={selectedFeature}
                  globalVariables={globalVariables}
                  globalScope={globalScope}
                  onBind={(key, expr) =>
                    setFeatureParamBinding(selectedFeature.id, key, expr)
                  }
                  onSnapshot={snapshotForUndo}
                  onUpdate={(patch) =>
                    updateFeature(selectedFeature.id, patch, {
                      recordHistory: false,
                    })
                  }
                  onToggleCentered={(centered) =>
                    updateFeature(selectedFeature.id, { centered })
                  }
                />
              ) : (
                <CylinderParameters
                  feature={selectedFeature}
                  globalVariables={globalVariables}
                  globalScope={globalScope}
                  onBind={(key, expr) =>
                    setFeatureParamBinding(selectedFeature.id, key, expr)
                  }
                  onSnapshot={snapshotForUndo}
                  onUpdate={(patch) =>
                    updateFeature(selectedFeature.id, patch, {
                      recordHistory: false,
                    })
                  }
                  onUpdateImmediate={(patch) =>
                    updateFeature(selectedFeature.id, patch)
                  }
                />
              )}
            </div>
          )}

        {/* Sketch Inspector */}
        {selectedFeature && selectedFeature.type === 'sketch' && (
          <SketchInspector
            sketch={selectedFeature}
            isEditing={activeSketchId === selectedFeature.id}
          />
        )}

        {/* Extrude Inspector */}
        {selectedFeature && selectedFeature.type === 'extrude' && (
          <ExtrudeInspector
            feature={selectedFeature}
            globalVariables={globalVariables}
            globalScope={globalScope}
          />
        )}

        {/* Cut Inspector */}
        {selectedFeature && selectedFeature.type === 'cut' && (
          <CutInspector
            feature={selectedFeature}
            globalVariables={globalVariables}
            globalScope={globalScope}
          />
        )}

        {/* Fillet Inspector */}
        {selectedFeature && selectedFeature.type === 'fillet' && (
          <EdgeModInspector
            kind="fillet"
            feature={selectedFeature}
            globalVariables={globalVariables}
            globalScope={globalScope}
          />
        )}

        {/* Chamfer Inspector */}
        {selectedFeature && selectedFeature.type === 'chamfer' && (
          <EdgeModInspector
            kind="chamfer"
            feature={selectedFeature}
            globalVariables={globalVariables}
            globalScope={globalScope}
          />
        )}

        {/* Construction Plane Inspector */}
        {selectedFeature && selectedFeature.type === 'plane' && (
          <OffsetPlaneInspector
            feature={selectedFeature}
            globalVariables={globalVariables}
            globalScope={globalScope}
          />
        )}

        {/* Revolve Inspector */}
        {selectedFeature && selectedFeature.type === 'revolve' && (
          <RevolveInspector
            feature={selectedFeature}
            globalVariables={globalVariables}
            globalScope={globalScope}
          />
        )}

        {/* Loft Inspector */}
        {selectedFeature && selectedFeature.type === 'loft' && (
          <LoftInspector feature={selectedFeature} />
        )}

        {/* Sweep Inspector */}
        {selectedFeature && selectedFeature.type === 'sweep' && (
          <SweepInspector feature={selectedFeature} />
        )}

        {/* Shell Inspector */}
        {selectedFeature && selectedFeature.type === 'shell' && (
          <ShellInspector
            feature={selectedFeature}
            globalVariables={globalVariables}
            globalScope={globalScope}
          />
        )}

        {/* Draft Inspector */}
        {selectedFeature && selectedFeature.type === 'draft' && (
          <DraftInspector
            feature={selectedFeature}
            globalVariables={globalVariables}
            globalScope={globalScope}
          />
        )}

        {/* Hole Inspector */}
        {selectedFeature && selectedFeature.type === 'hole' && (
          <HoleInspector
            feature={selectedFeature}
            globalVariables={globalVariables}
            globalScope={globalScope}
          />
        )}

        {/* Linear Pattern Inspector */}
        {selectedFeature && selectedFeature.type === 'linear-pattern' && (
          <LinearPatternInspector
            feature={selectedFeature}
            globalVariables={globalVariables}
            globalScope={globalScope}
          />
        )}

        {/* Circular Pattern Inspector */}
        {selectedFeature && selectedFeature.type === 'circular-pattern' && (
          <CircularPatternInspector
            feature={selectedFeature}
            globalVariables={globalVariables}
            globalScope={globalScope}
          />
        )}

        {/* Mirror Inspector */}
        {selectedFeature && selectedFeature.type === 'mirror' && (
          <MirrorInspector feature={selectedFeature} />
        )}

        {/* Boolean Inspector */}
        {selectedFeature && selectedFeature.type === 'boolean' && (
          <BooleanInspector feature={selectedFeature} />
        )}

        {/* Split Inspector */}
        {selectedFeature && selectedFeature.type === 'split' && (
          <SplitInspector
            feature={selectedFeature}
            globalVariables={globalVariables}
            globalScope={globalScope}
          />
        )}

        {/* Transform Inspector */}
        {selectedFeature && selectedFeature.type === 'transform' && (
          <TransformInspector
            feature={selectedFeature}
            globalVariables={globalVariables}
            globalScope={globalScope}
          />
        )}

        {/* Rib Inspector */}
        {selectedFeature && selectedFeature.type === 'rib' && (
          <RibInspector
            feature={selectedFeature}
            globalVariables={globalVariables}
            globalScope={globalScope}
          />
        )}

        {/* Move Face Inspector */}
        {selectedFeature && selectedFeature.type === 'move-face' && (
          <MoveFaceInspector
            feature={selectedFeature}
            globalVariables={globalVariables}
            globalScope={globalScope}
          />
        )}

        {/* Helix Inspector */}
        {selectedFeature && selectedFeature.type === 'helix' && (
          <HelixInspector
            feature={selectedFeature}
            globalVariables={globalVariables}
            globalScope={globalScope}
          />
        )}

        {/* Imported Body Inspector */}
        {selectedFeature && selectedFeature.type === 'import' && (
          <ImportedBodyInspector feature={selectedFeature} />
        )}

        {/* Thicken Inspector */}
        {selectedFeature && selectedFeature.type === 'thicken' && (
          <ThickenInspector feature={selectedFeature} />
        )}

        {/* Enclose Inspector */}
        {selectedFeature && selectedFeature.type === 'enclose' && (
          <EncloseInspector feature={selectedFeature} />
        )}

        {/* Body Draft Inspector */}
        {selectedFeature && selectedFeature.type === 'body-draft' && (
          <BodyDraftInspector feature={selectedFeature} />
        )}

        {/* External Thread Inspector */}
        {selectedFeature && selectedFeature.type === 'external-thread' && (
          <ExternalThreadInspector feature={selectedFeature} />
        )}

        {/* Curve Pattern Inspector */}
        {selectedFeature && selectedFeature.type === 'curve-pattern' && (
          <CurvePatternInspector feature={selectedFeature} />
        )}

        {/* Delete Part Inspector */}
        {selectedFeature && selectedFeature.type === 'delete-part' && (
          <DeletePartInspector feature={selectedFeature} />
        )}

        {/* Composite Part Inspector */}
        {selectedFeature && selectedFeature.type === 'composite-part' && (
          <CompositePartInspector feature={selectedFeature} />
        )}

        {/* Surface Inspector */}
        {selectedFeature && selectedFeature.type === 'surface' && (
          <SurfaceInspector feature={selectedFeature} />
        )}

        {/* 3D Curve Inspector */}
        {selectedFeature && selectedFeature.type === 'curve-3d' && (
          <Curve3DInspector feature={selectedFeature} />
        )}

        {/* Mate Connector Inspector */}
        {selectedFeature && selectedFeature.type === 'mate-connector' && (
          <MateConnectorInspector feature={selectedFeature} />
        )}

        {/* Query Variable Inspector */}
        {selectedFeature && selectedFeature.type === 'query-variable' && (
          <QueryVariableInspector feature={selectedFeature} />
        )}

        {/* Frame Inspector */}
        {selectedFeature && selectedFeature.type === 'frame' && (
          <FrameInspector feature={selectedFeature} />
        )}

        {/* Sheet Metal Inspector */}
        {selectedFeature && selectedFeature.type === 'sheet-metal' && (
          <SheetMetalInspector feature={selectedFeature} />
        )}

        {/* Spur Gear Inspector */}
        {selectedFeature && selectedFeature.type === 'spur-gear' && (
          <SpurGearInspector feature={selectedFeature} />
        )}

        {/* Fill Pattern Inspector */}
        {selectedFeature && selectedFeature.type === 'fill-pattern' && (
          <FillPatternInspector feature={selectedFeature} />
        )}

        {/* Custom Script Inspector */}
        {selectedFeature && selectedFeature.type === 'custom-script' && (
          <CustomScriptInspector feature={selectedFeature} />
        )}

        {/* Direct Edit & Detailing Inspectors (Wave 15) */}
        {selectedFeature &&
          (selectedFeature.type === 'face-blend' ||
            selectedFeature.type === 'wrap' ||
            selectedFeature.type === 'decal' ||
            selectedFeature.type === 'modify-fillet' ||
            selectedFeature.type === 'delete-face' ||
            selectedFeature.type === 'replace-face') && (
            <DirectEditFeatureInspector feature={selectedFeature} />
          )}

        {selectedFeature &&
          (selectedFeature.type === 'derived' ||
            selectedFeature.type === 'tag-profile') && (
            <DerivedAndTagInspector feature={selectedFeature} />
          )}

        {/* Edge Selection Inspector */}
        {selection?.kind === 'edges' && selectedBody && (
          <div className="space-y-3">
            <div className="rounded border border-cyan-500/35 bg-cyan-600/10 p-2.5">
              <div className="text-[11px] font-semibold text-cyan-300">
                B-Rep Edges Selected ({selection.edgeIndices.length})
              </div>
              <div className="mt-1 text-[10px] text-slate-400">
                Hold <kbd className="rounded bg-[#0f1115] px-1 text-slate-200">Shift</kbd> + Click to add/remove edges.
              </div>
              <div className="mt-2 max-h-28 space-y-1 overflow-y-auto text-[11px] text-slate-300 tabular-nums">
                {selection.edgeIndices.map((edgeIdx) => {
                  const info = selectedBody.edgeInfos[edgeIdx];
                  return (
                    <div
                      key={edgeIdx}
                      className="flex items-center justify-between rounded bg-[#0f1115] px-2 py-1"
                    >
                      <span>
                        Edge #{edgeIdx + 1}{' '}
                        <span className="text-[10px] text-slate-500">
                          ({info?.geomType ?? 'EDGE'})
                        </span>
                      </span>
                      <span className="text-slate-200">
                        {info ? `${info.length.toFixed(1)} mm` : '—'}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={addFillet}
                className="flex items-center justify-center gap-1 rounded border border-amber-500/40 bg-amber-600/20 py-1.5 text-[11px] font-medium text-amber-200 hover:bg-amber-600/35 cursor-pointer transition-colors"
              >
                <Sparkles className="h-3.5 w-3.5" />
                <span>Fillet Edges</span>
              </button>
              <button
                type="button"
                onClick={addChamfer}
                className="flex items-center justify-center gap-1 rounded border border-orange-500/40 bg-orange-600/20 py-1.5 text-[11px] font-medium text-orange-200 hover:bg-orange-600/35 cursor-pointer transition-colors"
              >
                <Scissors className="h-3.5 w-3.5" />
                <span>Chamfer Edges</span>
              </button>
            </div>
          </div>
        )}

        {/* Face Selection Inspector */}
        {selection?.kind === 'face' && selectedBody && (
          <div className="space-y-3">
            <div className="rounded border border-blue-500/30 bg-blue-600/10 p-2.5">
              <div className="text-[11px] font-semibold text-blue-300">
                B-Rep Face Selected
              </div>
              <div className="mt-1 space-y-1 text-[11px] text-slate-300 tabular-nums">
                <div className="flex justify-between">
                  <span className="text-slate-400">Solid Body</span>
                  <span>{selectedBody.name}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Face Index</span>
                  <span>#{selection.faceIndex + 1}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Surface Type</span>
                  <span>{selectedFaceInfo?.geomType ?? 'UNKNOWN'}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Loop Edges</span>
                  <span>{selectedFaceInfo?.edgeIndices.length ?? 0}</span>
                </div>
                {selectedFaceInfo?.ownerFeatureName && (
                  <div className="flex justify-between border-t border-blue-500/20 pt-1">
                    <span className="text-slate-400">Created By</span>
                    <span className="font-medium text-blue-200">
                      {selectedFaceInfo.ownerFeatureName}
                    </span>
                  </div>
                )}
              </div>
            </div>
            {selectedFaceInfo?.ownerFeatureId && (
              <button
                type="button"
                onClick={() =>
                  setSelection({
                    kind: 'feature',
                    featureId: selectedFaceInfo.ownerFeatureId!,
                  })
                }
                className="flex w-full items-center justify-center gap-1.5 rounded border border-blue-500/40 bg-blue-600/20 py-1.5 text-[11px] font-medium text-blue-200 hover:bg-blue-600/35 cursor-pointer transition-colors"
              >
                <Edit3 className="h-3.5 w-3.5" />
                <span>Edit {selectedFaceInfo.ownerFeatureName ?? 'Feature'}</span>
              </button>
            )}
            <button
              type="button"
              disabled={!selectedFaceInfo?.isPlanar || !selectedFaceInfo.frame}
              onClick={() => {
                if (selectedFaceInfo?.isPlanar && selectedFaceInfo.frame) {
                  createSketchOnFace(
                    selection.bodyId,
                    selection.faceIndex,
                    selectedFaceInfo.frame,
                  );
                }
              }}
              className="flex w-full items-center justify-center gap-1.5 rounded border border-sky-500/40 bg-sky-600/20 py-1.5 text-[11px] font-medium text-sky-200 hover:bg-sky-600/35 disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer transition-colors"
            >
              <PencilRuler className="h-3.5 w-3.5" />
              <span>
                {selectedFaceInfo?.isPlanar
                  ? 'Create 2D Sketch on Face'
                  : 'Non-Planar Face (Cannot Sketch)'}
              </span>
            </button>

            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                disabled={(selectedFaceInfo?.edgeIndices.length ?? 0) === 0}
                onClick={addFillet}
                className="flex items-center justify-center gap-1 rounded border border-amber-500/40 bg-amber-600/20 py-1.5 text-[11px] font-medium text-amber-200 hover:bg-amber-600/35 disabled:opacity-40 cursor-pointer transition-colors"
              >
                <Sparkles className="h-3.5 w-3.5" />
                <span>Fillet Face</span>
              </button>
              <button
                type="button"
                disabled={(selectedFaceInfo?.edgeIndices.length ?? 0) === 0}
                onClick={addChamfer}
                className="flex items-center justify-center gap-1 rounded border border-orange-500/40 bg-orange-600/20 py-1.5 text-[11px] font-medium text-orange-200 hover:bg-orange-600/35 disabled:opacity-40 cursor-pointer transition-colors"
              >
                <Scissors className="h-3.5 w-3.5" />
                <span>Chamfer Face</span>
              </button>
            </div>
          </div>
        )}

        {/* Origin Plane Inspector */}
        {selection?.kind === 'plane' && (
          <div className="space-y-3">
            <div className="rounded border border-[#2a303c] bg-[#1c2029] p-2.5">
              <div className="text-[11px] font-semibold text-slate-200">
                {PLANE_INFO[selection.planeId].title}
              </div>
              <div className="mt-1.5 space-y-1 text-[11px] text-slate-400 tabular-nums">
                <div className="flex justify-between">
                  <span>Normal</span>
                  <span className="text-slate-200">
                    {PLANE_INFO[selection.planeId].normal}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span>Local Axes</span>
                  <span className="text-slate-200">
                    {PLANE_INFO[selection.planeId].axes}
                  </span>
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => createSketchOnOriginPlane(selection.planeId)}
              className="flex w-full items-center justify-center gap-1.5 rounded border border-sky-500/40 bg-sky-600/20 py-1.5 text-[11px] font-medium text-sky-200 hover:bg-sky-600/35 cursor-pointer transition-colors"
            >
              <PencilRuler className="h-3.5 w-3.5" />
              <span>Start 2D Sketch on {selection.planeId}</span>
            </button>
          </div>
        )}

        {/* Part Studio B-Rep Mass & Topology Metrics */}
        <div className="h-px bg-[#2a303c]" />
        <section className="space-y-2">
          <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
            <Info className="h-3 w-3" />
            <span>B-Rep Part Metrics</span>
          </div>
          <div className="rounded border border-[#2a303c] bg-[#0f1115] p-2.5 space-y-1.5 text-[11px] tabular-nums">
            <div className="flex justify-between">
              <span className="text-slate-400">Solid Bodies</span>
              <span className="text-slate-200">{bodies.length}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-400">Topology (F / E)</span>
              <span className="text-slate-200">
                {totalFaces} / {totalEdges}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-400">Volume</span>
              <span className="text-slate-200">
                {(totalVolumeMm3 / 1000).toFixed(2)} cm³
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-400">Surface Area</span>
              <span className="text-slate-200">
                {totalAreaMm2.toFixed(1)} mm²
              </span>
            </div>
            <div className="flex items-center justify-between gap-2 pt-1 border-t border-[#1e2430]">
              <span className="text-slate-400">Material</span>
              <select
                value={partMaterialId}
                onChange={(e) =>
                  setPartMaterialId(e.target.value as MaterialPresetId)
                }
                className="h-6 max-w-[140px] rounded border border-[#2a303c] bg-[#15181e] px-1 text-[10px] text-slate-200 outline-none cursor-pointer"
              >
                {MATERIAL_PRESETS.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-400">Mass</span>
              <span className="font-medium text-emerald-300">
                {(() => {
                  const massG = computeMassGrams(totalVolumeMm3, partMaterialId);
                  return massG >= 1000
                    ? `${(massG / 1000).toFixed(3)} kg`
                    : `${massG.toFixed(1)} g`;
                })()}
              </span>
            </div>
            {bodies.length > 0 && (
              <div className="pt-1 border-t border-[#1e2430] text-[10px] text-slate-400">
                {bodies.map((b) => {
                  const dx =
                    b.summary.boundingBox.max[0] - b.summary.boundingBox.min[0];
                  const dy =
                    b.summary.boundingBox.max[1] - b.summary.boundingBox.min[1];
                  const dz =
                    b.summary.boundingBox.max[2] - b.summary.boundingBox.min[2];
                  return (
                    <div key={b.id} className="flex justify-between">
                      <span className="truncate pr-2">{b.name} BBox</span>
                      <span className="text-slate-300">
                        {dx.toFixed(1)} × {dy.toFixed(1)} × {dz.toFixed(1)} mm
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </section>

        {/* Kernel Warnings */}
        {warnings.length > 0 && (
          <section className="rounded border border-amber-500/30 bg-amber-950/30 p-2.5 text-[11px] text-amber-200 space-y-1">
            <div className="flex items-center gap-1.5 font-semibold text-amber-300">
              <AlertTriangle className="h-3.5 w-3.5" />
              <span>Kernel Notices</span>
            </div>
            <ul className="list-disc pl-4 space-y-0.5 text-[10px] text-amber-200/90">
              {warnings.map((w, i) => (
                <li key={i}>{w}</li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </aside>
  );
}

function EdgeModInspector({
  kind,
  feature,
  globalVariables,
  globalScope,
}: {
  kind: 'fillet' | 'chamfer';
  feature: FilletFeature | ChamferFeature;
  globalVariables: GlobalVariable[];
  globalScope: Record<string, number>;
}) {
  const bodies = useCadStore((s) => s.bodies);
  const pickingEdgesForFeatureId = useCadStore(
    (s) => s.pickingEdgesForFeatureId,
  );
  const startPickingEdgesForFeature = useCadStore(
    (s) => s.startPickingEdgesForFeature,
  );
  const stopPickingEdgesForFeature = useCadStore(
    (s) => s.stopPickingEdgesForFeature,
  );
  const updateFeature = useCadStore((s) => s.updateFeature);
  const setFeatureParamBinding = useCadStore((s) => s.setFeatureParamBinding);
  const snapshotForUndo = useCadStore((s) => s.snapshotForUndo);

  const isPickingThis = pickingEdgesForFeatureId === feature.id;

  const modes: Array<{ id: EdgeSelectionMode; label: string }> = [
    { id: 'edges', label: 'Edges' },
    { id: 'top', label: 'Top' },
    { id: 'bottom', label: 'Bottom' },
    { id: 'vertical', label: 'Vertical' },
    { id: 'all', label: 'All' },
  ];

  const paramKey = kind === 'fillet' ? 'radius' : 'distance';
  const amountVal =
    feature.type === 'fillet' ? feature.radius : feature.distance;

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2">
        {kind === 'fillet' ? (
          <Sparkles className="h-4 w-4 text-amber-400" />
        ) : (
          <Scissors className="h-4 w-4 text-orange-400" />
        )}
        <input
          type="text"
          value={feature.name}
          onFocus={snapshotForUndo}
          onChange={(e) =>
            updateFeature(
              feature.id,
              { name: e.target.value },
              { recordHistory: false },
            )
          }
          className="w-full rounded border border-[#2a303c] bg-[#0f1115] px-2 py-1 text-xs font-medium text-slate-100 outline-none focus:border-blue-500"
        />
      </div>

      {bodies.length > 0 && (
        <div className="space-y-1">
          <label className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
            Target Body
          </label>
          <select
            value={feature.targetBodyId}
            onChange={(e) =>
              updateFeature(feature.id, { targetBodyId: e.target.value })
            }
            className="h-7 w-full rounded border border-[#2a303c] bg-[#0f1115] px-2 text-[11px] text-slate-200 outline-none focus:border-blue-500 cursor-pointer"
          >
            {bodies.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </select>
        </div>
      )}

      <div className="space-y-1">
        <label className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
          Edge Selection Scope
        </label>
        <div className="grid grid-cols-5 gap-1 rounded border border-[#2a303c] bg-[#0f1115] p-0.5">
          {modes.map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() =>
                updateFeature(feature.id, { selectionMode: m.id })
              }
              className={`rounded py-1 text-[10px] font-medium cursor-pointer transition-colors ${
                feature.selectionMode === m.id
                  ? 'bg-amber-600/30 text-amber-200 border border-amber-500/40'
                  : 'border border-transparent text-slate-400 hover:text-slate-200'
              }`}
            >
              {m.label}
            </button>
          ))}
        </div>
      </div>

      {feature.selectionMode === 'edges' && (
        <div className="space-y-2">
          {isPickingThis ? (
            <button
              type="button"
              onClick={stopPickingEdgesForFeature}
              className="flex w-full items-center justify-center gap-1.5 rounded border border-emerald-500/50 bg-emerald-600/25 py-1.5 text-[11px] font-semibold text-emerald-200 hover:bg-emerald-600/40 cursor-pointer"
            >
              <Check className="h-3.5 w-3.5" />
              <span>Done Picking &amp; Apply ({feature.edgeIndices.length})</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => startPickingEdgesForFeature(feature.id)}
              className="flex w-full items-center justify-center gap-1.5 rounded border border-amber-500/45 bg-amber-600/20 py-1.5 text-[11px] font-medium text-amber-200 hover:bg-amber-600/35 cursor-pointer"
            >
              <MousePointerClick className="h-3.5 w-3.5" />
              <span>Pick Edges in Viewport (Rollback)</span>
            </button>
          )}
          <div className="flex items-center justify-between text-[10px] text-slate-400">
            <span>Selected Edge Indices ({feature.edgeIndices.length})</span>
          </div>
          {feature.edgeIndices.length === 0 ? (
            <div className="rounded border border-dashed border-[#2a303c] px-2 py-2 text-[10px] text-slate-500">
              Click edges directly in the 3D viewport above while picking is active.
            </div>
          ) : (
            <div className="flex flex-wrap gap-1">
              {feature.edgeIndices.map((idx) => (
                <span
                  key={idx}
                  className="inline-flex items-center gap-1 rounded border border-cyan-500/35 bg-cyan-500/15 px-1.5 py-0.5 text-[10px] text-cyan-200 tabular-nums"
                >
                  <span>#{idx + 1}</span>
                  <button
                    type="button"
                    onClick={() =>
                      updateFeature(feature.id, {
                        edgeIndices: feature.edgeIndices.filter((e) => e !== idx),
                      })
                    }
                    className="hover:text-white cursor-pointer"
                  >
                    <X className="h-2.5 w-2.5" />
                  </button>
                </span>
              ))}
            </div>
          )}
        </div>
      )}

      <NumberField
        label={kind === 'fillet' ? 'Fillet Radius' : 'Chamfer Distance'}
        value={amountVal}
        min={0.1}
        max={25}
        step={0.25}
        boundExpression={feature.paramBindings?.[paramKey]}
        globalVariables={globalVariables}
        globalScope={globalScope}
        onBindExpression={(expr) =>
          setFeatureParamBinding(feature.id, paramKey, expr)
        }
        onFocusSnapshot={snapshotForUndo}
        onChange={(val) =>
          updateFeature(
            feature.id,
            kind === 'fillet' ? { radius: val } : { distance: val },
            { recordHistory: false },
          )
        }
      />
    </div>
  );
}

function SketchInspector({
  sketch,
  isEditing,
}: {
  sketch: SketchFeature;
  isEditing: boolean;
}) {
  const selectedSketchEntityId = useCadStore((s) => s.selectedSketchEntityId);
  const setSelectedSketchEntityId = useCadStore(
    (s) => s.setSelectedSketchEntityId,
  );
  const updateFeature = useCadStore((s) => s.updateFeature);
  const snapshotForUndo = useCadStore((s) => s.snapshotForUndo);
  const enterSketchEdit = useCadStore((s) => s.enterSketchEdit);
  const exitSketchEdit = useCadStore((s) => s.exitSketchEdit);
  const addExtrudeFromSketch = useCadStore((s) => s.addExtrudeFromSketch);
  const addCutFromSketch = useCadStore((s) => s.addCutFromSketch);
  const addSketchVariable = useCadStore((s) => s.addSketchVariable);
  const updateSketchVariable = useCadStore((s) => s.updateSketchVariable);
  const deleteSketchVariable = useCadStore((s) => s.deleteSketchVariable);
  const updateSketchEntity = useCadStore((s) => s.updateSketchEntity);
  const deleteSketchEntity = useCadStore((s) => s.deleteSketchEntity);
  const upsertSketchDimension = useCadStore((s) => s.upsertSketchDimension);
  const deleteSketchDimension = useCadStore((s) => s.deleteSketchDimension);
  const updateSketchImageOverlay = useCadStore(
    (s) => s.updateSketchImageOverlay,
  );
  const deleteSketchImageOverlay = useCadStore(
    (s) => s.deleteSketchImageOverlay,
  );

  const [solverDiag, setSolverDiag] = useState<SolverDiagnostics | null>(null);

  const selectedEntity =
    sketch.entities.find((e) => e.id === selectedSketchEntityId) ?? null;

  const handleRunLineConstraintSolve = async (
    mode: 'horizontal' | 'vertical',
  ) => {
    if (!selectedEntity || selectedEntity.kind !== 'line') return;
    const p1Id = 'p1';
    const p2Id = 'p2';
    const lineId = 'l1';
    const result = await newtonSketchSolver.solve(
      [
        {
          id: p1Id,
          kind: 'point',
          x: selectedEntity.x1,
          y: selectedEntity.y1,
          fixed: true,
        },
        {
          id: p2Id,
          kind: 'point',
          x: selectedEntity.x2,
          y: selectedEntity.y2,
          fixed: false,
        },
        { id: lineId, kind: 'line', startId: p1Id, endId: p2Id },
      ],
      [{ id: 'c1', type: mode, entityIds: [lineId] }],
    );

    setSolverDiag(result.diagnostics);
    const solvedP2 = result.entities.find((e) => e.id === p2Id);
    if (solvedP2 && solvedP2.kind === 'point') {
      updateSketchEntity(sketch.id, selectedEntity.id, {
        x2: Number(solvedP2.x.toFixed(3)),
        y2: Number(solvedP2.y.toFixed(3)),
      });
    }
  };

  return (
    <div className="space-y-4">
      <div className="space-y-2">
        <div className="flex items-center gap-2">
          <PencilRuler className="h-4 w-4 text-sky-400" />
          <input
            type="text"
            value={sketch.name}
            onFocus={snapshotForUndo}
            onChange={(e) =>
              updateFeature(
                sketch.id,
                { name: e.target.value },
                { recordHistory: false },
              )
            }
            className="w-full rounded border border-[#2a303c] bg-[#0f1115] px-2 py-1 text-xs font-medium text-slate-100 outline-none focus:border-sky-500"
          />
        </div>

        <div className="grid grid-cols-2 gap-1.5">
          {isEditing ? (
            <button
              type="button"
              onClick={exitSketchEdit}
              className="flex items-center justify-center gap-1 rounded border border-emerald-500/50 bg-emerald-600/20 py-1 text-[11px] font-medium text-emerald-200 hover:bg-emerald-600/35 cursor-pointer"
            >
              <Check className="h-3 w-3" />
              <span>Finish</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => enterSketchEdit(sketch.id)}
              className="flex items-center justify-center gap-1 rounded border border-sky-500/40 bg-sky-600/20 py-1 text-[11px] font-medium text-sky-200 hover:bg-sky-600/35 cursor-pointer"
            >
              <Edit3 className="h-3 w-3" />
              <span>Edit Sketch</span>
            </button>
          )}
          <button
            type="button"
            disabled={sketch.entities.length === 0}
            onClick={() => downloadSketchDXF(sketch)}
            className="flex items-center justify-center gap-1 rounded border border-[#2a303c] bg-[#1c2029] py-1 text-[11px] text-slate-200 hover:text-white disabled:opacity-40 cursor-pointer"
          >
            <Download className="h-3 w-3" />
            <span>Export DXF</span>
          </button>
        </div>

        <div className="grid grid-cols-2 gap-1.5">
          <button
            type="button"
            disabled={sketch.entities.length === 0}
            onClick={() => addExtrudeFromSketch(sketch.id)}
            className="flex items-center justify-center gap-1 rounded border border-indigo-500/40 bg-indigo-600/20 py-1 text-[11px] font-medium text-indigo-200 hover:bg-indigo-600/35 disabled:opacity-40 cursor-pointer"
          >
            <Layers className="h-3 w-3" />
            <span>Extrude</span>
          </button>
          <button
            type="button"
            disabled={sketch.entities.length === 0}
            onClick={() => addCutFromSketch(sketch.id)}
            className="flex items-center justify-center gap-1 rounded border border-rose-500/40 bg-rose-600/20 py-1 text-[11px] font-medium text-rose-200 hover:bg-rose-600/35 disabled:opacity-40 cursor-pointer"
          >
            <MinusSquare className="h-3 w-3" />
            <span>Cut</span>
          </button>
        </div>
      </div>

      <div className="h-px bg-[#2a303c]" />

      {/* Smart Dimensions */}
      <section className="space-y-2">
        <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
          Smart Dimensions ({(sketch.dimensions ?? []).length})
        </div>
        {(sketch.dimensions ?? []).length === 0 ? (
          <div className="rounded border border-dashed border-[#2a303c] px-2 py-2 text-[10px] text-slate-500">
            Use the <span className="text-pink-300">Smart Dim (D)</span> tool in
            Sketch Mode to drive geometry with values or formulas.
          </div>
        ) : (
          <div className="space-y-1.5">
            {(sketch.dimensions ?? []).map((dim) => (
              <div
                key={dim.id}
                className="flex items-center gap-1.5 rounded border border-pink-500/30 bg-[#0f1115] px-2 py-1"
              >
                <span className="w-16 truncate text-[10px] capitalize text-pink-300">
                  {dim.kind.replace('-', ' ')}
                </span>
                <input
                  type="text"
                  value={dim.expression}
                  onChange={(e) =>
                    upsertSketchDimension(sketch.id, {
                      ...dim,
                      expression: e.target.value,
                    })
                  }
                  className="min-w-0 flex-1 rounded border border-[#2a303c] bg-[#15181e] px-1.5 py-0.5 font-mono text-[11px] text-slate-100 outline-none focus:border-pink-400"
                />
                <span className="text-[10px] text-slate-400 tabular-nums">
                  {dim.value.toFixed(1)}
                </span>
                <button
                  type="button"
                  onClick={() => deleteSketchDimension(sketch.id, dim.id)}
                  className="text-slate-500 hover:text-rose-400 cursor-pointer"
                >
                  <Trash2 className="h-3 w-3" />
                </button>
              </div>
            ))}
          </div>
        )}
      </section>

      <div className="h-px bg-[#2a303c]" />

      {/* Sketch Variables */}
      <section className="space-y-2">
        <div className="flex items-center justify-between">
          <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
            Sketch Variables ({sketch.variables.length})
          </span>
          <button
            type="button"
            onClick={() =>
              addSketchVariable(
                sketch.id,
                `dim_${sketch.variables.length + 1}`,
                20,
              )
            }
            className="flex items-center gap-0.5 rounded border border-[#2a303c] bg-[#1c2029] px-1.5 py-0.5 text-[10px] text-sky-300 hover:border-sky-500/40 cursor-pointer"
          >
            <Plus className="h-3 w-3" />
            <span>Add</span>
          </button>
        </div>

        {sketch.variables.length === 0 ? (
          <div className="rounded border border-dashed border-[#2a303c] px-2 py-2 text-[10px] text-slate-500">
            Add sketch variables or bind Global Variables inside the Parameters
            drawer.
          </div>
        ) : (
          <div className="space-y-1.5">
            {sketch.variables.map((v) => (
              <div
                key={v.id}
                className="flex items-center gap-1.5 rounded border border-[#2a303c] bg-[#0f1115] px-2 py-1"
              >
                <input
                  type="text"
                  value={v.name}
                  onFocus={snapshotForUndo}
                  onChange={(e) =>
                    updateSketchVariable(
                      sketch.id,
                      v.id,
                      { name: e.target.value },
                      { recordHistory: false },
                    )
                  }
                  className="min-w-0 flex-1 bg-transparent text-[11px] text-sky-300 outline-none"
                />
                <input
                  type="number"
                  value={v.value}
                  min={0.1}
                  step={0.5}
                  onFocus={snapshotForUndo}
                  onChange={(e) => {
                    const num = parseFloat(e.target.value);
                    if (!Number.isNaN(num)) {
                      updateSketchVariable(
                        sketch.id,
                        v.id,
                        { value: Math.max(0.1, num) },
                        { recordHistory: false },
                      );
                    }
                  }}
                  className="w-14 rounded border border-[#2a303c] bg-[#15181e] px-1.5 py-0.5 text-right text-[11px] text-slate-100 tabular-nums outline-none focus:border-blue-500"
                />
                <span className="text-[10px] text-slate-500">mm</span>
                <button
                  type="button"
                  onClick={() => deleteSketchVariable(sketch.id, v.id)}
                  className="text-slate-500 hover:text-rose-400 cursor-pointer"
                >
                  <Trash2 className="h-3 w-3" />
                </button>
              </div>
            ))}
          </div>
        )}
      </section>

      <div className="h-px bg-[#2a303c]" />

      {/* Sketch Entities */}
      <section className="space-y-2">
        <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
          Entities ({sketch.entities.length})
        </div>

        {sketch.entities.length === 0 ? (
          <div className="rounded border border-dashed border-[#2a303c] px-2 py-3 text-center text-[11px] text-slate-500">
            Draw on the active sketch plane using Line, Rect, Circle, or Arc.
          </div>
        ) : (
          <div className="max-h-32 space-y-1 overflow-y-auto pr-0.5">
            {sketch.entities.map((ent, idx) => {
              const selected = ent.id === selectedSketchEntityId;
              return (
                <div
                  key={ent.id}
                  onClick={() => setSelectedSketchEntityId(ent.id)}
                  className={`flex items-center justify-between rounded px-2 py-1 cursor-pointer ${
                    selected
                      ? 'border border-amber-400/50 bg-amber-500/15 text-amber-200'
                      : 'border border-transparent bg-[#0f1115] text-slate-300 hover:bg-[#1c2029]'
                  }`}
                >
                  <span className="truncate text-[11px] capitalize">
                    #{idx + 1} {ent.kind}
                    {ent.construction ? ' (const)' : ''}
                  </span>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      deleteSketchEntity(sketch.id, ent.id);
                    }}
                    className="text-slate-500 hover:text-rose-400 cursor-pointer"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                </div>
              );
            })}
          </div>
        )}

        {selectedEntity && (
          <SelectedEntityEditor
            sketchId={sketch.id}
            entity={selectedEntity}
            variables={sketch.variables}
            onSnapshot={snapshotForUndo}
            onUpdate={(patch, recordHistory = false) =>
              updateSketchEntity(sketch.id, selectedEntity.id, patch, {
                recordHistory,
              })
            }
            onRunLineConstraint={handleRunLineConstraintSolve}
          />
        )}

        {solverDiag && (
          <div className="rounded border border-[#2a303c] bg-[#0f1115] px-2 py-1.5 text-[10px] text-slate-400 tabular-nums">
            <div className="font-semibold text-slate-300">
              {newtonSketchSolver.name}
            </div>
            <div>
              {solverDiag.converged ? 'Converged' : 'Stopped'} in{' '}
              {solverDiag.iterations} iters (residual:{' '}
              {solverDiag.residual.toExponential(1)})
            </div>
          </div>
        )}
      </section>

      {(sketch.referenceImages ?? []).length > 0 && (
        <>
          <div className="h-px bg-[#2a303c]" />
          <section className="space-y-2">
            <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
              Reference Images ({(sketch.referenceImages ?? []).length})
            </div>
            <div className="space-y-2">
              {(sketch.referenceImages ?? []).map((img) => (
                <div
                  key={img.id}
                  className="space-y-1.5 rounded border border-[#2a303c] bg-[#0f1115] p-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate text-[11px] font-medium text-sky-300">
                      {img.name}
                    </span>
                    <button
                      type="button"
                      onClick={() => deleteSketchImageOverlay(sketch.id, img.id)}
                      className="text-slate-500 hover:text-rose-400 cursor-pointer"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </div>
                  <div className="grid grid-cols-2 gap-1.5 text-[10px] text-slate-400">
                    <label className="flex flex-col gap-0.5">
                      <span>Width (mm)</span>
                      <input
                        type="number"
                        min={5}
                        step={2}
                        value={img.width}
                        onChange={(e) =>
                          updateSketchImageOverlay(sketch.id, img.id, {
                            width: Math.max(5, parseFloat(e.target.value) || 5),
                          })
                        }
                        className="rounded border border-[#2a303c] bg-[#15181e] px-1.5 py-0.5 text-right text-[11px] text-slate-100"
                      />
                    </label>
                    <label className="flex flex-col gap-0.5">
                      <span>Height (mm)</span>
                      <input
                        type="number"
                        min={5}
                        step={2}
                        value={img.height}
                        onChange={(e) =>
                          updateSketchImageOverlay(sketch.id, img.id, {
                            height: Math.max(5, parseFloat(e.target.value) || 5),
                          })
                        }
                        className="rounded border border-[#2a303c] bg-[#15181e] px-1.5 py-0.5 text-right text-[11px] text-slate-100"
                      />
                    </label>
                    <label className="flex flex-col gap-0.5">
                      <span>Center X</span>
                      <input
                        type="number"
                        step={2}
                        value={img.cx}
                        onChange={(e) =>
                          updateSketchImageOverlay(sketch.id, img.id, {
                            cx: parseFloat(e.target.value) || 0,
                          })
                        }
                        className="rounded border border-[#2a303c] bg-[#15181e] px-1.5 py-0.5 text-right text-[11px] text-slate-100"
                      />
                    </label>
                    <label className="flex flex-col gap-0.5">
                      <span>Center Y</span>
                      <input
                        type="number"
                        step={2}
                        value={img.cy}
                        onChange={(e) =>
                          updateSketchImageOverlay(sketch.id, img.id, {
                            cy: parseFloat(e.target.value) || 0,
                          })
                        }
                        className="rounded border border-[#2a303c] bg-[#15181e] px-1.5 py-0.5 text-right text-[11px] text-slate-100"
                      />
                    </label>
                  </div>
                  <label className="flex items-center justify-between gap-2 text-[10px] text-slate-400">
                    <span>Opacity</span>
                    <input
                      type="range"
                      min={0.1}
                      max={1}
                      step={0.05}
                      value={img.opacity ?? 0.55}
                      onChange={(e) =>
                        updateSketchImageOverlay(sketch.id, img.id, {
                          opacity: parseFloat(e.target.value) || 0.55,
                        })
                      }
                      className="h-1 flex-1 cursor-pointer accent-sky-500"
                    />
                  </label>
                </div>
              ))}
            </div>
          </section>
        </>
      )}
    </div>
  );
}

function VariableBindSelect({
  value,
  variables,
  onChange,
}: {
  value: string | undefined;
  variables: SketchVariable[];
  onChange: (varId: string | undefined) => void;
}) {
  if (variables.length === 0) return null;
  return (
    <select
      value={value ?? ''}
      onChange={(e) => onChange(e.target.value || undefined)}
      className="h-6 rounded border border-[#2a303c] bg-[#15181e] px-1.5 text-[10px] text-sky-300 outline-none cursor-pointer"
      title="Bind dimension to a Sketch Variable"
    >
      <option value="">Manual</option>
      {variables.map((v) => (
        <option key={v.id} value={v.id}>
          ${v.name} ({v.value}mm)
        </option>
      ))}
    </select>
  );
}

function SelectedEntityEditor({
  entity,
  variables,
  onSnapshot,
  onUpdate,
  onRunLineConstraint,
}: {
  sketchId: string;
  entity: SketchEntity;
  variables: SketchVariable[];
  onSnapshot: () => void;
  onUpdate: (patch: Partial<SketchEntity>, recordHistory?: boolean) => void;
  onRunLineConstraint: (mode: 'horizontal' | 'vertical') => void;
}) {
  return (
    <div className="space-y-2.5 rounded border border-[#2a303c] bg-[#0f1115] p-2.5">
      <div className="flex items-center justify-between text-[11px]">
        <span className="font-semibold capitalize text-amber-300">
          Edit {entity.kind}
        </span>
        <label className="flex items-center gap-1.5 text-[10px] text-slate-400 cursor-pointer">
          <input
            type="checkbox"
            checked={Boolean(entity.construction)}
            onChange={(e) =>
              onUpdate({ construction: e.target.checked }, true)
            }
            className="h-3 w-3 accent-sky-500"
          />
          <span>Construction</span>
        </label>
      </div>

      {entity.kind === 'rectangle' && (
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10px] text-slate-400">Width Var</span>
            <VariableBindSelect
              value={entity.widthVar}
              variables={variables}
              onChange={(widthVar) => onUpdate({ widthVar }, true)}
            />
          </div>
          <NumberField
            label="Width"
            value={entity.width}
            min={0.5}
            max={300}
            step={0.5}
            disabled={Boolean(entity.widthVar)}
            onFocusSnapshot={onSnapshot}
            onChange={(width) => onUpdate({ width })}
          />
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10px] text-slate-400">Height Var</span>
            <VariableBindSelect
              value={entity.heightVar}
              variables={variables}
              onChange={(heightVar) => onUpdate({ heightVar }, true)}
            />
          </div>
          <NumberField
            label="Height"
            value={entity.height}
            min={0.5}
            max={300}
            step={0.5}
            disabled={Boolean(entity.heightVar)}
            onFocusSnapshot={onSnapshot}
            onChange={(height) => onUpdate({ height })}
          />
          <NumberField
            label="Center U"
            value={entity.cx}
            min={-200}
            max={200}
            step={0.5}
            onFocusSnapshot={onSnapshot}
            onChange={(cx) => onUpdate({ cx })}
          />
          <NumberField
            label="Center V"
            value={entity.cy}
            min={-200}
            max={200}
            step={0.5}
            onFocusSnapshot={onSnapshot}
            onChange={(cy) => onUpdate({ cy })}
          />
          <NumberField
            label="Corner Fillet"
            value={entity.cornerRadius ?? 0}
            min={0}
            max={100}
            step={0.5}
            onFocusSnapshot={onSnapshot}
            onChange={(cornerRadius) => onUpdate({ cornerRadius })}
          />
          <NumberField
            label="Corner Chamfer"
            value={entity.cornerChamfer ?? 0}
            min={0}
            max={100}
            step={0.5}
            onFocusSnapshot={onSnapshot}
            onChange={(cornerChamfer) => onUpdate({ cornerChamfer })}
          />
          <NumberField
            label="Rotation Angle"
            value={entity.rotationDeg ?? 0}
            min={-180}
            max={180}
            step={5}
            unit="°"
            onFocusSnapshot={onSnapshot}
            onChange={(rotationDeg) => onUpdate({ rotationDeg })}
          />
        </div>
      )}

      {entity.kind === 'circle' && (
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10px] text-slate-400">Radius Var</span>
            <VariableBindSelect
              value={entity.radiusVar}
              variables={variables}
              onChange={(radiusVar) => onUpdate({ radiusVar }, true)}
            />
          </div>
          <NumberField
            label="Radius"
            value={entity.radius}
            min={0.5}
            max={200}
            step={0.5}
            disabled={Boolean(entity.radiusVar)}
            onFocusSnapshot={onSnapshot}
            onChange={(radius) => onUpdate({ radius })}
          />
          <NumberField
            label="Center U"
            value={entity.cx}
            min={-200}
            max={200}
            step={0.5}
            onFocusSnapshot={onSnapshot}
            onChange={(cx) => onUpdate({ cx })}
          />
          <NumberField
            label="Center V"
            value={entity.cy}
            min={-200}
            max={200}
            step={0.5}
            onFocusSnapshot={onSnapshot}
            onChange={(cy) => onUpdate({ cy })}
          />
        </div>
      )}

      {entity.kind === 'line' && (
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10px] text-slate-400">Length Var</span>
            <VariableBindSelect
              value={entity.lengthVar}
              variables={variables}
              onChange={(lengthVar) => onUpdate({ lengthVar }, true)}
            />
          </div>
          <NumberField
            label="Start U"
            value={entity.x1}
            min={-200}
            max={200}
            step={0.5}
            onFocusSnapshot={onSnapshot}
            onChange={(x1) => onUpdate({ x1 })}
          />
          <NumberField
            label="Start V"
            value={entity.y1}
            min={-200}
            max={200}
            step={0.5}
            onFocusSnapshot={onSnapshot}
            onChange={(y1) => onUpdate({ y1 })}
          />
          <NumberField
            label="End U"
            value={entity.x2}
            min={-200}
            max={200}
            step={0.5}
            onFocusSnapshot={onSnapshot}
            onChange={(x2) => onUpdate({ x2 })}
          />
          <NumberField
            label="End V"
            value={entity.y2}
            min={-200}
            max={200}
            step={0.5}
            onFocusSnapshot={onSnapshot}
            onChange={(y2) => onUpdate({ y2 })}
          />
          <div className="grid grid-cols-2 gap-1 pt-1">
            <button
              type="button"
              onClick={() => onRunLineConstraint('horizontal')}
              className="rounded border border-[#2a303c] bg-[#15181e] py-1 text-[10px] text-slate-300 hover:border-sky-500/40 hover:text-white cursor-pointer"
            >
              Solve Horizontal
            </button>
            <button
              type="button"
              onClick={() => onRunLineConstraint('vertical')}
              className="rounded border border-[#2a303c] bg-[#15181e] py-1 text-[10px] text-slate-300 hover:border-sky-500/40 hover:text-white cursor-pointer"
            >
              Solve Vertical
            </button>
          </div>
        </div>
      )}

      {entity.kind === 'arc' && (
        <div className="space-y-2">
          <NumberField
            label="Mid U"
            value={entity.mx}
            min={-200}
            max={200}
            step={0.5}
            onFocusSnapshot={onSnapshot}
            onChange={(mx) => onUpdate({ mx })}
          />
          <NumberField
            label="Mid V"
            value={entity.my}
            min={-200}
            max={200}
            step={0.5}
            onFocusSnapshot={onSnapshot}
            onChange={(my) => onUpdate({ my })}
          />
        </div>
      )}

      {entity.kind === 'polygon' && (
        <div className="space-y-2">
          <NumberField
            label="Sides"
            value={entity.sides}
            min={3}
            max={24}
            step={1}
            unit=""
            onFocusSnapshot={onSnapshot}
            onChange={(sides) => onUpdate({ sides: Math.max(3, Math.round(sides)) })}
          />
          <NumberField
            label="Radius"
            value={entity.radius}
            min={0.5}
            max={200}
            step={0.5}
            onFocusSnapshot={onSnapshot}
            onChange={(radius) => onUpdate({ radius })}
          />
          <NumberField
            label="Rotation"
            value={entity.rotationDeg ?? 0}
            min={-180}
            max={180}
            step={5}
            unit="°"
            onFocusSnapshot={onSnapshot}
            onChange={(rotationDeg) => onUpdate({ rotationDeg })}
          />
          <label className="flex items-center justify-between rounded border border-[#2a303c] bg-[#15181e] px-2 py-1 text-[10px] text-slate-300 cursor-pointer">
            <span>Circumscribed (Flat-to-Flat Radius)</span>
            <input
              type="checkbox"
              checked={Boolean(entity.circumscribed)}
              onChange={(e) => {
                onSnapshot();
                onUpdate({ circumscribed: e.target.checked });
              }}
              className="accent-sky-500"
            />
          </label>
        </div>
      )}

      {entity.kind === 'ellipse' && (
        <div className="space-y-2">
          <NumberField
            label="Major Radius (Rx)"
            value={entity.rx}
            min={0.5}
            max={200}
            step={0.5}
            onFocusSnapshot={onSnapshot}
            onChange={(rx) => onUpdate({ rx })}
          />
          <NumberField
            label="Minor Radius (Ry)"
            value={entity.ry}
            min={0.5}
            max={200}
            step={0.5}
            onFocusSnapshot={onSnapshot}
            onChange={(ry) => onUpdate({ ry })}
          />
          <NumberField
            label="Rotation"
            value={entity.rotationDeg ?? 0}
            min={-180}
            max={180}
            step={5}
            unit="°"
            onFocusSnapshot={onSnapshot}
            onChange={(rotationDeg) => onUpdate({ rotationDeg })}
          />
        </div>
      )}

      {entity.kind === 'elliptical-arc' && (
        <div className="space-y-2">
          <NumberField
            label="Major Radius (Rx)"
            value={entity.rx}
            min={0.5}
            max={200}
            step={0.5}
            onFocusSnapshot={onSnapshot}
            onChange={(rx) => onUpdate({ rx })}
          />
          <NumberField
            label="Minor Radius (Ry)"
            value={entity.ry}
            min={0.5}
            max={200}
            step={0.5}
            onFocusSnapshot={onSnapshot}
            onChange={(ry) => onUpdate({ ry })}
          />
          <NumberField
            label="Start Angle"
            value={entity.startAngleDeg}
            min={-360}
            max={360}
            step={5}
            unit="°"
            onFocusSnapshot={onSnapshot}
            onChange={(startAngleDeg) => onUpdate({ startAngleDeg })}
          />
          <NumberField
            label="End Angle"
            value={entity.endAngleDeg}
            min={-360}
            max={360}
            step={5}
            unit="°"
            onFocusSnapshot={onSnapshot}
            onChange={(endAngleDeg) => onUpdate({ endAngleDeg })}
          />
          <NumberField
            label="Rotation"
            value={entity.rotationDeg ?? 0}
            min={-180}
            max={180}
            step={5}
            unit="°"
            onFocusSnapshot={onSnapshot}
            onChange={(rotationDeg) => onUpdate({ rotationDeg })}
          />
        </div>
      )}

      {entity.kind === 'slot' && (
        <div className="space-y-2">
          <NumberField
            label="Slot Width"
            value={entity.width}
            min={1}
            max={120}
            step={0.5}
            onFocusSnapshot={onSnapshot}
            onChange={(width) => onUpdate({ width })}
          />
          <NumberField
            label="Start U"
            value={entity.x1}
            min={-200}
            max={200}
            step={0.5}
            onFocusSnapshot={onSnapshot}
            onChange={(x1) => onUpdate({ x1 })}
          />
          <NumberField
            label="End U"
            value={entity.x2}
            min={-200}
            max={200}
            step={0.5}
            onFocusSnapshot={onSnapshot}
            onChange={(x2) => onUpdate({ x2 })}
          />
        </div>
      )}

      {(entity.kind === 'spline' || entity.kind === 'bezier') && (
        <div className="space-y-2">
          <div className="text-[10px] text-slate-400">
            Control Points: {entity.points.length}
          </div>
          <label className="flex items-center justify-between text-[11px] text-slate-300 cursor-pointer">
            <span>Closed Loop Profile</span>
            <input
              type="checkbox"
              checked={entity.closed}
              onChange={(e) => onUpdate({ closed: e.target.checked }, true)}
              className="h-3.5 w-3.5 rounded accent-sky-500 cursor-pointer"
            />
          </label>
        </div>
      )}

      {entity.kind === 'conic' && (
        <NumberField
          label="Rho Shape Factor"
          value={entity.rho}
          min={0.1}
          max={0.9}
          step={0.05}
          onFocusSnapshot={onSnapshot}
          onChange={(rho) => onUpdate({ rho })}
        />
      )}

      {entity.kind === 'text' && (
        <div className="space-y-2">
          <input
            type="text"
            value={entity.text}
            onFocus={onSnapshot}
            onChange={(e) => onUpdate({ text: e.target.value })}
            className="w-full rounded border border-[#2a303c] bg-[#0f1115] px-2 py-1 text-[11px] text-slate-100"
          />
          <NumberField
            label="Font Size"
            value={entity.fontSize}
            min={2}
            max={80}
            step={1}
            onFocusSnapshot={onSnapshot}
            onChange={(fontSize) => onUpdate({ fontSize })}
          />
        </div>
      )}
    </div>
  );
}

function ExtrudeInspector({
  feature,
  globalVariables,
  globalScope,
}: {
  feature: ExtrudeFeature;
  globalVariables: GlobalVariable[];
  globalScope: Record<string, number>;
}) {
  const features = useCadStore((s) => s.history.present.features);
  const updateFeature = useCadStore((s) => s.updateFeature);
  const setFeatureParamBinding = useCadStore((s) => s.setFeatureParamBinding);
  const snapshotForUndo = useCadStore((s) => s.snapshotForUndo);

  const sketches = features.filter(
    (f): f is SketchFeature => f.type === 'sketch',
  );

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2">
        <Layers className="h-4 w-4 text-indigo-400" />
        <input
          type="text"
          value={feature.name}
          onFocus={snapshotForUndo}
          onChange={(e) =>
            updateFeature(
              feature.id,
              { name: e.target.value },
              { recordHistory: false },
            )
          }
          className="w-full rounded border border-[#2a303c] bg-[#0f1115] px-2 py-1 text-xs font-medium text-slate-100 outline-none focus:border-blue-500"
        />
      </div>

      <div className="space-y-1">
        <label className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
          Source Sketch
        </label>
        <select
          value={feature.sketchId}
          onChange={(e) =>
            updateFeature(feature.id, { sketchId: e.target.value })
          }
          className="h-7 w-full rounded border border-[#2a303c] bg-[#0f1115] px-2 text-[11px] text-slate-200 outline-none focus:border-blue-500 cursor-pointer"
        >
          {sketches.map((sk) => (
            <option key={sk.id} value={sk.id}>
              {sk.name}
            </option>
          ))}
        </select>
      </div>

      <div className="space-y-1">
        <label className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
          Boolean Operation
        </label>
        <div className="grid grid-cols-3 gap-1 rounded border border-[#2a303c] bg-[#0f1115] p-0.5">
          {(
            [
              { id: 'new', label: 'New' },
              { id: 'union', label: 'Union' },
              { id: 'cut', label: 'Cut' },
            ] as Array<{ id: BooleanOperation; label: string }>
          ).map((op) => (
            <button
              key={op.id}
              type="button"
              onClick={() => updateFeature(feature.id, { operation: op.id })}
              className={`rounded py-1 text-[11px] font-medium cursor-pointer transition-colors ${
                feature.operation === op.id
                  ? 'bg-blue-600/30 text-blue-200 border border-blue-500/40'
                  : 'border border-transparent text-slate-400 hover:text-slate-200'
              }`}
            >
              {op.label}
            </button>
          ))}
        </div>
      </div>

      <NumberField
        label="Depth"
        value={feature.depth}
        min={0.5}
        max={250}
        step={0.5}
        boundExpression={feature.paramBindings?.depth}
        globalVariables={globalVariables}
        globalScope={globalScope}
        onBindExpression={(expr) =>
          setFeatureParamBinding(feature.id, 'depth', expr)
        }
        onFocusSnapshot={snapshotForUndo}
        onChange={(depth) =>
          updateFeature(feature.id, { depth }, { recordHistory: false })
        }
      />

      <label className="flex items-center justify-between text-[11px] text-slate-300 cursor-pointer">
        <span>Symmetric</span>
        <input
          type="checkbox"
          checked={feature.symmetric}
          onChange={(e) =>
            updateFeature(feature.id, { symmetric: e.target.checked })
          }
          className="h-3.5 w-3.5 rounded accent-blue-500 cursor-pointer"
        />
      </label>

      <label className="flex items-center justify-between text-[11px] text-slate-300 cursor-pointer">
        <span>Reverse Direction</span>
        <input
          type="checkbox"
          checked={feature.reverseDirection}
          onChange={(e) =>
            updateFeature(feature.id, { reverseDirection: e.target.checked })
          }
          className="h-3.5 w-3.5 rounded accent-blue-500 cursor-pointer"
        />
      </label>

      <NumberField
        label="Draft Angle"
        value={feature.draftAngleDeg ?? 0}
        min={-45}
        max={45}
        step={0.5}
        unit="°"
        boundExpression={feature.paramBindings?.draftAngleDeg}
        globalVariables={globalVariables}
        globalScope={globalScope}
        onBindExpression={(expr) =>
          setFeatureParamBinding(feature.id, 'draftAngleDeg', expr)
        }
        onFocusSnapshot={snapshotForUndo}
        onChange={(draftAngleDeg) =>
          updateFeature(feature.id, { draftAngleDeg }, { recordHistory: false })
        }
      />

      <NumberField
        label="Twist Angle"
        value={feature.twistAngleDeg ?? 0}
        min={-360}
        max={360}
        step={5}
        unit="°"
        boundExpression={feature.paramBindings?.twistAngleDeg}
        globalVariables={globalVariables}
        globalScope={globalScope}
        onBindExpression={(expr) =>
          setFeatureParamBinding(feature.id, 'twistAngleDeg', expr)
        }
        onFocusSnapshot={snapshotForUndo}
        onChange={(twistAngleDeg) =>
          updateFeature(feature.id, { twistAngleDeg }, { recordHistory: false })
        }
      />
    </div>
  );
}

function CutInspector({
  feature,
  globalVariables,
  globalScope,
}: {
  feature: CutFeature;
  globalVariables: GlobalVariable[];
  globalScope: Record<string, number>;
}) {
  const features = useCadStore((s) => s.history.present.features);
  const updateFeature = useCadStore((s) => s.updateFeature);
  const setFeatureParamBinding = useCadStore((s) => s.setFeatureParamBinding);
  const snapshotForUndo = useCadStore((s) => s.snapshotForUndo);

  const sketches = features.filter(
    (f): f is SketchFeature => f.type === 'sketch',
  );

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2">
        <MinusSquare className="h-4 w-4 text-rose-400" />
        <input
          type="text"
          value={feature.name}
          onFocus={snapshotForUndo}
          onChange={(e) =>
            updateFeature(
              feature.id,
              { name: e.target.value },
              { recordHistory: false },
            )
          }
          className="w-full rounded border border-[#2a303c] bg-[#0f1115] px-2 py-1 text-xs font-medium text-slate-100 outline-none focus:border-blue-500"
        />
      </div>

      <div className="space-y-1">
        <label className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
          Source Sketch
        </label>
        <select
          value={feature.sketchId}
          onChange={(e) =>
            updateFeature(feature.id, { sketchId: e.target.value })
          }
          className="h-7 w-full rounded border border-[#2a303c] bg-[#0f1115] px-2 text-[11px] text-slate-200 outline-none focus:border-blue-500 cursor-pointer"
        >
          {sketches.map((sk) => (
            <option key={sk.id} value={sk.id}>
              {sk.name}
            </option>
          ))}
        </select>
      </div>

      <label className="flex items-center justify-between text-[11px] text-slate-300 cursor-pointer">
        <span>Through All</span>
        <input
          type="checkbox"
          checked={feature.throughAll}
          onChange={(e) =>
            updateFeature(feature.id, { throughAll: e.target.checked })
          }
          className="h-3.5 w-3.5 rounded accent-rose-500 cursor-pointer"
        />
      </label>

      <NumberField
        label="Cut Depth"
        value={feature.depth}
        min={0.5}
        max={250}
        step={0.5}
        disabled={feature.throughAll}
        boundExpression={feature.paramBindings?.depth}
        globalVariables={globalVariables}
        globalScope={globalScope}
        onBindExpression={(expr) =>
          setFeatureParamBinding(feature.id, 'depth', expr)
        }
        onFocusSnapshot={snapshotForUndo}
        onChange={(depth) =>
          updateFeature(feature.id, { depth }, { recordHistory: false })
        }
      />

      <label className="flex items-center justify-between text-[11px] text-slate-300 cursor-pointer">
        <span>Reverse Direction</span>
        <input
          type="checkbox"
          checked={feature.reverseDirection}
          onChange={(e) =>
            updateFeature(feature.id, { reverseDirection: e.target.checked })
          }
          className="h-3.5 w-3.5 rounded accent-rose-500 cursor-pointer"
        />
      </label>
    </div>
  );
}

function BoxParameters({
  feature,
  globalVariables,
  globalScope,
  onBind,
  onSnapshot,
  onUpdate,
  onToggleCentered,
}: {
  feature: BoxFeature;
  globalVariables: GlobalVariable[];
  globalScope: Record<string, number>;
  onBind: (key: string, expr: string | undefined) => void;
  onSnapshot: () => void;
  onUpdate: (patch: Partial<BoxFeature>) => void;
  onToggleCentered: (centered: boolean) => void;
}) {
  return (
    <div className="space-y-3">
      <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
        Dimensions
      </div>
      <NumberField
        label="Width (X)"
        value={feature.width}
        min={1}
        max={250}
        boundExpression={feature.paramBindings?.width}
        globalVariables={globalVariables}
        globalScope={globalScope}
        onBindExpression={(expr) => onBind('width', expr)}
        onFocusSnapshot={onSnapshot}
        onChange={(width) => onUpdate({ width })}
      />
      <NumberField
        label="Depth (Y)"
        value={feature.depth}
        min={1}
        max={250}
        boundExpression={feature.paramBindings?.depth}
        globalVariables={globalVariables}
        globalScope={globalScope}
        onBindExpression={(expr) => onBind('depth', expr)}
        onFocusSnapshot={onSnapshot}
        onChange={(depth) => onUpdate({ depth })}
      />
      <NumberField
        label="Height (Z)"
        value={feature.height}
        min={1}
        max={250}
        boundExpression={feature.paramBindings?.height}
        globalVariables={globalVariables}
        globalScope={globalScope}
        onBindExpression={(expr) => onBind('height', expr)}
        onFocusSnapshot={onSnapshot}
        onChange={(height) => onUpdate({ height })}
      />

      <div className="h-px bg-[#2a303c]" />
      <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
        Position Offset
      </div>
      <NumberField
        label="Offset X"
        value={feature.offsetX}
        min={-150}
        max={150}
        boundExpression={feature.paramBindings?.offsetX}
        globalVariables={globalVariables}
        globalScope={globalScope}
        onBindExpression={(expr) => onBind('offsetX', expr)}
        onFocusSnapshot={onSnapshot}
        onChange={(offsetX) => onUpdate({ offsetX })}
      />
      <NumberField
        label="Offset Y"
        value={feature.offsetY}
        min={-150}
        max={150}
        boundExpression={feature.paramBindings?.offsetY}
        globalVariables={globalVariables}
        globalScope={globalScope}
        onBindExpression={(expr) => onBind('offsetY', expr)}
        onFocusSnapshot={onSnapshot}
        onChange={(offsetY) => onUpdate({ offsetY })}
      />
      <NumberField
        label="Offset Z"
        value={feature.offsetZ}
        min={-150}
        max={150}
        boundExpression={feature.paramBindings?.offsetZ}
        globalVariables={globalVariables}
        globalScope={globalScope}
        onBindExpression={(expr) => onBind('offsetZ', expr)}
        onFocusSnapshot={onSnapshot}
        onChange={(offsetZ) => onUpdate({ offsetZ })}
      />

      <label className="flex items-center justify-between pt-1 text-[11px] text-slate-300 cursor-pointer">
        <span>Center along Z</span>
        <input
          type="checkbox"
          checked={feature.centered}
          onChange={(e) => onToggleCentered(e.target.checked)}
          className="h-3.5 w-3.5 rounded border-[#2a303c] bg-[#0f1115] accent-blue-500 cursor-pointer"
        />
      </label>
    </div>
  );
}

function CylinderParameters({
  feature,
  globalVariables,
  globalScope,
  onBind,
  onSnapshot,
  onUpdate,
  onUpdateImmediate,
}: {
  feature: CylinderFeature;
  globalVariables: GlobalVariable[];
  globalScope: Record<string, number>;
  onBind: (key: string, expr: string | undefined) => void;
  onSnapshot: () => void;
  onUpdate: (patch: Partial<CylinderFeature>) => void;
  onUpdateImmediate: (patch: Partial<CylinderFeature>) => void;
}) {
  return (
    <div className="space-y-3">
      <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
        Dimensions
      </div>
      <NumberField
        label="Radius"
        value={feature.radius}
        min={0.5}
        max={150}
        step={0.5}
        boundExpression={feature.paramBindings?.radius}
        globalVariables={globalVariables}
        globalScope={globalScope}
        onBindExpression={(expr) => onBind('radius', expr)}
        onFocusSnapshot={onSnapshot}
        onChange={(radius) => onUpdate({ radius })}
      />
      <NumberField
        label="Height"
        value={feature.height}
        min={1}
        max={250}
        boundExpression={feature.paramBindings?.height}
        globalVariables={globalVariables}
        globalScope={globalScope}
        onBindExpression={(expr) => onBind('height', expr)}
        onFocusSnapshot={onSnapshot}
        onChange={(height) => onUpdate({ height })}
      />

      <div className="space-y-1">
        <span className="text-[11px] text-slate-400">Axis Orientation</span>
        <div className="grid grid-cols-3 gap-1 rounded border border-[#2a303c] bg-[#0f1115] p-0.5">
          {(['X', 'Y', 'Z'] as AxisId[]).map((axis) => (
            <button
              key={axis}
              type="button"
              onClick={() => onUpdateImmediate({ axis })}
              className={`rounded py-1 text-[11px] font-medium cursor-pointer transition-colors ${
                feature.axis === axis
                  ? 'bg-blue-600/30 text-blue-200 border border-blue-500/40'
                  : 'border border-transparent text-slate-400 hover:text-slate-200'
              }`}
            >
              {axis}-Axis
            </button>
          ))}
        </div>
      </div>

      <div className="h-px bg-[#2a303c]" />
      <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
        Position Offset
      </div>
      <NumberField
        label="Offset X"
        value={feature.offsetX}
        min={-150}
        max={150}
        boundExpression={feature.paramBindings?.offsetX}
        globalVariables={globalVariables}
        globalScope={globalScope}
        onBindExpression={(expr) => onBind('offsetX', expr)}
        onFocusSnapshot={onSnapshot}
        onChange={(offsetX) => onUpdate({ offsetX })}
      />
      <NumberField
        label="Offset Y"
        value={feature.offsetY}
        min={-150}
        max={150}
        boundExpression={feature.paramBindings?.offsetY}
        globalVariables={globalVariables}
        globalScope={globalScope}
        onBindExpression={(expr) => onBind('offsetY', expr)}
        onFocusSnapshot={onSnapshot}
        onChange={(offsetY) => onUpdate({ offsetY })}
      />
      <NumberField
        label="Offset Z"
        value={feature.offsetZ}
        min={-150}
        max={150}
        boundExpression={feature.paramBindings?.offsetZ}
        globalVariables={globalVariables}
        globalScope={globalScope}
        onBindExpression={(expr) => onBind('offsetZ', expr)}
        onFocusSnapshot={onSnapshot}
        onChange={(offsetZ) => onUpdate({ offsetZ })}
      />

      <label className="flex items-center justify-between pt-1 text-[11px] text-slate-300 cursor-pointer">
        <span>Center along axis</span>
        <input
          type="checkbox"
          checked={feature.centered}
          onChange={(e) => onUpdateImmediate({ centered: e.target.checked })}
          className="h-3.5 w-3.5 rounded border-[#2a303c] bg-[#0f1115] accent-blue-500 cursor-pointer"
        />
      </label>
    </div>
  );
}

function OffsetPlaneInspector({
  feature,
  globalVariables,
  globalScope,
}: {
  feature: OffsetPlaneFeature;
  globalVariables: GlobalVariable[];
  globalScope: Record<string, number>;
}) {
  const updateFeature = useCadStore((s) => s.updateFeature);
  const setFeatureParamBinding = useCadStore((s) => s.setFeatureParamBinding);
  const snapshotForUndo = useCadStore((s) => s.snapshotForUndo);
  const createSketchOnPlaneFeature = useCadStore(
    (s) => s.createSketchOnPlaneFeature,
  );

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2">
        <Square className="h-4 w-4 text-purple-400" />
        <input
          type="text"
          value={feature.name}
          onFocus={snapshotForUndo}
          onChange={(e) =>
            updateFeature(
              feature.id,
              { name: e.target.value },
              { recordHistory: false },
            )
          }
          className="w-full rounded border border-[#2a303c] bg-[#0f1115] px-2 py-1 text-xs font-medium text-slate-100 outline-none focus:border-blue-500"
        />
      </div>

      <div className="space-y-1">
        <label className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
          Reference Plane
        </label>
        <div className="grid grid-cols-3 gap-1 rounded border border-[#2a303c] bg-[#0f1115] p-0.5">
          {(['XY', 'XZ', 'YZ'] as OriginPlaneId[]).map((pid) => (
            <button
              key={pid}
              type="button"
              onClick={() => updateFeature(feature.id, { basePlane: pid })}
              className={`rounded py-1 text-[11px] font-medium cursor-pointer transition-colors ${
                feature.basePlane === pid
                  ? 'bg-purple-600/30 text-purple-200 border border-purple-500/40'
                  : 'border border-transparent text-slate-400 hover:text-slate-200'
              }`}
            >
              {pid}
            </button>
          ))}
        </div>
      </div>

      <NumberField
        label="Normal Offset"
        value={feature.offsetMm}
        min={-250}
        max={250}
        step={1}
        boundExpression={feature.paramBindings?.offsetMm}
        globalVariables={globalVariables}
        globalScope={globalScope}
        onBindExpression={(expr) =>
          setFeatureParamBinding(feature.id, 'offsetMm', expr)
        }
        onFocusSnapshot={snapshotForUndo}
        onChange={(offsetMm) =>
          updateFeature(feature.id, { offsetMm }, { recordHistory: false })
        }
      />

      <NumberField
        label="Tilt Angle"
        value={feature.angleDeg ?? 0}
        min={-89}
        max={89}
        step={1}
        unit="°"
        boundExpression={feature.paramBindings?.angleDeg}
        globalVariables={globalVariables}
        globalScope={globalScope}
        onBindExpression={(expr) =>
          setFeatureParamBinding(feature.id, 'angleDeg', expr)
        }
        onFocusSnapshot={snapshotForUndo}
        onChange={(angleDeg) =>
          updateFeature(feature.id, { angleDeg }, { recordHistory: false })
        }
      />

      <div className="space-y-1">
        <label className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
          Tilt Axis
        </label>
        <div className="grid grid-cols-2 gap-1 rounded border border-[#2a303c] bg-[#0f1115] p-0.5">
          {(['U', 'V'] as Array<'U' | 'V'>).map((ax) => (
            <button
              key={ax}
              type="button"
              onClick={() => updateFeature(feature.id, { tiltAxis: ax })}
              className={`rounded py-1 text-[11px] font-medium cursor-pointer transition-colors ${
                (feature.tiltAxis ?? 'U') === ax
                  ? 'bg-purple-600/30 text-purple-200 border border-purple-500/40'
                  : 'border border-transparent text-slate-400 hover:text-slate-200'
              }`}
            >
              Local {ax}
            </button>
          ))}
        </div>
      </div>

      <button
        type="button"
        onClick={() => createSketchOnPlaneFeature(feature.id)}
        className="flex w-full items-center justify-center gap-1.5 rounded border border-sky-500/40 bg-sky-600/20 py-1.5 text-[11px] font-medium text-sky-200 hover:bg-sky-600/35 cursor-pointer transition-colors"
      >
        <PencilRuler className="h-3.5 w-3.5" />
        <span>Create 2D Sketch on Plane</span>
      </button>
    </div>
  );
}

function RevolveInspector({
  feature,
  globalVariables,
  globalScope,
}: {
  feature: RevolveFeature;
  globalVariables: GlobalVariable[];
  globalScope: Record<string, number>;
}) {
  const features = useCadStore((s) => s.history.present.features);
  const updateFeature = useCadStore((s) => s.updateFeature);
  const setFeatureParamBinding = useCadStore((s) => s.setFeatureParamBinding);
  const snapshotForUndo = useCadStore((s) => s.snapshotForUndo);

  const sketches = features.filter(
    (f): f is SketchFeature => f.type === 'sketch',
  );

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2">
        <RotateCw className="h-4 w-4 text-violet-400" />
        <input
          type="text"
          value={feature.name}
          onFocus={snapshotForUndo}
          onChange={(e) =>
            updateFeature(
              feature.id,
              { name: e.target.value },
              { recordHistory: false },
            )
          }
          className="w-full rounded border border-[#2a303c] bg-[#0f1115] px-2 py-1 text-xs font-medium text-slate-100 outline-none focus:border-blue-500"
        />
      </div>

      <div className="space-y-1">
        <label className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
          Profile Sketch
        </label>
        <select
          value={feature.sketchId}
          onChange={(e) =>
            updateFeature(feature.id, { sketchId: e.target.value })
          }
          className="h-7 w-full rounded border border-[#2a303c] bg-[#0f1115] px-2 text-[11px] text-slate-200 outline-none focus:border-blue-500 cursor-pointer"
        >
          {sketches.map((sk) => (
            <option key={sk.id} value={sk.id}>
              {sk.name}
            </option>
          ))}
        </select>
      </div>

      <div className="space-y-1">
        <label className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
          Boolean Operation
        </label>
        <div className="grid grid-cols-3 gap-1 rounded border border-[#2a303c] bg-[#0f1115] p-0.5">
          {(
            [
              { id: 'new', label: 'New' },
              { id: 'union', label: 'Union' },
              { id: 'cut', label: 'Cut' },
            ] as Array<{ id: BooleanOperation; label: string }>
          ).map((op) => (
            <button
              key={op.id}
              type="button"
              onClick={() => updateFeature(feature.id, { operation: op.id })}
              className={`rounded py-1 text-[11px] font-medium cursor-pointer transition-colors ${
                feature.operation === op.id
                  ? 'bg-violet-600/30 text-violet-200 border border-violet-500/40'
                  : 'border border-transparent text-slate-400 hover:text-slate-200'
              }`}
            >
              {op.label}
            </button>
          ))}
        </div>
      </div>

      <div className="space-y-1">
        <label className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
          Revolution Axis
        </label>
        <div className="grid grid-cols-5 gap-1 rounded border border-[#2a303c] bg-[#0f1115] p-0.5">
          {(['U', 'V', 'X', 'Y', 'Z'] as RevolveAxisKind[]).map((ax) => (
            <button
              key={ax}
              type="button"
              onClick={() => updateFeature(feature.id, { axis: ax })}
              className={`rounded py-1 text-[11px] font-medium cursor-pointer transition-colors ${
                feature.axis === ax
                  ? 'bg-violet-600/30 text-violet-200 border border-violet-500/40'
                  : 'border border-transparent text-slate-400 hover:text-slate-200'
              }`}
            >
              {ax}
            </button>
          ))}
        </div>
      </div>

      <NumberField
        label="Axis Offset"
        value={feature.axisOffsetMm}
        min={-150}
        max={150}
        step={0.5}
        boundExpression={feature.paramBindings?.axisOffsetMm}
        globalVariables={globalVariables}
        globalScope={globalScope}
        onBindExpression={(expr) =>
          setFeatureParamBinding(feature.id, 'axisOffsetMm', expr)
        }
        onFocusSnapshot={snapshotForUndo}
        onChange={(axisOffsetMm) =>
          updateFeature(feature.id, { axisOffsetMm }, { recordHistory: false })
        }
      />

      <NumberField
        label="Revolve Angle"
        value={feature.angleDeg}
        min={1}
        max={360}
        step={5}
        unit="°"
        boundExpression={feature.paramBindings?.angleDeg}
        globalVariables={globalVariables}
        globalScope={globalScope}
        onBindExpression={(expr) =>
          setFeatureParamBinding(feature.id, 'angleDeg', expr)
        }
        onFocusSnapshot={snapshotForUndo}
        onChange={(angleDeg) =>
          updateFeature(feature.id, { angleDeg }, { recordHistory: false })
        }
      />
    </div>
  );
}

function LoftInspector({ feature }: { feature: LoftFeature }) {
  const features = useCadStore((s) => s.history.present.features);
  const updateFeature = useCadStore((s) => s.updateFeature);
  const snapshotForUndo = useCadStore((s) => s.snapshotForUndo);

  const sketches = features.filter(
    (f): f is SketchFeature => f.type === 'sketch',
  );

  const toggleSketch = (sid: string) => {
    const exists = feature.sketchIds.includes(sid);
    const next = exists
      ? feature.sketchIds.filter((id) => id !== sid)
      : [...feature.sketchIds, sid];
    updateFeature(feature.id, { sketchIds: next });
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2">
        <GitBranch className="h-4 w-4 text-teal-400" />
        <input
          type="text"
          value={feature.name}
          onFocus={snapshotForUndo}
          onChange={(e) =>
            updateFeature(
              feature.id,
              { name: e.target.value },
              { recordHistory: false },
            )
          }
          className="w-full rounded border border-[#2a303c] bg-[#0f1115] px-2 py-1 text-xs font-medium text-slate-100 outline-none focus:border-blue-500"
        />
      </div>

      <div className="space-y-1">
        <label className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
          Boolean Operation
        </label>
        <div className="grid grid-cols-3 gap-1 rounded border border-[#2a303c] bg-[#0f1115] p-0.5">
          {(
            [
              { id: 'new', label: 'New' },
              { id: 'union', label: 'Union' },
              { id: 'cut', label: 'Cut' },
            ] as Array<{ id: BooleanOperation; label: string }>
          ).map((op) => (
            <button
              key={op.id}
              type="button"
              onClick={() => updateFeature(feature.id, { operation: op.id })}
              className={`rounded py-1 text-[11px] font-medium cursor-pointer transition-colors ${
                feature.operation === op.id
                  ? 'bg-teal-600/30 text-teal-200 border border-teal-500/40'
                  : 'border border-transparent text-slate-400 hover:text-slate-200'
              }`}
            >
              {op.label}
            </button>
          ))}
        </div>
      </div>

      <div className="space-y-1.5">
        <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
          Profile Sketches ({feature.sketchIds.length} ordered)
        </div>
        <div className="space-y-1 rounded border border-[#2a303c] bg-[#0f1115] p-1.5">
          {sketches.map((sk) => {
            const idx = feature.sketchIds.indexOf(sk.id);
            const active = idx !== -1;
            return (
              <button
                key={sk.id}
                type="button"
                onClick={() => toggleSketch(sk.id)}
                className={`flex w-full items-center justify-between rounded px-2 py-1 text-[11px] cursor-pointer ${
                  active
                    ? 'bg-teal-600/20 text-teal-200 border border-teal-500/40'
                    : 'border border-transparent text-slate-400 hover:bg-[#15181e]'
                }`}
              >
                <span>{sk.name}</span>
                {active && (
                  <span className="rounded bg-teal-500/25 px-1.5 text-[9px] font-semibold">
                    #{idx + 1}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      <label className="flex items-center justify-between text-[11px] text-slate-300 cursor-pointer">
        <span>Ruled Loft (Linear Sections)</span>
        <input
          type="checkbox"
          checked={feature.ruled}
          onChange={(e) =>
            updateFeature(feature.id, { ruled: e.target.checked })
          }
          className="h-3.5 w-3.5 rounded accent-teal-500 cursor-pointer"
        />
      </label>
    </div>
  );
}

function SweepInspector({ feature }: { feature: SweepFeature }) {
  const features = useCadStore((s) => s.history.present.features);
  const updateFeature = useCadStore((s) => s.updateFeature);
  const snapshotForUndo = useCadStore((s) => s.snapshotForUndo);

  const sketches = features.filter(
    (f): f is SketchFeature => f.type === 'sketch',
  );

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2">
        <Spline className="h-4 w-4 text-emerald-400" />
        <input
          type="text"
          value={feature.name}
          onFocus={snapshotForUndo}
          onChange={(e) =>
            updateFeature(
              feature.id,
              { name: e.target.value },
              { recordHistory: false },
            )
          }
          className="w-full rounded border border-[#2a303c] bg-[#0f1115] px-2 py-1 text-xs font-medium text-slate-100 outline-none focus:border-blue-500"
        />
      </div>

      <div className="space-y-1">
        <label className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
          Profile Sketch (Closed)
        </label>
        <select
          value={feature.profileSketchId}
          onChange={(e) =>
            updateFeature(feature.id, { profileSketchId: e.target.value })
          }
          className="h-7 w-full rounded border border-[#2a303c] bg-[#0f1115] px-2 text-[11px] text-slate-200 outline-none focus:border-blue-500 cursor-pointer"
        >
          {sketches.map((sk) => (
            <option key={sk.id} value={sk.id}>
              {sk.name}
            </option>
          ))}
        </select>
      </div>

      <div className="space-y-1">
        <label className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
          Sweep Path Sketch (Line / Arc)
        </label>
        <select
          value={feature.pathSketchId}
          onChange={(e) =>
            updateFeature(feature.id, { pathSketchId: e.target.value })
          }
          className="h-7 w-full rounded border border-[#2a303c] bg-[#0f1115] px-2 text-[11px] text-slate-200 outline-none focus:border-blue-500 cursor-pointer"
        >
          {sketches.map((sk) => (
            <option key={sk.id} value={sk.id}>
              {sk.name}
            </option>
          ))}
        </select>
      </div>

      <div className="space-y-1">
        <label className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
          Boolean Operation
        </label>
        <div className="grid grid-cols-3 gap-1 rounded border border-[#2a303c] bg-[#0f1115] p-0.5">
          {(
            [
              { id: 'new', label: 'New' },
              { id: 'union', label: 'Union' },
              { id: 'cut', label: 'Cut' },
            ] as Array<{ id: BooleanOperation; label: string }>
          ).map((op) => (
            <button
              key={op.id}
              type="button"
              onClick={() => updateFeature(feature.id, { operation: op.id })}
              className={`rounded py-1 text-[11px] font-medium cursor-pointer transition-colors ${
                feature.operation === op.id
                  ? 'bg-emerald-600/30 text-emerald-200 border border-emerald-500/40'
                  : 'border border-transparent text-slate-400 hover:text-slate-200'
              }`}
            >
              {op.label}
            </button>
          ))}
        </div>
      </div>

      <label className="flex items-center justify-between text-[11px] text-slate-300 cursor-pointer">
        <span>Frenet Frame Alignment</span>
        <input
          type="checkbox"
          checked={feature.frenet}
          onChange={(e) =>
            updateFeature(feature.id, { frenet: e.target.checked })
          }
          className="h-3.5 w-3.5 rounded accent-emerald-500 cursor-pointer"
        />
      </label>
    </div>
  );
}

function ShellInspector({
  feature,
  globalVariables,
  globalScope,
}: {
  feature: ShellFeature;
  globalVariables: GlobalVariable[];
  globalScope: Record<string, number>;
}) {
  const bodies = useCadStore((s) => s.bodies);
  const updateFeature = useCadStore((s) => s.updateFeature);
  const setFeatureParamBinding = useCadStore((s) => s.setFeatureParamBinding);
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
  const isPickingThis = pickingFacesForFeatureId === feature.id;

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2">
        <PackageOpen className="h-4 w-4 text-cyan-400" />
        <input
          type="text"
          value={feature.name}
          onFocus={snapshotForUndo}
          onChange={(e) =>
            updateFeature(feature.id, { name: e.target.value }, { recordHistory: false })
          }
          className="w-full rounded border border-[#2a303c] bg-[#0f1115] px-2 py-1 text-xs font-medium text-slate-100 outline-none focus:border-blue-500"
        />
      </div>

      {bodies.length > 1 && (
        <select
          value={feature.targetBodyId}
          onChange={(e) =>
            updateFeature(feature.id, { targetBodyId: e.target.value })
          }
          className="h-7 w-full rounded border border-[#2a303c] bg-[#0f1115] px-2 text-[11px] text-slate-200 outline-none cursor-pointer"
        >
          {bodies.map((b) => (
            <option key={b.id} value={b.id}>
              {b.name}
            </option>
          ))}
        </select>
      )}

      <div className="space-y-1">
        <label className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
          Open Faces Removed
        </label>
        <div className="grid grid-cols-4 gap-1 rounded border border-[#2a303c] bg-[#0f1115] p-0.5">
          {(
            [
              { id: 'top', label: 'Top' },
              { id: 'bottom', label: 'Bottom' },
              { id: 'faces', label: 'Picked' },
              { id: 'none', label: 'Closed' },
            ] as Array<{ id: ShellFeature['openFaceMode']; label: string }>
          ).map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => updateFeature(feature.id, { openFaceMode: m.id })}
              className={`rounded py-1 text-[10px] font-medium cursor-pointer ${
                feature.openFaceMode === m.id
                  ? 'bg-cyan-600/30 text-cyan-200 border border-cyan-500/40'
                  : 'border border-transparent text-slate-400 hover:text-slate-200'
              }`}
            >
              {m.label}
            </button>
          ))}
        </div>
      </div>

      <button
        type="button"
        onClick={() =>
          isPickingThis
            ? stopPickingFacesForFeature()
            : startPickingFacesForFeature(feature.id)
        }
        className={`flex w-full items-center justify-center gap-1.5 rounded border py-1.5 text-[11px] font-medium cursor-pointer transition-colors ${
          isPickingThis
            ? 'border-emerald-500/50 bg-emerald-600/25 text-emerald-200'
            : 'border-cyan-500/40 bg-cyan-600/15 text-cyan-200 hover:bg-cyan-600/30'
        }`}
      >
        <MousePointerClick className="h-3.5 w-3.5" />
        <span>
          {isPickingThis
            ? `Done Picking (${feature.faceIndices.length} faces)`
            : `Pick Open Faces in 3D (${feature.faceIndices.length})`}
        </span>
      </button>

      <NumberField
        label="Wall Thickness"
        value={feature.thickness}
        min={0.3}
        max={50}
        step={0.25}
        boundExpression={feature.paramBindings?.thickness}
        globalVariables={globalVariables}
        globalScope={globalScope}
        onBindExpression={(expr) =>
          setFeatureParamBinding(feature.id, 'thickness', expr)
        }
        onFocusSnapshot={snapshotForUndo}
        onChange={(thickness) =>
          updateFeature(feature.id, { thickness }, { recordHistory: false })
        }
      />

      <label className="flex items-center justify-between text-[11px] text-slate-300 cursor-pointer">
        <span>Shell Outward</span>
        <input
          type="checkbox"
          checked={Boolean(feature.outward)}
          onChange={(e) =>
            updateFeature(feature.id, { outward: e.target.checked })
          }
          className="h-3.5 w-3.5 rounded accent-cyan-500 cursor-pointer"
        />
      </label>
    </div>
  );
}

function DraftInspector({
  feature,
  globalVariables,
  globalScope,
}: {
  feature: DraftFeature;
  globalVariables: GlobalVariable[];
  globalScope: Record<string, number>;
}) {
  const bodies = useCadStore((s) => s.bodies);
  const updateFeature = useCadStore((s) => s.updateFeature);
  const setFeatureParamBinding = useCadStore((s) => s.setFeatureParamBinding);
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
  const isPickingThis = pickingFacesForFeatureId === feature.id;

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2">
        <Sliders className="h-4 w-4 text-amber-300" />
        <input
          type="text"
          value={feature.name}
          onFocus={snapshotForUndo}
          onChange={(e) =>
            updateFeature(feature.id, { name: e.target.value }, { recordHistory: false })
          }
          className="w-full rounded border border-[#2a303c] bg-[#0f1115] px-2 py-1 text-xs font-medium text-slate-100 outline-none focus:border-blue-500"
        />
      </div>

      {bodies.length > 1 && (
        <select
          value={feature.targetBodyId}
          onChange={(e) =>
            updateFeature(feature.id, { targetBodyId: e.target.value })
          }
          className="h-7 w-full rounded border border-[#2a303c] bg-[#0f1115] px-2 text-[11px] text-slate-200 outline-none cursor-pointer"
        >
          {bodies.map((b) => (
            <option key={b.id} value={b.id}>
              {b.name}
            </option>
          ))}
        </select>
      )}

      <div className="space-y-1">
        <label className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
          Neutral Plane
        </label>
        <div className="grid grid-cols-3 gap-1 rounded border border-[#2a303c] bg-[#0f1115] p-0.5">
          {(['XY', 'XZ', 'YZ'] as OriginPlaneId[]).map((pid) => (
            <button
              key={pid}
              type="button"
              onClick={() => updateFeature(feature.id, { neutralPlane: pid })}
              className={`rounded py-1 text-[11px] font-medium cursor-pointer ${
                feature.neutralPlane === pid
                  ? 'bg-amber-600/30 text-amber-200 border border-amber-500/40'
                  : 'border border-transparent text-slate-400 hover:text-slate-200'
              }`}
            >
              {pid}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-1 rounded border border-[#2a303c] bg-[#0f1115] p-0.5">
        {(
          [
            { id: 'vertical', label: 'Side Faces' },
            { id: 'faces', label: `Picked (${feature.faceIndices.length})` },
          ] as Array<{ id: DraftFeature['faceMode']; label: string }>
        ).map((m) => (
          <button
            key={m.id}
            type="button"
            onClick={() => updateFeature(feature.id, { faceMode: m.id })}
            className={`rounded py-1 text-[11px] font-medium cursor-pointer ${
              feature.faceMode === m.id
                ? 'bg-amber-600/30 text-amber-200 border border-amber-500/40'
                : 'border border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            {m.label}
          </button>
        ))}
      </div>

      <button
        type="button"
        onClick={() =>
          isPickingThis
            ? stopPickingFacesForFeature()
            : startPickingFacesForFeature(feature.id)
        }
        className={`flex w-full items-center justify-center gap-1.5 rounded border py-1.5 text-[11px] font-medium cursor-pointer transition-colors ${
          isPickingThis
            ? 'border-emerald-500/50 bg-emerald-600/25 text-emerald-200'
            : 'border-amber-500/40 bg-amber-600/15 text-amber-200 hover:bg-amber-600/30'
        }`}
      >
        <MousePointerClick className="h-3.5 w-3.5" />
        <span>
          {isPickingThis
            ? `Done Picking (${feature.faceIndices.length} faces)`
            : `Pick Draft Faces in 3D (${feature.faceIndices.length})`}
        </span>
      </button>

      <NumberField
        label="Draft Angle"
        value={feature.angleDeg}
        min={-45}
        max={45}
        step={0.5}
        unit="°"
        boundExpression={feature.paramBindings?.angleDeg}
        globalVariables={globalVariables}
        globalScope={globalScope}
        onBindExpression={(expr) =>
          setFeatureParamBinding(feature.id, 'angleDeg', expr)
        }
        onFocusSnapshot={snapshotForUndo}
        onChange={(angleDeg) =>
          updateFeature(feature.id, { angleDeg }, { recordHistory: false })
        }
      />
    </div>
  );
}

function HoleInspector({
  feature,
  globalVariables,
  globalScope,
}: {
  feature: HoleFeature;
  globalVariables: GlobalVariable[];
  globalScope: Record<string, number>;
}) {
  const updateFeature = useCadStore((s) => s.updateFeature);
  const setFeatureParamBinding = useCadStore((s) => s.setFeatureParamBinding);
  const snapshotForUndo = useCadStore((s) => s.snapshotForUndo);

  return (
    <div className="space-y-3.5">
      <div className="flex items-center gap-2">
        <CircleDot className="h-4 w-4 text-rose-400" />
        <input
          type="text"
          value={feature.name}
          onFocus={snapshotForUndo}
          onChange={(e) =>
            updateFeature(feature.id, { name: e.target.value }, { recordHistory: false })
          }
          className="w-full rounded border border-[#2a303c] bg-[#0f1115] px-2 py-1 text-xs font-medium text-slate-100 outline-none focus:border-blue-500"
        />
      </div>

      <div className="space-y-1">
        <label className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
          Hole Type
        </label>
        <div className="grid grid-cols-3 gap-1 rounded border border-[#2a303c] bg-[#0f1115] p-0.5">
          {(
            [
              { id: 'simple', label: 'Simple' },
              { id: 'counterbore', label: 'C-Bore' },
              { id: 'countersunk', label: 'C-Sink' },
            ] as Array<{ id: HoleType; label: string }>
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => updateFeature(feature.id, { holeType: t.id })}
              className={`rounded py-1 text-[11px] font-medium cursor-pointer ${
                feature.holeType === t.id
                  ? 'bg-rose-600/30 text-rose-200 border border-rose-500/40'
                  : 'border border-transparent text-slate-400 hover:text-slate-200'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      <NumberField
        label="Diameter"
        value={feature.diameter}
        min={0.5}
        max={150}
        step={0.5}
        boundExpression={feature.paramBindings?.diameter}
        globalVariables={globalVariables}
        globalScope={globalScope}
        onBindExpression={(expr) =>
          setFeatureParamBinding(feature.id, 'diameter', expr)
        }
        onFocusSnapshot={snapshotForUndo}
        onChange={(diameter) =>
          updateFeature(feature.id, { diameter }, { recordHistory: false })
        }
      />

      <label className="flex items-center justify-between text-[11px] text-slate-300 cursor-pointer">
        <span>Through All</span>
        <input
          type="checkbox"
          checked={feature.throughAll}
          onChange={(e) =>
            updateFeature(feature.id, { throughAll: e.target.checked })
          }
          className="h-3.5 w-3.5 rounded accent-rose-500 cursor-pointer"
        />
      </label>

      {!feature.throughAll && (
        <NumberField
          label="Hole Depth"
          value={feature.depth}
          min={0.5}
          max={250}
          step={0.5}
          boundExpression={feature.paramBindings?.depth}
          globalVariables={globalVariables}
          globalScope={globalScope}
          onBindExpression={(expr) =>
            setFeatureParamBinding(feature.id, 'depth', expr)
          }
          onFocusSnapshot={snapshotForUndo}
          onChange={(depth) =>
            updateFeature(feature.id, { depth }, { recordHistory: false })
          }
        />
      )}

      {feature.holeType === 'counterbore' && (
        <>
          <NumberField
            label="C-Bore Diameter"
            value={feature.cboreDiameter ?? feature.diameter * 1.75}
            min={feature.diameter + 0.5}
            max={200}
            step={0.5}
            onFocusSnapshot={snapshotForUndo}
            onChange={(cboreDiameter) =>
              updateFeature(feature.id, { cboreDiameter }, { recordHistory: false })
            }
          />
          <NumberField
            label="C-Bore Depth"
            value={feature.cboreDepth ?? 4}
            min={0.5}
            max={100}
            step={0.5}
            onFocusSnapshot={snapshotForUndo}
            onChange={(cboreDepth) =>
              updateFeature(feature.id, { cboreDepth }, { recordHistory: false })
            }
          />
        </>
      )}

      {feature.holeType === 'countersunk' && (
        <>
          <NumberField
            label="C-Sink Diameter"
            value={feature.csinkDiameter ?? feature.diameter * 1.8}
            min={feature.diameter + 0.5}
            max={200}
            step={0.5}
            onFocusSnapshot={snapshotForUndo}
            onChange={(csinkDiameter) =>
              updateFeature(feature.id, { csinkDiameter }, { recordHistory: false })
            }
          />
          <NumberField
            label="C-Sink Angle"
            value={feature.csinkAngleDeg ?? 90}
            min={45}
            max={140}
            step={5}
            unit="°"
            onFocusSnapshot={snapshotForUndo}
            onChange={(csinkAngleDeg) =>
              updateFeature(feature.id, { csinkAngleDeg }, { recordHistory: false })
            }
          />
        </>
      )}

      <div className="h-px bg-[#2a303c]" />
      <NumberField
        label="Center U"
        value={feature.x}
        min={-200}
        max={200}
        step={0.5}
        onFocusSnapshot={snapshotForUndo}
        onChange={(x) =>
          updateFeature(feature.id, { x }, { recordHistory: false })
        }
      />
      <NumberField
        label="Center V"
        value={feature.y}
        min={-200}
        max={200}
        step={0.5}
        onFocusSnapshot={snapshotForUndo}
        onChange={(y) =>
          updateFeature(feature.id, { y }, { recordHistory: false })
        }
      />
    </div>
  );
}

function LinearPatternInspector({
  feature,
  globalVariables,
  globalScope,
}: {
  feature: LinearPatternFeature;
  globalVariables: GlobalVariable[];
  globalScope: Record<string, number>;
}) {
  const bodies = useCadStore((s) => s.bodies);
  const updateFeature = useCadStore((s) => s.updateFeature);
  const setFeatureParamBinding = useCadStore((s) => s.setFeatureParamBinding);
  const snapshotForUndo = useCadStore((s) => s.snapshotForUndo);

  return (
    <div className="space-y-3.5">
      <div className="flex items-center gap-2">
        <Grid2x2 className="h-4 w-4 text-sky-400" />
        <input
          type="text"
          value={feature.name}
          onFocus={snapshotForUndo}
          onChange={(e) =>
            updateFeature(feature.id, { name: e.target.value }, { recordHistory: false })
          }
          className="w-full rounded border border-[#2a303c] bg-[#0f1115] px-2 py-1 text-xs font-medium text-slate-100 outline-none focus:border-blue-500"
        />
      </div>

      {bodies.length > 1 && (
        <select
          value={feature.targetBodyId}
          onChange={(e) =>
            updateFeature(feature.id, { targetBodyId: e.target.value })
          }
          className="h-7 w-full rounded border border-[#2a303c] bg-[#0f1115] px-2 text-[11px] text-slate-200 outline-none cursor-pointer"
        >
          {bodies.map((b) => (
            <option key={b.id} value={b.id}>
              {b.name}
            </option>
          ))}
        </select>
      )}

      <div className="grid grid-cols-2 gap-1 rounded border border-[#2a303c] bg-[#0f1115] p-0.5">
        {(['new', 'union'] as Array<'new' | 'union'>).map((op) => (
          <button
            key={op}
            type="button"
            onClick={() => updateFeature(feature.id, { operation: op })}
            className={`rounded py-1 text-[11px] font-medium capitalize cursor-pointer ${
              feature.operation === op
                ? 'bg-sky-600/30 text-sky-200 border border-sky-500/40'
                : 'border border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            {op}
          </button>
        ))}
      </div>

      <div className="space-y-1">
        <label className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
          Direction 1 Axis
        </label>
        <div className="grid grid-cols-3 gap-1 rounded border border-[#2a303c] bg-[#0f1115] p-0.5">
          {(['X', 'Y', 'Z'] as AxisId[]).map((ax) => (
            <button
              key={ax}
              type="button"
              onClick={() => updateFeature(feature.id, { axis1: ax })}
              className={`rounded py-1 text-[11px] font-medium cursor-pointer ${
                feature.axis1 === ax
                  ? 'bg-sky-600/30 text-sky-200 border border-sky-500/40'
                  : 'border border-transparent text-slate-400 hover:text-slate-200'
              }`}
            >
              {ax}
            </button>
          ))}
        </div>
      </div>

      <NumberField
        label="Count 1"
        value={feature.count1}
        min={1}
        max={20}
        step={1}
        unit=""
        onFocusSnapshot={snapshotForUndo}
        onChange={(count1) =>
          updateFeature(feature.id, { count1: Math.max(1, Math.round(count1)) }, { recordHistory: false })
        }
      />
      <NumberField
        label="Spacing 1"
        value={feature.spacing1}
        min={-250}
        max={250}
        step={1}
        boundExpression={feature.paramBindings?.spacing1}
        globalVariables={globalVariables}
        globalScope={globalScope}
        onBindExpression={(expr) =>
          setFeatureParamBinding(feature.id, 'spacing1', expr)
        }
        onFocusSnapshot={snapshotForUndo}
        onChange={(spacing1) =>
          updateFeature(feature.id, { spacing1 }, { recordHistory: false })
        }
      />

      <div className="h-px bg-[#2a303c]" />
      <NumberField
        label="Count 2 (2D Grid)"
        value={feature.count2}
        min={1}
        max={20}
        step={1}
        unit=""
        onFocusSnapshot={snapshotForUndo}
        onChange={(count2) =>
          updateFeature(feature.id, { count2: Math.max(1, Math.round(count2)) }, { recordHistory: false })
        }
      />
      {feature.count2 > 1 && (
        <NumberField
          label="Spacing 2"
          value={feature.spacing2}
          min={-250}
          max={250}
          step={1}
          onFocusSnapshot={snapshotForUndo}
          onChange={(spacing2) =>
            updateFeature(feature.id, { spacing2 }, { recordHistory: false })
          }
        />
      )}
    </div>
  );
}

function CircularPatternInspector({
  feature,
  globalVariables,
  globalScope,
}: {
  feature: CircularPatternFeature;
  globalVariables: GlobalVariable[];
  globalScope: Record<string, number>;
}) {
  const updateFeature = useCadStore((s) => s.updateFeature);
  const setFeatureParamBinding = useCadStore((s) => s.setFeatureParamBinding);
  const snapshotForUndo = useCadStore((s) => s.snapshotForUndo);

  return (
    <div className="space-y-3.5">
      <div className="flex items-center gap-2">
        <Copy className="h-4 w-4 text-indigo-400" />
        <input
          type="text"
          value={feature.name}
          onFocus={snapshotForUndo}
          onChange={(e) =>
            updateFeature(feature.id, { name: e.target.value }, { recordHistory: false })
          }
          className="w-full rounded border border-[#2a303c] bg-[#0f1115] px-2 py-1 text-xs font-medium text-slate-100 outline-none focus:border-blue-500"
        />
      </div>

      <div className="grid grid-cols-2 gap-1 rounded border border-[#2a303c] bg-[#0f1115] p-0.5">
        {(['new', 'union'] as Array<'new' | 'union'>).map((op) => (
          <button
            key={op}
            type="button"
            onClick={() => updateFeature(feature.id, { operation: op })}
            className={`rounded py-1 text-[11px] font-medium capitalize cursor-pointer ${
              feature.operation === op
                ? 'bg-indigo-600/30 text-indigo-200 border border-indigo-500/40'
                : 'border border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            {op}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-3 gap-1 rounded border border-[#2a303c] bg-[#0f1115] p-0.5">
        {(['X', 'Y', 'Z'] as AxisId[]).map((ax) => (
          <button
            key={ax}
            type="button"
            onClick={() => updateFeature(feature.id, { axis: ax })}
            className={`rounded py-1 text-[11px] font-medium cursor-pointer ${
              feature.axis === ax
                ? 'bg-indigo-600/30 text-indigo-200 border border-indigo-500/40'
                : 'border border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            {ax}-Axis
          </button>
        ))}
      </div>

      <NumberField
        label="Instance Count"
        value={feature.count}
        min={2}
        max={36}
        step={1}
        unit=""
        onFocusSnapshot={snapshotForUndo}
        onChange={(count) =>
          updateFeature(feature.id, { count: Math.max(2, Math.round(count)) }, { recordHistory: false })
        }
      />

      <NumberField
        label="Total Angle"
        value={feature.totalAngleDeg}
        min={5}
        max={360}
        step={15}
        unit="°"
        boundExpression={feature.paramBindings?.totalAngleDeg}
        globalVariables={globalVariables}
        globalScope={globalScope}
        onBindExpression={(expr) =>
          setFeatureParamBinding(feature.id, 'totalAngleDeg', expr)
        }
        onFocusSnapshot={snapshotForUndo}
        onChange={(totalAngleDeg) =>
          updateFeature(feature.id, { totalAngleDeg }, { recordHistory: false })
        }
      />
    </div>
  );
}

function MirrorInspector({ feature }: { feature: MirrorFeature }) {
  const features = useCadStore((s) => s.history.present.features);
  const updateFeature = useCadStore((s) => s.updateFeature);
  const snapshotForUndo = useCadStore((s) => s.snapshotForUndo);

  const customPlanes = features.filter(
    (f): f is OffsetPlaneFeature => f.type === 'plane',
  );

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2">
        <FlipHorizontal2 className="h-4 w-4 text-purple-400" />
        <input
          type="text"
          value={feature.name}
          onFocus={snapshotForUndo}
          onChange={(e) =>
            updateFeature(feature.id, { name: e.target.value }, { recordHistory: false })
          }
          className="w-full rounded border border-[#2a303c] bg-[#0f1115] px-2 py-1 text-xs font-medium text-slate-100 outline-none focus:border-blue-500"
        />
      </div>

      <div className="space-y-1">
        <label className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
          Mirror Plane
        </label>
        <div className="grid grid-cols-3 gap-1 rounded border border-[#2a303c] bg-[#0f1115] p-0.5">
          {(['XY', 'XZ', 'YZ'] as OriginPlaneId[]).map((pid) => (
            <button
              key={pid}
              type="button"
              onClick={() => updateFeature(feature.id, { mirrorPlane: pid })}
              className={`rounded py-1 text-[11px] font-medium cursor-pointer ${
                feature.mirrorPlane === pid
                  ? 'bg-purple-600/30 text-purple-200 border border-purple-500/40'
                  : 'border border-transparent text-slate-400 hover:text-slate-200'
              }`}
            >
              {pid}
            </button>
          ))}
        </div>
        {customPlanes.length > 0 && (
          <select
            value={
              feature.mirrorPlane === 'plane-feature'
                ? feature.planeFeatureId ?? ''
                : ''
            }
            onChange={(e) => {
              if (e.target.value) {
                updateFeature(feature.id, {
                  mirrorPlane: 'plane-feature',
                  planeFeatureId: e.target.value,
                });
              }
            }}
            className="mt-1 h-7 w-full rounded border border-[#2a303c] bg-[#0f1115] px-2 text-[11px] text-slate-200 outline-none cursor-pointer"
          >
            <option value="">Or select Construction Plane...</option>
            {customPlanes.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        )}
      </div>

      <div className="grid grid-cols-2 gap-1 rounded border border-[#2a303c] bg-[#0f1115] p-0.5">
        {(['new', 'union'] as Array<'new' | 'union'>).map((op) => (
          <button
            key={op}
            type="button"
            onClick={() => updateFeature(feature.id, { operation: op })}
            className={`rounded py-1 text-[11px] font-medium capitalize cursor-pointer ${
              feature.operation === op
                ? 'bg-purple-600/30 text-purple-200 border border-purple-500/40'
                : 'border border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            {op}
          </button>
        ))}
      </div>
    </div>
  );
}


function BooleanInspector({ feature }: { feature: BooleanFeature }) {
  const bodies = useCadStore((s) => s.bodies);
  const updateFeature = useCadStore((s) => s.updateFeature);
  const snapshotForUndo = useCadStore((s) => s.snapshotForUndo);

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2">
        <Combine className="h-4 w-4 text-emerald-400" />
        <input
          type="text"
          value={feature.name}
          onFocus={snapshotForUndo}
          onChange={(e) =>
            updateFeature(feature.id, { name: e.target.value }, { recordHistory: false })
          }
          className="w-full rounded border border-[#2a303c] bg-[#0f1115] px-2 py-1 text-xs font-medium text-slate-100 outline-none focus:border-blue-500"
        />
      </div>

      <div className="grid grid-cols-3 gap-1 rounded border border-[#2a303c] bg-[#0f1115] p-0.5">
        {(
          [
            { id: 'union', label: 'Union' },
            { id: 'cut', label: 'Subtract' },
            { id: 'intersect', label: 'Intersect' },
          ] as Array<{ id: BooleanFeature['operation']; label: string }>
        ).map((op) => (
          <button
            key={op.id}
            type="button"
            onClick={() => updateFeature(feature.id, { operation: op.id })}
            className={`rounded py-1 text-[11px] font-medium cursor-pointer ${
              feature.operation === op.id
                ? 'bg-emerald-600/30 text-emerald-200 border border-emerald-500/40'
                : 'border border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            {op.label}
          </button>
        ))}
      </div>

      {bodies.length > 0 && (
        <div className="space-y-2">
          <div className="space-y-1">
            <label className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
              Target Body
            </label>
            <select
              value={feature.targetBodyId}
              onChange={(e) =>
                updateFeature(feature.id, { targetBodyId: e.target.value })
              }
              className="h-7 w-full rounded border border-[#2a303c] bg-[#0f1115] px-2 text-[11px] text-slate-200 outline-none cursor-pointer"
            >
              {bodies.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-1">
            <label className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
              Tool Body
            </label>
            <select
              value={feature.toolBodyId}
              onChange={(e) =>
                updateFeature(feature.id, { toolBodyId: e.target.value })
              }
              className="h-7 w-full rounded border border-[#2a303c] bg-[#0f1115] px-2 text-[11px] text-slate-200 outline-none cursor-pointer"
            >
              {bodies.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
          </div>
        </div>
      )}

      <label className="flex items-center justify-between text-[11px] text-slate-300 cursor-pointer">
        <span>Keep Tools</span>
        <input
          type="checkbox"
          checked={Boolean(feature.keepTools)}
          onChange={(e) =>
            updateFeature(feature.id, { keepTools: e.target.checked })
          }
          className="h-3.5 w-3.5 rounded accent-emerald-500 cursor-pointer"
        />
      </label>
    </div>
  );
}

function SplitInspector({
  feature,
  globalVariables,
  globalScope,
}: {
  feature: SplitFeature;
  globalVariables: GlobalVariable[];
  globalScope: Record<string, number>;
}) {
  const updateFeature = useCadStore((s) => s.updateFeature);
  const setFeatureParamBinding = useCadStore((s) => s.setFeatureParamBinding);
  const snapshotForUndo = useCadStore((s) => s.snapshotForUndo);

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2">
        <Split className="h-4 w-4 text-yellow-400" />
        <input
          type="text"
          value={feature.name}
          onFocus={snapshotForUndo}
          onChange={(e) =>
            updateFeature(feature.id, { name: e.target.value }, { recordHistory: false })
          }
          className="w-full rounded border border-[#2a303c] bg-[#0f1115] px-2 py-1 text-xs font-medium text-slate-100 outline-none focus:border-blue-500"
        />
      </div>

      <div className="grid grid-cols-3 gap-1 rounded border border-[#2a303c] bg-[#0f1115] p-0.5">
        {(['XY', 'XZ', 'YZ'] as OriginPlaneId[]).map((pid) => (
          <button
            key={pid}
            type="button"
            onClick={() => updateFeature(feature.id, { splitPlane: pid })}
            className={`rounded py-1 text-[11px] font-medium cursor-pointer ${
              feature.splitPlane === pid
                ? 'bg-yellow-600/30 text-yellow-200 border border-yellow-500/40'
                : 'border border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            {pid}
          </button>
        ))}
      </div>

      <NumberField
        label="Plane Offset"
        value={feature.offsetMm}
        min={-250}
        max={250}
        step={1}
        boundExpression={feature.paramBindings?.offsetMm}
        globalVariables={globalVariables}
        globalScope={globalScope}
        onBindExpression={(expr) =>
          setFeatureParamBinding(feature.id, 'offsetMm', expr)
        }
        onFocusSnapshot={snapshotForUndo}
        onChange={(offsetMm) =>
          updateFeature(feature.id, { offsetMm }, { recordHistory: false })
        }
      />

      <div className="space-y-1">
        <label className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
          Keep Halves
        </label>
        <div className="grid grid-cols-3 gap-1 rounded border border-[#2a303c] bg-[#0f1115] p-0.5">
          {(
            [
              { id: 'both', label: 'Both' },
              { id: 'positive', label: '+Side' },
              { id: 'negative', label: '-Side' },
            ] as Array<{ id: SplitFeature['keep']; label: string }>
          ).map((k) => (
            <button
              key={k.id}
              type="button"
              onClick={() => updateFeature(feature.id, { keep: k.id })}
              className={`rounded py-1 text-[11px] font-medium cursor-pointer ${
                feature.keep === k.id
                  ? 'bg-yellow-600/30 text-yellow-200 border border-yellow-500/40'
                  : 'border border-transparent text-slate-400 hover:text-slate-200'
              }`}
            >
              {k.label}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}


function TransformInspector({
  feature,
  globalVariables,
  globalScope,
}: {
  feature: TransformFeature;
  globalVariables: GlobalVariable[];
  globalScope: Record<string, number>;
}) {
  const updateFeature = useCadStore((s) => s.updateFeature);
  const setFeatureParamBinding = useCadStore((s) => s.setFeatureParamBinding);
  const snapshotForUndo = useCadStore((s) => s.snapshotForUndo);

  return (
    <div className="space-y-3.5">
      <div className="flex items-center gap-2">
        <Move3d className="h-4 w-4 text-teal-400" />
        <input
          type="text"
          value={feature.name}
          onFocus={snapshotForUndo}
          onChange={(e) =>
            updateFeature(feature.id, { name: e.target.value }, { recordHistory: false })
          }
          className="w-full rounded border border-[#2a303c] bg-[#0f1115] px-2 py-1 text-xs font-medium text-slate-100 outline-none focus:border-blue-500"
        />
      </div>

      <div className="grid grid-cols-3 gap-1 rounded border border-[#2a303c] bg-[#0f1115] p-0.5">
        {(['translate', 'rotate', 'scale'] as TransformFeature['mode'][]).map((m) => (
          <button
            key={m}
            type="button"
            onClick={() => updateFeature(feature.id, { mode: m })}
            className={`rounded py-1 text-[11px] font-medium capitalize cursor-pointer ${
              feature.mode === m
                ? 'bg-teal-600/30 text-teal-200 border border-teal-500/40'
                : 'border border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            {m}
          </button>
        ))}
      </div>

      <NumberField
        label={feature.mode === 'translate' ? 'Delta X' : 'Pivot X'}
        value={feature.tx}
        min={-250}
        max={250}
        step={1}
        boundExpression={feature.paramBindings?.tx}
        globalVariables={globalVariables}
        globalScope={globalScope}
        onBindExpression={(expr) =>
          setFeatureParamBinding(feature.id, 'tx', expr)
        }
        onFocusSnapshot={snapshotForUndo}
        onChange={(tx) => updateFeature(feature.id, { tx }, { recordHistory: false })}
      />
      <NumberField
        label={feature.mode === 'translate' ? 'Delta Y' : 'Pivot Y'}
        value={feature.ty}
        min={-250}
        max={250}
        step={1}
        boundExpression={feature.paramBindings?.ty}
        globalVariables={globalVariables}
        globalScope={globalScope}
        onBindExpression={(expr) =>
          setFeatureParamBinding(feature.id, 'ty', expr)
        }
        onFocusSnapshot={snapshotForUndo}
        onChange={(ty) => updateFeature(feature.id, { ty }, { recordHistory: false })}
      />
      <NumberField
        label={feature.mode === 'translate' ? 'Delta Z' : 'Pivot Z'}
        value={feature.tz}
        min={-250}
        max={250}
        step={1}
        boundExpression={feature.paramBindings?.tz}
        globalVariables={globalVariables}
        globalScope={globalScope}
        onBindExpression={(expr) =>
          setFeatureParamBinding(feature.id, 'tz', expr)
        }
        onFocusSnapshot={snapshotForUndo}
        onChange={(tz) => updateFeature(feature.id, { tz }, { recordHistory: false })}
      />

      {feature.mode === 'rotate' && (
        <>
          <div className="grid grid-cols-3 gap-1 rounded border border-[#2a303c] bg-[#0f1115] p-0.5">
            {(['X', 'Y', 'Z'] as AxisId[]).map((ax) => (
              <button
                key={ax}
                type="button"
                onClick={() => updateFeature(feature.id, { rotAxis: ax })}
                className={`rounded py-1 text-[11px] font-medium cursor-pointer ${
                  feature.rotAxis === ax
                    ? 'bg-teal-600/30 text-teal-200 border border-teal-500/40'
                    : 'border border-transparent text-slate-400 hover:text-slate-200'
                }`}
              >
                {ax}-Axis
              </button>
            ))}
          </div>
          <NumberField
            label="Rotation Angle"
            value={feature.rotAngleDeg}
            min={-360}
            max={360}
            step={5}
            unit="°"
            onFocusSnapshot={snapshotForUndo}
            onChange={(rotAngleDeg) =>
              updateFeature(feature.id, { rotAngleDeg }, { recordHistory: false })
            }
          />
        </>
      )}

      {feature.mode === 'scale' && (
        <NumberField
          label="Scale Factor"
          value={feature.scaleFactor}
          min={0.1}
          max={10}
          step={0.1}
          unit="×"
          onFocusSnapshot={snapshotForUndo}
          onChange={(scaleFactor) =>
            updateFeature(feature.id, { scaleFactor }, { recordHistory: false })
          }
        />
      )}

      <label className="flex items-center justify-between text-[11px] text-slate-300 cursor-pointer">
        <span>Copy Body (Keep Original)</span>
        <input
          type="checkbox"
          checked={feature.copy}
          onChange={(e) =>
            updateFeature(feature.id, { copy: e.target.checked })
          }
          className="h-3.5 w-3.5 rounded accent-teal-500 cursor-pointer"
        />
      </label>
    </div>
  );
}

function RibInspector({
  feature,
  globalVariables,
  globalScope,
}: {
  feature: RibFeature;
  globalVariables: GlobalVariable[];
  globalScope: Record<string, number>;
}) {
  const updateFeature = useCadStore((s) => s.updateFeature);
  const snapshotForUndo = useCadStore((s) => s.snapshotForUndo);
  const setFeatureParamBinding = useCadStore((s) => s.setFeatureParamBinding);
  const allFeatures = useCadStore((s) => s.history.present.features);
  const sketches = useMemo(
    () => allFeatures.filter((f): f is SketchFeature => f.type === 'sketch'),
    [allFeatures],
  );

  return (
    <div className="space-y-3">
      <div className="rounded border border-amber-500/30 bg-amber-600/10 p-2 text-[11px] font-medium text-amber-200 flex items-center gap-1.5">
        <Layers className="h-3.5 w-3.5" />
        <span>Structural Rib Parameters</span>
      </div>

      <div>
        <div className="mb-1 text-[10px] uppercase tracking-wider text-slate-500">
          Profile Sketch
        </div>
        <select
          value={feature.sketchId}
          onChange={(e) =>
            updateFeature(feature.id, { sketchId: e.target.value })
          }
          className="h-7 w-full rounded border border-[#2a303c] bg-[#0f1115] px-2 text-[11px] text-slate-200 outline-none focus:border-amber-400 cursor-pointer"
        >
          {sketches.map((sk) => (
            <option key={sk.id} value={sk.id}>
              {sk.name}
            </option>
          ))}
        </select>
      </div>

      <NumberField
        label="Rib Thickness"
        value={feature.thickness}
        min={0.5}
        max={50}
        step={0.5}
        boundExpression={feature.paramBindings?.thickness}
        globalVariables={globalVariables}
        globalScope={globalScope}
        onBindExpression={(expr) =>
          setFeatureParamBinding(feature.id, 'thickness', expr)
        }
        onFocusSnapshot={snapshotForUndo}
        onChange={(thickness) =>
          updateFeature(feature.id, { thickness }, { recordHistory: false })
        }
      />

      <NumberField
        label="Rib Depth"
        value={feature.depth}
        min={0.5}
        max={200}
        step={0.5}
        boundExpression={feature.paramBindings?.depth}
        globalVariables={globalVariables}
        globalScope={globalScope}
        onBindExpression={(expr) =>
          setFeatureParamBinding(feature.id, 'depth', expr)
        }
        onFocusSnapshot={snapshotForUndo}
        onChange={(depth) =>
          updateFeature(feature.id, { depth }, { recordHistory: false })
        }
      />

      <div className="grid grid-cols-2 gap-1 rounded border border-[#2a303c] bg-[#0f1115] p-0.5">
        {(['union', 'new'] as const).map((op) => (
          <button
            key={op}
            type="button"
            onClick={() => updateFeature(feature.id, { operation: op })}
            className={`rounded py-1 text-[11px] font-medium capitalize cursor-pointer ${
              feature.operation === op
                ? 'bg-amber-600/30 text-amber-200 border border-amber-500/40'
                : 'border border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            {op}
          </button>
        ))}
      </div>

      <label className="flex items-center justify-between text-[11px] text-slate-300 cursor-pointer">
        <span>Reverse Direction</span>
        <input
          type="checkbox"
          checked={Boolean(feature.reverse)}
          onChange={(e) =>
            updateFeature(feature.id, { reverse: e.target.checked })
          }
          className="h-3.5 w-3.5 rounded accent-amber-500 cursor-pointer"
        />
      </label>
    </div>
  );
}

function MoveFaceInspector({
  feature,
  globalVariables,
  globalScope,
}: {
  feature: MoveFaceFeature;
  globalVariables: GlobalVariable[];
  globalScope: Record<string, number>;
}) {
  const updateFeature = useCadStore((s) => s.updateFeature);
  const snapshotForUndo = useCadStore((s) => s.snapshotForUndo);
  const setFeatureParamBinding = useCadStore((s) => s.setFeatureParamBinding);
  const pickingFacesForFeatureId = useCadStore(
    (s) => s.pickingFacesForFeatureId,
  );
  const startPickingFacesForFeature = useCadStore(
    (s) => s.startPickingFacesForFeature,
  );
  const stopPickingFacesForFeature = useCadStore(
    (s) => s.stopPickingFacesForFeature,
  );
  const isPickingThis = pickingFacesForFeatureId === feature.id;

  return (
    <div className="space-y-3">
      <div className="rounded border border-cyan-500/30 bg-cyan-600/10 p-2 text-[11px] font-medium text-cyan-200 flex items-center gap-1.5">
        <Move3d className="h-3.5 w-3.5" />
        <span>Direct Move / Offset Face</span>
      </div>

      <button
        type="button"
        onClick={() =>
          isPickingThis
            ? stopPickingFacesForFeature()
            : startPickingFacesForFeature(feature.id)
        }
        className={`flex w-full items-center justify-center gap-1.5 rounded border py-1.5 text-[11px] font-medium cursor-pointer transition-colors ${
          isPickingThis
            ? 'border-emerald-500/50 bg-emerald-600/25 text-emerald-200'
            : 'border-cyan-500/40 bg-cyan-600/15 text-cyan-200 hover:bg-cyan-600/30'
        }`}
      >
        <MousePointerClick className="h-3.5 w-3.5" />
        <span>
          {isPickingThis
            ? `Done Picking (${feature.faceIndices.length} faces)`
            : `Pick Faces in 3D (${feature.faceIndices.length})`}
        </span>
      </button>

      <NumberField
        label="Offset Distance (+ Out / - In)"
        value={feature.distance}
        min={-100}
        max={100}
        step={0.5}
        boundExpression={feature.paramBindings?.distance}
        globalVariables={globalVariables}
        globalScope={globalScope}
        onBindExpression={(expr) =>
          setFeatureParamBinding(feature.id, 'distance', expr)
        }
        onFocusSnapshot={snapshotForUndo}
        onChange={(distance) =>
          updateFeature(feature.id, { distance }, { recordHistory: false })
        }
      />
    </div>
  );
}

function HelixInspector({
  feature,
  globalVariables,
  globalScope,
}: {
  feature: HelixFeature;
  globalVariables: GlobalVariable[];
  globalScope: Record<string, number>;
}) {
  const updateFeature = useCadStore((s) => s.updateFeature);
  const snapshotForUndo = useCadStore((s) => s.snapshotForUndo);
  const setFeatureParamBinding = useCadStore((s) => s.setFeatureParamBinding);

  return (
    <div className="space-y-3">
      <div className="rounded border border-cyan-500/30 bg-cyan-600/10 p-2 text-[11px] font-medium text-cyan-200 flex items-center gap-1.5">
        <Spline className="h-3.5 w-3.5" />
        <span>Helix / Spiral Solid</span>
      </div>

      <NumberField
        label="Coil Radius"
        value={feature.radius}
        min={1}
        max={200}
        step={0.5}
        boundExpression={feature.paramBindings?.radius}
        globalVariables={globalVariables}
        globalScope={globalScope}
        onBindExpression={(expr) =>
          setFeatureParamBinding(feature.id, 'radius', expr)
        }
        onFocusSnapshot={snapshotForUndo}
        onChange={(radius) =>
          updateFeature(feature.id, { radius }, { recordHistory: false })
        }
      />

      <NumberField
        label="Pitch"
        value={feature.pitch}
        min={1}
        max={100}
        step={0.5}
        boundExpression={feature.paramBindings?.pitch}
        globalVariables={globalVariables}
        globalScope={globalScope}
        onBindExpression={(expr) =>
          setFeatureParamBinding(feature.id, 'pitch', expr)
        }
        onFocusSnapshot={snapshotForUndo}
        onChange={(pitch) =>
          updateFeature(feature.id, { pitch }, { recordHistory: false })
        }
      />

      <NumberField
        label="Total Height"
        value={feature.height}
        min={1}
        max={300}
        step={1}
        boundExpression={feature.paramBindings?.height}
        globalVariables={globalVariables}
        globalScope={globalScope}
        onBindExpression={(expr) =>
          setFeatureParamBinding(feature.id, 'height', expr)
        }
        onFocusSnapshot={snapshotForUndo}
        onChange={(height) =>
          updateFeature(feature.id, { height }, { recordHistory: false })
        }
      />

      <NumberField
        label="Wire Radius"
        value={feature.wireRadius}
        min={0.2}
        max={20}
        step={0.2}
        boundExpression={feature.paramBindings?.wireRadius}
        globalVariables={globalVariables}
        globalScope={globalScope}
        onBindExpression={(expr) =>
          setFeatureParamBinding(feature.id, 'wireRadius', expr)
        }
        onFocusSnapshot={snapshotForUndo}
        onChange={(wireRadius) =>
          updateFeature(feature.id, { wireRadius }, { recordHistory: false })
        }
      />

      <label className="flex items-center justify-between text-[11px] text-slate-300 cursor-pointer">
        <span>Left-Handed Helix</span>
        <input
          type="checkbox"
          checked={feature.leftHanded}
          onChange={(e) =>
            updateFeature(feature.id, { leftHanded: e.target.checked })
          }
          className="h-3.5 w-3.5 rounded accent-cyan-500 cursor-pointer"
        />
      </label>

      <div className="grid grid-cols-3 gap-1 rounded border border-[#2a303c] bg-[#0f1115] p-0.5">
        {(['new', 'union', 'cut'] as BooleanOperation[]).map((op) => (
          <button
            key={op}
            type="button"
            onClick={() => updateFeature(feature.id, { operation: op })}
            className={`rounded py-1 text-[11px] font-medium capitalize cursor-pointer ${
              feature.operation === op
                ? 'bg-cyan-600/30 text-cyan-200 border border-cyan-500/40'
                : 'border border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            {op}
          </button>
        ))}
      </div>
    </div>
  );
}


function ImportedBodyInspector({ feature }: { feature: ImportedBodyFeature }) {
  return (
    <div className="space-y-3">
      <div className="rounded border border-lime-500/30 bg-lime-600/10 p-2 text-[11px] font-medium text-lime-200 flex items-center gap-1.5">
        <Download className="h-3.5 w-3.5" />
        <span>Imported B-Rep Solid</span>
      </div>
      <div className="rounded border border-[#2a303c] bg-[#0f1115] p-2.5 text-[11px] space-y-1.5">
        <div className="flex justify-between">
          <span className="text-slate-400">Source File</span>
          <span className="text-slate-200 font-medium truncate max-w-[140px]">
            {feature.fileName}
          </span>
        </div>
        <div className="flex justify-between">
          <span className="text-slate-400">Format</span>
          <span className="rounded bg-lime-500/20 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-lime-300">
            {feature.format}
          </span>
        </div>
      </div>
    </div>
  );
}

function ThickenInspector({ feature }: { feature: ThickenFeature }) {
  const updateFeature = useCadStore((s) => s.updateFeature);
  const snapshotForUndo = useCadStore((s) => s.snapshotForUndo);
  const pickingFacesForFeatureId = useCadStore((s) => s.pickingFacesForFeatureId);
  const startPickingFacesForFeature = useCadStore(
    (s) => s.startPickingFacesForFeature,
  );
  const stopPickingFacesForFeature = useCadStore(
    (s) => s.stopPickingFacesForFeature,
  );
  const isPickingThis = pickingFacesForFeatureId === feature.id;

  return (
    <div className="space-y-3">
      <div className="rounded border border-emerald-500/30 bg-emerald-600/10 p-2 text-[11px] font-medium text-emerald-200 flex items-center gap-1.5">
        <Layers className="h-3.5 w-3.5" />
        <span>Thicken Selected Faces</span>
      </div>
      <button
        type="button"
        onClick={() =>
          isPickingThis
            ? stopPickingFacesForFeature()
            : startPickingFacesForFeature(feature.id)
        }
        className={`flex w-full items-center justify-center gap-1.5 rounded border py-1.5 text-[11px] font-medium cursor-pointer ${
          isPickingThis
            ? 'border-emerald-500/50 bg-emerald-600/25 text-emerald-200'
            : 'border-cyan-500/40 bg-cyan-600/15 text-cyan-200 hover:bg-cyan-600/30'
        }`}
      >
        <MousePointerClick className="h-3.5 w-3.5" />
        <span>
          {isPickingThis
            ? `Done (${feature.faceIndices.length} faces)`
            : `Pick Faces (${feature.faceIndices.length})`}
        </span>
      </button>
      <NumberField
        label="Thickness"
        value={feature.thickness}
        min={0.2}
        max={100}
        step={0.5}
        onFocusSnapshot={snapshotForUndo}
        onChange={(thickness) =>
          updateFeature(feature.id, { thickness }, { recordHistory: false })
        }
      />
      <label className="flex items-center justify-between text-[11px] text-slate-300 cursor-pointer">
        <span>Symmetric</span>
        <input
          type="checkbox"
          checked={feature.symmetric}
          onChange={(e) =>
            updateFeature(feature.id, { symmetric: e.target.checked })
          }
          className="h-3.5 w-3.5 rounded accent-emerald-500 cursor-pointer"
        />
      </label>
      <div className="grid grid-cols-3 gap-1 rounded border border-[#2a303c] bg-[#0f1115] p-0.5">
        {(['new', 'union', 'cut'] as BooleanOperation[]).map((op) => (
          <button
            key={op}
            type="button"
            onClick={() => updateFeature(feature.id, { operation: op })}
            className={`rounded py-1 text-[11px] font-medium capitalize cursor-pointer ${
              feature.operation === op
                ? 'bg-emerald-600/30 text-emerald-200 border border-emerald-500/40'
                : 'border border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            {op}
          </button>
        ))}
      </div>
    </div>
  );
}

function EncloseInspector({ feature }: { feature: EncloseFeature }) {
  const updateFeature = useCadStore((s) => s.updateFeature);
  return (
    <div className="space-y-3">
      <div className="rounded border border-sky-500/30 bg-sky-600/10 p-2 text-[11px] font-medium text-sky-200">
        Enclose Bounding Bodies ({feature.bodyIds.length})
      </div>
      <label className="flex items-center justify-between text-[11px] text-slate-300 cursor-pointer">
        <span>Keep Source Bodies</span>
        <input
          type="checkbox"
          checked={feature.keepTools}
          onChange={(e) =>
            updateFeature(feature.id, { keepTools: e.target.checked })
          }
          className="h-3.5 w-3.5 rounded accent-sky-500 cursor-pointer"
        />
      </label>
    </div>
  );
}

function BodyDraftInspector({ feature }: { feature: BodyDraftFeature }) {
  const updateFeature = useCadStore((s) => s.updateFeature);
  const snapshotForUndo = useCadStore((s) => s.snapshotForUndo);
  return (
    <div className="space-y-3">
      <div className="rounded border border-amber-500/30 bg-amber-600/10 p-2 text-[11px] font-medium text-amber-200">
        Body Draft (Parting Plane)
      </div>
      <div className="grid grid-cols-3 gap-1 rounded border border-[#2a303c] bg-[#0f1115] p-0.5">
        {(['XY', 'XZ', 'YZ'] as OriginPlaneId[]).map((p) => (
          <button
            key={p}
            type="button"
            onClick={() => updateFeature(feature.id, { partingPlane: p })}
            className={`rounded py-1 text-[11px] font-medium cursor-pointer ${
              feature.partingPlane === p
                ? 'bg-amber-600/30 text-amber-200 border border-amber-500/40'
                : 'border border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            {p}
          </button>
        ))}
      </div>
      <NumberField
        label="Draft Angle"
        value={feature.angleDeg}
        min={-45}
        max={45}
        step={0.5}
        unit="°"
        onFocusSnapshot={snapshotForUndo}
        onChange={(angleDeg) =>
          updateFeature(feature.id, { angleDeg }, { recordHistory: false })
        }
      />
      <label className="flex items-center justify-between text-[11px] text-slate-300 cursor-pointer">
        <span>Draft Both Sides</span>
        <input
          type="checkbox"
          checked={feature.bothSides}
          onChange={(e) =>
            updateFeature(feature.id, { bothSides: e.target.checked })
          }
          className="h-3.5 w-3.5 rounded accent-amber-500 cursor-pointer"
        />
      </label>
    </div>
  );
}

function ExternalThreadInspector({ feature }: { feature: ExternalThreadFeature }) {
  const updateFeature = useCadStore((s) => s.updateFeature);
  const snapshotForUndo = useCadStore((s) => s.snapshotForUndo);
  return (
    <div className="space-y-3">
      <div className="rounded border border-slate-500/40 bg-slate-700/20 p-2 text-[11px] font-medium text-slate-200">
        ISO / Metric External Thread
      </div>
      <NumberField
        label="Major Diameter"
        value={feature.majorDiameter}
        min={4}
        max={100}
        step={0.5}
        onFocusSnapshot={snapshotForUndo}
        onChange={(majorDiameter) =>
          updateFeature(feature.id, { majorDiameter }, { recordHistory: false })
        }
      />
      <NumberField
        label="Pitch"
        value={feature.pitch}
        min={0.5}
        max={12}
        step={0.25}
        onFocusSnapshot={snapshotForUndo}
        onChange={(pitch) =>
          updateFeature(feature.id, { pitch }, { recordHistory: false })
        }
      />
      <NumberField
        label="Thread Length"
        value={feature.length}
        min={3}
        max={200}
        step={1}
        onFocusSnapshot={snapshotForUndo}
        onChange={(length) =>
          updateFeature(feature.id, { length }, { recordHistory: false })
        }
      />
      <NumberField
        label="Thread Depth"
        value={feature.threadDepth}
        min={0.2}
        max={6}
        step={0.1}
        onFocusSnapshot={snapshotForUndo}
        onChange={(threadDepth) =>
          updateFeature(feature.id, { threadDepth }, { recordHistory: false })
        }
      />
      <label className="flex items-center justify-between text-[11px] text-slate-300 cursor-pointer">
        <span>Left-Handed Thread</span>
        <input
          type="checkbox"
          checked={feature.leftHanded}
          onChange={(e) =>
            updateFeature(feature.id, { leftHanded: e.target.checked })
          }
          className="h-3.5 w-3.5 rounded accent-cyan-500 cursor-pointer"
        />
      </label>
    </div>
  );
}

function CurvePatternInspector({ feature }: { feature: CurvePatternFeature }) {
  const updateFeature = useCadStore((s) => s.updateFeature);
  const snapshotForUndo = useCadStore((s) => s.snapshotForUndo);
  const allFeatures = useCadStore((s) => s.history.present.features);
  const sketches = useMemo(
    () => allFeatures.filter((f): f is SketchFeature => f.type === 'sketch'),
    [allFeatures],
  );
  return (
    <div className="space-y-3">
      <div className="rounded border border-indigo-500/30 bg-indigo-600/10 p-2 text-[11px] font-medium text-indigo-200">
        Curve-Driven Pattern
      </div>
      <select
        value={feature.pathSketchId}
        onChange={(e) =>
          updateFeature(feature.id, { pathSketchId: e.target.value })
        }
        className="h-7 w-full rounded border border-[#2a303c] bg-[#0f1115] px-2 text-[11px] text-slate-200 outline-none focus:border-indigo-400 cursor-pointer"
      >
        {sketches.map((sk) => (
          <option key={sk.id} value={sk.id}>
            Path: {sk.name}
          </option>
        ))}
      </select>
      <NumberField
        label="Instance Count"
        value={feature.count}
        min={2}
        max={32}
        step={1}
        unit="×"
        onFocusSnapshot={snapshotForUndo}
        onChange={(count) =>
          updateFeature(feature.id, { count: Math.round(count) }, { recordHistory: false })
        }
      />
      <label className="flex items-center justify-between text-[11px] text-slate-300 cursor-pointer">
        <span>Align to Curve Tangent</span>
        <input
          type="checkbox"
          checked={feature.alignToCurve}
          onChange={(e) =>
            updateFeature(feature.id, { alignToCurve: e.target.checked })
          }
          className="h-3.5 w-3.5 rounded accent-indigo-500 cursor-pointer"
        />
      </label>
    </div>
  );
}

function DeletePartInspector({ feature }: { feature: DeletePartFeature }) {
  return (
    <div className="rounded border border-rose-500/30 bg-rose-600/10 p-2.5 text-[11px] text-rose-200">
      Removes target bodies: {feature.targetBodyIds.join(', ') || 'Last Body'}
    </div>
  );
}

function CompositePartInspector({ feature }: { feature: CompositePartFeature }) {
  const updateFeature = useCadStore((s) => s.updateFeature);
  return (
    <div className="space-y-3">
      <div className="rounded border border-purple-500/30 bg-purple-600/10 p-2 text-[11px] font-medium text-purple-200">
        Composite Part ({feature.bodyIds.length || 'All'} bodies)
      </div>
      <label className="flex items-center justify-between text-[11px] text-slate-300 cursor-pointer">
        <span>Closed Composite</span>
        <input
          type="checkbox"
          checked={feature.closed}
          onChange={(e) =>
            updateFeature(feature.id, { closed: e.target.checked })
          }
          className="h-3.5 w-3.5 rounded accent-purple-500 cursor-pointer"
        />
      </label>
    </div>
  );
}
