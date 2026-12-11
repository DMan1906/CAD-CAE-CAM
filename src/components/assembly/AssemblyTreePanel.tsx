import {
  Anchor,
  Box,
  ChevronRight,
  Copy,
  Eye,
  EyeOff,
  GitBranch,
  Layers,
  Link2,
  Lock,
  Maximize2,
  PauseCircle,
  Play,
  PlayCircle,
  Plus,
  Square,
  Trash2,
} from 'lucide-react';
import {
  getMateTypeMeta,
  LIBRARY_PART_CATALOG,
  type MateType,
} from '../../assembly/types';
import { useCadStore } from '../../store/useCadStore';

const EMPTY_LIST: never[] = [];

export function AssemblyTreePanel() {
  const instances = useCadStore((s) => s.assembly.instances);
  const workspaceTabs = useCadStore((s) => s.workspaceTabs);
  const partStudioTabs = workspaceTabs.filter((t) => t.kind === 'part-studio');
  const mates = useCadStore((s) => s.assembly.mates);
  const rawRelations = useCadStore((s) => s.assembly.relations);
  const groups = useCadStore((s) => s.assembly.groups);
  const patterns = useCadStore((s) => s.assembly.patterns);
  const rawMirrors = useCadStore((s) => s.assembly.mirrors);
  const rawNamedPositions = useCadStore((s) => s.assembly.namedPositions);
  const rawAssemblyFeatures = useCadStore((s) => s.assembly.assemblyFeatures);
  const rawConfigurations = useCadStore((s) => s.assembly.configurations);
  const relations = rawRelations ?? EMPTY_LIST;
  const mirrors = rawMirrors ?? EMPTY_LIST;
  const namedPositions = rawNamedPositions ?? EMPTY_LIST;
  const assemblyFeatures = rawAssemblyFeatures ?? EMPTY_LIST;
  const configurations = rawConfigurations ?? EMPTY_LIST;
  const activeConfigurationId = useCadStore(
    (s) => s.assembly.activeConfigurationId,
  );
  const mateDiagnostics = useCadStore((s) => s.mateDiagnostics);
  const selection = useCadStore((s) => s.assemblySelection);
  const setAssemblySelection = useCadStore((s) => s.setAssemblySelection);
  const insertAssemblyInstance = useCadStore((s) => s.insertAssemblyInstance);
  const deleteAssemblyInstance = useCadStore((s) => s.deleteAssemblyInstance);
  const toggleInstanceGrounded = useCadStore((s) => s.toggleInstanceGrounded);
  const toggleInstanceSuppressed = useCadStore(
    (s) => s.toggleInstanceSuppressed,
  );
  const toggleInstanceHidden = useCadStore((s) => s.toggleInstanceHidden);
  const toggleInstanceTransparent = useCadStore(
    (s) => s.toggleInstanceTransparent,
  );
  const isolateAssemblyInstance = useCadStore(
    (s) => s.isolateAssemblyInstance,
  );
  const replicateAssemblyInstance = useCadStore(
    (s) => s.replicateAssemblyInstance,
  );
  const deleteAssemblyRelation = useCadStore((s) => s.deleteAssemblyRelation);
  const updateAssemblyRelation = useCadStore((s) => s.updateAssemblyRelation);
  const toggleMateSuppressed = useCadStore((s) => s.toggleMateSuppressed);
  const updateMateConstraint = useCadStore((s) => s.updateMateConstraint);
  const deleteMateConstraint = useCadStore((s) => s.deleteMateConstraint);
  const toggleAssemblyGroupSuppressed = useCadStore(
    (s) => s.toggleAssemblyGroupSuppressed,
  );
  const deleteAssemblyGroup = useCadStore((s) => s.deleteAssemblyGroup);
  const toggleAssemblyPatternSuppressed = useCadStore(
    (s) => s.toggleAssemblyPatternSuppressed,
  );
  const deleteAssemblyPattern = useCadStore((s) => s.deleteAssemblyPattern);
  const toggleAssemblyMirrorSuppressed = useCadStore(
    (s) => s.toggleAssemblyMirrorSuppressed,
  );
  const deleteAssemblyMirror = useCadStore((s) => s.deleteAssemblyMirror);
  const toggleAssemblyFeatureSuppressed = useCadStore(
    (s) => s.toggleAssemblyFeatureSuppressed,
  );
  const deleteAssemblyFeature = useCadStore((s) => s.deleteAssemblyFeature);
  const applyNamedPosition = useCadStore((s) => s.applyNamedPosition);
  const applyAssemblyConfiguration = useCadStore(
    (s) => s.applyAssemblyConfiguration,
  );

  const mateBadge = (type: MateType) => {
    const meta = getMateTypeMeta(type);
    const colorCls =
      type === 'concentric' || type === 'cylindrical'
        ? 'bg-cyan-500/15 text-cyan-300'
        : type === 'revolute'
          ? 'bg-violet-500/15 text-violet-300'
          : type === 'slider' || type === 'pin_slot'
            ? 'bg-sky-500/15 text-sky-300'
            : type === 'offset' || type === 'planar'
              ? 'bg-amber-500/15 text-amber-300'
              : 'bg-emerald-500/15 text-emerald-300';
    return (
      <span
        className={`rounded px-1 py-0.5 text-[9px] font-semibold uppercase ${colorCls}`}
      >
        {meta.shortLabel}
      </span>
    );
  };

  return (
    <aside className="flex h-full w-64 shrink-0 flex-col border-r border-[#2a303c] bg-[#15181e] text-xs">
      <div className="flex h-9 shrink-0 items-center justify-between border-b border-[#2a303c] px-3">
        <div className="flex items-center gap-2 font-semibold text-slate-200">
          <Layers className="h-3.5 w-3.5 text-emerald-400" />
          <span>Assembly Tree</span>
        </div>
        <span className="text-[10px] text-slate-500 tabular-nums">
          {instances.length} part{instances.length === 1 ? '' : 's'}
        </span>
      </div>

      <div className="flex-1 overflow-y-auto p-2 space-y-4">
        {/* Quick Insert Part Palette */}
        <section className="space-y-1.5">
          <div className="flex items-center gap-1 px-1 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
            <Plus className="h-3 w-3" />
            <span>Insert Part</span>
          </div>
          <div className="grid grid-cols-2 gap-1">
            {partStudioTabs.map((pt) => (
              <button
                key={pt.id}
                type="button"
                onClick={() => insertAssemblyInstance(pt.id)}
                className="flex items-center gap-1 rounded border border-[#2a303c] bg-[#0f1115] px-2 py-1 text-[10px] text-slate-300 hover:border-blue-500/50 hover:text-white cursor-pointer"
              >
                <Plus className="h-2.5 w-2.5 text-blue-400" />
                <span className="truncate">{pt.name}</span>
              </button>
            ))}
            {LIBRARY_PART_CATALOG.map((item) => (
              <button
                key={item.id}
                type="button"
                title={item.description}
                onClick={() => insertAssemblyInstance(item.id)}
                className="flex items-center gap-1 rounded border border-[#2a303c] bg-[#0f1115] px-2 py-1 text-[10px] text-slate-300 hover:border-emerald-500/50 hover:text-white cursor-pointer"
              >
                <Plus className="h-2.5 w-2.5 text-emerald-400" />
                <span className="truncate">{item.name}</span>
              </button>
            ))}
          </div>
        </section>

        {/* Part Instances */}
        <section>
          <div className="mb-1 flex items-center gap-1 px-1 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
            <ChevronRight className="h-3 w-3 rotate-90" />
            <span>Instances ({instances.length})</span>
          </div>
          <div className="space-y-1">
            {instances.map((inst) => {
              const isSelected =
                selection?.kind === 'instance' &&
                selection.instanceId === inst.id;
              return (
                <div
                  key={inst.id}
                  onClick={() =>
                    setAssemblySelection({
                      kind: 'instance',
                      instanceId: inst.id,
                    })
                  }
                  className={`group flex items-center justify-between rounded px-2 py-1.5 cursor-pointer transition-colors ${
                    isSelected
                      ? 'bg-blue-600/20 text-white border border-blue-500/40'
                      : 'border border-transparent text-slate-300 hover:bg-[#1c2029]'
                  } ${inst.suppressed ? 'opacity-45' : ''}`}
                >
                  <div className="flex min-w-0 items-center gap-2">
                    <Box className="h-3.5 w-3.5 shrink-0 text-blue-400" />
                    <span
                      className={`truncate text-[11px] font-medium ${
                        inst.suppressed ? 'line-through' : ''
                      }`}
                    >
                      {inst.name}
                    </span>
                    {inst.grounded && (
                      <span
                        title="Grounded (fixed)"
                        className="rounded bg-emerald-500/15 px-1 py-0.5 text-[9px] font-semibold text-emerald-300"
                      >
                        FIX
                      </span>
                    )}
                  </div>

                  <div className="flex shrink-0 items-center gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        toggleInstanceHidden(inst.id);
                      }}
                      title={inst.hidden ? 'Show part' : 'Hide part'}
                      className={`rounded p-0.5 cursor-pointer ${
                        inst.hidden
                          ? 'text-amber-400 hover:text-white'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      {inst.hidden ? (
                        <EyeOff className="h-3 w-3" />
                      ) : (
                        <Eye className="h-3 w-3" />
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        toggleInstanceTransparent(inst.id);
                      }}
                      title={
                        inst.transparent
                          ? 'Opaque mode'
                          : 'Ghost / Transparent'
                      }
                      className={`rounded p-0.5 cursor-pointer ${
                        inst.transparent
                          ? 'text-cyan-400 hover:text-white'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      <Layers className="h-3 w-3" />
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        isolateAssemblyInstance(inst.id);
                      }}
                      title="Isolate / Unisolate instance"
                      className="rounded p-0.5 text-slate-400 hover:text-sky-300 cursor-pointer"
                    >
                      <Maximize2 className="h-3 w-3" />
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        replicateAssemblyInstance(inst.id);
                      }}
                      title="Replicate (duplicate instance)"
                      className="rounded p-0.5 text-slate-400 hover:text-emerald-300 cursor-pointer"
                    >
                      <Copy className="h-3 w-3" />
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        toggleInstanceGrounded(inst.id);
                      }}
                      title={inst.grounded ? 'Unfix (allow move)' : 'Ground part'}
                      className={`rounded p-0.5 cursor-pointer ${
                        inst.grounded
                          ? 'text-emerald-400 hover:text-emerald-200'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      <Anchor className="h-3 w-3" />
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        toggleInstanceSuppressed(inst.id);
                      }}
                      title={inst.suppressed ? 'Unsuppress' : 'Suppress'}
                      className="rounded p-0.5 text-slate-400 hover:text-amber-300 cursor-pointer"
                    >
                      {inst.suppressed ? (
                        <PlayCircle className="h-3 w-3" />
                      ) : (
                        <PauseCircle className="h-3 w-3" />
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        deleteAssemblyInstance(inst.id);
                      }}
                      title="Delete instance"
                      className="rounded p-0.5 text-slate-400 hover:text-rose-400 cursor-pointer"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* Mates / Constraints */}
        <section>
          <div className="mb-1 flex items-center gap-1 px-1 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
            <ChevronRight className="h-3 w-3 rotate-90" />
            <span>Mates ({mates.length})</span>
          </div>

          {mates.length === 0 ? (
            <div className="rounded border border-dashed border-[#2a303c] px-3 py-3 text-center text-[11px] text-slate-500">
              No mates yet. Click <span className="text-slate-300">Coincident</span>,{' '}
              <span className="text-slate-300">Concentric</span>, or{' '}
              <span className="text-slate-300">Offset</span> above, or click a face.
            </div>
          ) : (
            <div className="space-y-1">
              {mates.map((mate) => {
                const isSelected =
                  selection?.kind === 'mate' && selection.mateId === mate.id;
                const diag = mateDiagnostics[mate.id];
                const ok = mate.suppressed || (diag?.satisfied ?? false);

                return (
                  <div
                    key={mate.id}
                    onClick={() =>
                      setAssemblySelection({ kind: 'mate', mateId: mate.id })
                    }
                    className={`group flex items-center justify-between rounded px-2 py-1.5 cursor-pointer transition-colors ${
                      isSelected
                        ? 'bg-blue-600/20 text-white border border-blue-500/40'
                        : 'border border-transparent text-slate-300 hover:bg-[#1c2029]'
                    } ${mate.suppressed ? 'opacity-45' : ''}`}
                  >
                    <div className="flex min-w-0 items-center gap-2">
                      <span
                        className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                          ok ? 'bg-emerald-400' : 'bg-amber-400'
                        }`}
                        title={
                          diag?.error ??
                          `Residual: ${(diag?.residualMm ?? 0).toFixed(3)} mm`
                        }
                      />
                      <Link2 className="h-3 w-3 shrink-0 text-slate-400" />
                      <span
                        className={`truncate text-[11px] font-medium ${
                          mate.suppressed ? 'line-through' : ''
                        }`}
                      >
                        {mate.name}
                      </span>
                      {mateBadge(mate.type)}
                    </div>

                    <div className="flex shrink-0 items-center gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity">
                      {(getMateTypeMeta(mate.type).supportsAngle ||
                        getMateTypeMeta(mate.type).supportsTravel) &&
                        mate.type !== 'fastened' && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              updateMateConstraint(mate.id, {
                                animate: !mate.animate,
                              });
                            }}
                            title={mate.animate ? 'Stop animation' : 'Animate mate'}
                            className={`rounded p-0.5 cursor-pointer ${
                              mate.animate
                                ? 'text-emerald-400'
                                : 'text-slate-400 hover:text-emerald-300'
                            }`}
                          >
                            {mate.animate ? (
                              <Square className="h-2.5 w-2.5 fill-current" />
                            ) : (
                              <Play className="h-3 w-3" />
                            )}
                          </button>
                        )}
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          toggleMateSuppressed(mate.id);
                        }}
                        title={mate.suppressed ? 'Unsuppress' : 'Suppress'}
                        className="rounded p-0.5 text-slate-400 hover:text-amber-300 cursor-pointer"
                      >
                        {mate.suppressed ? (
                          <PlayCircle className="h-3 w-3" />
                        ) : (
                          <PauseCircle className="h-3 w-3" />
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          deleteMateConstraint(mate.id);
                        }}
                        title="Delete mate"
                        className="rounded p-0.5 text-slate-400 hover:text-rose-400 cursor-pointer"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Groups */}
        {groups.length > 0 && (
          <section>
            <div className="mb-1 flex items-center gap-1 px-1 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
              <ChevronRight className="h-3 w-3 rotate-90" />
              <span>Groups ({groups.length})</span>
            </div>
            <div className="space-y-1">
              {groups.map((grp) => {
                const isSelected =
                  selection?.kind === 'group' && selection.groupId === grp.id;
                return (
                  <div
                    key={grp.id}
                    onClick={() =>
                      setAssemblySelection({ kind: 'group', groupId: grp.id })
                    }
                    className={`group flex items-center justify-between rounded px-2 py-1.5 cursor-pointer ${
                      isSelected
                        ? 'bg-blue-600/20 text-white border border-blue-500/40'
                        : 'border border-transparent text-slate-300 hover:bg-[#1c2029]'
                    } ${grp.suppressed ? 'opacity-45' : ''}`}
                  >
                    <div className="flex min-w-0 items-center gap-2">
                      <Lock className="h-3 w-3 shrink-0 text-amber-400" />
                      <span className="truncate text-[11px] font-medium">
                        {grp.name}
                      </span>
                      <span className="rounded bg-amber-500/15 px-1 text-[9px] text-amber-300">
                        {grp.instanceIds.length}
                      </span>
                    </div>
                    <div className="flex shrink-0 items-center gap-0.5 opacity-0 group-hover:opacity-100">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          toggleAssemblyGroupSuppressed(grp.id);
                        }}
                        className="rounded p-0.5 text-slate-400 hover:text-amber-300 cursor-pointer"
                      >
                        {grp.suppressed ? (
                          <PlayCircle className="h-3 w-3" />
                        ) : (
                          <PauseCircle className="h-3 w-3" />
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          deleteAssemblyGroup(grp.id);
                        }}
                        className="rounded p-0.5 text-slate-400 hover:text-rose-400 cursor-pointer"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {/* Assembly Patterns */}
        {patterns.length > 0 && (
          <section>
            <div className="mb-1 flex items-center gap-1 px-1 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
              <ChevronRight className="h-3 w-3 rotate-90" />
              <span>Patterns ({patterns.length})</span>
            </div>
            <div className="space-y-1">
              {patterns.map((pat) => {
                const isSelected =
                  selection?.kind === 'pattern' &&
                  selection.patternId === pat.id;
                return (
                  <div
                    key={pat.id}
                    onClick={() =>
                      setAssemblySelection({
                        kind: 'pattern',
                        patternId: pat.id,
                      })
                    }
                    className={`group flex items-center justify-between rounded px-2 py-1.5 cursor-pointer ${
                      isSelected
                        ? 'bg-blue-600/20 text-white border border-blue-500/40'
                        : 'border border-transparent text-slate-300 hover:bg-[#1c2029]'
                    } ${pat.suppressed ? 'opacity-45' : ''}`}
                  >
                    <div className="flex min-w-0 items-center gap-2">
                      <Copy className="h-3 w-3 shrink-0 text-sky-400" />
                      <span className="truncate text-[11px] font-medium">
                        {pat.name}
                      </span>
                      <span className="rounded bg-sky-500/15 px-1 text-[9px] text-sky-300">
                        {pat.count}×
                      </span>
                    </div>
                    <div className="flex shrink-0 items-center gap-0.5 opacity-0 group-hover:opacity-100">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          toggleAssemblyPatternSuppressed(pat.id);
                        }}
                        className="rounded p-0.5 text-slate-400 hover:text-amber-300 cursor-pointer"
                      >
                        {pat.suppressed ? (
                          <PlayCircle className="h-3 w-3" />
                        ) : (
                          <PauseCircle className="h-3 w-3" />
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          deleteAssemblyPattern(pat.id);
                        }}
                        className="rounded p-0.5 text-slate-400 hover:text-rose-400 cursor-pointer"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {/* Kinematic Assembly Relations */}
        {relations.length > 0 && (
          <section>
            <div className="mb-1 flex items-center gap-1 px-1 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
              <ChevronRight className="h-3 w-3 rotate-90" />
              <span>Relations ({relations.length})</span>
            </div>
            <div className="space-y-1">
              {relations.map((rel) => {
                const isSelected =
                  selection?.kind === 'relation' &&
                  selection.relationId === rel.id;
                return (
                  <div
                    key={rel.id}
                    onClick={() =>
                      setAssemblySelection({
                        kind: 'relation',
                        relationId: rel.id,
                      })
                    }
                    className={`group flex items-center justify-between rounded px-2 py-1.5 cursor-pointer ${
                      isSelected
                        ? 'bg-blue-600/20 text-white border border-blue-500/40'
                        : 'border border-transparent text-slate-300 hover:bg-[#1c2029]'
                    } ${rel.suppressed ? 'opacity-45' : ''}`}
                  >
                    <div className="flex min-w-0 items-center gap-2">
                      <GitBranch className="h-3 w-3 shrink-0 text-amber-400" />
                      <span className="truncate text-[11px] font-medium">
                        {rel.name}
                      </span>
                      <span className="rounded bg-amber-500/15 px-1 text-[9px] uppercase text-amber-300">
                        {rel.kind.replace('_', ' ')}
                      </span>
                    </div>
                    <div className="flex shrink-0 items-center gap-0.5 opacity-0 group-hover:opacity-100">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          updateAssemblyRelation(rel.id, {
                            suppressed: !rel.suppressed,
                          });
                        }}
                        className="rounded p-0.5 text-slate-400 hover:text-amber-300 cursor-pointer"
                      >
                        {rel.suppressed ? (
                          <PlayCircle className="h-3 w-3" />
                        ) : (
                          <PauseCircle className="h-3 w-3" />
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          deleteAssemblyRelation(rel.id);
                        }}
                        className="rounded p-0.5 text-slate-400 hover:text-rose-400 cursor-pointer"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {/* Mirrors */}
        {mirrors.length > 0 && (
          <section>
            <div className="mb-1 flex items-center gap-1 px-1 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
              <ChevronRight className="h-3 w-3 rotate-90" />
              <span>Mirrors ({mirrors.length})</span>
            </div>
            <div className="space-y-1">
              {mirrors.map((mir) => {
                const isSelected =
                  selection?.kind === 'mirror' && selection.mirrorId === mir.id;
                return (
                  <div
                    key={mir.id}
                    onClick={() =>
                      setAssemblySelection({
                        kind: 'mirror',
                        mirrorId: mir.id,
                      })
                    }
                    className={`group flex items-center justify-between rounded px-2 py-1.5 cursor-pointer ${
                      isSelected
                        ? 'bg-blue-600/20 text-white border border-blue-500/40'
                        : 'border border-transparent text-slate-300 hover:bg-[#1c2029]'
                    } ${mir.suppressed ? 'opacity-45' : ''}`}
                  >
                    <div className="flex min-w-0 items-center gap-2">
                      <Copy className="h-3 w-3 shrink-0 text-purple-400" />
                      <span className="truncate text-[11px] font-medium">
                        {mir.name}
                      </span>
                      <span className="rounded bg-purple-500/15 px-1 text-[9px] text-purple-300">
                        {mir.plane}
                      </span>
                    </div>
                    <div className="flex shrink-0 items-center gap-0.5 opacity-0 group-hover:opacity-100">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          toggleAssemblyMirrorSuppressed(mir.id);
                        }}
                        className="rounded p-0.5 text-slate-400 hover:text-amber-300 cursor-pointer"
                      >
                        {mir.suppressed ? (
                          <PlayCircle className="h-3 w-3" />
                        ) : (
                          <PauseCircle className="h-3 w-3" />
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          deleteAssemblyMirror(mir.id);
                        }}
                        className="rounded p-0.5 text-slate-400 hover:text-rose-400 cursor-pointer"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {/* Assembly Features */}
        {assemblyFeatures.length > 0 && (
          <section>
            <div className="mb-1 flex items-center gap-1 px-1 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
              <ChevronRight className="h-3 w-3 rotate-90" />
              <span>Assembly Features ({assemblyFeatures.length})</span>
            </div>
            <div className="space-y-1">
              {assemblyFeatures.map((af) => {
                const isSelected =
                  selection?.kind === 'asm-feature' &&
                  selection.featureId === af.id;
                return (
                  <div
                    key={af.id}
                    onClick={() =>
                      setAssemblySelection({
                        kind: 'asm-feature',
                        featureId: af.id,
                      })
                    }
                    className={`group flex items-center justify-between rounded px-2 py-1.5 cursor-pointer ${
                      isSelected
                        ? 'bg-blue-600/20 text-white border border-blue-500/40'
                        : 'border border-transparent text-slate-300 hover:bg-[#1c2029]'
                    } ${af.suppressed ? 'opacity-45' : ''}`}
                  >
                    <div className="flex min-w-0 items-center gap-2">
                      <Box className="h-3 w-3 shrink-0 text-rose-400" />
                      <span className="truncate text-[11px] font-medium">
                        {af.name}
                      </span>
                      <span className="rounded bg-rose-500/15 px-1 text-[9px] uppercase text-rose-300">
                        {af.kind}
                      </span>
                    </div>
                    <div className="flex shrink-0 items-center gap-0.5 opacity-0 group-hover:opacity-100">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          toggleAssemblyFeatureSuppressed(af.id);
                        }}
                        className="rounded p-0.5 text-slate-400 hover:text-amber-300 cursor-pointer"
                      >
                        {af.suppressed ? (
                          <PlayCircle className="h-3 w-3" />
                        ) : (
                          <PauseCircle className="h-3 w-3" />
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          deleteAssemblyFeature(af.id);
                        }}
                        className="rounded p-0.5 text-slate-400 hover:text-rose-400 cursor-pointer"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {/* Named Positions */}
        {namedPositions.length > 0 && (
          <section>
            <div className="mb-1 flex items-center gap-1 px-1 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
              <ChevronRight className="h-3 w-3 rotate-90" />
              <span>Named Positions ({namedPositions.length})</span>
            </div>
            <div className="space-y-1">
              {namedPositions.map((np) => (
                <button
                  key={np.id}
                  type="button"
                  onClick={() => applyNamedPosition(np.id)}
                  className="flex w-full items-center justify-between rounded border border-transparent bg-[#0f1115]/60 px-2 py-1 text-left text-[11px] text-slate-300 hover:border-emerald-500/40 hover:text-white cursor-pointer"
                >
                  <span className="truncate">{np.name}</span>
                  <Play className="h-2.5 w-2.5 shrink-0 text-emerald-400" />
                </button>
              ))}
            </div>
          </section>
        )}

        {/* Configurations */}
        {configurations.length > 0 && (
          <section>
            <div className="mb-1 flex items-center gap-1 px-1 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
              <ChevronRight className="h-3 w-3 rotate-90" />
              <span>Configurations ({configurations.length})</span>
            </div>
            <div className="space-y-1">
              {configurations.map((cfg) => (
                <button
                  key={cfg.id}
                  type="button"
                  onClick={() => applyAssemblyConfiguration(cfg.id)}
                  className={`flex w-full items-center justify-between rounded border px-2 py-1 text-left text-[11px] cursor-pointer ${
                    activeConfigurationId === cfg.id
                      ? 'border-sky-500/50 bg-sky-600/20 text-sky-200'
                      : 'border-transparent bg-[#0f1115]/60 text-slate-300 hover:border-sky-500/35 hover:text-white'
                  }`}
                >
                  <span className="truncate">{cfg.name}</span>
                  <Layers className="h-2.5 w-2.5 shrink-0 text-sky-400" />
                </button>
              ))}
            </div>
          </section>
        )}
      </div>
    </aside>
  );
}
