import { useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Box,
  ChevronRight,
  CircleDot,
  Combine,
  Copy,
  Cylinder,
  Download,
  Edit3,
  Eye,
  EyeOff,
  FlipHorizontal2,
  FolderTree,
  GitBranch,
  Grid2x2,
  Layers,
  MinusSquare,
  MousePointerClick,
  Move3d,
  PackageOpen,
  PauseCircle,
  PencilRuler,
  PlayCircle,
  RotateCw,
  Scissors,
  Sliders,
  Sparkles,
  Spline,
  Split,
  Square,
  Trash2,
} from 'lucide-react';
import { useCadStore } from '../../store/useCadStore';
import type { BooleanOperation, FeatureNode, OriginPlaneId } from '../../types/cad';

const ORIGIN_PLANES: Array<{ id: OriginPlaneId; label: string; badge: string }> = [
  { id: 'XY', label: 'Top Plane (XY)', badge: 'text-blue-400' },
  { id: 'XZ', label: 'Front Plane (XZ)', badge: 'text-emerald-400' },
  { id: 'YZ', label: 'Right Plane (YZ)', badge: 'text-amber-400' },
];

function OperationBadge({ operation }: { operation: BooleanOperation | 'intersect' }) {
  if (operation === 'new') {
    return (
      <span className="rounded bg-slate-700/60 px-1 py-0.5 text-[9px] font-semibold uppercase text-slate-300">
        New
      </span>
    );
  }
  if (operation === 'union') {
    return (
      <span className="rounded bg-emerald-500/15 px-1 py-0.5 text-[9px] font-semibold uppercase text-emerald-400">
        Add
      </span>
    );
  }
  if (operation === 'intersect') {
    return (
      <span className="rounded bg-violet-500/15 px-1 py-0.5 text-[9px] font-semibold uppercase text-violet-400">
        Int
      </span>
    );
  }
  return (
    <span className="rounded bg-rose-500/15 px-1 py-0.5 text-[9px] font-semibold uppercase text-rose-400">
      Cut
    </span>
  );
}

function FeatureIcon({ feature }: { feature: FeatureNode }) {
  switch (feature.type) {
    case 'box':
      return <Box className="h-3.5 w-3.5 shrink-0 text-blue-400" />;
    case 'cylinder':
      return <Cylinder className="h-3.5 w-3.5 shrink-0 text-cyan-400" />;
    case 'plane':
      return <Square className="h-3.5 w-3.5 shrink-0 text-purple-400" />;
    case 'sketch':
      return <PencilRuler className="h-3.5 w-3.5 shrink-0 text-sky-400" />;
    case 'extrude':
      return <Layers className="h-3.5 w-3.5 shrink-0 text-indigo-400" />;
    case 'revolve':
      return <RotateCw className="h-3.5 w-3.5 shrink-0 text-violet-400" />;
    case 'loft':
      return <GitBranch className="h-3.5 w-3.5 shrink-0 text-teal-400" />;
    case 'sweep':
      return <Spline className="h-3.5 w-3.5 shrink-0 text-emerald-400" />;
    case 'cut':
      return <MinusSquare className="h-3.5 w-3.5 shrink-0 text-rose-400" />;
    case 'fillet':
      return <Sparkles className="h-3.5 w-3.5 shrink-0 text-amber-400" />;
    case 'chamfer':
      return <Scissors className="h-3.5 w-3.5 shrink-0 text-orange-400" />;
    case 'shell':
      return <PackageOpen className="h-3.5 w-3.5 shrink-0 text-cyan-400" />;
    case 'draft':
      return <Sliders className="h-3.5 w-3.5 shrink-0 text-amber-300" />;
    case 'hole':
      return <CircleDot className="h-3.5 w-3.5 shrink-0 text-rose-400" />;
    case 'linear-pattern':
      return <Grid2x2 className="h-3.5 w-3.5 shrink-0 text-sky-400" />;
    case 'circular-pattern':
      return <Copy className="h-3.5 w-3.5 shrink-0 text-indigo-400" />;
    case 'mirror':
      return <FlipHorizontal2 className="h-3.5 w-3.5 shrink-0 text-purple-400" />;
    case 'boolean':
      return <Combine className="h-3.5 w-3.5 shrink-0 text-emerald-400" />;
    case 'split':
      return <Split className="h-3.5 w-3.5 shrink-0 text-yellow-400" />;
    case 'transform':
      return <Move3d className="h-3.5 w-3.5 shrink-0 text-teal-400" />;
    case 'rib':
      return <Layers className="h-3.5 w-3.5 shrink-0 text-amber-400" />;
    case 'move-face':
      return <Move3d className="h-3.5 w-3.5 shrink-0 text-cyan-400" />;
    case 'helix':
      return <Spline className="h-3.5 w-3.5 shrink-0 text-cyan-300" />;
    case 'import':
      return <Download className="h-3.5 w-3.5 shrink-0 text-lime-400" />;
    case 'thicken':
      return <Layers className="h-3.5 w-3.5 shrink-0 text-emerald-400" />;
    case 'enclose':
      return <Combine className="h-3.5 w-3.5 shrink-0 text-sky-400" />;
    case 'body-draft':
      return <Sliders className="h-3.5 w-3.5 shrink-0 text-amber-400" />;
    case 'external-thread':
      return <Cylinder className="h-3.5 w-3.5 shrink-0 text-slate-300" />;
    case 'curve-pattern':
      return <Grid2x2 className="h-3.5 w-3.5 shrink-0 text-indigo-400" />;
    case 'delete-part':
      return <Trash2 className="h-3.5 w-3.5 shrink-0 text-rose-400" />;
    case 'composite-part':
      return <Combine className="h-3.5 w-3.5 shrink-0 text-purple-400" />;
    case 'surface':
      return <Layers className="h-3.5 w-3.5 shrink-0 text-sky-400" />;
    case 'curve-3d':
      return <Spline className="h-3.5 w-3.5 shrink-0 text-pink-400" />;
    case 'mate-connector':
      return <Square className="h-3.5 w-3.5 shrink-0 text-cyan-400" />;
    case 'query-variable':
      return <Sliders className="h-3.5 w-3.5 shrink-0 text-emerald-400" />;
    case 'frame':
      return <Box className="h-3.5 w-3.5 shrink-0 text-amber-400" />;
    case 'sheet-metal':
      return <PackageOpen className="h-3.5 w-3.5 shrink-0 text-cyan-300" />;
    case 'spur-gear':
      return <Sparkles className="h-3.5 w-3.5 shrink-0 text-amber-400" />;
    case 'fill-pattern':
      return <Grid2x2 className="h-3.5 w-3.5 shrink-0 text-sky-400" />;
    case 'custom-script':
      return <GitBranch className="h-3.5 w-3.5 shrink-0 text-purple-400" />;
    case 'face-blend':
      return <CircleDot className="h-3.5 w-3.5 shrink-0 text-amber-300" />;
    case 'wrap':
      return <Spline className="h-3.5 w-3.5 shrink-0 text-cyan-300" />;
    case 'decal':
      return <Layers className="h-3.5 w-3.5 shrink-0 text-emerald-400" />;
    case 'modify-fillet':
      return <Edit3 className="h-3.5 w-3.5 shrink-0 text-amber-400" />;
    case 'delete-face':
      return <Trash2 className="h-3.5 w-3.5 shrink-0 text-rose-400" />;
    case 'replace-face':
      return <FlipHorizontal2 className="h-3.5 w-3.5 shrink-0 text-cyan-400" />;
    case 'derived':
      return <Copy className="h-3.5 w-3.5 shrink-0 text-indigo-400" />;
    case 'tag-profile':
      return <Sliders className="h-3.5 w-3.5 shrink-0 text-indigo-300" />;
    default:
      return <Box className="h-3.5 w-3.5 shrink-0 text-slate-400" />;
  }
}

export function FeatureTreePanel() {
  const features = useCadStore((s) => s.history.present.features);
  const bodies = useCadStore((s) => s.bodies);
  const selection = useCadStore((s) => s.selection);
  const activeSketchId = useCadStore((s) => s.activeSketchId);
  const pickingEdgesForFeatureId = useCadStore(
    (s) => s.pickingEdgesForFeatureId,
  );
  const pickingFacesForFeatureId = useCadStore(
    (s) => s.pickingFacesForFeatureId,
  );
  const rollbackAfterFeatureId = useCadStore((s) => s.rollbackAfterFeatureId);
  const setRollbackAfterFeatureId = useCadStore(
    (s) => s.setRollbackAfterFeatureId,
  );
  const setSelection = useCadStore((s) => s.setSelection);
  const setHoveredFeatureId = useCadStore((s) => s.setHoveredFeatureId);
  const startPickingEdgesForFeature = useCadStore(
    (s) => s.startPickingEdgesForFeature,
  );
  const startPickingFacesForFeature = useCadStore(
    (s) => s.startPickingFacesForFeature,
  );
  const planeVisibility = useCadStore((s) => s.planeVisibility);
  const toggleOriginPlaneVisibility = useCadStore(
    (s) => s.toggleOriginPlaneVisibility,
  );
  const toggleSuppressFeature = useCadStore((s) => s.toggleSuppressFeature);
  const deleteFeature = useCadStore((s) => s.deleteFeature);
  const moveFeature = useCadStore((s) => s.moveFeature);
  const enterSketchEdit = useCadStore((s) => s.enterSketchEdit);
  const updateFeature = useCadStore((s) => s.updateFeature);
  const [editingFeatureId, setEditingFeatureId] = useState<string | null>(null);
  const [draftFeatureName, setDraftFeatureName] = useState('');

  const commitRename = (featureId: string, fallback: string) => {
    const trimmed = draftFeatureName.trim();
    if (trimmed && trimmed !== fallback) {
      updateFeature(featureId, { name: trimmed });
    }
    setEditingFeatureId(null);
  };

  return (
    <aside className="flex h-full w-64 shrink-0 flex-col border-r border-[#2a303c] bg-[#15181e] text-xs">
      <div className="flex h-9 shrink-0 items-center justify-between border-b border-[#2a303c] px-3">
        <div className="flex items-center gap-2 font-semibold text-slate-200">
          <FolderTree className="h-3.5 w-3.5 text-blue-400" />
          <span>Feature Tree</span>
        </div>
        <span className="text-[10px] text-slate-500 tabular-nums">
          {features.length} node{features.length === 1 ? '' : 's'}
        </span>
      </div>

      <div className="flex-1 overflow-y-auto p-2 space-y-4">
        {/* Origin & Reference Planes */}
        <section>
          <div className="mb-1 flex items-center gap-1 px-1 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
            <ChevronRight className="h-3 w-3 rotate-90" />
            <span>Origin & Planes</span>
          </div>
          <div className="space-y-0.5">
            {ORIGIN_PLANES.map((plane) => {
              const isSelected =
                selection?.kind === 'plane' && selection.planeId === plane.id;
              const visible = planeVisibility[plane.id];
              return (
                <div
                  key={plane.id}
                  onClick={() => setSelection({ kind: 'plane', planeId: plane.id })}
                  className={`group flex items-center justify-between rounded px-2 py-1.5 cursor-pointer transition-colors ${
                    isSelected
                      ? 'bg-blue-600/20 text-white border border-blue-500/40'
                      : 'border border-transparent text-slate-300 hover:bg-[#1c2029]'
                  }`}
                >
                  <div className="flex items-center gap-2 truncate">
                    <Square className={`h-3 w-3 shrink-0 ${plane.badge}`} />
                    <span className="truncate text-[11px]">{plane.label}</span>
                  </div>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      toggleOriginPlaneVisibility(plane.id);
                    }}
                    title={visible ? 'Hide plane' : 'Show plane'}
                    className="rounded p-0.5 text-slate-500 hover:text-slate-200 cursor-pointer"
                  >
                    {visible ? (
                      <Eye className="h-3 w-3" />
                    ) : (
                      <EyeOff className="h-3 w-3 opacity-50" />
                    )}
                  </button>
                </div>
              );
            })}
          </div>
        </section>

        {/* Parametric Features */}
        <section>
          <div className="mb-1 flex items-center justify-between px-1 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
            <div className="flex items-center gap-1">
              <ChevronRight className="h-3 w-3 rotate-90" />
              <span>Features</span>
            </div>
            {rollbackAfterFeatureId && (
              <button
                type="button"
                onClick={() => setRollbackAfterFeatureId(null)}
                className="rounded border border-sky-500/40 bg-sky-600/20 px-1.5 py-0.5 text-[9px] font-semibold normal-case text-sky-300 hover:bg-sky-600/35 cursor-pointer"
                title="Roll tree forward to include all features"
              >
                Roll to End
              </button>
            )}
          </div>

          {features.length === 0 ? (
            <div className="rounded border border-dashed border-[#2a303c] px-3 py-4 text-center text-[11px] text-slate-500">
              No features yet. Use <span className="text-slate-300">Sketch</span>,{' '}
              <span className="text-slate-300">Box</span>, or{' '}
              <span className="text-slate-300">Cyl</span> above.
            </div>
          ) : (
            <div className="space-y-1">
              {(() => {
                const rollbackIdx = rollbackAfterFeatureId
                  ? features.findIndex((f) => f.id === rollbackAfterFeatureId)
                  : -1;
                return features.map((feature, index) => {
                  const isSelected =
                    selection?.kind === 'feature' &&
                    selection.featureId === feature.id;
                  const isEditingSketch = activeSketchId === feature.id;
                  const isPickingEdges = pickingEdgesForFeatureId === feature.id;
                  const isPickingFaces = pickingFacesForFeatureId === feature.id;
                  const isRolledBack = rollbackIdx !== -1 && index > rollbackIdx;
                  const isRollbackBarAfter = rollbackIdx === index;

                  return (
                    <div key={feature.id} className="space-y-1">
                      <div
                        onMouseEnter={() => setHoveredFeatureId(feature.id)}
                        onMouseLeave={() => setHoveredFeatureId(null)}
                        onClick={() =>
                          setSelection({ kind: 'feature', featureId: feature.id })
                        }
                        onDoubleClick={() => {
                          if (feature.type === 'sketch') {
                            enterSketchEdit(feature.id);
                          } else if (
                            feature.type === 'fillet' ||
                            feature.type === 'chamfer' ||
                            feature.type === 'modify-fillet'
                          ) {
                            startPickingEdgesForFeature(feature.id);
                          } else if (
                            feature.type === 'shell' ||
                            feature.type === 'draft' ||
                            feature.type === 'move-face' ||
                            feature.type === 'thicken' ||
                            feature.type === 'surface' ||
                            feature.type === 'face-blend' ||
                            feature.type === 'delete-face' ||
                            feature.type === 'replace-face' ||
                            feature.type === 'decal'
                          ) {
                            startPickingFacesForFeature(feature.id);
                          } else {
                            setEditingFeatureId(feature.id);
                            setDraftFeatureName(feature.name);
                          }
                        }}
                        className={`group flex items-center justify-between rounded px-2 py-1.5 cursor-pointer transition-colors ${
                          isEditingSketch
                            ? 'bg-sky-600/25 text-white border border-sky-400/50'
                            : isPickingEdges || isPickingFaces
                              ? 'bg-amber-600/25 text-white border border-amber-400/50'
                              : isSelected
                                ? 'bg-blue-600/20 text-white border border-blue-500/40'
                                : 'border border-transparent text-slate-300 hover:bg-[#1c2029]'
                        } ${feature.suppressed ? 'opacity-45' : isRolledBack ? 'opacity-35 italic' : ''}`}
                      >
                    <div className="flex min-w-0 items-center gap-2">
                      <FeatureIcon feature={feature} />
                      {editingFeatureId === feature.id ? (
                        <input
                          type="text"
                          autoFocus
                          value={draftFeatureName}
                          onChange={(e) => setDraftFeatureName(e.target.value)}
                          onClick={(e) => e.stopPropagation()}
                          onBlur={() => commitRename(feature.id, feature.name)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              commitRename(feature.id, feature.name);
                            } else if (e.key === 'Escape') {
                              setEditingFeatureId(null);
                            }
                          }}
                          className="w-28 rounded border border-cyan-500/60 bg-[#0f1115] px-1 py-0.5 text-[11px] font-medium text-white outline-none"
                        />
                      ) : (
                        <span
                          onDoubleClick={(e) => {
                            e.stopPropagation();
                            setEditingFeatureId(feature.id);
                            setDraftFeatureName(feature.name);
                          }}
                          title="Double-click name to rename"
                          className={`truncate text-[11px] font-medium ${
                            feature.suppressed ? 'line-through' : ''
                          }`}
                        >
                          {feature.name}
                        </span>
                      )}
                      {'operation' in feature && (
                        <OperationBadge operation={feature.operation} />
                      )}
                      {feature.type === 'cut' && (
                        <OperationBadge operation="cut" />
                      )}
                      {feature.type === 'sketch' && (
                        <span className="rounded bg-sky-500/15 px-1 py-0.5 text-[9px] font-medium text-sky-300 tabular-nums">
                          {feature.entities.length}
                        </span>
                      )}
                      {feature.type === 'fillet' && (
                        <span className="rounded bg-amber-500/15 px-1 py-0.5 text-[9px] font-medium text-amber-300 tabular-nums">
                          R{feature.radius}
                        </span>
                      )}
                      {feature.type === 'chamfer' && (
                        <span className="rounded bg-orange-500/15 px-1 py-0.5 text-[9px] font-medium text-orange-300 tabular-nums">
                          C{feature.distance}
                        </span>
                      )}
                    </div>

                    <div className="flex shrink-0 items-center gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity">
                      {feature.type === 'sketch' && !isEditingSketch && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            enterSketchEdit(feature.id);
                          }}
                          title="Edit Sketch"
                          className="rounded p-0.5 text-sky-400 hover:text-white cursor-pointer"
                        >
                          <Edit3 className="h-3 w-3" />
                        </button>
                      )}
                      {(feature.type === 'fillet' ||
                        feature.type === 'chamfer' ||
                        feature.type === 'modify-fillet') && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            startPickingEdgesForFeature(feature.id);
                          }}
                          title="Pick Edges in Viewport (Rollback)"
                          className="rounded p-0.5 text-amber-400 hover:text-white cursor-pointer"
                        >
                          <MousePointerClick className="h-3 w-3" />
                        </button>
                      )}
                      {(feature.type === 'shell' ||
                        feature.type === 'draft' ||
                        feature.type === 'move-face' ||
                        feature.type === 'thicken' ||
                        feature.type === 'surface' ||
                        feature.type === 'face-blend' ||
                        feature.type === 'delete-face' ||
                        feature.type === 'replace-face' ||
                        feature.type === 'decal') && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            startPickingFacesForFeature(feature.id);
                          }}
                          title="Pick Faces in Viewport (Rollback)"
                          className="rounded p-0.5 text-cyan-400 hover:text-white cursor-pointer"
                        >
                          <MousePointerClick className="h-3 w-3" />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setRollbackAfterFeatureId(
                            isRollbackBarAfter ? null : feature.id,
                          );
                        }}
                        title={
                          isRollbackBarAfter
                            ? 'Roll forward to end'
                            : 'Rollback bar to here'
                        }
                        className={`rounded px-1 text-[9px] font-mono cursor-pointer ${
                          isRollbackBarAfter
                            ? 'text-sky-300 bg-sky-500/20'
                            : 'text-slate-400 hover:text-sky-300'
                        }`}
                      >
                        RB
                      </button>
                      <button
                        type="button"
                        disabled={index === 0}
                        onClick={(e) => {
                          e.stopPropagation();
                          moveFeature(feature.id, 'up');
                        }}
                        title="Move earlier"
                        className="rounded p-0.5 text-slate-400 hover:text-white disabled:opacity-25 cursor-pointer"
                      >
                        <ArrowUp className="h-3 w-3" />
                      </button>
                      <button
                        type="button"
                        disabled={index === features.length - 1}
                        onClick={(e) => {
                          e.stopPropagation();
                          moveFeature(feature.id, 'down');
                        }}
                        title="Move later"
                        className="rounded p-0.5 text-slate-400 hover:text-white disabled:opacity-25 cursor-pointer"
                      >
                        <ArrowDown className="h-3 w-3" />
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          toggleSuppressFeature(feature.id);
                        }}
                        title={
                          feature.suppressed ? 'Unsuppress' : 'Suppress feature'
                        }
                        className="rounded p-0.5 text-slate-400 hover:text-amber-300 cursor-pointer"
                      >
                        {feature.suppressed ? (
                          <PlayCircle className="h-3 w-3" />
                        ) : (
                          <PauseCircle className="h-3 w-3" />
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          deleteFeature(feature.id);
                        }}
                        title="Delete feature"
                        className="rounded p-0.5 text-slate-400 hover:text-rose-400 cursor-pointer"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </div>
                  </div>
                  {isRollbackBarAfter && (
                    <div
                      onClick={() => setRollbackAfterFeatureId(null)}
                      title="Active Rollback Bar — click to roll to end"
                      className="my-1 flex items-center gap-1.5 cursor-pointer group/rb"
                    >
                      <div className="h-0.5 flex-1 rounded bg-sky-400 shadow-[0_0_6px_rgba(56,189,248,0.6)]" />
                      <span className="rounded bg-sky-500/20 px-1 text-[8px] font-semibold uppercase text-sky-300 group-hover/rb:bg-sky-500/35">
                        Rollback
                      </span>
                    </div>
                  )}
                </div>
              );
            });
            })()}
            </div>
          )}
        </section>

        {/* Resulting Solid Bodies */}
        <section>
          <div className="mb-1 flex items-center justify-between px-1 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
            <div className="flex items-center gap-1">
              <ChevronRight className="h-3 w-3 rotate-90" />
              <span>Solid Bodies ({bodies.length})</span>
            </div>
          </div>
          {bodies.length === 0 ? (
            <div className="px-2 py-1 text-[11px] text-slate-500">
              No active solids
            </div>
          ) : (
            <div className="space-y-1">
              {bodies.map((body) => {
                const isSelected =
                  selection?.kind === 'body' && selection.bodyId === body.id;
                return (
                  <div
                    key={body.id}
                    onClick={() =>
                      setSelection({ kind: 'body', bodyId: body.id })
                    }
                    className={`flex items-center justify-between rounded px-2 py-1.5 cursor-pointer transition-colors ${
                      isSelected
                        ? 'bg-blue-600/20 text-white border border-blue-500/40'
                        : 'border border-transparent text-slate-300 hover:bg-[#1c2029]'
                    }`}
                  >
                    <div className="flex items-center gap-2 truncate">
                      <Layers className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                      <span className="truncate text-[11px]">{body.name}</span>
                    </div>
                    <span className="text-[10px] text-slate-500 tabular-nums">
                      {body.summary.faceCount}F / {body.summary.edgeCount}E
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </aside>
  );
}
