import {
  AlertTriangle,
  Anchor,
  Box,
  Copy,
  GitBranch,
  Info,
  Link2,
  Lock,
  Play,
  SlidersHorizontal,
  Square,
} from 'lucide-react';
import { decomposeMatrix4 } from '../../assembly/mateSolver';
import {
  getMateTypeMeta,
  ONSHAPE_MATE_META,
  type AssemblyRelationKind,
  type MateType,
} from '../../assembly/types';
import { useCadStore } from '../../store/useCadStore';
import type { AxisId } from '../../types/cad';
import {
  computeMassGrams,
  MATERIAL_PRESETS,
  type MaterialPresetId,
} from '../../utils/materials';

interface PoseFieldProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  unit: string;
  disabled?: boolean;
  onChange: (val: number) => void;
}

function PoseField({
  label,
  value,
  min,
  max,
  step,
  unit,
  disabled = false,
  onChange,
}: PoseFieldProps) {
  return (
    <div className={`space-y-1 ${disabled ? 'opacity-45 pointer-events-none' : ''}`}>
      <div className="flex items-center justify-between text-[11px]">
        <span className="text-slate-400">{label}</span>
        <div className="flex items-center gap-1">
          <input
            type="number"
            value={Number(value.toFixed(2))}
            min={min}
            max={max}
            step={step}
            disabled={disabled}
            onChange={(e) => {
              const num = parseFloat(e.target.value);
              if (!Number.isNaN(num)) onChange(num);
            }}
            className="w-16 rounded border border-[#2a303c] bg-[#0f1115] px-1.5 py-0.5 text-right text-[11px] text-slate-100 tabular-nums outline-none focus:border-blue-500"
          />
          <span className="w-5 text-[10px] text-slate-500">{unit}</span>
        </div>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        disabled={disabled}
        value={Math.min(max, Math.max(min, value))}
        onChange={(e) => onChange(parseFloat(e.target.value))}
        className="h-1 w-full cursor-pointer appearance-none rounded bg-[#2a303c] accent-blue-500"
      />
    </div>
  );
}

const EMPTY_LIST: never[] = [];

export function AssemblyPropertiesPanel() {
  const instances = useCadStore((s) => s.assembly.instances);
  const mates = useCadStore((s) => s.assembly.mates);
  const rawRelations = useCadStore((s) => s.assembly.relations);
  const groups = useCadStore((s) => s.assembly.groups);
  const patterns = useCadStore((s) => s.assembly.patterns);
  const rawMirrors = useCadStore((s) => s.assembly.mirrors);
  const rawNamedPositions = useCadStore((s) => s.assembly.namedPositions);
  const rawConfigurations = useCadStore((s) => s.assembly.configurations);
  const activeCfgId = useCadStore((s) => s.assembly.activeConfigurationId);
  const rawAssemblyFeatures = useCadStore((s) => s.assembly.assemblyFeatures);
  const relations = rawRelations ?? EMPTY_LIST;
  const mirrors = rawMirrors ?? EMPTY_LIST;
  const namedPositions = rawNamedPositions ?? EMPTY_LIST;
  const configurations = rawConfigurations ?? EMPTY_LIST;
  const assemblyFeatures = rawAssemblyFeatures ?? EMPTY_LIST;
  const motionStudy = useCadStore((s) => s.motionStudy);
  const solvedTransforms = useCadStore((s) => s.solvedAssemblyTransforms);
  const mateDiagnostics = useCadStore((s) => s.mateDiagnostics);
  const interferencePairs = useCadStore((s) => s.interferencePairs);
  const checkingInterference = useCadStore((s) => s.checkingInterference);
  const selection = useCadStore((s) => s.assemblySelection);
  const bodies = useCadStore((s) => s.bodies);
  const libraryMeshes = useCadStore((s) => s.libraryMeshes);

  const renameAssemblyInstance = useCadStore((s) => s.renameAssemblyInstance);
  const toggleInstanceGrounded = useCadStore((s) => s.toggleInstanceGrounded);
  const updateInstancePose = useCadStore((s) => s.updateInstancePose);
  const updateInstanceMaterial = useCadStore((s) => s.updateInstanceMaterial);
  const updateInstanceColor = useCadStore((s) => s.updateInstanceColor);
  const startMateCreation = useCadStore((s) => s.startMateCreation);
  const updateMateConstraint = useCadStore((s) => s.updateMateConstraint);
  const updateAssemblyPattern = useCadStore((s) => s.updateAssemblyPattern);
  const updateAssemblyRelation = useCadStore((s) => s.updateAssemblyRelation);
  const runInterferenceCheck = useCadStore((s) => s.runInterferenceCheck);
  const clearInterference = useCadStore((s) => s.clearInterference);
  const captureNamedPosition = useCadStore((s) => s.captureNamedPosition);
  const applyNamedPosition = useCadStore((s) => s.applyNamedPosition);
  const deleteNamedPosition = useCadStore((s) => s.deleteNamedPosition);
  const setMotionStudy = useCadStore((s) => s.setMotionStudy);
  const updateAssemblyMirror = useCadStore((s) => s.updateAssemblyMirror);
  const toggleAssemblyMirrorSuppressed = useCadStore(
    (s) => s.toggleAssemblyMirrorSuppressed,
  );
  const deleteAssemblyMirror = useCadStore((s) => s.deleteAssemblyMirror);
  const addAssemblyFeature = useCadStore((s) => s.addAssemblyFeature);
  const updateAssemblyFeature = useCadStore((s) => s.updateAssemblyFeature);
  const toggleAssemblyFeatureSuppressed = useCadStore(
    (s) => s.toggleAssemblyFeatureSuppressed,
  );
  const deleteAssemblyFeature = useCadStore((s) => s.deleteAssemblyFeature);
  const addAssemblyConfiguration = useCadStore((s) => s.addAssemblyConfiguration);
  const applyAssemblyConfiguration = useCadStore(
    (s) => s.applyAssemblyConfiguration,
  );

  const selectedInstance =
    selection?.kind === 'instance' || selection?.kind === 'face'
      ? instances.find((i) => i.id === selection.instanceId) ?? null
      : null;

  const selectedMate =
    selection?.kind === 'mate'
      ? mates.find((m) => m.id === selection.mateId) ?? null
      : null;

  const selectedGroup =
    selection?.kind === 'group'
      ? groups.find((g) => g.id === selection.groupId) ?? null
      : null;

  const selectedPattern =
    selection?.kind === 'pattern'
      ? patterns.find((p) => p.id === selection.patternId) ?? null
      : null;

  const selectedRelation =
    selection?.kind === 'relation'
      ? relations.find((r) => r.id === selection.relationId) ?? null
      : null;

  const selectedMirror =
    selection?.kind === 'mirror'
      ? mirrors.find((m) => m.id === selection.mirrorId) ?? null
      : null;

  const selectedAsmFeature =
    selection?.kind === 'asm-feature'
      ? assemblyFeatures.find((f) => f.id === selection.featureId) ?? null
      : null;

  const selectedMesh = selectedInstance
    ? selectedInstance.partId === 'part-studio-1'
      ? bodies[0]
      : libraryMeshes[selectedInstance.partId]
    : null;

  const selectedFaceInfo =
    selection?.kind === 'face' && selectedMesh
      ? selectedMesh.faceInfos[selection.faceIndex] ?? null
      : null;

  const solvedPose = selectedInstance
    ? decomposeMatrix4(
        solvedTransforms[selectedInstance.id] ?? selectedInstance.transform,
      )
    : null;

  const manualPose = selectedInstance
    ? decomposeMatrix4(selectedInstance.transform)
    : null;

  const satisfiedCount = mates.filter(
    (m) => m.suppressed || mateDiagnostics[m.id]?.satisfied,
  ).length;

  return (
    <aside className="flex h-full w-76 shrink-0 flex-col border-l border-[#2a303c] bg-[#15181e] text-xs">
      <div className="flex h-9 shrink-0 items-center justify-between border-b border-[#2a303c] px-3">
        <div className="flex items-center gap-2 font-semibold text-slate-200">
          <SlidersHorizontal className="h-3.5 w-3.5 text-emerald-400" />
          <span>Assembly Inspector</span>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-3 space-y-4">
        {/* Selected Instance Inspector */}
        {selection?.kind === 'instance' && selectedInstance && manualPose && solvedPose && (
          <div className="space-y-4">
            <div className="space-y-2">
              <div className="flex items-center gap-2">
                <Box className="h-4 w-4 text-blue-400" />
                <input
                  type="text"
                  value={selectedInstance.name}
                  onChange={(e) =>
                    renameAssemblyInstance(selectedInstance.id, e.target.value)
                  }
                  className="w-full rounded border border-[#2a303c] bg-[#0f1115] px-2 py-1 text-xs font-medium text-slate-100 outline-none focus:border-blue-500"
                />
              </div>

              <label className="flex items-center justify-between rounded border border-[#2a303c] bg-[#0f1115] px-2.5 py-1.5 text-[11px] text-slate-300 cursor-pointer">
                <span className="flex items-center gap-1.5">
                  <Anchor className="h-3.5 w-3.5 text-emerald-400" />
                  <span>Grounded (Fixed)</span>
                </span>
                <input
                  type="checkbox"
                  checked={selectedInstance.grounded}
                  onChange={() => toggleInstanceGrounded(selectedInstance.id)}
                  className="h-3.5 w-3.5 accent-emerald-500 cursor-pointer"
                />
              </label>
            </div>

            <div className="h-px bg-[#2a303c]" />

            <div className="space-y-2.5">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                Position &amp; Orientation
              </div>
              <PoseField
                label="Translate X"
                value={manualPose.position[0]}
                min={-180}
                max={180}
                step={1}
                unit="mm"
                disabled={selectedInstance.grounded}
                onChange={(x) =>
                  updateInstancePose(
                    selectedInstance.id,
                    [x, manualPose.position[1], manualPose.position[2]],
                    manualPose.rotationDeg,
                  )
                }
              />
              <PoseField
                label="Translate Y"
                value={manualPose.position[1]}
                min={-180}
                max={180}
                step={1}
                unit="mm"
                disabled={selectedInstance.grounded}
                onChange={(y) =>
                  updateInstancePose(
                    selectedInstance.id,
                    [manualPose.position[0], y, manualPose.position[2]],
                    manualPose.rotationDeg,
                  )
                }
              />
              <PoseField
                label="Translate Z"
                value={manualPose.position[2]}
                min={-180}
                max={180}
                step={1}
                unit="mm"
                disabled={selectedInstance.grounded}
                onChange={(z) =>
                  updateInstancePose(
                    selectedInstance.id,
                    [manualPose.position[0], manualPose.position[1], z],
                    manualPose.rotationDeg,
                  )
                }
              />
              <PoseField
                label="Rotate X"
                value={manualPose.rotationDeg[0]}
                min={-180}
                max={180}
                step={5}
                unit="deg"
                disabled={selectedInstance.grounded}
                onChange={(rx) =>
                  updateInstancePose(
                    selectedInstance.id,
                    manualPose.position,
                    [rx, manualPose.rotationDeg[1], manualPose.rotationDeg[2]],
                  )
                }
              />
              <PoseField
                label="Rotate Y"
                value={manualPose.rotationDeg[1]}
                min={-180}
                max={180}
                step={5}
                unit="deg"
                disabled={selectedInstance.grounded}
                onChange={(ry) =>
                  updateInstancePose(
                    selectedInstance.id,
                    manualPose.position,
                    [manualPose.rotationDeg[0], ry, manualPose.rotationDeg[2]],
                  )
                }
              />
              <PoseField
                label="Rotate Z"
                value={manualPose.rotationDeg[2]}
                min={-180}
                max={180}
                step={5}
                unit="deg"
                disabled={selectedInstance.grounded}
                onChange={(rz) =>
                  updateInstancePose(
                    selectedInstance.id,
                    manualPose.position,
                    [manualPose.rotationDeg[0], manualPose.rotationDeg[1], rz],
                  )
                }
              />
            </div>

            <div className="rounded border border-[#2a303c] bg-[#0f1115] p-2 text-[10px] text-slate-400 tabular-nums">
              <div className="font-semibold text-slate-300">
                Solved World Origin
              </div>
              <div className="mt-0.5">
                [{solvedPose.position.map((n) => n.toFixed(2)).join(', ')}] mm
              </div>
            </div>

            <div className="space-y-2 rounded border border-[#2a303c] bg-[#0f1115] p-2.5">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                Material &amp; Appearance
              </div>
              <select
                value={selectedInstance.materialId ?? 'aluminum-6061'}
                onChange={(e) =>
                  updateInstanceMaterial(
                    selectedInstance.id,
                    e.target.value as MaterialPresetId,
                  )
                }
                className="h-7 w-full rounded border border-[#2a303c] bg-[#15181e] px-2 text-[11px] text-slate-200 outline-none cursor-pointer"
              >
                {MATERIAL_PRESETS.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name} ({m.densityGPerCm3} g/cm³)
                  </option>
                ))}
              </select>
              <div className="flex items-center justify-between text-[11px]">
                <span className="text-slate-400">Custom Color</span>
                <input
                  type="color"
                  value={selectedInstance.color ?? selectedMesh?.color ?? '#8fa3bf'}
                  onChange={(e) =>
                    updateInstanceColor(selectedInstance.id, e.target.value)
                  }
                  className="h-6 w-10 cursor-pointer rounded border border-[#2a303c] bg-transparent"
                />
              </div>
              {selectedMesh?.summary.volume && (
                <div className="flex justify-between text-[11px] tabular-nums border-t border-[#1e2430] pt-1">
                  <span className="text-slate-400">Computed Mass</span>
                  <span className="font-medium text-emerald-300">
                    {computeMassGrams(
                      selectedMesh.summary.volume,
                      selectedInstance.materialId ?? 'aluminum-6061',
                    ).toFixed(1)}{' '}
                    g
                  </span>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Selected Mate Inspector */}
        {selection?.kind === 'mate' && selectedMate && (
          <div className="space-y-4">
            <div className="flex items-center gap-2">
              <Link2 className="h-4 w-4 text-emerald-400" />
              <input
                type="text"
                value={selectedMate.name}
                onChange={(e) =>
                  updateMateConstraint(selectedMate.id, {
                    name: e.target.value,
                  })
                }
                className="w-full rounded border border-[#2a303c] bg-[#0f1115] px-2 py-1 text-xs font-medium text-slate-100 outline-none focus:border-blue-500"
              />
            </div>

            <div className="space-y-1">
              <label className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                Mate Type ({getMateTypeMeta(selectedMate.type).dof})
              </label>
              <select
                value={selectedMate.type}
                onChange={(e) => {
                  const nextType = e.target.value as MateType;
                  const meta = getMateTypeMeta(nextType);
                  updateMateConstraint(selectedMate.id, {
                    type: nextType,
                    offsetMm: meta.supportsOffset
                      ? (selectedMate.offsetMm ?? (nextType === 'offset' ? 5 : 0))
                      : undefined,
                    angleDeg: meta.supportsAngle
                      ? (selectedMate.angleDeg ?? 0)
                      : undefined,
                    travelMm: meta.supportsTravel
                      ? (selectedMate.travelMm ?? 0)
                      : undefined,
                  });
                }}
                className="h-7 w-full rounded border border-[#2a303c] bg-[#0f1115] px-2 text-[11px] text-slate-200 outline-none focus:border-emerald-500 cursor-pointer"
              >
                {ONSHAPE_MATE_META.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.label} ({m.dof})
                  </option>
                ))}
              </select>
            </div>

            {getMateTypeMeta(selectedMate.type).supportsOffset && (
              <PoseField
                label="Z Offset"
                value={selectedMate.offsetMm ?? 0}
                min={-150}
                max={150}
                step={0.5}
                unit="mm"
                onChange={(offsetMm) =>
                  updateMateConstraint(selectedMate.id, { offsetMm })
                }
              />
            )}

            {getMateTypeMeta(selectedMate.type).supportsAngle && (
              <div className="space-y-2 rounded border border-[#2a303c] bg-[#0f1115] p-2">
                <PoseField
                  label="Angle"
                  value={selectedMate.angleDeg ?? 0}
                  min={selectedMate.minAngleDeg ?? -180}
                  max={selectedMate.maxAngleDeg ?? 180}
                  step={2}
                  unit="°"
                  onChange={(angleDeg) =>
                    updateMateConstraint(selectedMate.id, { angleDeg })
                  }
                />
                {selectedMate.type !== 'fastened' && (
                  <div className="grid grid-cols-2 gap-1.5 text-[10px]">
                    <label className="space-y-0.5">
                      <span className="text-slate-500">Min °</span>
                      <input
                        type="number"
                        value={selectedMate.minAngleDeg ?? -180}
                        onChange={(e) =>
                          updateMateConstraint(selectedMate.id, {
                            minAngleDeg: Number(e.target.value),
                          })
                        }
                        className="w-full rounded border border-[#2a303c] bg-[#15181e] px-1.5 py-0.5 text-slate-200 tabular-nums"
                      />
                    </label>
                    <label className="space-y-0.5">
                      <span className="text-slate-500">Max °</span>
                      <input
                        type="number"
                        value={selectedMate.maxAngleDeg ?? 180}
                        onChange={(e) =>
                          updateMateConstraint(selectedMate.id, {
                            maxAngleDeg: Number(e.target.value),
                          })
                        }
                        className="w-full rounded border border-[#2a303c] bg-[#15181e] px-1.5 py-0.5 text-slate-200 tabular-nums"
                      />
                    </label>
                  </div>
                )}
              </div>
            )}

            {getMateTypeMeta(selectedMate.type).supportsTravel && (
              <div className="space-y-2 rounded border border-[#2a303c] bg-[#0f1115] p-2">
                <PoseField
                  label="Travel / Slide"
                  value={selectedMate.travelMm ?? 0}
                  min={selectedMate.minTravelMm ?? -50}
                  max={selectedMate.maxTravelMm ?? 50}
                  step={0.5}
                  unit="mm"
                  onChange={(travelMm) =>
                    updateMateConstraint(selectedMate.id, { travelMm })
                  }
                />
                <div className="grid grid-cols-2 gap-1.5 text-[10px]">
                  <label className="space-y-0.5">
                    <span className="text-slate-500">Min mm</span>
                    <input
                      type="number"
                      value={selectedMate.minTravelMm ?? -50}
                      onChange={(e) =>
                        updateMateConstraint(selectedMate.id, {
                          minTravelMm: Number(e.target.value),
                        })
                      }
                      className="w-full rounded border border-[#2a303c] bg-[#15181e] px-1.5 py-0.5 text-slate-200 tabular-nums"
                    />
                  </label>
                  <label className="space-y-0.5">
                    <span className="text-slate-500">Max mm</span>
                    <input
                      type="number"
                      value={selectedMate.maxTravelMm ?? 50}
                      onChange={(e) =>
                        updateMateConstraint(selectedMate.id, {
                          maxTravelMm: Number(e.target.value),
                        })
                      }
                      className="w-full rounded border border-[#2a303c] bg-[#15181e] px-1.5 py-0.5 text-slate-200 tabular-nums"
                    />
                  </label>
                </div>
              </div>
            )}

            {(getMateTypeMeta(selectedMate.type).supportsAngle ||
              getMateTypeMeta(selectedMate.type).supportsTravel) &&
              selectedMate.type !== 'fastened' && (
                <button
                  type="button"
                  onClick={() =>
                    updateMateConstraint(selectedMate.id, {
                      animate: !selectedMate.animate,
                    })
                  }
                  className={`flex w-full items-center justify-center gap-1.5 rounded border py-1.5 text-[11px] font-medium cursor-pointer transition-colors ${
                    selectedMate.animate
                      ? 'border-rose-500/40 bg-rose-600/20 text-rose-200'
                      : 'border-emerald-500/40 bg-emerald-600/20 text-emerald-200 hover:bg-emerald-600/35'
                  }`}
                >
                  {selectedMate.animate ? (
                    <>
                      <Square className="h-3 w-3 fill-current" />
                      <span>Stop Mate Animation</span>
                    </>
                  ) : (
                    <>
                      <Play className="h-3.5 w-3.5" />
                      <span>Animate Mate Limits</span>
                    </>
                  )}
                </button>
              )}

            <label className="flex items-center justify-between text-[11px] text-slate-300 cursor-pointer">
              <span>Flip Alignment</span>
              <input
                type="checkbox"
                checked={Boolean(selectedMate.flipped)}
                onChange={(e) =>
                  updateMateConstraint(selectedMate.id, {
                    flipped: e.target.checked,
                  })
                }
                className="h-3.5 w-3.5 accent-emerald-500 cursor-pointer"
              />
            </label>

            <div className="rounded border border-[#2a303c] bg-[#0f1115] p-2.5 space-y-1.5 text-[11px] tabular-nums">
              <div className="flex justify-between">
                <span className="text-slate-400">Reference A</span>
                <span className="text-slate-200">
                  {instances.find(
                    (i) => i.id === selectedMate.referenceA.instanceId,
                  )?.name ?? selectedMate.referenceA.instanceId}{' '}
                  (F#{selectedMate.referenceA.topologyIndex + 1})
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">Reference B</span>
                <span className="text-slate-200">
                  {instances.find(
                    (i) => i.id === selectedMate.referenceB.instanceId,
                  )?.name ?? selectedMate.referenceB.instanceId}{' '}
                  (F#{selectedMate.referenceB.topologyIndex + 1})
                </span>
              </div>
              {selectedMate.type === 'width' && (
                <div className="grid grid-cols-2 gap-2 border-t border-[#1e2430] pt-1.5">
                  <label className="flex flex-col gap-0.5 text-[10px] text-slate-400">
                    <span>Ref A2 Face #</span>
                    <input
                      type="number"
                      min={1}
                      value={(selectedMate.referenceA2?.topologyIndex ?? 1) + 1}
                      onChange={(e) => {
                        const idx = Math.max(0, (parseInt(e.target.value, 10) || 1) - 1);
                        updateMateConstraint(selectedMate.id, {
                          referenceA2: {
                            instanceId:
                              selectedMate.referenceA2?.instanceId ??
                              selectedMate.referenceA.instanceId,
                            topologyKind: 'face',
                            topologyIndex: idx,
                          },
                        });
                      }}
                      className="rounded border border-[#2a303c] bg-[#15181e] px-1.5 py-0.5 text-right text-[11px] text-slate-100"
                    />
                  </label>
                  <label className="flex flex-col gap-0.5 text-[10px] text-slate-400">
                    <span>Ref B2 Face #</span>
                    <input
                      type="number"
                      min={1}
                      value={(selectedMate.referenceB2?.topologyIndex ?? 1) + 1}
                      onChange={(e) => {
                        const idx = Math.max(0, (parseInt(e.target.value, 10) || 1) - 1);
                        updateMateConstraint(selectedMate.id, {
                          referenceB2: {
                            instanceId:
                              selectedMate.referenceB2?.instanceId ??
                              selectedMate.referenceB.instanceId,
                            topologyKind: 'face',
                            topologyIndex: idx,
                          },
                        });
                      }}
                      className="rounded border border-[#2a303c] bg-[#15181e] px-1.5 py-0.5 text-right text-[11px] text-slate-100"
                    />
                  </label>
                </div>
              )}
              <div className="flex justify-between border-t border-[#1e2430] pt-1">
                <span className="text-slate-400">Solver Status</span>
                {mateDiagnostics[selectedMate.id]?.error ? (
                  <span className="text-amber-400">
                    {mateDiagnostics[selectedMate.id]?.error}
                  </span>
                ) : (
                  <span
                    className={
                      mateDiagnostics[selectedMate.id]?.satisfied
                        ? 'text-emerald-400'
                        : 'text-amber-400'
                    }
                  >
                    {mateDiagnostics[selectedMate.id]?.satisfied
                      ? 'Satisfied'
                      : 'Residual'}{' '}
                    ({(mateDiagnostics[selectedMate.id]?.residualMm ?? 0).toFixed(3)} mm)
                  </span>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Face Selection Inspector with 1-click Mate Starters */}
        {selection?.kind === 'face' && selectedInstance && (
          <div className="space-y-3">
            <div className="rounded border border-blue-500/30 bg-blue-600/10 p-2.5">
              <div className="text-[11px] font-semibold text-blue-300">
                Assembly Face Selected
              </div>
              <div className="mt-1 space-y-1 text-[11px] text-slate-300 tabular-nums">
                <div className="flex justify-between">
                  <span className="text-slate-400">Instance</span>
                  <span>{selectedInstance.name}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Face Index</span>
                  <span>#{selection.faceIndex + 1}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Surface Type</span>
                  <span>{selectedFaceInfo?.geomType ?? 'UNKNOWN'}</span>
                </div>
                {selectedFaceInfo?.axis && (
                  <div className="flex justify-between">
                    <span className="text-slate-400">Cylinder Ø</span>
                    <span>
                      {(selectedFaceInfo.axis.radius * 2).toFixed(1)} mm
                    </span>
                  </div>
                )}
              </div>
            </div>

            <div className="space-y-1.5">
              <button
                type="button"
                onClick={() =>
                  startMateCreation('fastened', {
                    instanceId: selection.instanceId,
                    topologyKind: selectedFaceInfo?.axis ? 'axis' : 'face',
                    topologyIndex: selection.faceIndex,
                  })
                }
                className="w-full rounded border border-emerald-500/40 bg-emerald-600/20 py-1.5 text-[11px] font-medium text-emerald-200 hover:bg-emerald-600/35 cursor-pointer"
              >
                Fastened Mate from Face
              </button>
              <button
                type="button"
                onClick={() =>
                  startMateCreation('revolute', {
                    instanceId: selection.instanceId,
                    topologyKind: selectedFaceInfo?.axis ? 'axis' : 'face',
                    topologyIndex: selection.faceIndex,
                  })
                }
                className="w-full rounded border border-violet-500/40 bg-violet-600/20 py-1.5 text-[11px] font-medium text-violet-200 hover:bg-violet-600/35 cursor-pointer"
              >
                Revolute Mate (1 DOF Rot)
              </button>
              <button
                type="button"
                onClick={() =>
                  startMateCreation('slider', {
                    instanceId: selection.instanceId,
                    topologyKind: selectedFaceInfo?.axis ? 'axis' : 'face',
                    topologyIndex: selection.faceIndex,
                  })
                }
                className="w-full rounded border border-sky-500/40 bg-sky-600/20 py-1.5 text-[11px] font-medium text-sky-200 hover:bg-sky-600/35 cursor-pointer"
              >
                Slider Mate (1 DOF Slide)
              </button>
              <button
                type="button"
                disabled={!selectedFaceInfo?.axis}
                onClick={() =>
                  startMateCreation('concentric', {
                    instanceId: selection.instanceId,
                    topologyKind: 'axis',
                    topologyIndex: selection.faceIndex,
                  })
                }
                className="w-full rounded border border-cyan-500/40 bg-cyan-600/20 py-1.5 text-[11px] font-medium text-cyan-200 hover:bg-cyan-600/35 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
              >
                Concentric Mate from Cylinder
              </button>
            </div>
          </div>
        )}

        {/* Group Inspector */}
        {selection?.kind === 'group' && selectedGroup && (
          <div className="space-y-3">
            <div className="flex items-center gap-2 text-xs font-semibold text-amber-300">
              <Lock className="h-4 w-4" />
              <span>{selectedGroup.name}</span>
            </div>
            <div className="rounded border border-[#2a303c] bg-[#0f1115] p-2.5 text-[11px] text-slate-300 space-y-1">
              <div className="text-[10px] uppercase tracking-wider text-slate-500">
                Locked Members ({selectedGroup.instanceIds.length})
              </div>
              {selectedGroup.instanceIds.map((id) => (
                <div key={id} className="truncate">
                  • {instances.find((i) => i.id === id)?.name ?? id}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Assembly Pattern Inspector */}
        {selection?.kind === 'pattern' && selectedPattern && (
          <div className="space-y-3.5">
            <div className="flex items-center gap-2 text-xs font-semibold text-sky-300">
              <Copy className="h-4 w-4" />
              <span>{selectedPattern.name}</span>
            </div>

            <div className="grid grid-cols-4 gap-1 rounded border border-[#2a303c] bg-[#0f1115] p-0.5">
              {(['linear', 'circular', 'curve', 'fill'] as const).map((k) => (
                <button
                  key={k}
                  type="button"
                  onClick={() =>
                    updateAssemblyPattern(selectedPattern.id, { kind: k })
                  }
                  className={`rounded py-1 text-[10px] capitalize cursor-pointer ${
                    selectedPattern.kind === k
                      ? 'bg-sky-600/30 text-sky-200 border border-sky-500/40'
                      : 'border border-transparent text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {k}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-3 gap-1 rounded border border-[#2a303c] bg-[#0f1115] p-0.5">
              {(['X', 'Y', 'Z'] as AxisId[]).map((ax) => (
                <button
                  key={ax}
                  type="button"
                  onClick={() =>
                    updateAssemblyPattern(selectedPattern.id, { axis: ax })
                  }
                  className={`rounded py-1 text-[11px] cursor-pointer ${
                    selectedPattern.axis === ax
                      ? 'bg-sky-600/30 text-sky-200 border border-sky-500/40'
                      : 'border border-transparent text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {ax}-Axis
                </button>
              ))}
            </div>

            <PoseField
              label="Count"
              value={selectedPattern.count}
              min={2}
              max={24}
              step={1}
              unit="×"
              onChange={(count) =>
                updateAssemblyPattern(selectedPattern.id, {
                  count: Math.max(2, Math.round(count)),
                })
              }
            />

            {selectedPattern.kind === 'linear' ? (
              <PoseField
                label="Spacing"
                value={selectedPattern.spacingMm}
                min={-250}
                max={250}
                step={5}
                unit="mm"
                onChange={(spacingMm) =>
                  updateAssemblyPattern(selectedPattern.id, { spacingMm })
                }
              />
            ) : selectedPattern.kind === 'curve' ? (
              <PoseField
                label="Curve Radius"
                value={selectedPattern.curveRadiusMm ?? 60}
                min={10}
                max={500}
                step={5}
                unit="mm"
                onChange={(curveRadiusMm) =>
                  updateAssemblyPattern(selectedPattern.id, { curveRadiusMm })
                }
              />
            ) : selectedPattern.kind === 'fill' ? (
              <div className="space-y-2">
                <PoseField
                  label="Fill Rows"
                  value={selectedPattern.fillRows ?? 2}
                  min={1}
                  max={12}
                  step={1}
                  unit="×"
                  onChange={(fillRows) =>
                    updateAssemblyPattern(selectedPattern.id, {
                      fillRows: Math.max(1, Math.round(fillRows)),
                    })
                  }
                />
                <PoseField
                  label="Fill Cols"
                  value={selectedPattern.fillCols ?? 2}
                  min={1}
                  max={12}
                  step={1}
                  unit="×"
                  onChange={(fillCols) =>
                    updateAssemblyPattern(selectedPattern.id, {
                      fillCols: Math.max(1, Math.round(fillCols)),
                    })
                  }
                />
                <PoseField
                  label="Row Spacing Y"
                  value={selectedPattern.fillSpacingY ?? 30}
                  min={-250}
                  max={250}
                  step={5}
                  unit="mm"
                  onChange={(fillSpacingY) =>
                    updateAssemblyPattern(selectedPattern.id, { fillSpacingY })
                  }
                />
              </div>
            ) : (
              <PoseField
                label="Total Angle"
                value={selectedPattern.totalAngleDeg}
                min={15}
                max={360}
                step={15}
                unit="°"
                onChange={(totalAngleDeg) =>
                  updateAssemblyPattern(selectedPattern.id, { totalAngleDeg })
                }
              />
            )}
          </div>
        )}

        {/* Mirror Inspector */}
        {selection?.kind === 'mirror' && selectedMirror && (
          <div className="space-y-3">
            <div className="flex items-center justify-between text-xs font-semibold text-purple-300">
              <span>{selectedMirror.name}</span>
              <button
                type="button"
                onClick={() => toggleAssemblyMirrorSuppressed(selectedMirror.id)}
                className="rounded border border-[#2a303c] bg-[#0f1115] px-2 py-0.5 text-[10px] text-slate-300 hover:text-white cursor-pointer"
              >
                {selectedMirror.suppressed ? 'Unsuppress' : 'Suppress'}
              </button>
            </div>
            <div>
              <div className="mb-1 text-[10px] uppercase tracking-wider text-slate-500">
                Mirror Plane
              </div>
              <div className="grid grid-cols-3 gap-1 rounded border border-[#2a303c] bg-[#0f1115] p-0.5">
                {(['XY', 'XZ', 'YZ'] as const).map((pl) => (
                  <button
                    key={pl}
                    type="button"
                    onClick={() =>
                      updateAssemblyMirror(selectedMirror.id, { plane: pl })
                    }
                    className={`rounded py-1 text-[11px] cursor-pointer ${
                      selectedMirror.plane === pl
                        ? 'bg-purple-600/30 text-purple-200 border border-purple-500/40'
                        : 'border border-transparent text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {pl}
                  </button>
                ))}
              </div>
            </div>
            <label className="block space-y-1 text-[11px]">
              <span className="text-[10px] uppercase tracking-wider text-slate-500">
                Source Instance
              </span>
              <select
                value={selectedMirror.sourceInstanceId}
                onChange={(e) =>
                  updateAssemblyMirror(selectedMirror.id, {
                    sourceInstanceId: e.target.value,
                  })
                }
                className="h-7 w-full rounded border border-[#2a303c] bg-[#0f1115] px-2 text-[11px] text-slate-200"
              >
                {instances.map((inst) => (
                  <option key={inst.id} value={inst.id}>
                    {inst.name}
                  </option>
                ))}
              </select>
            </label>
            <PoseField
              label="Plane Offset"
              value={selectedMirror.offsetMm}
              min={-500}
              max={500}
              step={5}
              unit="mm"
              onChange={(offsetMm) =>
                updateAssemblyMirror(selectedMirror.id, { offsetMm })
              }
            />
          </div>
        )}

        {/* Assembly Feature Inspector */}
        {selection?.kind === 'asm-feature' && selectedAsmFeature && (
          <div className="space-y-3">
            <div className="flex items-center justify-between text-xs font-semibold text-rose-300">
              <span>{selectedAsmFeature.name}</span>
              <button
                type="button"
                onClick={() =>
                  toggleAssemblyFeatureSuppressed(selectedAsmFeature.id)
                }
                className="rounded border border-[#2a303c] bg-[#0f1115] px-2 py-0.5 text-[10px] text-slate-300 hover:text-white cursor-pointer"
              >
                {selectedAsmFeature.suppressed ? 'Unsuppress' : 'Suppress'}
              </button>
            </div>
            <div className="grid grid-cols-2 gap-1 rounded border border-[#2a303c] bg-[#0f1115] p-0.5">
              {(['hole', 'cut'] as const).map((k) => (
                <button
                  key={k}
                  type="button"
                  onClick={() =>
                    updateAssemblyFeature(selectedAsmFeature.id, { kind: k })
                  }
                  className={`rounded py-1 text-[11px] uppercase cursor-pointer ${
                    selectedAsmFeature.kind === k
                      ? 'bg-rose-600/30 text-rose-200 border border-rose-500/40'
                      : 'border border-transparent text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {k}
                </button>
              ))}
            </div>
            <label className="block space-y-1 text-[11px]">
              <span className="text-[10px] uppercase tracking-wider text-slate-500">
                Target Instance
              </span>
              <select
                value={selectedAsmFeature.targetInstanceId}
                onChange={(e) =>
                  updateAssemblyFeature(selectedAsmFeature.id, {
                    targetInstanceId: e.target.value,
                  })
                }
                className="h-7 w-full rounded border border-[#2a303c] bg-[#0f1115] px-2 text-[11px] text-slate-200"
              >
                {instances.map((inst) => (
                  <option key={inst.id} value={inst.id}>
                    {inst.name}
                  </option>
                ))}
              </select>
            </label>
            <div className="grid grid-cols-3 gap-1 rounded border border-[#2a303c] bg-[#0f1115] p-0.5">
              {(['X', 'Y', 'Z'] as AxisId[]).map((ax) => (
                <button
                  key={ax}
                  type="button"
                  onClick={() =>
                    updateAssemblyFeature(selectedAsmFeature.id, { axis: ax })
                  }
                  className={`rounded py-1 text-[11px] cursor-pointer ${
                    selectedAsmFeature.axis === ax
                      ? 'bg-rose-600/30 text-rose-200 border border-rose-500/40'
                      : 'border border-transparent text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {ax}-Axis
                </button>
              ))}
            </div>
            <PoseField
              label="Radius"
              value={selectedAsmFeature.radius}
              min={0.5}
              max={100}
              step={0.5}
              unit="mm"
              onChange={(radius) =>
                updateAssemblyFeature(selectedAsmFeature.id, {
                  radius: Math.max(0.5, radius),
                })
              }
            />
            <PoseField
              label="Depth"
              value={selectedAsmFeature.depth}
              min={1}
              max={250}
              step={1}
              unit="mm"
              onChange={(depth) =>
                updateAssemblyFeature(selectedAsmFeature.id, {
                  depth: Math.max(1, depth),
                })
              }
            />
            <div className="grid grid-cols-3 gap-1.5">
              {(['X', 'Y', 'Z'] as const).map((axLabel, axIdx) => (
                <label
                  key={axLabel}
                  className="flex flex-col gap-0.5 text-[10px] text-slate-400"
                >
                  <span>Pos {axLabel}</span>
                  <input
                    type="number"
                    step={2}
                    value={selectedAsmFeature.position[axIdx]}
                    onChange={(e) => {
                      const val = parseFloat(e.target.value) || 0;
                      const nextPos: [number, number, number] = [
                        selectedAsmFeature.position[0],
                        selectedAsmFeature.position[1],
                        selectedAsmFeature.position[2],
                      ];
                      nextPos[axIdx] = val;
                      updateAssemblyFeature(selectedAsmFeature.id, {
                        position: nextPos,
                      });
                    }}
                    className="rounded border border-[#2a303c] bg-[#0f1115] px-1.5 py-0.5 text-right text-[11px] text-slate-100"
                  />
                </label>
              ))}
            </div>
          </div>
        )}

        {/* Relation Inspector */}
        {selection?.kind === 'relation' && selectedRelation && (
          <div className="space-y-3">
            <div className="flex items-center gap-2 text-xs font-semibold text-amber-300">
              <GitBranch className="h-4 w-4" />
              <span>{selectedRelation.name}</span>
            </div>

            <div>
              <div className="mb-1 text-[10px] uppercase tracking-wider text-slate-500">
                Relation Type
              </div>
              <div className="grid grid-cols-2 gap-1 rounded border border-[#2a303c] bg-[#0f1115] p-0.5">
                {(
                  [
                    { id: 'gear', label: 'Gear' },
                    { id: 'rack_pinion', label: 'Rack & Pinion' },
                    { id: 'screw', label: 'Screw' },
                    { id: 'linear', label: 'Linear' },
                  ] as Array<{ id: AssemblyRelationKind; label: string }>
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() =>
                      updateAssemblyRelation(selectedRelation.id, {
                        kind: item.id,
                      })
                    }
                    className={`rounded py-1 text-[10px] font-medium cursor-pointer ${
                      selectedRelation.kind === item.id
                        ? 'bg-amber-600/30 text-amber-200 border border-amber-500/40'
                        : 'border border-transparent text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <div className="mb-1 text-[10px] uppercase tracking-wider text-slate-500">
                Driving Mate A
              </div>
              <select
                value={selectedRelation.mateAId}
                onChange={(e) =>
                  updateAssemblyRelation(selectedRelation.id, {
                    mateAId: e.target.value,
                  })
                }
                className="h-7 w-full rounded border border-[#2a303c] bg-[#0f1115] px-2 text-[11px] text-slate-200 outline-none focus:border-amber-400 cursor-pointer"
              >
                <option value="">Select Mate A</option>
                {mates.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name} ({m.type})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <div className="mb-1 text-[10px] uppercase tracking-wider text-slate-500">
                Driven Mate B
              </div>
              <select
                value={selectedRelation.mateBId}
                onChange={(e) =>
                  updateAssemblyRelation(selectedRelation.id, {
                    mateBId: e.target.value,
                  })
                }
                className="h-7 w-full rounded border border-[#2a303c] bg-[#0f1115] px-2 text-[11px] text-slate-200 outline-none focus:border-amber-400 cursor-pointer"
              >
                <option value="">Select Mate B</option>
                {mates.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name} ({m.type})
                  </option>
                ))}
              </select>
            </div>

            <PoseField
              label={
                selectedRelation.kind === 'screw'
                  ? 'Pitch (mm/rev)'
                  : selectedRelation.kind === 'rack_pinion'
                    ? 'Pitch Radius (mm)'
                    : 'Ratio'
              }
              value={selectedRelation.ratio}
              min={0.1}
              max={100}
              step={0.1}
              unit={
                selectedRelation.kind === 'screw' ||
                selectedRelation.kind === 'rack_pinion'
                  ? 'mm'
                  : '×'
              }
              onChange={(ratio) =>
                updateAssemblyRelation(selectedRelation.id, { ratio })
              }
            />

            <label className="flex items-center justify-between text-[11px] text-slate-300 cursor-pointer">
              <span>Reverse Direction</span>
              <input
                type="checkbox"
                checked={Boolean(selectedRelation.reverse)}
                onChange={(e) =>
                  updateAssemblyRelation(selectedRelation.id, {
                    reverse: e.target.checked,
                  })
                }
                className="h-3.5 w-3.5 rounded accent-amber-500 cursor-pointer"
              />
            </label>
          </div>
        )}

        {/* Named Positions & Motion Study Timeline */}
        <div className="h-px bg-[#2a303c]" />
        <section className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
              Named Positions & Motion
            </span>
            <button
              type="button"
              onClick={() => captureNamedPosition()}
              className="rounded border border-sky-500/40 bg-sky-600/20 px-1.5 py-0.5 text-[10px] text-sky-200 hover:bg-sky-600/35 cursor-pointer"
            >
              + Save Pos
            </button>
          </div>
          {namedPositions.length > 0 && (
            <div className="space-y-1">
              {namedPositions.map((np) => (
                <div
                  key={np.id}
                  className="flex items-center justify-between rounded border border-[#2a303c] bg-[#0f1115] px-2 py-1 text-[10px]"
                >
                  <button
                    type="button"
                    onClick={() => applyNamedPosition(np.id)}
                    className="text-left text-slate-200 hover:text-white cursor-pointer"
                  >
                    {np.name}
                  </button>
                  <button
                    type="button"
                    onClick={() => deleteNamedPosition(np.id)}
                    className="text-slate-500 hover:text-rose-400 cursor-pointer"
                  >
                    ×
                  </button>
                </div>
              ))}
            </div>
          )}
          {namedPositions.length >= 2 && (
            <div className="space-y-1 rounded border border-[#2a303c] bg-[#0f1115] p-2">
              <div className="flex items-center justify-between text-[10px] text-slate-400">
                <span>Motion Study ({Math.round(motionStudy.t * 100)}%)</span>
                <button
                  type="button"
                  onClick={() => setMotionStudy({ playing: !motionStudy.playing })}
                  className="rounded bg-emerald-600/25 px-1.5 py-0.5 text-emerald-200 cursor-pointer"
                >
                  {motionStudy.playing ? 'Pause' : 'Play'}
                </button>
              </div>
              <input
                type="range"
                min={0}
                max={1}
                step={0.02}
                value={motionStudy.t}
                onChange={(e) => setMotionStudy({ t: parseFloat(e.target.value) })}
                className="h-1 w-full cursor-pointer accent-emerald-500"
              />
            </div>
          )}
        </section>

        {/* Mirrors, Assembly Features & Configurations */}
        <div className="h-px bg-[#2a303c]" />
        <section className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
              Assembly Configs & Features
            </span>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => addAssemblyFeature('hole')}
                className="rounded border border-[#2a303c] bg-[#15181e] px-1.5 py-0.5 text-[10px] text-slate-300 hover:text-white cursor-pointer"
              >
                +Hole
              </button>
              <button
                type="button"
                onClick={() => addAssemblyConfiguration()}
                className="rounded border border-[#2a303c] bg-[#15181e] px-1.5 py-0.5 text-[10px] text-slate-300 hover:text-white cursor-pointer"
              >
                +Config
              </button>
            </div>
          </div>
          {configurations.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => applyAssemblyConfiguration(c.id)}
              className={`block w-full rounded border px-2 py-1 text-left text-[10px] cursor-pointer ${
                activeCfgId === c.id
                  ? 'border-sky-500/50 bg-sky-600/20 text-sky-200'
                  : 'border-[#2a303c] bg-[#0f1115] text-slate-300 hover:text-white'
              }`}
            >
              {c.name}
            </button>
          ))}
          {mirrors.map((m) => (
            <div
              key={m.id}
              className="flex items-center justify-between rounded border border-[#2a303c] bg-[#0f1115] px-2 py-1 text-[10px] text-purple-200"
            >
              <span>{m.name}</span>
              <button
                type="button"
                onClick={() => deleteAssemblyMirror(m.id)}
                className="text-slate-500 hover:text-rose-400 cursor-pointer"
              >
                ×
              </button>
            </div>
          ))}
          {assemblyFeatures.map((af) => (
            <div
              key={af.id}
              className="flex items-center justify-between rounded border border-[#2a303c] bg-[#0f1115] px-2 py-1 text-[10px] text-rose-200"
            >
              <span>{af.name} (R{af.radius})</span>
              <button
                type="button"
                onClick={() => deleteAssemblyFeature(af.id)}
                className="text-slate-500 hover:text-rose-400 cursor-pointer"
              >
                ×
              </button>
            </div>
          ))}
        </section>

        {/* B-Rep Interference Detection */}
        <div className="h-px bg-[#2a303c]" />
        <section className="space-y-2">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
              <AlertTriangle className="h-3 w-3 text-rose-400" />
              <span>Interference Detection</span>
            </div>
            {interferencePairs.length > 0 && (
              <button
                type="button"
                onClick={clearInterference}
                className="text-[10px] text-slate-400 hover:text-white cursor-pointer"
              >
                Clear
              </button>
            )}
          </div>
          <button
            type="button"
            disabled={checkingInterference || instances.length < 2}
            onClick={() => void runInterferenceCheck()}
            className="flex w-full items-center justify-center gap-1.5 rounded border border-rose-500/40 bg-rose-600/15 py-1.5 text-[11px] font-medium text-rose-200 hover:bg-rose-600/30 disabled:opacity-40 cursor-pointer transition-colors"
          >
            <AlertTriangle className="h-3.5 w-3.5" />
            <span>
              {checkingInterference
                ? 'Computing B-Rep Intersections…'
                : 'Check B-Rep Interference'}
            </span>
          </button>
          {interferencePairs.length > 0 ? (
            <div className="space-y-1 rounded border border-rose-500/35 bg-rose-950/25 p-2 text-[10px]">
              {interferencePairs.map((pair, idx) => (
                <div
                  key={`${pair.instanceAId}-${pair.instanceBId}-${idx}`}
                  className="flex items-center justify-between gap-2 text-rose-200"
                >
                  <span className="truncate">
                    {pair.instanceAName} ↔ {pair.instanceBName}
                  </span>
                  <span className="shrink-0 font-semibold tabular-nums text-rose-400">
                    {pair.volumeMm3.toFixed(1)} mm³
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <div className="text-[10px] text-slate-500">
              Computes exact OpenCascade solid overlap across active instances.
            </div>
          )}
        </section>

        {/* Assembly Summary */}
        <div className="h-px bg-[#2a303c]" />
        <section className="space-y-2">
          <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
            <Info className="h-3 w-3" />
            <span>Assembly Summary</span>
          </div>
          <div className="rounded border border-[#2a303c] bg-[#0f1115] p-2.5 space-y-1.5 text-[11px] tabular-nums">
            <div className="flex justify-between">
              <span className="text-slate-400">Active Instances</span>
              <span className="text-slate-200">
                {instances.filter((i) => !i.suppressed).length}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-400">Mates Satisfied</span>
              <span className="text-slate-200">
                {satisfiedCount} / {mates.length}
              </span>
            </div>
          </div>
        </section>
      </div>
    </aside>
  );
}
