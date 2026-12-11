import {
  Box,
  Check,
  Edit3,
  Layers,
  MinusSquare,
  MousePointerClick,
  PauseCircle,
  PencilRuler,
  Scissors,
  Sparkles,
  Square,
  Trash2,
  X,
} from 'lucide-react';
import { useCadStore } from '../../store/useCadStore';
import type { SelectionFilterMode } from '../../types/cad';

const FILTER_OPTIONS: Array<{
  id: SelectionFilterMode;
  label: string;
  title: string;
}> = [
  {
    id: 'auto',
    label: 'Auto',
    title: 'Smart edge-priority & face picking (Double-click face for feature)',
  },
  {
    id: 'feature',
    label: 'Feature',
    title: 'Click any face to select its owning Feature',
  },
  { id: 'face', label: 'Face', title: 'Select B-Rep faces only' },
  {
    id: 'edge',
    label: 'Edge',
    title: 'Select B-Rep edges only (Shift+Click for multi-edge)',
  },
];

export function ViewportContextBar() {
  const selectionFilter = useCadStore((s) => s.selectionFilter);
  const setSelectionFilter = useCadStore((s) => s.setSelectionFilter);
  const selection = useCadStore((s) => s.selection);
  const setSelection = useCadStore((s) => s.setSelection);
  const features = useCadStore((s) => s.history.present.features);
  const bodies = useCadStore((s) => s.bodies);
  const activeSketchId = useCadStore((s) => s.activeSketchId);
  const pickingSketchPlane = useCadStore((s) => s.pickingSketchPlane);
  const pickingEdgesForFeatureId = useCadStore(
    (s) => s.pickingEdgesForFeatureId,
  );
  const pickingFacesForFeatureId = useCadStore(
    (s) => s.pickingFacesForFeatureId,
  );

  const stopPickingEdgesForFeature = useCadStore(
    (s) => s.stopPickingEdgesForFeature,
  );
  const stopPickingFacesForFeature = useCadStore(
    (s) => s.stopPickingFacesForFeature,
  );
  const startPickingEdgesForFeature = useCadStore(
    (s) => s.startPickingEdgesForFeature,
  );
  const updateFeature = useCadStore((s) => s.updateFeature);
  const addFillet = useCadStore((s) => s.addFillet);
  const addChamfer = useCadStore((s) => s.addChamfer);
  const createSketchOnOriginPlane = useCadStore(
    (s) => s.createSketchOnOriginPlane,
  );
  const createSketchOnFace = useCadStore((s) => s.createSketchOnFace);
  const enterSketchEdit = useCadStore((s) => s.enterSketchEdit);
  const addExtrudeFromSketch = useCadStore((s) => s.addExtrudeFromSketch);
  const addCutFromSketch = useCadStore((s) => s.addCutFromSketch);
  const toggleSuppressFeature = useCadStore((s) => s.toggleSuppressFeature);
  const deleteFeature = useCadStore((s) => s.deleteFeature);

  const pickingFeature = pickingEdgesForFeatureId
    ? features.find(
        (f) =>
          f.id === pickingEdgesForFeatureId &&
          (f.type === 'fillet' ||
            f.type === 'chamfer' ||
            f.type === 'modify-fillet'),
      ) ?? null
    : null;

  const pickingFaceFeature = pickingFacesForFeatureId
    ? features.find(
        (f) =>
          f.id === pickingFacesForFeatureId &&
          (f.type === 'shell' ||
            f.type === 'draft' ||
            f.type === 'move-face' ||
            f.type === 'thicken' ||
            f.type === 'surface' ||
            f.type === 'face-blend' ||
            f.type === 'delete-face' ||
            f.type === 'replace-face' ||
            f.type === 'decal'),
      ) ?? null
    : null;

  const selectedFaceBody =
    selection?.kind === 'face'
      ? bodies.find((b) => b.id === selection.bodyId) ?? null
      : null;
  const selectedFaceInfo =
    selection?.kind === 'face' && selectedFaceBody
      ? selectedFaceBody.faceInfos[selection.faceIndex] ?? null
      : null;

  const selectedFeature =
    selection?.kind === 'feature'
      ? features.find((f) => f.id === selection.featureId) ?? null
      : null;

  const showContextBar =
    !activeSketchId &&
    !pickingSketchPlane &&
    !pickingEdgesForFeatureId &&
    !pickingFacesForFeatureId &&
    selection !== null;

  return (
    <>
      {/* Top-Left Always-Visible Selection Filter Pill */}
      {!activeSketchId && (
        <div className="pointer-events-none absolute top-3 left-3 z-20 flex flex-col gap-1.5">
          <div className="pointer-events-auto flex items-center gap-0.5 rounded-lg border border-[#2a303c] bg-[#15181e]/92 p-1 backdrop-blur-sm shadow-lg">
            <span className="px-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-500 flex items-center gap-1">
              <MousePointerClick className="h-3 w-3 text-cyan-400" />
              <span>Pick</span>
            </span>
            {FILTER_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                title={opt.title}
                onClick={() => setSelectionFilter(opt.id)}
                className={`rounded px-2 py-0.5 text-[11px] font-medium cursor-pointer transition-colors ${
                  selectionFilter === opt.id
                    ? 'bg-cyan-600/30 text-cyan-200 border border-cyan-500/40'
                    : 'border border-transparent text-slate-400 hover:text-slate-200'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Top-Center Live Rollback Edge-Picking Banner */}
      {pickingFeature &&
        (pickingFeature.type === 'fillet' ||
          pickingFeature.type === 'chamfer' ||
          pickingFeature.type === 'modify-fillet') && (
          <div className="pointer-events-none absolute top-3 left-1/2 z-30 -translate-x-1/2">
            <div className="pointer-events-auto flex items-center gap-2.5 rounded-lg border border-amber-500/45 bg-[#15181e]/95 px-3.5 py-2 text-xs shadow-xl backdrop-blur-sm">
              <span className="h-2 w-2 rounded-full bg-amber-400 animate-pulse" />
              <span className="text-slate-200">
                Picking edges for{' '}
                <strong className="text-amber-300">
                  {pickingFeature.name}
                </strong>{' '}
                <span className="text-slate-400 tabular-nums">
                  ({pickingFeature.edgeIndices.length} selected)
                </span>
              </span>

              <button
                type="button"
                onClick={() => {
                  const targetBody =
                    bodies.find((b) => b.id === pickingFeature.targetBodyId) ??
                    bodies[0];
                  if (!targetBody) return;
                  updateFeature(pickingFeature.id, {
                    targetBodyId: targetBody.id,
                    ...(pickingFeature.type === 'modify-fillet'
                      ? {}
                      : { selectionMode: 'edges' }),
                    edgeIndices: targetBody.edgeInfos.map((e) => e.edgeIndex),
                  });
                }}
                className="rounded border border-[#2a303c] bg-[#1c2029] px-2 py-1 text-[11px] text-slate-300 hover:text-white cursor-pointer"
              >
                Select All
              </button>
              <button
                type="button"
                onClick={() =>
                  updateFeature(pickingFeature.id, { edgeIndices: [] })
                }
                disabled={pickingFeature.edgeIndices.length === 0}
                className="rounded border border-[#2a303c] bg-[#1c2029] px-2 py-1 text-[11px] text-slate-300 hover:text-white disabled:opacity-40 cursor-pointer"
              >
                Clear
              </button>
              <button
                type="button"
                onClick={stopPickingEdgesForFeature}
                className="flex items-center gap-1 rounded border border-emerald-500/50 bg-emerald-600/25 px-2.5 py-1 text-[11px] font-semibold text-emerald-200 hover:bg-emerald-600/40 cursor-pointer"
              >
                <Check className="h-3.5 w-3.5" />
                <span>Done &amp; Apply</span>
              </button>
            </div>
          </div>
        )}

      {/* Top-Center Live Rollback Face-Picking Banner */}
      {pickingFaceFeature && (
          <div className="pointer-events-none absolute top-3 left-1/2 z-30 -translate-x-1/2">
            <div className="pointer-events-auto flex items-center gap-2.5 rounded-lg border border-cyan-500/45 bg-[#15181e]/95 px-3.5 py-2 text-xs shadow-xl backdrop-blur-sm">
              <span className="h-2 w-2 rounded-full bg-cyan-400 animate-pulse" />
              <span className="text-slate-200">
                Picking face{pickingFaceFeature.type === 'replace-face' || pickingFaceFeature.type === 'decal' ? '' : 's'} for{' '}
                <strong className="text-cyan-300">
                  {pickingFaceFeature.name}
                </strong>{' '}
                <span className="text-slate-400 tabular-nums">
                  {pickingFaceFeature.type === 'replace-face' ||
                  pickingFaceFeature.type === 'decal'
                    ? `(Face #${pickingFaceFeature.faceIndex + 1})`
                    : pickingFaceFeature.type === 'face-blend'
                      ? `(${pickingFaceFeature.faceIndicesA.length} selected)`
                      : 'faceIndices' in pickingFaceFeature
                        ? `(${pickingFaceFeature.faceIndices.length} selected)`
                        : ''}
                </span>
              </span>
              {pickingFaceFeature.type !== 'replace-face' &&
                pickingFaceFeature.type !== 'decal' && (
                  <button
                    type="button"
                    onClick={() =>
                      updateFeature(
                        pickingFaceFeature.id,
                        pickingFaceFeature.type === 'face-blend'
                          ? { faceIndicesA: [] }
                          : { faceIndices: [] },
                      )
                    }
                    disabled={
                      pickingFaceFeature.type === 'face-blend'
                        ? pickingFaceFeature.faceIndicesA.length === 0
                        : 'faceIndices' in pickingFaceFeature
                          ? pickingFaceFeature.faceIndices.length === 0
                          : true
                    }
                    className="rounded border border-[#2a303c] bg-[#1c2029] px-2 py-1 text-[11px] text-slate-300 hover:text-white disabled:opacity-40 cursor-pointer"
                  >
                    Clear
                  </button>
                )}
              <button
                type="button"
                onClick={stopPickingFacesForFeature}
                className="flex items-center gap-1 rounded border border-emerald-500/50 bg-emerald-600/25 px-2.5 py-1 text-[11px] font-semibold text-emerald-200 hover:bg-emerald-600/40 cursor-pointer"
              >
                <Check className="h-3.5 w-3.5" />
                <span>Done &amp; Apply</span>
              </button>
            </div>
          </div>
        )}

      {/* Bottom-Center SolidWorks-Style Context Action Bar */}
      {showContextBar && (
        <div className="pointer-events-none absolute bottom-3 left-1/2 z-20 -translate-x-1/2">
          <div className="pointer-events-auto flex items-center gap-1.5 rounded-lg border border-[#2a303c] bg-[#15181e]/92 px-2.5 py-1.5 text-[11px] shadow-xl backdrop-blur-sm">
            {selection.kind === 'face' && selectedFaceInfo && (
              <>
                <span className="px-1 text-slate-400">
                  Face #{selection.faceIndex + 1}
                </span>
                {selectedFaceInfo.ownerFeatureId && (
                  <button
                    type="button"
                    onClick={() =>
                      setSelection({
                        kind: 'feature',
                        featureId: selectedFaceInfo.ownerFeatureId!,
                      })
                    }
                    className="flex items-center gap-1 rounded border border-blue-500/40 bg-blue-600/20 px-2 py-1 text-blue-200 hover:bg-blue-600/35 cursor-pointer"
                  >
                    <Box className="h-3 w-3" />
                    <span>
                      Edit {selectedFaceInfo.ownerFeatureName ?? 'Feature'}
                    </span>
                  </button>
                )}
                {selectedFaceInfo.isPlanar && selectedFaceInfo.frame && (
                  <button
                    type="button"
                    onClick={() =>
                      createSketchOnFace(
                        selection.bodyId,
                        selection.faceIndex,
                        selectedFaceInfo.frame!,
                      )
                    }
                    className="flex items-center gap-1 rounded border border-sky-500/40 bg-sky-600/20 px-2 py-1 text-sky-200 hover:bg-sky-600/35 cursor-pointer"
                  >
                    <PencilRuler className="h-3 w-3" />
                    <span>Sketch</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={addFillet}
                  className="flex items-center gap-1 rounded border border-[#2a303c] bg-[#1c2029] px-2 py-1 text-amber-300 hover:border-amber-500/40 cursor-pointer"
                >
                  <Sparkles className="h-3 w-3" />
                  <span>Fillet</span>
                </button>
                <button
                  type="button"
                  onClick={addChamfer}
                  className="flex items-center gap-1 rounded border border-[#2a303c] bg-[#1c2029] px-2 py-1 text-orange-300 hover:border-orange-500/40 cursor-pointer"
                >
                  <Scissors className="h-3 w-3" />
                  <span>Chamfer</span>
                </button>
              </>
            )}

            {selection.kind === 'edges' && (
              <>
                <span className="px-1 text-cyan-300 tabular-nums">
                  {selection.edgeIndices.length} Edge
                  {selection.edgeIndices.length === 1 ? '' : 's'}
                </span>
                <button
                  type="button"
                  onClick={addFillet}
                  className="flex items-center gap-1 rounded border border-amber-500/40 bg-amber-600/20 px-2 py-1 text-amber-200 hover:bg-amber-600/35 cursor-pointer"
                >
                  <Sparkles className="h-3 w-3" />
                  <span>Fillet</span>
                </button>
                <button
                  type="button"
                  onClick={addChamfer}
                  className="flex items-center gap-1 rounded border border-orange-500/40 bg-orange-600/20 px-2 py-1 text-orange-200 hover:bg-orange-600/35 cursor-pointer"
                >
                  <Scissors className="h-3 w-3" />
                  <span>Chamfer</span>
                </button>
              </>
            )}

            {selection.kind === 'plane' && (
              <>
                <span className="px-1 text-slate-300">
                  {selection.planeId} Plane
                </span>
                <button
                  type="button"
                  onClick={() => createSketchOnOriginPlane(selection.planeId)}
                  className="flex items-center gap-1 rounded border border-sky-500/40 bg-sky-600/20 px-2 py-1 text-sky-200 hover:bg-sky-600/35 cursor-pointer"
                >
                  <Square className="h-3 w-3" />
                  <span>New 2D Sketch</span>
                </button>
              </>
            )}

            {selection.kind === 'feature' && selectedFeature && (
              <>
                <span className="px-1 font-medium text-blue-300">
                  {selectedFeature.name}
                </span>
                {(selectedFeature.type === 'fillet' ||
                  selectedFeature.type === 'chamfer') && (
                  <button
                    type="button"
                    onClick={() =>
                      startPickingEdgesForFeature(selectedFeature.id)
                    }
                    className="flex items-center gap-1 rounded border border-amber-500/40 bg-amber-600/20 px-2 py-1 text-amber-200 hover:bg-amber-600/35 cursor-pointer"
                  >
                    <MousePointerClick className="h-3 w-3" />
                    <span>Pick Edges</span>
                  </button>
                )}
                {selectedFeature.type === 'sketch' && (
                  <>
                    <button
                      type="button"
                      onClick={() => enterSketchEdit(selectedFeature.id)}
                      className="flex items-center gap-1 rounded border border-sky-500/40 bg-sky-600/20 px-2 py-1 text-sky-200 hover:bg-sky-600/35 cursor-pointer"
                    >
                      <Edit3 className="h-3 w-3" />
                      <span>Edit Sketch</span>
                    </button>
                    <button
                      type="button"
                      disabled={selectedFeature.entities.length === 0}
                      onClick={() => addExtrudeFromSketch(selectedFeature.id)}
                      className="flex items-center gap-1 rounded border border-[#2a303c] bg-[#1c2029] px-2 py-1 text-indigo-300 disabled:opacity-40 cursor-pointer"
                    >
                      <Layers className="h-3 w-3" />
                      <span>Extrude</span>
                    </button>
                    <button
                      type="button"
                      disabled={selectedFeature.entities.length === 0}
                      onClick={() => addCutFromSketch(selectedFeature.id)}
                      className="flex items-center gap-1 rounded border border-[#2a303c] bg-[#1c2029] px-2 py-1 text-rose-300 disabled:opacity-40 cursor-pointer"
                    >
                      <MinusSquare className="h-3 w-3" />
                      <span>Cut</span>
                    </button>
                  </>
                )}
                <button
                  type="button"
                  onClick={() => toggleSuppressFeature(selectedFeature.id)}
                  className="flex items-center gap-1 rounded border border-[#2a303c] bg-[#1c2029] px-2 py-1 text-slate-300 hover:text-amber-300 cursor-pointer"
                >
                  <PauseCircle className="h-3 w-3" />
                  <span>
                    {selectedFeature.suppressed ? 'Unsuppress' : 'Suppress'}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => deleteFeature(selectedFeature.id)}
                  className="flex items-center gap-1 rounded border border-[#2a303c] bg-[#1c2029] px-2 py-1 text-slate-300 hover:text-rose-400 cursor-pointer"
                >
                  <Trash2 className="h-3 w-3" />
                </button>
              </>
            )}

            <button
              type="button"
              onClick={() => setSelection(null)}
              title="Clear selection"
              className="rounded p-1 text-slate-500 hover:text-white cursor-pointer"
            >
              <X className="h-3 w-3" />
            </button>
          </div>
        </div>
      )}
    </>
  );
}
