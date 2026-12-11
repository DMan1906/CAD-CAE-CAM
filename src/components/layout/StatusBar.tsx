import { AlertTriangle } from 'lucide-react';
import { useCadStore } from '../../store/useCadStore';
import { computeMassGrams, getMaterialPreset } from '../../utils/materials';

export function StatusBar() {
  const studioMode = useCadStore((s) => s.studioMode);
  const selection = useCadStore((s) => s.selection);
  const hoveredFace = useCadStore((s) => s.hoveredFace);
  const hoveredEdge = useCadStore((s) => s.hoveredEdge);
  const selectionFilter = useCadStore((s) => s.selectionFilter);
  const warnings = useCadStore((s) => s.warnings);
  const projectionMode = useCadStore((s) => s.projectionMode);
  const displayMode = useCadStore((s) => s.displayMode);
  const bodies = useCadStore((s) => s.bodies);
  const features = useCadStore((s) => s.history.present.features);
  const partMaterialId = useCadStore((s) => s.partMaterialId);
  const projectName = useCadStore((s) => s.projectName);
  const workspaceTabs = useCadStore((s) => s.workspaceTabs);
  const activeTabId = useCadStore((s) => s.activeTabId);
  const lastSavedAt = useCadStore((s) => s.lastSavedAt);
  const activeTab = workspaceTabs.find((t) => t.id === activeTabId);
  const savedLabel = lastSavedAt
    ? new Date(lastSavedAt).toLocaleTimeString([], {
        hour: '2-digit',
        minute: '2-digit',
      })
    : null;

  const assemblyInstances = useCadStore((s) => s.assembly.instances);
  const assemblyMates = useCadStore((s) => s.assembly.mates);
  const assemblySelection = useCadStore((s) => s.assemblySelection);
  const hoveredAssemblyFace = useCadStore((s) => s.hoveredAssemblyFace);
  const libraryMeshes = useCadStore((s) => s.libraryMeshes);

  let selectionLabel = 'No selection';
  let hoverLabel: string | null = null;

  if (studioMode === 'part') {
    if (selection?.kind === 'feature') {
      const feat = features.find((f) => f.id === selection.featureId);
      selectionLabel = feat ? `Feature: ${feat.name}` : 'Feature selected';
    } else if (selection?.kind === 'plane') {
      selectionLabel = `Plane: ${selection.planeId}`;
    } else if (selection?.kind === 'face') {
      const body = bodies.find((b) => b.id === selection.bodyId);
      selectionLabel = `${body?.name ?? selection.bodyId} • Face #${selection.faceIndex + 1}`;
    } else if (selection?.kind === 'edges') {
      const body = bodies.find((b) => b.id === selection.bodyId);
      const count = selection.edgeIndices.length;
      selectionLabel =
        count === 1
          ? `${body?.name ?? selection.bodyId} • Edge #${selection.edgeIndices[0] + 1}`
          : `${body?.name ?? selection.bodyId} • ${count} Edges selected`;
    } else if (selection?.kind === 'body') {
      const body = bodies.find((b) => b.id === selection.bodyId);
      selectionLabel = `Solid Body: ${body?.name ?? selection.bodyId}`;
    }

    if (hoveredEdge) {
      const body = bodies.find((b) => b.id === hoveredEdge.bodyId);
      const edgeInfo = body?.edgeInfos[hoveredEdge.edgeIndex];
      const ownerPrefix = edgeInfo?.ownerFeatureName
        ? `${edgeInfo.ownerFeatureName} • `
        : '';
      hoverLabel = edgeInfo
        ? `Hover: ${ownerPrefix}Edge #${hoveredEdge.edgeIndex + 1} (${edgeInfo.geomType}, ${edgeInfo.length.toFixed(1)} mm)`
        : `Hover: Edge #${hoveredEdge.edgeIndex + 1}`;
    } else if (hoveredFace) {
      const body = bodies.find((b) => b.id === hoveredFace.bodyId);
      const faceInfo = body?.faceInfos[hoveredFace.faceIndex];
      const ownerPrefix = faceInfo?.ownerFeatureName
        ? `${faceInfo.ownerFeatureName} • `
        : '';
      hoverLabel = `Hover: ${ownerPrefix}Face #${hoveredFace.faceIndex + 1} (${faceInfo?.geomType ?? 'FACE'})`;
    }
  } else {
    if (assemblySelection?.kind === 'instance') {
      const inst = assemblyInstances.find(
        (i) => i.id === assemblySelection.instanceId,
      );
      selectionLabel = inst ? `Instance: ${inst.name}` : 'Instance selected';
    } else if (assemblySelection?.kind === 'face') {
      const inst = assemblyInstances.find(
        (i) => i.id === assemblySelection.instanceId,
      );
      selectionLabel = `${inst?.name ?? assemblySelection.instanceId} • Face #${assemblySelection.faceIndex + 1}`;
    } else if (assemblySelection?.kind === 'mate') {
      const mate = assemblyMates.find((m) => m.id === assemblySelection.mateId);
      selectionLabel = mate ? `Mate: ${mate.name}` : 'Mate selected';
    }

    if (hoveredAssemblyFace) {
      const inst = assemblyInstances.find(
        (i) => i.id === hoveredAssemblyFace.instanceId,
      );
      const mesh = inst
        ? inst.partId === 'part-studio-1'
          ? bodies[0]
          : libraryMeshes[inst.partId]
        : null;
      const faceInfo = mesh?.faceInfos[hoveredAssemblyFace.faceIndex];
      hoverLabel = `Hover: ${inst?.name ?? ''} Face #${hoveredAssemblyFace.faceIndex + 1} (${faceInfo?.geomType ?? 'FACE'})`;
    }
  }

  return (
    <footer className="flex h-6 shrink-0 items-center justify-between border-t border-[#2a303c] bg-[#15181e] px-3 text-[11px] text-slate-400 tabular-nums">
      <div className="flex items-center gap-3">
        <span className="text-slate-300">{selectionLabel}</span>
        {hoverLabel && (
          <span className="text-amber-400/90">{hoverLabel}</span>
        )}
        {warnings.length > 0 && studioMode === 'part' && (
          <span
            className="flex items-center gap-1 text-amber-400"
            title={warnings.join('\n')}
          >
            <AlertTriangle className="h-3 w-3" />
            <span>
              {warnings.length} warning{warnings.length > 1 ? 's' : ''}
            </span>
          </span>
        )}
      </div>

      <div className="flex items-center gap-3">
        <span className="truncate max-w-[200px] text-slate-400">
          {projectName}
          {activeTab ? ` • ${activeTab.name}` : ''}
        </span>
        {savedLabel && (
          <span className="text-[10px] text-emerald-400/80" title="Browser autosave">
            Saved {savedLabel}
          </span>
        )}
        <span className="text-[#3a4354]">|</span>
        {studioMode === 'part' ? (
          <>
            <span>Filter: {selectionFilter.toUpperCase()}</span>
            <span className="text-[#3a4354]">|</span>
            <span>Bodies: {bodies.length}</span>
            {bodies.length > 0 && (
              <>
                <span className="text-[#3a4354]">|</span>
                <span>
                  {getMaterialPreset(partMaterialId).name.split(' ')[0]}:{' '}
                  {computeMassGrams(
                    bodies.reduce((a, b) => a + (b.summary.volume ?? 0), 0),
                    partMaterialId,
                  ).toFixed(1)}
                  g
                </span>
              </>
            )}
          </>
        ) : (
          <>
            <span>Instances: {assemblyInstances.length}</span>
            <span className="text-[#3a4354]">|</span>
            <span>Mates: {assemblyMates.length}</span>
          </>
        )}
        <span className="text-[#3a4354]">|</span>
        <span>Units: mm</span>
        <span className="text-[#3a4354]">|</span>
        <span className="capitalize">{projectionMode}</span>
        <span className="text-[#3a4354]">|</span>
        <span className="capitalize">{displayMode.replace('-', ' + ')}</span>
      </div>
    </footer>
  );
}
