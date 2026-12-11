import { useRef, useState } from 'react';
import {
  Check,
  ChevronDown,
  Circle,
  Compass,
  Crosshair,
  Download,
  Hexagon,
  Magnet,
  Minus,
  MousePointer2,
  MoveHorizontal,
  Orbit,
  PenTool,
  RectangleHorizontal,
  Ruler,
  Scissors,
  Spline,
  Split,
  Square,
  Type,
  Waves,
  X,
} from 'lucide-react';
import { downloadSketchDXF } from '../../sketch/dxfExport';
import { getOriginPlaneFrame } from '../../sketch/planeMath';
import { useCadStore } from '../../store/useCadStore';
import type { SketchFeature, SketchTool } from '../../types/cad';
import type { SketchHudState } from './SketchCanvas3D';

interface SketchToolbarOverlayProps {
  hud: SketchHudState | null;
}

interface SketchToolDef {
  id: SketchTool;
  label: string;
  shortcut?: string;
  icon: typeof MousePointer2;
  hint: string;
}

const TOOL_GROUPS: Array<{
  groupId: string;
  items: SketchToolDef[];
}> = [
  {
    groupId: 'select',
    items: [
      {
        id: 'select',
        label: 'Select',
        shortcut: 'V',
        icon: MousePointer2,
        hint: 'Click to select or drag centers/endpoints directly',
      },
    ],
  },
  {
    groupId: 'dimension',
    items: [
      {
        id: 'dimension',
        label: 'Smart Dim',
        shortcut: 'D',
        icon: Ruler,
        hint: 'Click 1 entity for size, or click 2 entities / Origin for Dist / ΔX / ΔY positioning',
      },
    ],
  },
  {
    groupId: 'line',
    items: [
      {
        id: 'line',
        label: 'Line',
        shortcut: 'L',
        icon: Minus,
        hint: 'Click points; click start point to close loop, Esc/Right-click to finish',
      },
      {
        id: 'midpoint-line',
        label: 'Midpoint Line',
        icon: Minus,
        hint: 'Click center point, then endpoint to draw symmetric midpoint line',
      },
    ],
  },
  {
    groupId: 'rectangle',
    items: [
      {
        id: 'rectangle',
        label: 'Center Rect',
        shortcut: 'R',
        icon: Square,
        hint: 'Click center, then corner (or two corners)',
      },
      {
        id: 'corner-rectangle',
        label: 'Corner Rect',
        shortcut: 'G',
        icon: Square,
        hint: 'Click two opposite corners of axis-aligned rectangle',
      },
      {
        id: 'aligned-rectangle',
        label: 'Aligned Rect',
        icon: Square,
        hint: 'Click first corner, edge direction point, then width point',
      },
    ],
  },
  {
    groupId: 'circle',
    items: [
      {
        id: 'circle',
        label: 'Circle',
        shortcut: 'C',
        icon: Circle,
        hint: 'Click center, then radius point',
      },
      {
        id: 'circle-3pt',
        label: '3-Pt Circle',
        icon: Circle,
        hint: 'Click 3 points on circle circumference',
      },
      {
        id: 'ellipse',
        label: 'Ellipse',
        shortcut: 'E',
        icon: Orbit,
        hint: 'Click center, then corner point defining RX and RY',
      },
    ],
  },
  {
    groupId: 'arc',
    items: [
      {
        id: 'arc',
        label: '3-Pt Arc',
        shortcut: 'A',
        icon: Spline,
        hint: 'Click start point, end point, then arc mid-point',
      },
      {
        id: 'tangent-arc',
        label: 'Tangent Arc',
        icon: Spline,
        hint: 'Click start (auto-tangent to nearest endpoint), then end point',
      },
      {
        id: 'center-arc',
        label: 'Center Arc',
        icon: Spline,
        hint: 'Click arc center, start point, then end point',
      },
      {
        id: 'elliptical-arc',
        label: 'Elliptical Arc',
        icon: Orbit,
        hint: 'Click center, then corner point defining semi-axes of elliptical arc',
      },
      {
        id: 'conic',
        label: 'Conic',
        icon: Spline,
        hint: 'Click start, end, and apex point (rho = 0.5 parabolic)',
      },
    ],
  },
  {
    groupId: 'polygon',
    items: [
      {
        id: 'polygon',
        label: 'Polygon',
        shortcut: 'P',
        icon: Hexagon,
        hint: 'Inscribed polygon: click center, then vertex radius',
      },
      {
        id: 'circumscribed-polygon',
        label: 'Circ Poly',
        icon: Hexagon,
        hint: 'Circumscribed polygon: click center, then flat midpoint radius',
      },
    ],
  },
  {
    groupId: 'slot',
    items: [
      {
        id: 'slot',
        label: 'Slot',
        shortcut: 'S',
        icon: RectangleHorizontal,
        hint: 'Click start center and end center of capsule slot',
      },
    ],
  },
  {
    groupId: 'spline',
    items: [
      {
        id: 'spline',
        label: 'Spline',
        shortcut: 'B',
        icon: Waves,
        hint: 'Click points; click start point to close or right-click to finish',
      },
      {
        id: 'bezier',
        label: 'Bezier',
        icon: PenTool,
        hint: 'Click control points; right-click or click start to finish Bezier',
      },
    ],
  },
  {
    groupId: 'modify',
    items: [
      {
        id: 'trim',
        label: 'Trim',
        shortcut: 'M',
        icon: Scissors,
        hint: 'Click a line segment to cut it between its neighbouring intersections',
      },
      {
        id: 'extend',
        label: 'Extend',
        shortcut: 'X',
        icon: MoveHorizontal,
        hint: 'Click near a line end to extend it to the next line/circle',
      },
      {
        id: 'split',
        label: 'Split',
        icon: Split,
        hint: 'Click a line/arc/circle to split it in two at its midpoint',
      },
    ],
  },
  {
    groupId: 'point',
    items: [
      {
        id: 'point',
        label: 'Point',
        icon: Crosshair,
        hint: 'Click anywhere on sketch plane to place reference point',
      },
    ],
  },
  {
    groupId: 'text',
    items: [
      {
        id: 'text',
        label: 'Text',
        icon: Type,
        hint: 'Click two box corners to place profile text',
      },
    ],
  },
];

const ALL_TOOLS: SketchToolDef[] = TOOL_GROUPS.flatMap((g) => g.items);

export function SketchToolbarOverlay({ hud }: SketchToolbarOverlayProps) {
  const [openMenuGroup, setOpenMenuGroup] = useState<string | null>(null);
  const [opSizeMm, setOpSizeMm] = useState(3);
  const [moveStepMm, setMoveStepMm] = useState(5);
  const [rotStepDeg, setRotStepDeg] = useState(15);
  const pickingSketchPlane = useCadStore((s) => s.pickingSketchPlane);
  const cancelSketchPicking = useCadStore((s) => s.cancelSketchPicking);
  const activeSketchId = useCadStore((s) => s.activeSketchId);
  const features = useCadStore((s) => s.history.present.features);
  const sketchTool = useCadStore((s) => s.sketchTool);
  const setSketchTool = useCadStore((s) => s.setSketchTool);
  const selectedSketchEntityId = useCadStore((s) => s.selectedSketchEntityId);
  const selectedSketchEntityIds = useCadStore((s) => s.selectedSketchEntityIds);
  const sketchGridSnap = useCadStore((s) => s.sketchGridSnap);
  const toggleSketchGridSnap = useCadStore((s) => s.toggleSketchGridSnap);
  const showSketchConstraints = useCadStore((s) => s.showSketchConstraints);
  const toggleShowSketchConstraints = useCadStore(
    (s) => s.toggleShowSketchConstraints,
  );
  const showSketchExpressions = useCadStore((s) => s.showSketchExpressions);
  const toggleShowSketchExpressions = useCadStore(
    (s) => s.toggleShowSketchExpressions,
  );
  const intersectBodyIntoSketch = useCadStore(
    (s) => s.intersectBodyIntoSketch,
  );
  const addSketchImageOverlay = useCadStore((s) => s.addSketchImageOverlay);
  const imgInputRef = useRef<HTMLInputElement | null>(null);
  const exitSketchEdit = useCadStore((s) => s.exitSketchEdit);
  const alignCameraToPlane = useCadStore((s) => s.alignCameraToPlane);
  const resolvedSketchFrames = useCadStore((s) => s.resolvedSketchFrames);
  const constructionPlanes = useCadStore((s) => s.constructionPlanes);
  const runSketchConstraint = useCadStore((s) => s.runSketchConstraint);
  const runMultiSketchConstraint = useCadStore(
    (s) => s.runMultiSketchConstraint,
  );
  const offsetSketchEntity = useCadStore((s) => s.offsetSketchEntity);
  const mirrorSketchEntity = useCadStore((s) => s.mirrorSketchEntity);
  const patternSketchEntity = useCadStore((s) => s.patternSketchEntity);
  const updateSketchEntity = useCadStore((s) => s.updateSketchEntity);
  const insertSplineControlPoint = useCadStore(
    (s) => s.insertSplineControlPoint,
  );
  const cornerBetweenSketchLines = useCadStore(
    (s) => s.cornerBetweenSketchLines,
  );
  const transformSketchSelection = useCadStore(
    (s) => s.transformSketchSelection,
  );
  const useBodyEdgesInSketch = useCadStore((s) => s.useBodyEdgesInSketch);
  const importDxfIntoSketch = useCadStore((s) => s.importDxfIntoSketch);
  const runAdvancedSketchConstraint = useCadStore(
    (s) => s.runAdvancedSketchConstraint,
  );
  const dxfInputRef = useRef<HTMLInputElement | null>(null);

  if (pickingSketchPlane) {
    return (
      <div className="pointer-events-none absolute top-3 left-1/2 z-30 -translate-x-1/2">
        <div className="pointer-events-auto flex items-center gap-3 rounded-lg border border-sky-500/45 bg-[#15181e]/95 px-4 py-2 text-xs shadow-xl backdrop-blur-sm">
          <span className="h-2 w-2 rounded-full bg-sky-400 animate-pulse" />
          <span className="text-slate-200">
            Select an <strong className="text-sky-300">Origin Plane</strong>{' '}
            (XY, XZ, YZ) or any{' '}
            <strong className="text-sky-300">planar face</strong> to create a 2D
            sketch
          </span>
          <button
            type="button"
            onClick={cancelSketchPicking}
            className="flex items-center gap-1 rounded border border-[#2a303c] bg-[#1c2029] px-2 py-1 text-[11px] text-slate-300 hover:text-white cursor-pointer"
          >
            <X className="h-3 w-3" />
            <span>Cancel</span>
          </button>
        </div>
      </div>
    );
  }

  if (!activeSketchId) return null;

  const activeSketch = features.find(
    (f): f is SketchFeature => f.id === activeSketchId && f.type === 'sketch',
  );
  if (!activeSketch) return null;

  const frame =
    resolvedSketchFrames[activeSketch.id] ??
    (activeSketch.plane.kind === 'origin'
      ? getOriginPlaneFrame(activeSketch.plane.planeId)
      : activeSketch.plane.kind === 'plane-feature'
        ? (constructionPlanes.find(
            (p) =>
              p.featureId ===
              (activeSketch.plane as { planeFeatureId: string }).planeFeatureId,
          )?.frame ?? activeSketch.plane.fallbackFrame)
        : activeSketch.plane.fallbackFrame);

  const selectedEntity = selectedSketchEntityId
    ? activeSketch.entities.find((e) => e.id === selectedSketchEntityId) ?? null
    : null;

  const activeToolInfo = ALL_TOOLS.find((t) => t.id === sketchTool);

  return (
    <>
      {/* Top Floating Sketch Toolbar */}
      <div className="pointer-events-none absolute top-3 left-1/2 z-30 -translate-x-1/2 max-w-[94vw]">
        <div className="pointer-events-auto flex flex-wrap items-center justify-center gap-1 rounded-lg border border-sky-500/40 bg-[#15181e]/95 px-2.5 py-1.5 text-xs shadow-xl backdrop-blur-sm">
          <span className="rounded bg-sky-500/15 px-2 py-0.5 text-[11px] font-semibold text-sky-300 whitespace-nowrap">
            {activeSketch.name}
          </span>

          <div className="mx-1 h-4 w-px bg-[#2a303c]" />

          {TOOL_GROUPS.map((group) => {
            const activeItem =
              group.items.find((t) => t.id === sketchTool) ?? group.items[0];
            const Icon = activeItem.icon;
            const active = group.items.some((t) => t.id === sketchTool);
            const isDim = activeItem.id === 'dimension';
            const hasMenu = group.items.length > 1;
            const isMenuOpen = openMenuGroup === group.groupId;

            return (
              <div key={group.groupId} className="relative flex items-center">
                <button
                  type="button"
                  onClick={() => {
                    setSketchTool(activeItem.id);
                    setOpenMenuGroup(null);
                  }}
                  title={
                    activeItem.shortcut
                      ? `${activeItem.hint} (${activeItem.shortcut})`
                      : activeItem.hint
                  }
                  className={`flex items-center gap-1 px-2 py-1 text-[11px] font-medium cursor-pointer transition-colors whitespace-nowrap ${
                    hasMenu ? 'rounded-l' : 'rounded'
                  } ${
                    active
                      ? isDim
                        ? 'bg-pink-600/30 text-pink-100 border border-pink-400/60'
                        : 'bg-sky-600/30 text-white border border-sky-400/50'
                      : 'border border-transparent text-slate-300 hover:bg-[#1c2029] hover:text-white'
                  }`}
                >
                  <Icon
                    className={`h-3.5 w-3.5 ${isDim ? 'text-pink-400' : ''}`}
                  />
                  <span>{activeItem.label}</span>
                </button>
                {hasMenu && (
                  <button
                    type="button"
                    onClick={() =>
                      setOpenMenuGroup(isMenuOpen ? null : group.groupId)
                    }
                    title={`Choose ${group.groupId} variant`}
                    className={`rounded-r border-y border-r px-0.5 py-1.5 text-slate-400 hover:bg-[#1c2029] hover:text-white cursor-pointer ${
                      active
                        ? 'border-sky-400/50 bg-sky-600/20 text-sky-200'
                        : 'border-transparent'
                    }`}
                  >
                    <ChevronDown className="h-3 w-3" />
                  </button>
                )}
                {hasMenu && isMenuOpen && (
                  <div className="absolute top-full left-0 z-50 mt-1 min-w-[165px] rounded-md border border-[#2a303c] bg-[#15181e] py-1 shadow-2xl">
                    {group.items.map((item) => {
                      const ItemIcon = item.icon;
                      const itemSelected = sketchTool === item.id;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => {
                            setSketchTool(item.id);
                            setOpenMenuGroup(null);
                          }}
                          title={item.hint}
                          className={`flex w-full items-center justify-between gap-2 px-2.5 py-1.5 text-left text-[11px] cursor-pointer ${
                            itemSelected
                              ? 'bg-sky-600/25 text-white'
                              : 'text-slate-300 hover:bg-[#1c2029] hover:text-white'
                          }`}
                        >
                          <span className="flex items-center gap-1.5">
                            <ItemIcon className="h-3.5 w-3.5 text-sky-400" />
                            <span>{item.label}</span>
                          </span>
                          {item.shortcut && (
                            <kbd className="rounded bg-[#0d1016] px-1 py-0.5 text-[9px] text-slate-400">
                              {item.shortcut}
                            </kbd>
                          )}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}

          {selectedEntity && (
            <>
              <div className="mx-1 h-4 w-px bg-[#2a303c]" />
              {selectedEntity.kind === 'line' && (
                <>
                  <button
                    type="button"
                    onClick={() =>
                      runSketchConstraint(
                        activeSketch.id,
                        'horizontal',
                        selectedEntity.id,
                      )
                    }
                    title="Constrain selected line Horizontal"
                    className="rounded border border-[#2a303c] bg-[#1c2029] px-1.5 py-1 text-[10px] text-slate-300 hover:border-sky-500/40 hover:text-white cursor-pointer"
                  >
                    Horiz
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      runSketchConstraint(
                        activeSketch.id,
                        'vertical',
                        selectedEntity.id,
                      )
                    }
                    title="Constrain selected line Vertical"
                    className="rounded border border-[#2a303c] bg-[#1c2029] px-1.5 py-1 text-[10px] text-slate-300 hover:border-sky-500/40 hover:text-white cursor-pointer"
                  >
                    Vert
                  </button>
                </>
              )}
              {(selectedEntity.kind === 'spline' ||
                selectedEntity.kind === 'bezier') && (
                <button
                  type="button"
                  onClick={() =>
                    insertSplineControlPoint(activeSketch.id, selectedEntity.id)
                  }
                  title="Insert a new Spline/Bezier control point along curve midpoint"
                  className="rounded border border-sky-500/40 bg-sky-500/15 px-1.5 py-1 text-[10px] text-sky-200 hover:bg-sky-500/30 cursor-pointer whitespace-nowrap"
                >
                  +CtrlPt
                </button>
              )}
              <button
                type="button"
                onClick={() =>
                  updateSketchEntity(activeSketch.id, selectedEntity.id, {
                    construction: !selectedEntity.construction,
                  })
                }
                title="Toggle Construction Geometry (Dashed)"
                className={`rounded border px-1.5 py-1 text-[10px] cursor-pointer ${
                  selectedEntity.construction
                    ? 'border-amber-500/50 bg-amber-500/15 text-amber-300'
                    : 'border-[#2a303c] bg-[#1c2029] text-slate-300 hover:text-white'
                }`}
              >
                Const
              </button>
              <input
                type="number"
                min={0.5}
                max={100}
                step={0.5}
                value={opSizeMm}
                onChange={(e) =>
                  setOpSizeMm(Math.max(0.5, parseFloat(e.target.value) || 0.5))
                }
                title="Offset / Fillet / Chamfer size (mm)"
                className="w-11 rounded border border-[#2a303c] bg-[#0f1115] px-1 py-0.5 text-right text-[10px] text-slate-100 tabular-nums"
              />
              <button
                type="button"
                onClick={() =>
                  offsetSketchEntity(activeSketch.id, selectedEntity.id, opSizeMm)
                }
                title={`Offset selected 2D entity by +${opSizeMm} mm`}
                className="rounded border border-[#2a303c] bg-[#1c2029] px-1.5 py-1 text-[10px] text-slate-300 hover:border-cyan-500/40 hover:text-white cursor-pointer"
              >
                Off+{opSizeMm}
              </button>
              <button
                type="button"
                onClick={() =>
                  mirrorSketchEntity(activeSketch.id, selectedEntity.id, 'U')
                }
                title="Mirror across local U axis"
                className="rounded border border-[#2a303c] bg-[#1c2029] px-1.5 py-1 text-[10px] text-slate-300 hover:border-purple-500/40 hover:text-white cursor-pointer"
              >
                MirU
              </button>
              <button
                type="button"
                onClick={() =>
                  mirrorSketchEntity(activeSketch.id, selectedEntity.id, 'V')
                }
                title="Mirror across local V axis"
                className="rounded border border-[#2a303c] bg-[#1c2029] px-1.5 py-1 text-[10px] text-slate-300 hover:border-purple-500/40 hover:text-white cursor-pointer"
              >
                MirV
              </button>
              <button
                type="button"
                onClick={() =>
                  patternSketchEntity(
                    activeSketch.id,
                    selectedEntity.id,
                    'linear',
                    3,
                    20,
                  )
                }
                title="Linear Pattern 3× (+20 mm along U)"
                className="rounded border border-[#2a303c] bg-[#1c2029] px-1.5 py-1 text-[10px] text-slate-300 hover:border-emerald-500/40 hover:text-white cursor-pointer"
              >
                Pat×3
              </button>
            </>
          )}

          {selectedSketchEntityIds.length >= 2 && (
            <>
              <div className="mx-1 h-4 w-px bg-[#2a303c]" />
              {(['parallel', 'perpendicular', 'equal', 'coincident'] as const).map(
                (ctype) => (
                  <button
                    key={ctype}
                    type="button"
                    onClick={() =>
                      runMultiSketchConstraint(
                        activeSketch.id,
                        ctype,
                        selectedSketchEntityIds.slice(0, 2),
                      )
                    }
                    title={`Solve 2-entity constraint: ${ctype}`}
                    className="rounded border border-emerald-500/40 bg-emerald-600/20 px-1.5 py-1 text-[10px] capitalize text-emerald-200 hover:bg-emerald-600/35 cursor-pointer"
                  >
                    {ctype.slice(0, 4)}
                  </button>
                ),
              )}
            </>
          )}

          {selectedSketchEntityIds.length >= 2 && (
            <>
              <div className="mx-1 h-4 w-px bg-[#2a303c]" />
              {(
                [
                  'concentric',
                  'tangent',
                  'midpoint',
                  'normal',
                  'symmetric',
                  'pierce',
                  'equal_curvature',
                ] as const
              ).map((ctype) => (
                <button
                  key={ctype}
                  type="button"
                  onClick={() =>
                    runAdvancedSketchConstraint(
                      activeSketch.id,
                      ctype,
                      selectedSketchEntityIds.slice(0, ctype === 'symmetric' ? 3 : 2),
                    )
                  }
                  title={`Constraint ${ctype} (select entities in order)`}
                  className="rounded border border-teal-500/40 bg-teal-600/20 px-1.5 py-1 text-[10px] capitalize text-teal-200 hover:bg-teal-600/35 cursor-pointer"
                >
                  {ctype.slice(0, 4)}
                </button>
              ))}
              <button
                type="button"
                onClick={() =>
                  cornerBetweenSketchLines(activeSketch.id, 'fillet', opSizeMm)
                }
                title={`Sketch Fillet R${opSizeMm} between the 2 selected lines`}
                className="rounded border border-violet-500/40 bg-violet-600/20 px-1.5 py-1 text-[10px] text-violet-200 hover:bg-violet-600/35 cursor-pointer"
              >
                Fil R{opSizeMm}
              </button>
              <button
                type="button"
                onClick={() =>
                  cornerBetweenSketchLines(activeSketch.id, 'chamfer', opSizeMm)
                }
                title={`Sketch Chamfer ${opSizeMm} mm between the 2 selected lines`}
                className="rounded border border-violet-500/40 bg-violet-600/20 px-1.5 py-1 text-[10px] text-violet-200 hover:bg-violet-600/35 cursor-pointer"
              >
                Cham {opSizeMm}
              </button>
            </>
          )}

          {selectedSketchEntityIds.length >= 1 && (
            <>
              <button
                type="button"
                onClick={() =>
                  runAdvancedSketchConstraint(
                    activeSketch.id,
                    'fix',
                    selectedSketchEntityIds,
                  )
                }
                title="Fix selected entities in place"
                className="rounded border border-teal-500/40 bg-teal-600/20 px-1.5 py-1 text-[10px] text-teal-200 hover:bg-teal-600/35 cursor-pointer"
              >
                Fix
              </button>
              <button
                type="button"
                onClick={() =>
                  runAdvancedSketchConstraint(
                    activeSketch.id,
                    'curvature',
                    selectedSketchEntityIds.slice(0, 1),
                  )
                }
                title="Apply curvature constraint to selected circle"
                className="rounded border border-teal-500/40 bg-teal-600/20 px-1.5 py-1 text-[10px] text-teal-200 hover:bg-teal-600/35 cursor-pointer"
              >
                Curv
              </button>
              <input
                type="number"
                step={1}
                value={moveStepMm}
                onChange={(e) => setMoveStepMm(parseFloat(e.target.value) || 0)}
                title="2D Transform U move step (mm)"
                className="w-10 rounded border border-[#2a303c] bg-[#0f1115] px-1 py-0.5 text-right text-[10px] text-slate-100 tabular-nums"
              />
              <button
                type="button"
                onClick={() =>
                  transformSketchSelection(activeSketch.id, moveStepMm, 0, 0)
                }
                title={`Transform 2D: move selection +${moveStepMm} mm along U`}
                className="rounded border border-[#2a303c] bg-[#1c2029] px-1.5 py-1 text-[10px] text-slate-300 hover:text-white cursor-pointer"
              >
                Mov+{moveStepMm}
              </button>
              <input
                type="number"
                step={5}
                value={rotStepDeg}
                onChange={(e) => setRotStepDeg(parseFloat(e.target.value) || 0)}
                title="2D Transform rotation step (deg)"
                className="w-10 rounded border border-[#2a303c] bg-[#0f1115] px-1 py-0.5 text-right text-[10px] text-slate-100 tabular-nums"
              />
              <button
                type="button"
                onClick={() =>
                  transformSketchSelection(activeSketch.id, 0, 0, rotStepDeg)
                }
                title={`Transform 2D: rotate selection ${rotStepDeg}° about its centroid`}
                className="rounded border border-[#2a303c] bg-[#1c2029] px-1.5 py-1 text-[10px] text-slate-300 hover:text-white cursor-pointer"
              >
                Rot{rotStepDeg}°
              </button>
            </>
          )}

          <div className="mx-1 h-4 w-px bg-[#2a303c]" />

          <button
            type="button"
            onClick={() => useBodyEdgesInSketch(activeSketch.id)}
            title="Use (U): project the selected B-Rep edges into this sketch"
            className="rounded border border-[#2a303c] bg-[#1c2029] px-2 py-1 text-[11px] text-slate-300 hover:text-white cursor-pointer"
          >
            Use
          </button>
          <button
            type="button"
            onClick={() => intersectBodyIntoSketch(activeSketch.id)}
            title="Intersection: slice active 3D solid with this sketch plane"
            className="rounded border border-[#2a303c] bg-[#1c2029] px-2 py-1 text-[11px] text-slate-300 hover:text-white cursor-pointer"
          >
            Intersect
          </button>
          <button
            type="button"
            onClick={() => dxfInputRef.current?.click()}
            title="Insert DXF geometry into this sketch"
            className="rounded border border-[#2a303c] bg-[#1c2029] px-2 py-1 text-[11px] text-slate-300 hover:text-white cursor-pointer"
          >
            Insert DXF
          </button>
          <button
            type="button"
            onClick={() => imgInputRef.current?.click()}
            title="Insert calibrated reference image on sketch plane"
            className="rounded border border-[#2a303c] bg-[#1c2029] px-2 py-1 text-[11px] text-slate-300 hover:text-white cursor-pointer"
          >
            Img
          </button>
          <input
            ref={imgInputRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) {
                const reader = new FileReader();
                reader.onload = () => {
                  if (typeof reader.result === 'string') {
                    addSketchImageOverlay(activeSketch.id, {
                      id: `img-${Date.now()}`,
                      name: file.name,
                      dataUrl: reader.result,
                      cx: 0,
                      cy: 0,
                      width: 60,
                      height: 45,
                      opacity: 0.65,
                    });
                  }
                };
                reader.readAsDataURL(file);
              }
              e.target.value = '';
            }}
          />
          <button
            type="button"
            onClick={toggleShowSketchConstraints}
            title="Show constraints badges in 2D sketch viewport"
            className={`rounded border px-1.5 py-1 text-[10px] cursor-pointer ${
              showSketchConstraints
                ? 'border-teal-500/50 bg-teal-500/15 text-teal-200'
                : 'border-[#2a303c] bg-[#1c2029] text-slate-400'
            }`}
          >
            Constr
          </button>
          <button
            type="button"
            onClick={toggleShowSketchExpressions}
            title="Show dimension formula expressions"
            className={`rounded border px-1.5 py-1 text-[10px] cursor-pointer ${
              showSketchExpressions
                ? 'border-pink-500/50 bg-pink-500/15 text-pink-200'
                : 'border-[#2a303c] bg-[#1c2029] text-slate-400'
            }`}
          >
            Expr
          </button>
          <input
            ref={dxfInputRef}
            type="file"
            accept=".dxf"
            className="hidden"
            onChange={async (e) => {
              const file = e.target.files?.[0];
              if (file) importDxfIntoSketch(activeSketch.id, await file.text());
              e.target.value = '';
            }}
          />

          <div className="mx-1 h-4 w-px bg-[#2a303c]" />

          <button
            type="button"
            onClick={toggleSketchGridSnap}
            title="Toggle 2.5 mm grid snap"
            className={`flex items-center gap-1 rounded border px-2 py-1 text-[11px] cursor-pointer transition-colors ${
              sketchGridSnap
                ? 'border-amber-500/40 bg-amber-500/15 text-amber-300'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            <Magnet className="h-3 w-3" />
            <span>Snap</span>
          </button>

          <button
            type="button"
            onClick={() => alignCameraToPlane(frame)}
            title="Align camera normal to sketch plane"
            className="flex items-center gap-1 rounded border border-[#2a303c] bg-[#1c2029] px-2 py-1 text-[11px] text-slate-300 hover:text-white cursor-pointer whitespace-nowrap"
          >
            <Compass className="h-3 w-3 text-sky-400" />
            <span>Look At</span>
          </button>

          <button
            type="button"
            onClick={() => downloadSketchDXF(activeSketch)}
            disabled={activeSketch.entities.length === 0}
            title="Export active 2D sketch as .DXF"
            className="flex items-center gap-1 rounded border border-[#2a303c] bg-[#1c2029] px-2 py-1 text-[11px] text-slate-300 hover:text-white disabled:opacity-40 cursor-pointer"
          >
            <Download className="h-3 w-3" />
            <span>DXF</span>
          </button>

          <div className="mx-1 h-4 w-px bg-[#2a303c]" />

          <button
            type="button"
            onClick={exitSketchEdit}
            className="flex items-center gap-1 rounded border border-emerald-500/50 bg-emerald-600/25 px-2.5 py-1 text-[11px] font-semibold text-emerald-200 hover:bg-emerald-600/40 cursor-pointer transition-colors whitespace-nowrap"
          >
            <Check className="h-3.5 w-3.5" />
            <span>Finish Sketch</span>
          </button>
        </div>
      </div>

      {/* Bottom Live Coordinate & Dimension Readout */}
      <div className="pointer-events-none absolute bottom-3 left-1/2 z-30 -translate-x-1/2">
        <div className="flex items-center gap-3 rounded-md border border-[#2a303c] bg-[#15181e]/90 px-3 py-1 text-[11px] text-slate-300 backdrop-blur-sm tabular-nums shadow">
          {hud ? (
            <>
              <span>
                U: <strong className="text-white">{hud.u.toFixed(1)}</strong>{' '}
                mm
              </span>
              <span>
                V: <strong className="text-white">{hud.v.toFixed(1)}</strong>{' '}
                mm
              </span>
              <span className="rounded bg-[#1c2029] px-1.5 py-0.5 text-[10px] uppercase text-slate-400">
                {hud.snapKind}
              </span>
              {hud.dimensionText ? (
                <span className="font-medium text-amber-300">
                  {hud.dimensionText}
                </span>
              ) : (
                sketchTool === 'dimension' && (
                  <span className="font-medium text-pink-300">
                    Smart Dim active: click 1 entity for size, or click 2 entities / Origin (0,0) for distance
                  </span>
                )
              )}
            </>
          ) : (
            <span className="text-slate-400">{activeToolInfo?.hint}</span>
          )}
        </div>
      </div>
    </>
  );
}
