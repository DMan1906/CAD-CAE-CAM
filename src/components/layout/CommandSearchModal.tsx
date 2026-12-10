import { Search, Sparkles, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useCadStore } from '../../store/useCadStore';

interface CommandItem {
  id: string;
  label: string;
  category: string;
  keywords: string;
  mode: 'part' | 'assembly' | 'any';
  run: () => void;
}

export function CommandSearchModal({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const [query, setQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const studioMode = useCadStore((s) => s.studioMode);
  const setStudioMode = useCadStore((s) => s.setStudioMode);
  const startSketchPicking = useCadStore((s) => s.startSketchPicking);
  const addBox = useCadStore((s) => s.addBox);
  const addCylinder = useCadStore((s) => s.addCylinder);
  const addExtrudeFromSketch = useCadStore((s) => s.addExtrudeFromSketch);
  const addCutFromSketch = useCadStore((s) => s.addCutFromSketch);
  const addRevolveFromSketch = useCadStore((s) => s.addRevolveFromSketch);
  const addLoft = useCadStore((s) => s.addLoft);
  const addSweep = useCadStore((s) => s.addSweep);
  const addRib = useCadStore((s) => s.addRib);
  const addHelix = useCadStore((s) => s.addHelix);
  const addOffsetPlane = useCadStore((s) => s.addOffsetPlane);
  const addFillet = useCadStore((s) => s.addFillet);
  const addChamfer = useCadStore((s) => s.addChamfer);
  const addShell = useCadStore((s) => s.addShell);
  const addDraft = useCadStore((s) => s.addDraft);
  const addBodyDraft = useCadStore((s) => s.addBodyDraft);
  const addHole = useCadStore((s) => s.addHole);
  const addExternalThread = useCadStore((s) => s.addExternalThread);
  const addThicken = useCadStore((s) => s.addThicken);
  const addEnclose = useCadStore((s) => s.addEnclose);
  const addMoveFace = useCadStore((s) => s.addMoveFace);
  const addSplit = useCadStore((s) => s.addSplit);
  const addTransform = useCadStore((s) => s.addTransform);
  const addLinearPattern = useCadStore((s) => s.addLinearPattern);
  const addCircularPattern = useCadStore((s) => s.addCircularPattern);
  const addCurvePattern = useCadStore((s) => s.addCurvePattern);
  const addMirror = useCadStore((s) => s.addMirror);
  const addBoolean = useCadStore((s) => s.addBoolean);
  const addDeletePart = useCadStore((s) => s.addDeletePart);
  const addCompositePart = useCadStore((s) => s.addCompositePart);
  const addSurface = useCadStore((s) => s.addSurface);
  const addFaceBlend = useCadStore((s) => s.addFaceBlend);
  const addWrap = useCadStore((s) => s.addWrap);
  const addDecal = useCadStore((s) => s.addDecal);
  const addModifyFillet = useCadStore((s) => s.addModifyFillet);
  const addDeleteFace = useCadStore((s) => s.addDeleteFace);
  const addReplaceFace = useCadStore((s) => s.addReplaceFace);
  const addCurve3D = useCadStore((s) => s.addCurve3D);
  const addDerived = useCadStore((s) => s.addDerived);
  const addTagProfile = useCadStore((s) => s.addTagProfile);
  const addMateConnector = useCadStore((s) => s.addMateConnector);
  const addQueryVariable = useCadStore((s) => s.addQueryVariable);
  const addFrame = useCadStore((s) => s.addFrame);
  const addSheetMetal = useCadStore((s) => s.addSheetMetal);
  const addSpurGear = useCadStore((s) => s.addSpurGear);
  const addFillPattern = useCadStore((s) => s.addFillPattern);
  const addCustomScript = useCadStore((s) => s.addCustomScript);
  const startMateCreation = useCadStore((s) => s.startMateCreation);
  const addAssemblyRelation = useCadStore((s) => s.addAssemblyRelation);
  const runInterferenceCheck = useCadStore((s) => s.runInterferenceCheck);
  const toggleSectionView = useCadStore((s) => s.toggleSectionView);
  const toggleMeasureTool = useCadStore((s) => s.toggleMeasureTool);

  const commands = useMemo<CommandItem[]>(
    () => [
      { id: 'sketch', label: 'Sketch (2D)', category: 'Sketch', keywords: 'line rect circle spline', mode: 'part', run: startSketchPicking },
      { id: 'extrude', label: 'Extrude Solid', category: 'Create', keywords: 'pad boss depth draft twist', mode: 'part', run: () => addExtrudeFromSketch() },
      { id: 'cut', label: 'Extrude Cut', category: 'Create', keywords: 'pocket remove through', mode: 'part', run: () => addCutFromSketch() },
      { id: 'revolve', label: 'Revolve', category: 'Create', keywords: 'lathe spin turn axis', mode: 'part', run: () => addRevolveFromSketch() },
      { id: 'sweep', label: 'Sweep', category: 'Create', keywords: 'pipe path frenet', mode: 'part', run: addSweep },
      { id: 'loft', label: 'Loft', category: 'Create', keywords: 'blend sections ruled', mode: 'part', run: addLoft },
      { id: 'thicken', label: 'Thicken Face', category: 'Create', keywords: 'offset solid symmetric', mode: 'part', run: addThicken },
      { id: 'enclose', label: 'Enclose', category: 'Create', keywords: 'intersect volume close', mode: 'part', run: addEnclose },
      { id: 'rib', label: 'Rib (Structural)', category: 'Create', keywords: 'web stiffener', mode: 'part', run: () => addRib() },
      { id: 'helix', label: 'Helix / Spiral Solid', category: 'Create', keywords: 'coil spring wire', mode: 'part', run: addHelix },
      { id: 'external-thread', label: 'External Thread', category: 'Create', keywords: 'bolt screw metric iso pitch', mode: 'part', run: addExternalThread },
      { id: 'box', label: 'Primitive Box', category: 'Create', keywords: 'cube block', mode: 'part', run: addBox },
      { id: 'cylinder', label: 'Primitive Cylinder', category: 'Create', keywords: 'rod shaft pin', mode: 'part', run: addCylinder },
      { id: 'plane', label: 'Construction / Offset Plane', category: 'Reference', keywords: 'datum angle tilt', mode: 'part', run: () => addOffsetPlane() },
      { id: 'mate-conn', label: 'Part Studio Mate Connector', category: 'Reference', keywords: 'origin triad datum coord', mode: 'part', run: addMateConnector },
      { id: 'query-var', label: 'Query Variable (Measure B-Rep)', category: 'Variables', keywords: 'volume area bbox expression', mode: 'part', run: addQueryVariable },
      { id: 'surf-offset', label: 'Offset Surface', category: 'Surface', keywords: 'face shell surface', mode: 'part', run: () => addSurface('offset') },
      { id: 'surf-ruled', label: 'Ruled Surface', category: 'Surface', keywords: 'loft ruled sheets', mode: 'part', run: () => addSurface('ruled') },
      { id: 'surf-fill', label: 'Fill Surface', category: 'Surface', keywords: 'patch close sketch boundary', mode: 'part', run: () => addSurface('fill') },
      { id: 'surf-boundary', label: 'Boundary Surface', category: 'Surface', keywords: 'smooth loft boundary', mode: 'part', run: () => addSurface('boundary') },
      { id: 'surf-move-bnd', label: 'Move Boundary Surface', category: 'Surface', keywords: 'extend trim surface edge', mode: 'part', run: () => addSurface('move-boundary') },
      { id: 'surf-mutual-trim', label: 'Mutual Trim Surface', category: 'Surface', keywords: 'intersect cut surfaces', mode: 'part', run: () => addSurface('mutual-trim') },
      { id: 'surf-constrained', label: 'Constrained Surface', category: 'Surface', keywords: 'patch guide point surface', mode: 'part', run: () => addSurface('constrained') },
      { id: 'face-blend', label: 'Face Blend', category: 'Modify', keywords: 'fillet blend two faces', mode: 'part', run: addFaceBlend },
      { id: 'wrap', label: 'Wrap Sketch on Cylinder', category: 'Create', keywords: 'emboss wrap cylinder', mode: 'part', run: addWrap },
      { id: 'decal', label: 'Decal Label on Face', category: 'Modify', keywords: 'sticker image label texture', mode: 'part', run: addDecal },
      { id: 'modify-fillet', label: 'Modify Fillet', category: 'Modify', keywords: 'edit resize remove fillet', mode: 'part', run: addModifyFillet },
      { id: 'delete-face', label: 'Delete Face', category: 'Modify', keywords: 'defeature heal remove face', mode: 'part', run: addDeleteFace },
      { id: 'replace-face', label: 'Replace Face', category: 'Modify', keywords: 'trim extend face to plane', mode: 'part', run: addReplaceFace },
      { id: 'c3d-spline', label: '3D Fit Spline', category: '3D Curve', keywords: 'bspline 3d path tube', mode: 'part', run: () => addCurve3D('fit-spline') },
      { id: 'c3d-bridge', label: 'Bridging Curve 3D', category: '3D Curve', keywords: 'bezier blend 3d', mode: 'part', run: () => addCurve3D('bridging') },
      { id: 'c3d-route', label: 'Routing Curve 3D', category: '3D Curve', keywords: 'cable pipe polyline 3d', mode: 'part', run: () => addCurve3D('routing') },
      { id: 'c3d-proj', label: 'Projected Curve 3D', category: '3D Curve', keywords: 'cylinder wrap project curve', mode: 'part', run: () => addCurve3D('projected') },
      { id: 'c3d-comp', label: 'Composite Curve 3D', category: '3D Curve', keywords: 'join edges wire', mode: 'part', run: () => addCurve3D('composite') },
      { id: 'c3d-int', label: 'Intersection Curve 3D', category: '3D Curve', keywords: 'slice contour intersect', mode: 'part', run: () => addCurve3D('intersection') },
      { id: 'c3d-trim', label: 'Trim Curve 3D', category: '3D Curve', keywords: 'shorten split curve', mode: 'part', run: () => addCurve3D('trim') },
      { id: 'c3d-off', label: 'Offset Curve 3D', category: '3D Curve', keywords: 'parallel curve 3d', mode: 'part', run: () => addCurve3D('offset') },
      { id: 'c3d-isoc', label: 'Isocline Curve 3D', category: '3D Curve', keywords: 'slope draft curve', mode: 'part', run: () => addCurve3D('isocline') },
      { id: 'c3d-isop', label: 'Isoparametric Curve 3D', category: '3D Curve', keywords: 'uv surface curve', mode: 'part', run: () => addCurve3D('isoparametric') },
      { id: 'c3d-edit', label: 'Edit Curve 3D', category: '3D Curve', keywords: 'tweak spline control', mode: 'part', run: () => addCurve3D('edit-curve') },
      { id: 'derived', label: 'Derived Part', category: 'Reference', keywords: 'insert link library part', mode: 'part', run: addDerived },
      { id: 'tag-prof', label: 'Tag Structural Profile', category: 'Frames', keywords: 'beam tube metadata', mode: 'part', run: addTagProfile },
      { id: 'frame', label: 'Structural Frame / Weldment', category: 'Frames', keywords: 'tube pipe beam channel angle gusset cap', mode: 'part', run: addFrame },
      { id: 'sheet-metal', label: 'Sheet Metal Model (+ Flange/Hem/Tab)', category: 'Sheet Metal', keywords: 'bend k-factor corner break flat pattern', mode: 'part', run: addSheetMetal },
      { id: 'spur-gear', label: 'Spur Gear (Involute Teeth)', category: 'Custom', keywords: 'tooth teeth module pitch bore gear', mode: 'part', run: addSpurGear },
      { id: 'fill-pattern', label: 'Fill Pattern (Hex / Grid / Staggered)', category: 'Custom', keywords: 'honeycomb perforation holes lattice', mode: 'part', run: addFillPattern },
      { id: 'custom-script', label: 'Custom Feature Generator', category: 'Custom', keywords: 'featurescript torus cone prism shell', mode: 'part', run: addCustomScript },
      { id: 'fillet', label: 'Fillet Edges', category: 'Modify', keywords: 'round radius', mode: 'part', run: addFillet },
      { id: 'chamfer', label: 'Chamfer Edges', category: 'Modify', keywords: 'bevel corner', mode: 'part', run: addChamfer },
      { id: 'draft', label: 'Draft Faces', category: 'Modify', keywords: 'taper mold angle', mode: 'part', run: addDraft },
      { id: 'body-draft', label: 'Body Draft (Parting Plane)', category: 'Modify', keywords: 'both sides mold split', mode: 'part', run: addBodyDraft },
      { id: 'shell', label: 'Shell (Hollow)', category: 'Modify', keywords: 'wall thin outward', mode: 'part', run: addShell },
      { id: 'hole', label: 'Engineering Hole', category: 'Modify', keywords: 'drill counterbore countersunk', mode: 'part', run: addHole },
      { id: 'move-face', label: 'Move / Offset Face', category: 'Modify', keywords: 'direct edit push pull', mode: 'part', run: addMoveFace },
      { id: 'split', label: 'Split Part', category: 'Modify', keywords: 'slice cut plane', mode: 'part', run: addSplit },
      { id: 'transform', label: 'Transform / Copy Body', category: 'Modify', keywords: 'translate rotate scale', mode: 'part', run: addTransform },
      { id: 'delete-part', label: 'Delete Part', category: 'Multi-Body', keywords: 'remove body', mode: 'part', run: addDeletePart },
      { id: 'composite-part', label: 'Composite Part', category: 'Multi-Body', keywords: 'group compound bodies', mode: 'part', run: addCompositePart },
      { id: 'linear-pattern', label: 'Linear Pattern', category: 'Pattern', keywords: 'array grid 1d 2d', mode: 'part', run: addLinearPattern },
      { id: 'circular-pattern', label: 'Circular Pattern', category: 'Pattern', keywords: 'radial polar array', mode: 'part', run: addCircularPattern },
      { id: 'curve-pattern', label: 'Curve Pattern', category: 'Pattern', keywords: 'path follow align', mode: 'part', run: addCurvePattern },
      { id: 'mirror', label: 'Mirror Body', category: 'Pattern', keywords: 'symmetry reflect', mode: 'part', run: addMirror },
      { id: 'bool-union', label: 'Boolean Union', category: 'Multi-Body', keywords: 'combine merge add', mode: 'part', run: () => addBoolean('union') },
      { id: 'bool-cut', label: 'Boolean Subtract', category: 'Multi-Body', keywords: 'difference cut', mode: 'part', run: () => addBoolean('cut') },
      { id: 'bool-int', label: 'Boolean Intersect', category: 'Multi-Body', keywords: 'common', mode: 'part', run: () => addBoolean('intersect') },
      { id: 'asm-fastened', label: 'Fastened Mate', category: 'Assembly', keywords: '0 dof lock rigid', mode: 'assembly', run: () => startMateCreation('fastened') },
      { id: 'asm-revolute', label: 'Revolute Mate', category: 'Assembly', keywords: 'hinge spin rot', mode: 'assembly', run: () => startMateCreation('revolute') },
      { id: 'asm-slider', label: 'Slider Mate', category: 'Assembly', keywords: 'linear translation', mode: 'assembly', run: () => startMateCreation('slider') },
      { id: 'asm-rel', label: 'Assembly Relation (Gear / Rack)', category: 'Assembly', keywords: 'screw linear couple', mode: 'assembly', run: () => addAssemblyRelation('gear') },
      { id: 'asm-interf', label: 'Check B-Rep Interference', category: 'Assembly', keywords: 'clash collision overlap', mode: 'assembly', run: () => void runInterferenceCheck() },
      { id: 'section', label: 'Toggle Section View', category: 'Inspect', keywords: 'slice clip plane', mode: 'any', run: toggleSectionView },
      { id: 'measure', label: 'Toggle Measure Tool', category: 'Inspect', keywords: 'distance angle diameter', mode: 'any', run: toggleMeasureTool },
    ],
    [
      startSketchPicking,
      addExtrudeFromSketch,
      addCutFromSketch,
      addRevolveFromSketch,
      addSweep,
      addLoft,
      addThicken,
      addEnclose,
      addRib,
      addHelix,
      addExternalThread,
      addBox,
      addCylinder,
      addOffsetPlane,
      addFillet,
      addChamfer,
      addDraft,
      addBodyDraft,
      addShell,
      addHole,
      addMoveFace,
      addSplit,
      addTransform,
      addDeletePart,
      addCompositePart,
      addSurface,
      addCurve3D,
      addMateConnector,
      addQueryVariable,
      addFrame,
      addSheetMetal,
      addSpurGear,
      addFillPattern,
      addCustomScript,
      addLinearPattern,
      addCircularPattern,
      addCurvePattern,
      addMirror,
      addBoolean,
      startMateCreation,
      addAssemblyRelation,
      runInterferenceCheck,
      toggleSectionView,
      toggleMeasureTool,
    ],
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return commands.filter((c) => {
      if (!q) return c.mode === 'any' || c.mode === studioMode;
      return (
        c.label.toLowerCase().includes(q) ||
        c.category.toLowerCase().includes(q) ||
        c.keywords.toLowerCase().includes(q)
      );
    });
  }, [commands, query, studioMode]);

  useEffect(() => {
    if (open) {
      setQuery('');
      setSelectedIndex(0);
      setTimeout(() => inputRef.current?.focus(), 20);
    }
  }, [open]);

  if (!open) return null;

  const execute = (item: CommandItem) => {
    if (item.mode !== 'any' && item.mode !== studioMode) {
      setStudioMode(item.mode);
    }
    item.run();
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/65 pt-20 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg overflow-hidden rounded-xl border border-[#2a303c] bg-[#15181e] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-2 border-b border-[#2a303c] px-3.5 py-2.5">
          <Search className="h-4 w-4 text-cyan-400" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setSelectedIndex(0);
            }}
            onKeyDown={(e) => {
              if (e.key === 'ArrowDown') {
                e.preventDefault();
                setSelectedIndex((i) => Math.min(filtered.length - 1, i + 1));
              } else if (e.key === 'ArrowUp') {
                e.preventDefault();
                setSelectedIndex((i) => Math.max(0, i - 1));
              } else if (e.key === 'Enter' && filtered[selectedIndex]) {
                e.preventDefault();
                execute(filtered[selectedIndex]);
              } else if (e.key === 'Escape') {
                onClose();
              }
            }}
            placeholder="Search Onshape tools... (Extrude, Thicken, Thread, Curve Pattern, Frame...)"
            className="flex-1 bg-transparent text-xs text-slate-100 placeholder-slate-500 outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            className="rounded p-1 text-slate-400 hover:text-white cursor-pointer"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="max-h-80 overflow-y-auto p-1.5">
          {filtered.length === 0 ? (
            <div className="px-3 py-6 text-center text-xs text-slate-500">
              No matching tool found.
            </div>
          ) : (
            filtered.map((cmd, idx) => (
              <button
                key={cmd.id}
                type="button"
                onClick={() => execute(cmd)}
                className={`flex w-full items-center justify-between rounded-md px-3 py-2 text-left text-xs cursor-pointer transition-colors ${
                  idx === selectedIndex
                    ? 'bg-cyan-600/25 text-white border border-cyan-500/40'
                    : 'border border-transparent text-slate-300 hover:bg-[#1c2029]'
                }`}
              >
                <span className="flex items-center gap-2 font-medium">
                  <Sparkles className="h-3 w-3 text-cyan-400" />
                  {cmd.label}
                </span>
                <span className="rounded bg-[#0f1115] px-1.5 py-0.5 text-[10px] text-slate-400">
                  {cmd.category}
                </span>
              </button>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
