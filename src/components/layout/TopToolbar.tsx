import {
  AlertTriangle,
  Box,
  Boxes,
  ChevronDown,
  CircleDot,
  Combine,
  Copy,
  Cylinder,
  Download,
  Expand,
  Eye,
  EyeOff,
  FlipHorizontal2,
  FunctionSquare,
  GitBranch,
  Grid2x2,
  Layers,
  Link2,
  Lock,
  Maximize2,
  MinusSquare,
  Move3d,
  PackageOpen,
  PencilRuler,
  Plus,
  Redo2,
  RotateCw,
  Ruler,
  Scissors,
  Search,
  Slice,
  Sliders,
  Sparkles,
  Spline,
  Split,
  Square,
  Table2,
  Undo2,
  Upload,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { expandAssemblyPatterns } from '../../assembly/mateSolver';
import {
  LIBRARY_PART_CATALOG,
  ONSHAPE_MATE_META,
} from '../../assembly/types';
import { cadClient } from '../../kernel/cadClient';
import { downloadSketchDXF } from '../../sketch/dxfExport';
import { useCadStore } from '../../store/useCadStore';

const EMPTY_LIST: never[] = [];
import { DEMO_PRESETS } from '../../utils/demoPresets';
import type {
  DisplayMode,
  ExportFormat,
  SketchFeature,
} from '../../types/cad';
import { CapabilitiesModal } from './CapabilitiesModal';
import { CommandSearchModal } from './CommandSearchModal';
import { DrawingStudioModal } from '../panels/DrawingStudioModal';
import { RenderStudioModal } from '../panels/RenderStudioModal';

export function TopToolbar() {
  const studioMode = useCadStore((s) => s.studioMode);
  const setStudioMode = useCadStore((s) => s.setStudioMode);
  const workspaceTabs = useCadStore((s) => s.workspaceTabs);
  const partStudioMeshesById = useCadStore((s) => s.partStudioMeshesById);
  const features = useCadStore((s) => s.history.present.features);
  const globalVariablesCount = useCadStore(
    (s) => s.history.present.globalVariables.length,
  );
  const selection = useCadStore((s) => s.selection);
  const showParametersPanel = useCadStore((s) => s.showParametersPanel);
  const toggleParametersPanel = useCadStore((s) => s.toggleParametersPanel);
  const bodies = useCadStore((s) => s.bodies);
  const activeSketchId = useCadStore((s) => s.activeSketchId);
  const pickingSketchPlane = useCadStore((s) => s.pickingSketchPlane);

  const addBox = useCadStore((s) => s.addBox);
  const addCylinder = useCadStore((s) => s.addCylinder);
  const addFillet = useCadStore((s) => s.addFillet);
  const addChamfer = useCadStore((s) => s.addChamfer);
  const startSketchPicking = useCadStore((s) => s.startSketchPicking);
  const createSketchOnOriginPlane = useCadStore(
    (s) => s.createSketchOnOriginPlane,
  );
  const createSketchOnFace = useCadStore((s) => s.createSketchOnFace);
  const createSketchOnPlaneFeature = useCadStore(
    (s) => s.createSketchOnPlaneFeature,
  );
  const addOffsetPlane = useCadStore((s) => s.addOffsetPlane);
  const addExtrudeFromSketch = useCadStore((s) => s.addExtrudeFromSketch);
  const addCutFromSketch = useCadStore((s) => s.addCutFromSketch);
  const addRevolveFromSketch = useCadStore((s) => s.addRevolveFromSketch);
  const addLoft = useCadStore((s) => s.addLoft);
  const addSweep = useCadStore((s) => s.addSweep);
  const addShell = useCadStore((s) => s.addShell);
  const addDraft = useCadStore((s) => s.addDraft);
  const addHole = useCadStore((s) => s.addHole);
  const addLinearPattern = useCadStore((s) => s.addLinearPattern);
  const addCircularPattern = useCadStore((s) => s.addCircularPattern);
  const addMirror = useCadStore((s) => s.addMirror);
  const addBoolean = useCadStore((s) => s.addBoolean);
  const addSplit = useCadStore((s) => s.addSplit);
  const addTransform = useCadStore((s) => s.addTransform);
  const addRib = useCadStore((s) => s.addRib);
  const addMoveFace = useCadStore((s) => s.addMoveFace);
  const addHelix = useCadStore((s) => s.addHelix);
  const addImportedBody = useCadStore((s) => s.addImportedBody);
  const addThicken = useCadStore((s) => s.addThicken);
  const addEnclose = useCadStore((s) => s.addEnclose);
  const addBodyDraft = useCadStore((s) => s.addBodyDraft);
  const addExternalThread = useCadStore((s) => s.addExternalThread);
  const addCurvePattern = useCadStore((s) => s.addCurvePattern);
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
  const loadDemoPreset = useCadStore((s) => s.loadDemoPreset);
  const importInputRef = useRef<HTMLInputElement | null>(null);
  const [importingCad, setImportingCad] = useState(false);
  const [showCapabilities, setShowCapabilities] = useState(false);
  const [showCommandSearch, setShowCommandSearch] = useState(false);
  const [showDrawings, setShowDrawings] = useState(false);
  const [showRenderStudio, setShowRenderStudio] = useState(false);

  const [openMenu, setOpenMenu] = useState<
    'solid' | 'modify' | 'pattern' | 'mate' | 'asm-pattern' | 'demos' | null
  >(null);

  const assemblyInstances = useCadStore((s) => s.assembly.instances);
  const assemblyPatterns = useCadStore((s) => s.assembly.patterns);
  const rawAssemblyMirrors = useCadStore((s) => s.assembly.mirrors);
  const assemblyMirrors = rawAssemblyMirrors ?? EMPTY_LIST;
  const explodeConfig = useCadStore((s) => s.assembly.explode);
  const showBomPanel = useCadStore((s) => s.showBomPanel);
  const solvedAssemblyTransforms = useCadStore(
    (s) => s.solvedAssemblyTransforms,
  );
  const libraryMeshes = useCadStore((s) => s.libraryMeshes);
  const mateCreator = useCadStore((s) => s.mateCreator);
  const insertAssemblyInstance = useCadStore((s) => s.insertAssemblyInstance);
  const startMateCreation = useCadStore((s) => s.startMateCreation);
  const addAssemblyGroup = useCadStore((s) => s.addAssemblyGroup);
  const addAssemblyPattern = useCadStore((s) => s.addAssemblyPattern);
  const addAssemblyMirror = useCadStore((s) => s.addAssemblyMirror);
  const assemblyTransformMode = useCadStore((s) => s.assemblyTransformMode);
  const setAssemblyTransformMode = useCadStore(
    (s) => s.setAssemblyTransformMode,
  );
  const inContextAssemblyPreview = useCadStore(
    (s) => s.inContextAssemblyPreview,
  );
  const toggleInContextAssemblyPreview = useCadStore(
    (s) => s.toggleInContextAssemblyPreview,
  );
  const addAssemblyRelation = useCadStore((s) => s.addAssemblyRelation);
  const runInterferenceCheck = useCadStore((s) => s.runInterferenceCheck);
  const checkingInterference = useCadStore((s) => s.checkingInterference);
  const interferencePairsCount = useCadStore((s) => s.interferencePairs.length);
  const toggleExplodeView = useCadStore((s) => s.toggleExplodeView);
  const setExplodeConfig = useCadStore((s) => s.setExplodeConfig);
  const toggleBomPanel = useCadStore((s) => s.toggleBomPanel);
  const sectionViewEnabled = useCadStore((s) => s.sectionView.enabled);
  const toggleSectionView = useCadStore((s) => s.toggleSectionView);
  const measureToolActive = useCadStore((s) => s.measureTool.active);
  const toggleMeasureTool = useCadStore((s) => s.toggleMeasureTool);

  const undo = useCadStore((s) => s.undo);
  const redo = useCadStore((s) => s.redo);
  const canUndo = useCadStore((s) => s.history.past.length > 0);
  const canRedo = useCadStore((s) => s.history.future.length > 0);

  const displayMode = useCadStore((s) => s.displayMode);
  const setDisplayMode = useCadStore((s) => s.setDisplayMode);
  const showOriginPlanes = useCadStore((s) => s.showOriginPlanes);
  const toggleAllOriginPlanes = useCadStore((s) => s.toggleAllOriginPlanes);
  const triggerCameraCommand = useCadStore((s) => s.triggerCameraCommand);

  const kernelStatus = useCadStore((s) => s.kernelStatus);
  const lastRegenMs = useCadStore((s) => s.lastRegenMs);
  const exportingFormat = useCadStore((s) => s.exportingFormat);
  const setExportingFormat = useCadStore((s) => s.setExportingFormat);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.altKey && e.key === '/') || ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k')) {
        e.preventDefault();
        setShowCommandSearch((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const availableSketches = features.filter(
    (f): f is SketchFeature => f.type === 'sketch' && !f.suppressed,
  );

  const activeOrSelectedSketch: SketchFeature | null = (() => {
    if (activeSketchId) {
      return (
        features.find(
          (f): f is SketchFeature =>
            f.id === activeSketchId && f.type === 'sketch',
        ) ?? null
      );
    }
    if (selection?.kind === 'feature') {
      const selId = selection.featureId;
      const feat = features.find((f) => f.id === selId);
      if (feat?.type === 'sketch') return feat;
    }
    return availableSketches.length > 0
      ? availableSketches[availableSketches.length - 1]
      : null;
  })();

  const handleStartSketch = () => {
    if (studioMode !== 'part') return;
    if (selection?.kind === 'plane') {
      createSketchOnOriginPlane(selection.planeId);
      return;
    }
    if (selection?.kind === 'feature') {
      const feat = features.find((f) => f.id === selection.featureId);
      if (feat?.type === 'plane') {
        createSketchOnPlaneFeature(feat.id);
        return;
      }
    }
    if (selection?.kind === 'face') {
      const selBodyId = selection.bodyId;
      const body = bodies.find((b) => b.id === selBodyId);
      const faceInfo = body?.faceInfos[selection.faceIndex];
      if (faceInfo?.isPlanar && faceInfo.frame) {
        createSketchOnFace(selBodyId, selection.faceIndex, faceInfo.frame);
        return;
      }
    }
    startSketchPicking();
  };

  const activeAssemblyInstances = assemblyInstances.filter((i) => !i.suppressed);

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    e.target.value = '';
    if (files.length === 0) return;
    setImportingCad(true);
    try {
      for (const file of files) {
        const lower = file.name.toLowerCase();
        const format: ExportFormat = lower.endsWith('.stl') ? 'stl' : 'step';
        const importId = `imp-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`;
        const buffer = await file.arrayBuffer();
        await cadClient.importCadFile(importId, file.name, format, buffer);
        addImportedBody(importId, file.name, format);
      }
    } catch (err) {
      console.error('Failed to import CAD file(s):', err);
    } finally {
      setImportingCad(false);
    }
  };

  const handleExport = async (format: ExportFormat) => {
    if (exportingFormat) return;
    const ext = format === 'step' ? 'step' : 'stl';

    if (studioMode === 'assembly') {
      const expanded = expandAssemblyPatterns(
        assemblyInstances,
        assemblyPatterns,
        solvedAssemblyTransforms,
        assemblyMirrors,
      );
      if (expanded.length === 0) return;
      setExportingFormat(format);
      try {
        await cadClient.exportAssembly(
          format,
          `assembly-1.${ext}`,
          expanded.map((item) => ({
            name: item.displayName,
            partId: item.sourceInstance.partId,
            color:
              item.sourceInstance.color ??
              (partStudioMeshesById[item.sourceInstance.partId]?.[0]?.color ??
                libraryMeshes[item.sourceInstance.partId]?.color ??
                bodies[0]?.color ??
                '#8fa3bf'),
            transform: item.transform,
          })),
        );
      } catch (err) {
        console.error(`Failed to export assembly ${format.toUpperCase()}:`, err);
      } finally {
        setExportingFormat(null);
      }
      return;
    }

    if (bodies.length === 0) return;
    setExportingFormat(format);
    try {
      await cadClient.exportModel(format, `part-studio-1.${ext}`);
    } catch (err) {
      console.error(`Failed to export ${format.toUpperCase()}:`, err);
    } finally {
      setExportingFormat(null);
    }
  };

  const displayOptions: Array<{ id: DisplayMode; label: string }> = [
    { id: 'shaded-edges', label: 'Shaded + Edges' },
    { id: 'shaded', label: 'Shaded' },
    { id: 'wireframe', label: 'Wireframe' },
  ];

  return (
    <>
      <header className="flex h-11 shrink-0 items-center justify-between border-b border-[#2a303c] bg-[#15181e] px-3 text-xs">
      {/* Left: Brand & Studio Mode Switcher */}
      <div className="flex items-center gap-2.5">
        <div className="flex items-center gap-2 pr-1">
          <div className="flex h-6 w-6 items-center justify-center rounded bg-blue-600/20 text-blue-400 border border-blue-500/30">
            <Boxes className="h-3.5 w-3.5" />
          </div>
          <span className="font-semibold tracking-tight text-slate-100">
            VektorCAD
          </span>
        </div>

        <div className="flex items-center rounded-md border border-[#2a303c] bg-[#0f1115] p-0.5">
          <button
            type="button"
            onClick={() => setStudioMode('part')}
            className={`rounded px-2 py-1 text-[11px] font-medium transition-colors cursor-pointer ${
              studioMode === 'part'
                ? 'bg-[#222834] text-white shadow-sm'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            Part Studio 1
          </button>
          <button
            type="button"
            onClick={() => setStudioMode('assembly')}
            className={`rounded px-2 py-1 text-[11px] font-medium transition-colors cursor-pointer ${
              studioMode === 'assembly'
                ? 'bg-[#222834] text-white shadow-sm'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            Assembly 1
          </button>
        </div>

        {/* Interactive Demo Presets Dropdown & Onshape Capabilities Modal */}
        <div className="relative flex items-center gap-1">
          <button
            type="button"
            onClick={() =>
              setOpenMenu((m) => (m === 'demos' ? null : 'demos'))
            }
            title="Load Interactive Onshape Showcase Presets"
            className={`flex items-center gap-1 rounded border px-2 py-1 text-[11px] font-medium cursor-pointer transition-colors ${
              openMenu === 'demos'
                ? 'border-cyan-400/60 bg-cyan-600/20 text-cyan-200'
                : 'border-[#2a303c] bg-[#1c2029] text-slate-200 hover:border-cyan-500/50 hover:text-white'
            }`}
          >
            <Sparkles className="h-3 w-3 text-cyan-400" />
            <span>Demos</span>
            <ChevronDown className="h-3 w-3 text-slate-400" />
          </button>
          {openMenu === 'demos' && (
            <div
              onMouseLeave={() => setOpenMenu(null)}
              className="absolute left-0 top-full z-50 mt-1 w-64 rounded-md border border-[#2a303c] bg-[#15181e] p-1 shadow-xl"
            >
              {DEMO_PRESETS.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => {
                    loadDemoPreset(p.id);
                    setOpenMenu(null);
                  }}
                  className="flex w-full flex-col rounded px-2.5 py-1.5 text-left hover:bg-[#1c2029] cursor-pointer"
                >
                  <span className="text-[11px] font-medium text-slate-100">
                    {p.name}
                  </span>
                  <span className="text-[9px] text-slate-400">{p.subtitle}</span>
                </button>
              ))}
            </div>
          )}

          <button
            type="button"
            onClick={() => setShowCapabilities(true)}
            title="Open Onshape Capabilities Checklist & Status"
            className="flex items-center gap-1 rounded border border-[#2a303c] bg-[#1c2029] px-2 py-1 text-[11px] font-medium text-emerald-300 hover:border-emerald-500/50 hover:text-white cursor-pointer transition-colors"
          >
            <Table2 className="h-3 w-3" />
            <span className="hidden lg:inline">Checklist</span>
          </button>

          <button
            type="button"
            onClick={() => setShowCommandSearch(true)}
            title="Search all CAD tools (Alt+/ or Ctrl+K)"
            className="flex items-center gap-1 rounded border border-[#2a303c] bg-[#0f1115] px-2 py-1 text-[11px] text-slate-400 hover:border-cyan-500/50 hover:text-slate-100 cursor-pointer transition-colors"
          >
            <Search className="h-3 w-3 text-cyan-400" />
            <span className="hidden xl:inline">Search…</span>
            <kbd className="hidden 2xl:inline rounded bg-[#1c2029] px-1 text-[9px] text-slate-500">
              Alt+/
            </kbd>
          </button>
        </div>

        <div className="h-5 w-px bg-[#2a303c]" />

        {/* Undo / Redo */}
        <div className="flex items-center gap-0.5">
          <button
            type="button"
            onClick={undo}
            disabled={!canUndo}
            title="Undo (Ctrl+Z)"
            className="flex h-7 w-7 items-center justify-center rounded border border-transparent text-slate-300 hover:border-[#2a303c] hover:bg-[#1c2029] disabled:opacity-35 disabled:pointer-events-none cursor-pointer"
          >
            <Undo2 className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={redo}
            disabled={!canRedo}
            title="Redo (Ctrl+Shift+Z)"
            className="flex h-7 w-7 items-center justify-center rounded border border-transparent text-slate-300 hover:border-[#2a303c] hover:bg-[#1c2029] disabled:opacity-35 disabled:pointer-events-none cursor-pointer"
          >
            <Redo2 className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Center: Studio-Specific Modeling / Assembly Tools */}
      {studioMode === 'part' ? (
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={handleStartSketch}
            title="Create a 2D Sketch on an Origin Plane or planar face"
            className={`flex items-center gap-1 rounded border px-2 py-1 text-[11px] font-medium cursor-pointer transition-colors ${
              pickingSketchPlane || activeSketchId
                ? 'border-sky-400/60 bg-sky-600/25 text-sky-200'
                : 'border-[#2a303c] bg-[#1c2029] text-slate-200 hover:border-sky-500/50 hover:bg-sky-600/15 hover:text-white'
            }`}
          >
            <PencilRuler className="h-3.5 w-3.5 text-sky-400" />
            <span>Sketch</span>
          </button>
          <button
            type="button"
            onClick={() => addExtrudeFromSketch()}
            disabled={availableSketches.length === 0}
            title={
              availableSketches.length === 0
                ? 'Create a Sketch first'
                : 'Extrude active or selected Sketch into 3D'
            }
            className="flex items-center gap-1 rounded border border-[#2a303c] bg-[#1c2029] px-2 py-1 text-[11px] font-medium text-slate-200 hover:border-indigo-500/50 hover:bg-indigo-600/15 hover:text-white disabled:opacity-40 disabled:pointer-events-none cursor-pointer transition-colors"
          >
            <Layers className="h-3.5 w-3.5 text-indigo-400" />
            <span>Extrude</span>
          </button>
          <button
            type="button"
            onClick={() => addCutFromSketch()}
            disabled={availableSketches.length === 0}
            title={
              availableSketches.length === 0
                ? 'Create a Sketch first'
                : 'Extrude Cut active or selected Sketch from solid'
            }
            className="flex items-center gap-1 rounded border border-[#2a303c] bg-[#1c2029] px-2 py-1 text-[11px] font-medium text-slate-200 hover:border-rose-500/50 hover:bg-rose-600/15 hover:text-white disabled:opacity-40 disabled:pointer-events-none cursor-pointer transition-colors"
          >
            <MinusSquare className="h-3.5 w-3.5 text-rose-400" />
            <span>Cut</span>
          </button>

          <div className="mx-0.5 h-5 w-px bg-[#2a303c]" />

          <button
            type="button"
            onClick={addFillet}
            disabled={bodies.length === 0}
            title="Add Fillet to selected edges, face edges, or top edges"
            className="flex items-center gap-1 rounded border border-[#2a303c] bg-[#1c2029] px-2 py-1 text-[11px] font-medium text-slate-200 hover:border-amber-500/50 hover:bg-amber-600/15 hover:text-white disabled:opacity-40 disabled:pointer-events-none cursor-pointer transition-colors"
          >
            <Sparkles className="h-3.5 w-3.5 text-amber-400" />
            <span>Fillet</span>
          </button>
          <button
            type="button"
            onClick={addChamfer}
            disabled={bodies.length === 0}
            title="Add Chamfer to selected edges, face edges, or top edges"
            className="flex items-center gap-1 rounded border border-[#2a303c] bg-[#1c2029] px-2 py-1 text-[11px] font-medium text-slate-200 hover:border-orange-500/50 hover:bg-orange-600/15 hover:text-white disabled:opacity-40 disabled:pointer-events-none cursor-pointer transition-colors"
          >
            <Scissors className="h-3.5 w-3.5 text-orange-400" />
            <span>Chamfer</span>
          </button>

          <div className="mx-0.5 h-5 w-px bg-[#2a303c]" />

          {/* Create Solid / Advanced Features Dropdown */}
          <div className="relative">
            <button
              type="button"
              onClick={() =>
                setOpenMenu((m) => (m === 'solid' ? null : 'solid'))
              }
              title="Revolve, Loft, Sweep, Primitives & Construction Plane"
              className={`flex items-center gap-1 rounded border px-2 py-1 text-[11px] font-medium cursor-pointer transition-colors ${
                openMenu === 'solid'
                  ? 'border-violet-400/60 bg-violet-600/20 text-white'
                  : 'border-[#2a303c] bg-[#1c2029] text-slate-200 hover:border-violet-500/50 hover:text-white'
              }`}
            >
              <RotateCw className="h-3.5 w-3.5 text-violet-400" />
              <span>More Features</span>
              <ChevronDown className="h-3 w-3 text-slate-400" />
            </button>
            {openMenu === 'solid' && (
              <div
                onMouseLeave={() => setOpenMenu(null)}
                className="absolute left-0 top-full z-50 mt-1 w-48 rounded-md border border-[#2a303c] bg-[#15181e] p-1 shadow-xl"
              >
                <button
                  type="button"
                  disabled={availableSketches.length === 0}
                  onClick={() => {
                    addRevolveFromSketch();
                    setOpenMenu(null);
                  }}
                  className="flex w-full items-center gap-2 rounded px-2 py-1.5 text-left text-[11px] text-slate-200 hover:bg-[#1c2029] disabled:opacity-40 cursor-pointer"
                >
                  <RotateCw className="h-3.5 w-3.5 text-violet-400" />
                  <span>Revolve</span>
                </button>
                <button
                  type="button"
                  disabled={availableSketches.length < 2}
                  onClick={() => {
                    addLoft();
                    setOpenMenu(null);
                  }}
                  className="flex w-full items-center gap-2 rounded px-2 py-1.5 text-left text-[11px] text-slate-200 hover:bg-[#1c2029] disabled:opacity-40 cursor-pointer"
                >
                  <GitBranch className="h-3.5 w-3.5 text-teal-400" />
                  <span>Loft (2+ Sketches)</span>
                </button>
                <button
                  type="button"
                  disabled={availableSketches.length < 2}
                  onClick={() => {
                    addSweep();
                    setOpenMenu(null);
                  }}
                  className="flex w-full items-center gap-2 rounded px-2 py-1.5 text-left text-[11px] text-slate-200 hover:bg-[#1c2029] disabled:opacity-40 cursor-pointer"
                >
                  <Spline className="h-3.5 w-3.5 text-emerald-400" />
                  <span>Sweep (Profile + Path)</span>
                </button>
                <button
                  type="button"
                  disabled={availableSketches.length === 0}
                  onClick={() => {
                    addRib();
                    setOpenMenu(null);
                  }}
                  className="flex w-full items-center gap-2 rounded px-2 py-1.5 text-left text-[11px] text-slate-200 hover:bg-[#1c2029] disabled:opacity-40 cursor-pointer"
                >
                  <Layers className="h-3.5 w-3.5 text-amber-400" />
                  <span>Rib (Structural)</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    addHelix();
                    setOpenMenu(null);
                  }}
                  className="flex w-full items-center gap-2 rounded px-2 py-1.5 text-left text-[11px] text-slate-200 hover:bg-[#1c2029] cursor-pointer"
                >
                  <Spline className="h-3.5 w-3.5 text-cyan-300" />
                  <span>Helix / Spiral Solid</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    addExternalThread();
                    setOpenMenu(null);
                  }}
                  className="flex w-full items-center gap-2 rounded px-2 py-1.5 text-left text-[11px] text-slate-200 hover:bg-[#1c2029] cursor-pointer"
                >
                  <Cylinder className="h-3.5 w-3.5 text-slate-300" />
                  <span>External Thread</span>
                </button>
                <div className="my-1 h-px bg-[#2a303c]" />
                <button
                  type="button"
                  onClick={() => {
                    addOffsetPlane();
                    setOpenMenu(null);
                  }}
                  className="flex w-full items-center gap-2 rounded px-2 py-1.5 text-left text-[11px] text-slate-200 hover:bg-[#1c2029] cursor-pointer"
                >
                  <Square className="h-3.5 w-3.5 text-purple-400" />
                  <span>Construction Plane</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    addMateConnector();
                    setOpenMenu(null);
                  }}
                  className="flex w-full items-center gap-2 rounded px-2 py-1.5 text-left text-[11px] text-slate-200 hover:bg-[#1c2029] cursor-pointer"
                >
                  <Square className="h-3.5 w-3.5 text-cyan-400" />
                  <span>Mate Connector (Coord)</span>
                </button>
                <button
                  type="button"
                  disabled={bodies.length === 0}
                  onClick={() => {
                    addQueryVariable();
                    setOpenMenu(null);
                  }}
                  className="flex w-full items-center gap-2 rounded px-2 py-1.5 text-left text-[11px] text-slate-200 hover:bg-[#1c2029] disabled:opacity-40 cursor-pointer"
                >
                  <FunctionSquare className="h-3.5 w-3.5 text-emerald-400" />
                  <span>Query Variable (Measure)</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    addSurface('offset');
                    setOpenMenu(null);
                  }}
                  className="flex w-full items-center gap-2 rounded px-2 py-1.5 text-left text-[11px] text-slate-200 hover:bg-[#1c2029] cursor-pointer"
                >
                  <Layers className="h-3.5 w-3.5 text-sky-400" />
                  <span>Surface (Offset/Ruled/Fill)</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    addCurve3D('fit-spline');
                    setOpenMenu(null);
                  }}
                  className="flex w-full items-center gap-2 rounded px-2 py-1.5 text-left text-[11px] text-slate-200 hover:bg-[#1c2029] cursor-pointer"
                >
                  <Spline className="h-3.5 w-3.5 text-pink-400" />
                  <span>3D Curve (Spline/Bridge/Route)</span>
                </button>
                <button
                  type="button"
                  disabled={availableSketches.length === 0}
                  onClick={() => {
                    addFrame();
                    setOpenMenu(null);
                  }}
                  className="flex w-full items-center gap-2 rounded px-2 py-1.5 text-left text-[11px] text-slate-200 hover:bg-[#1c2029] disabled:opacity-40 cursor-pointer"
                >
                  <Box className="h-3.5 w-3.5 text-amber-400" />
                  <span>Frame / Weldment</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    addSheetMetal();
                    setOpenMenu(null);
                  }}
                  className="flex w-full items-center gap-2 rounded px-2 py-1.5 text-left text-[11px] text-slate-200 hover:bg-[#1c2029] cursor-pointer"
                >
                  <PackageOpen className="h-3.5 w-3.5 text-cyan-300" />
                  <span>Sheet Metal Model</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    addDerived();
                    setOpenMenu(null);
                  }}
                  className="flex w-full items-center gap-2 rounded px-2 py-1.5 text-left text-[11px] text-slate-200 hover:bg-[#1c2029] cursor-pointer"
                >
                  <Combine className="h-3.5 w-3.5 text-indigo-300" />
                  <span>Derived Part</span>
                </button>
                <button
                  type="button"
                  disabled={availableSketches.length === 0}
                  onClick={() => {
                    addTagProfile();
                    setOpenMenu(null);
                  }}
                  className="flex w-full items-center gap-2 rounded px-2 py-1.5 text-left text-[11px] text-slate-200 hover:bg-[#1c2029] disabled:opacity-40 cursor-pointer"
                >
                  <Box className="h-3.5 w-3.5 text-amber-300" />
                  <span>Tag Frame Profile</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    addBox();
                    setOpenMenu(null);
                  }}
                  className="flex w-full items-center gap-2 rounded px-2 py-1.5 text-left text-[11px] text-slate-200 hover:bg-[#1c2029] cursor-pointer"
                >
                  <Box className="h-3.5 w-3.5 text-blue-400" />
                  <span>Primitive Box</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    addCylinder();
                    setOpenMenu(null);
                  }}
                  className="flex w-full items-center gap-2 rounded px-2 py-1.5 text-left text-[11px] text-slate-200 hover:bg-[#1c2029] cursor-pointer"
                >
                  <Cylinder className="h-3.5 w-3.5 text-blue-400" />
                  <span>Primitive Cylinder</span>
                </button>
              </div>
            )}
          </div>

          {/* Modify Features Dropdown */}
          <div className="relative">
            <button
              type="button"
              disabled={bodies.length === 0}
              onClick={() =>
                setOpenMenu((m) => (m === 'modify' ? null : 'modify'))
              }
              title="Shell, Draft, Hole, Split & Transform"
              className={`flex items-center gap-1 rounded border px-2 py-1 text-[11px] font-medium cursor-pointer transition-colors disabled:opacity-40 disabled:pointer-events-none ${
                openMenu === 'modify'
                  ? 'border-cyan-400/60 bg-cyan-600/20 text-white'
                  : 'border-[#2a303c] bg-[#1c2029] text-slate-200 hover:border-cyan-500/50 hover:text-white'
              }`}
            >
              <PackageOpen className="h-3.5 w-3.5 text-cyan-400" />
              <span>Modify</span>
              <ChevronDown className="h-3 w-3 text-slate-400" />
            </button>
            {openMenu === 'modify' && (
              <div
                onMouseLeave={() => setOpenMenu(null)}
                className="absolute left-0 top-full z-50 mt-1 w-48 rounded-md border border-[#2a303c] bg-[#15181e] p-1 shadow-xl"
              >
                <button
                  type="button"
                  onClick={() => {
                    addShell();
                    setOpenMenu(null);
                  }}
                  className="flex w-full items-center gap-2 rounded px-2 py-1.5 text-left text-[11px] text-slate-200 hover:bg-[#1c2029] cursor-pointer"
                >
                  <PackageOpen className="h-3.5 w-3.5 text-cyan-400" />
                  <span>Shell</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    addDraft();
                    setOpenMenu(null);
                  }}
                  className="flex w-full items-center gap-2 rounded px-2 py-1.5 text-left text-[11px] text-slate-200 hover:bg-[#1c2029] cursor-pointer"
                >
                  <Sliders className="h-3.5 w-3.5 text-amber-300" />
                  <span>Draft</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    addHole();
                    setOpenMenu(null);
                  }}
                  className="flex w-full items-center gap-2 rounded px-2 py-1.5 text-left text-[11px] text-slate-200 hover:bg-[#1c2029] cursor-pointer"
                >
                  <CircleDot className="h-3.5 w-3.5 text-rose-400" />
                  <span>Engineering Hole</span>
                </button>
                <div className="my-1 h-px bg-[#2a303c]" />
                <button
                  type="button"
                  onClick={() => {
                    addSplit();
                    setOpenMenu(null);
                  }}
                  className="flex w-full items-center gap-2 rounded px-2 py-1.5 text-left text-[11px] text-slate-200 hover:bg-[#1c2029] cursor-pointer"
                >
                  <Split className="h-3.5 w-3.5 text-yellow-400" />
                  <span>Split Part</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    addTransform();
                    setOpenMenu(null);
                  }}
                  className="flex w-full items-center gap-2 rounded px-2 py-1.5 text-left text-[11px] text-slate-200 hover:bg-[#1c2029] cursor-pointer"
                >
                  <Move3d className="h-3.5 w-3.5 text-teal-400" />
                  <span>Transform / Copy</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    addMoveFace();
                    setOpenMenu(null);
                  }}
                  className="flex w-full items-center gap-2 rounded px-2 py-1.5 text-left text-[11px] text-slate-200 hover:bg-[#1c2029] cursor-pointer"
                >
                  <Move3d className="h-3.5 w-3.5 text-cyan-400" />
                  <span>Move / Offset Face</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    addThicken();
                    setOpenMenu(null);
                  }}
                  className="flex w-full items-center gap-2 rounded px-2 py-1.5 text-left text-[11px] text-slate-200 hover:bg-[#1c2029] cursor-pointer"
                >
                  <Layers className="h-3.5 w-3.5 text-emerald-400" />
                  <span>Thicken Face</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    addBodyDraft();
                    setOpenMenu(null);
                  }}
                  className="flex w-full items-center gap-2 rounded px-2 py-1.5 text-left text-[11px] text-slate-200 hover:bg-[#1c2029] cursor-pointer"
                >
                  <Sliders className="h-3.5 w-3.5 text-amber-400" />
                  <span>Body Draft (Parting)</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    addDeletePart();
                    setOpenMenu(null);
                  }}
                  className="flex w-full items-center gap-2 rounded px-2 py-1.5 text-left text-[11px] text-slate-200 hover:bg-[#1c2029] cursor-pointer"
                >
                  <MinusSquare className="h-3.5 w-3.5 text-rose-400" />
                  <span>Delete Part</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    addFaceBlend();
                    setOpenMenu(null);
                  }}
                  className="flex w-full items-center gap-2 rounded px-2 py-1.5 text-left text-[11px] text-slate-200 hover:bg-[#1c2029] cursor-pointer"
                >
                  <Sparkles className="h-3.5 w-3.5 text-sky-400" />
                  <span>Face Blend</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    addWrap();
                    setOpenMenu(null);
                  }}
                  className="flex w-full items-center gap-2 rounded px-2 py-1.5 text-left text-[11px] text-slate-200 hover:bg-[#1c2029] cursor-pointer"
                >
                  <Layers className="h-3.5 w-3.5 text-amber-400" />
                  <span>Wrap Sketch on Cylinder</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    addDecal();
                    setOpenMenu(null);
                  }}
                  className="flex w-full items-center gap-2 rounded px-2 py-1.5 text-left text-[11px] text-slate-200 hover:bg-[#1c2029] cursor-pointer"
                >
                  <Square className="h-3.5 w-3.5 text-emerald-400" />
                  <span>Decal Label on Face</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    addModifyFillet();
                    setOpenMenu(null);
                  }}
                  className="flex w-full items-center gap-2 rounded px-2 py-1.5 text-left text-[11px] text-slate-200 hover:bg-[#1c2029] cursor-pointer"
                >
                  <Sliders className="h-3.5 w-3.5 text-indigo-400" />
                  <span>Modify Fillet</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    addDeleteFace();
                    setOpenMenu(null);
                  }}
                  className="flex w-full items-center gap-2 rounded px-2 py-1.5 text-left text-[11px] text-slate-200 hover:bg-[#1c2029] cursor-pointer"
                >
                  <Scissors className="h-3.5 w-3.5 text-rose-400" />
                  <span>Delete Face</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    addReplaceFace();
                    setOpenMenu(null);
                  }}
                  className="flex w-full items-center gap-2 rounded px-2 py-1.5 text-left text-[11px] text-slate-200 hover:bg-[#1c2029] cursor-pointer"
                >
                  <Layers className="h-3.5 w-3.5 text-cyan-300" />
                  <span>Replace Face</span>
                </button>
              </div>
            )}
          </div>

          {/* Pattern & Boolean Dropdown */}
          <div className="relative">
            <button
              type="button"
              disabled={bodies.length === 0}
              onClick={() =>
                setOpenMenu((m) => (m === 'pattern' ? null : 'pattern'))
              }
              title="Linear Pattern, Circular Pattern, Mirror & Boolean"
              className={`flex items-center gap-1 rounded border px-2 py-1 text-[11px] font-medium cursor-pointer transition-colors disabled:opacity-40 disabled:pointer-events-none ${
                openMenu === 'pattern'
                  ? 'border-emerald-400/60 bg-emerald-600/20 text-white'
                  : 'border-[#2a303c] bg-[#1c2029] text-slate-200 hover:border-emerald-500/50 hover:text-white'
              }`}
            >
              <Grid2x2 className="h-3.5 w-3.5 text-sky-400" />
              <span>Pattern</span>
              <ChevronDown className="h-3 w-3 text-slate-400" />
            </button>
            {openMenu === 'pattern' && (
              <div
                onMouseLeave={() => setOpenMenu(null)}
                className="absolute left-0 top-full z-50 mt-1 w-48 rounded-md border border-[#2a303c] bg-[#15181e] p-1 shadow-xl"
              >
                <button
                  type="button"
                  onClick={() => {
                    addLinearPattern();
                    setOpenMenu(null);
                  }}
                  className="flex w-full items-center gap-2 rounded px-2 py-1.5 text-left text-[11px] text-slate-200 hover:bg-[#1c2029] cursor-pointer"
                >
                  <Grid2x2 className="h-3.5 w-3.5 text-sky-400" />
                  <span>Linear Pattern</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    addCircularPattern();
                    setOpenMenu(null);
                  }}
                  className="flex w-full items-center gap-2 rounded px-2 py-1.5 text-left text-[11px] text-slate-200 hover:bg-[#1c2029] cursor-pointer"
                >
                  <Copy className="h-3.5 w-3.5 text-indigo-400" />
                  <span>Circular Pattern</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    addMirror();
                    setOpenMenu(null);
                  }}
                  className="flex w-full items-center gap-2 rounded px-2 py-1.5 text-left text-[11px] text-slate-200 hover:bg-[#1c2029] cursor-pointer"
                >
                  <FlipHorizontal2 className="h-3.5 w-3.5 text-purple-400" />
                  <span>Mirror</span>
                </button>
                <button
                  type="button"
                  disabled={availableSketches.length === 0}
                  onClick={() => {
                    addCurvePattern();
                    setOpenMenu(null);
                  }}
                  className="flex w-full items-center gap-2 rounded px-2 py-1.5 text-left text-[11px] text-slate-200 hover:bg-[#1c2029] disabled:opacity-40 cursor-pointer"
                >
                  <Spline className="h-3.5 w-3.5 text-indigo-400" />
                  <span>Curve Pattern</span>
                </button>
                <button
                  type="button"
                  disabled={bodies.length < 2}
                  onClick={() => {
                    addEnclose();
                    setOpenMenu(null);
                  }}
                  className="flex w-full items-center gap-2 rounded px-2 py-1.5 text-left text-[11px] text-slate-200 hover:bg-[#1c2029] disabled:opacity-40 cursor-pointer"
                >
                  <Combine className="h-3.5 w-3.5 text-sky-400" />
                  <span>Enclose</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    addCompositePart();
                    setOpenMenu(null);
                  }}
                  disabled={bodies.length < 2}
                  className="flex w-full items-center gap-2 rounded px-2 py-1.5 text-left text-[11px] text-slate-200 hover:bg-[#1c2029] disabled:opacity-40 cursor-pointer"
                >
                  <Combine className="h-3.5 w-3.5 text-purple-400" />
                  <span>Composite Part</span>
                </button>
                <div className="my-1 h-px bg-[#2a303c]" />
                <button
                  type="button"
                  onClick={() => {
                    addSpurGear();
                    setOpenMenu(null);
                  }}
                  className="flex w-full items-center gap-2 rounded px-2 py-1.5 text-left text-[11px] text-slate-200 hover:bg-[#1c2029] cursor-pointer"
                >
                  <Sparkles className="h-3.5 w-3.5 text-amber-400" />
                  <span>Spur Gear (Involute)</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    addFillPattern();
                    setOpenMenu(null);
                  }}
                  className="flex w-full items-center gap-2 rounded px-2 py-1.5 text-left text-[11px] text-slate-200 hover:bg-[#1c2029] cursor-pointer"
                >
                  <Grid2x2 className="h-3.5 w-3.5 text-sky-400" />
                  <span>Fill Pattern (Hex / Grid)</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    addCustomScript();
                    setOpenMenu(null);
                  }}
                  className="flex w-full items-center gap-2 rounded px-2 py-1.5 text-left text-[11px] text-slate-200 hover:bg-[#1c2029] cursor-pointer"
                >
                  <GitBranch className="h-3.5 w-3.5 text-purple-400" />
                  <span>Custom Feature</span>
                </button>
                <div className="my-1 h-px bg-[#2a303c]" />
                <button
                  type="button"
                  disabled={bodies.length < 2}
                  onClick={() => {
                    addBoolean('union');
                    setOpenMenu(null);
                  }}
                  className="flex w-full items-center gap-2 rounded px-2 py-1.5 text-left text-[11px] text-slate-200 hover:bg-[#1c2029] disabled:opacity-40 cursor-pointer"
                >
                  <Combine className="h-3.5 w-3.5 text-emerald-400" />
                  <span>Boolean (Union/Cut/Int)</span>
                </button>
              </div>
            )}
          </div>

          <div className="mx-0.5 h-5 w-px bg-[#2a303c]" />

          <button
            type="button"
            onClick={toggleParametersPanel}
            title="Toggle Global Variables & Formulas Table"
            className={`flex items-center gap-1 rounded border px-2 py-1 text-[11px] font-medium cursor-pointer transition-colors ${
              showParametersPanel
                ? 'border-amber-500/50 bg-amber-600/20 text-amber-200'
                : 'border-[#2a303c] bg-[#1c2029] text-slate-200 hover:border-amber-500/40 hover:text-white'
            }`}
          >
            <FunctionSquare className="h-3.5 w-3.5 text-amber-400" />
            <span>Params</span>
            <span className="rounded bg-[#0f1115] px-1 text-[9px] text-slate-400 tabular-nums">
              {globalVariablesCount}
            </span>
          </button>
        </div>
      ) : (
        <div className="flex items-center gap-1">
          {workspaceTabs
            .filter((t) => t.kind === 'part-studio')
            .slice(0, 3)
            .map((pt) => (
              <button
                key={pt.id}
                type="button"
                onClick={() => insertAssemblyInstance(pt.id)}
                className="flex items-center gap-1 rounded border border-[#2a303c] bg-[#1c2029] px-2 py-1 text-[11px] font-medium text-slate-200 hover:border-blue-500/50 hover:text-white cursor-pointer"
              >
                <Plus className="h-3 w-3 text-blue-400" />
                <span className="max-w-[90px] truncate">{pt.name}</span>
              </button>
            ))}
          {LIBRARY_PART_CATALOG.map((item) => (
            <button
              key={item.id}
              type="button"
              title={item.description}
              onClick={() => insertAssemblyInstance(item.id)}
              className="hidden lg:flex items-center gap-1 rounded border border-[#2a303c] bg-[#1c2029] px-2 py-1 text-[11px] font-medium text-slate-200 hover:border-emerald-500/50 hover:text-white cursor-pointer"
            >
              <Plus className="h-3 w-3 text-emerald-400" />
              <span>{item.name.split(' ')[0]}</span>
            </button>
          ))}

          <div className="mx-0.5 h-5 w-px bg-[#2a303c]" />

          {/* 9 Onshape Mates Dropdown */}
          <div className="relative">
            <button
              type="button"
              onClick={() =>
                setOpenMenu((m) => (m === 'mate' ? null : 'mate'))
              }
              className={`flex items-center gap-1 rounded border px-2 py-1 text-[11px] font-medium cursor-pointer transition-colors ${
                mateCreator.active || openMenu === 'mate'
                  ? 'border-emerald-400/60 bg-emerald-600/25 text-emerald-200'
                  : 'border-[#2a303c] bg-[#1c2029] text-slate-200 hover:border-emerald-500/50 hover:text-white'
              }`}
            >
              <Link2 className="h-3.5 w-3.5 text-emerald-400" />
              <span>Mate</span>
              <ChevronDown className="h-3 w-3 text-slate-400" />
            </button>
            {openMenu === 'mate' && (
              <div
                onMouseLeave={() => setOpenMenu(null)}
                className="absolute left-0 top-full z-50 mt-1 w-56 rounded-md border border-[#2a303c] bg-[#15181e] p-1 shadow-xl"
              >
                {ONSHAPE_MATE_META.slice(0, 10).map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => {
                      startMateCreation(m.id);
                      setOpenMenu(null);
                    }}
                    className="flex w-full items-center justify-between rounded px-2 py-1.5 text-left text-[11px] text-slate-200 hover:bg-[#1c2029] cursor-pointer"
                  >
                    <span className="font-medium">{m.label}</span>
                    <span className="text-[9px] text-slate-400">{m.dof}</span>
                  </button>
                ))}
              </div>
            )}
          </div>

          <button
            type="button"
            disabled={activeAssemblyInstances.length < 2}
            onClick={() => addAssemblyGroup()}
            title="Group active instances rigidly together"
            className="flex items-center gap-1 rounded border border-[#2a303c] bg-[#1c2029] px-2 py-1 text-[11px] font-medium text-slate-200 hover:border-amber-500/50 hover:text-white disabled:opacity-40 cursor-pointer"
          >
            <Lock className="h-3.5 w-3.5 text-amber-400" />
            <span>Group</span>
          </button>

          <button
            type="button"
            disabled={activeAssemblyInstances.length < 2}
            onClick={() => addAssemblyRelation('gear')}
            title="Add Kinematic Relation (Gear / Rack-Pinion / Screw / Linear)"
            className="flex items-center gap-1 rounded border border-[#2a303c] bg-[#1c2029] px-2 py-1 text-[11px] font-medium text-slate-200 hover:border-amber-500/50 hover:text-white disabled:opacity-40 cursor-pointer"
          >
            <GitBranch className="h-3.5 w-3.5 text-amber-400" />
            <span>Relation</span>
          </button>

          <button
            type="button"
            disabled={checkingInterference || activeAssemblyInstances.length < 2}
            onClick={() => void runInterferenceCheck()}
            title="Exact B-Rep Interference Detection"
            className={`flex items-center gap-1 rounded border px-2 py-1 text-[11px] font-medium cursor-pointer transition-colors disabled:opacity-40 ${
              interferencePairsCount > 0
                ? 'border-rose-500/60 bg-rose-600/25 text-rose-200'
                : 'border-[#2a303c] bg-[#1c2029] text-slate-200 hover:border-rose-500/50 hover:text-white'
            }`}
          >
            <AlertTriangle className="h-3.5 w-3.5 text-rose-400" />
            <span>
              {checkingInterference
                ? 'Checking…'
                : interferencePairsCount > 0
                  ? `Clashes (${interferencePairsCount})`
                  : 'Interference'}
            </span>
          </button>

          <div className="relative">
            <button
              type="button"
              disabled={activeAssemblyInstances.length === 0}
              onClick={() =>
                setOpenMenu((m) => (m === 'asm-pattern' ? null : 'asm-pattern'))
              }
              className="flex items-center gap-1 rounded border border-[#2a303c] bg-[#1c2029] px-2 py-1 text-[11px] font-medium text-slate-200 hover:border-sky-500/50 hover:text-white disabled:opacity-40 cursor-pointer"
            >
              <Copy className="h-3.5 w-3.5 text-sky-400" />
              <span>Pattern</span>
              <ChevronDown className="h-3 w-3 text-slate-400" />
            </button>
            {openMenu === 'asm-pattern' && (
              <div
                onMouseLeave={() => setOpenMenu(null)}
                className="absolute left-0 top-full z-50 mt-1 w-44 rounded-md border border-[#2a303c] bg-[#15181e] p-1 shadow-xl"
              >
                <button
                  type="button"
                  onClick={() => {
                    addAssemblyPattern('linear');
                    setOpenMenu(null);
                  }}
                  className="flex w-full items-center gap-2 rounded px-2 py-1.5 text-left text-[11px] text-slate-200 hover:bg-[#1c2029] cursor-pointer"
                >
                  <Grid2x2 className="h-3.5 w-3.5 text-sky-400" />
                  <span>Linear Pattern</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    addAssemblyPattern('circular');
                    setOpenMenu(null);
                  }}
                  className="flex w-full items-center gap-2 rounded px-2 py-1.5 text-left text-[11px] text-slate-200 hover:bg-[#1c2029] cursor-pointer"
                >
                  <Copy className="h-3.5 w-3.5 text-indigo-400" />
                  <span>Circular Pattern</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    addAssemblyPattern('curve');
                    setOpenMenu(null);
                  }}
                  className="flex w-full items-center gap-2 rounded px-2 py-1.5 text-left text-[11px] text-slate-200 hover:bg-[#1c2029] cursor-pointer"
                >
                  <Spline className="h-3.5 w-3.5 text-cyan-400" />
                  <span>Curve Pattern</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    addAssemblyPattern('fill');
                    setOpenMenu(null);
                  }}
                  className="flex w-full items-center gap-2 rounded px-2 py-1.5 text-left text-[11px] text-slate-200 hover:bg-[#1c2029] cursor-pointer"
                >
                  <Grid2x2 className="h-3.5 w-3.5 text-emerald-400" />
                  <span>Fill Pattern</span>
                </button>
              </div>
            )}
          </div>

          <button
            type="button"
            disabled={activeAssemblyInstances.length === 0}
            onClick={() => addAssemblyMirror('YZ', 0)}
            title="Assembly Mirror across YZ plane"
            className="flex items-center gap-1 rounded border border-[#2a303c] bg-[#1c2029] px-2 py-1 text-[11px] font-medium text-slate-200 hover:border-purple-500/50 hover:text-white disabled:opacity-40 cursor-pointer"
          >
            <FlipHorizontal2 className="h-3.5 w-3.5 text-purple-400" />
            <span>Mirror</span>
          </button>

          <button
            type="button"
            onClick={() =>
              setAssemblyTransformMode(
                assemblyTransformMode === 'translate'
                  ? 'rotate'
                  : assemblyTransformMode === 'rotate'
                    ? 'none'
                    : 'translate',
              )
            }
            title="Cycle interactive Move / Rotate 3D triad for selected ungrounded part"
            className={`flex items-center gap-1 rounded border px-2 py-1 text-[11px] font-medium cursor-pointer ${
              assemblyTransformMode !== 'none'
                ? 'border-sky-400/60 bg-sky-600/25 text-sky-200'
                : 'border-[#2a303c] bg-[#1c2029] text-slate-200 hover:text-white'
            }`}
          >
            <Move3d className="h-3.5 w-3.5 text-sky-400" />
            <span>
              {assemblyTransformMode === 'translate'
                ? 'Move'
                : assemblyTransformMode === 'rotate'
                  ? 'Rotate'
                  : 'Triad'}
            </span>
          </button>

          <button
            type="button"
            onClick={toggleInContextAssemblyPreview}
            title="Edit Part Studio in Context (shows translucent assembly references around active part)"
            className={`flex items-center gap-1 rounded border px-2 py-1 text-[11px] font-medium cursor-pointer ${
              inContextAssemblyPreview
                ? 'border-cyan-400/60 bg-cyan-600/25 text-cyan-200'
                : 'border-[#2a303c] bg-[#1c2029] text-slate-200 hover:text-white'
            }`}
          >
            <Layers className="h-3.5 w-3.5 text-cyan-400" />
            <span className="hidden xl:inline">In Context</span>
          </button>

          <button
            type="button"
            onClick={toggleExplodeView}
            title="Toggle Exploded View"
            className={`flex items-center gap-1 rounded border px-2 py-1 text-[11px] font-medium cursor-pointer transition-colors ${
              explodeConfig.enabled
                ? 'border-amber-400/60 bg-amber-600/25 text-amber-200'
                : 'border-[#2a303c] bg-[#1c2029] text-slate-200 hover:border-amber-500/50 hover:text-white'
            }`}
          >
            <Expand className="h-3.5 w-3.5 text-amber-400" />
            <span>Explode</span>
          </button>

          {explodeConfig.enabled && (
            <input
              type="range"
              min={0}
              max={1}
              step={0.02}
              value={explodeConfig.factor}
              onChange={(e) =>
                setExplodeConfig({ factor: parseFloat(e.target.value) })
              }
              title={`Explode factor: ${Math.round(explodeConfig.factor * 100)}%`}
              className="h-1 w-20 cursor-pointer appearance-none rounded bg-[#2a303c] accent-amber-400"
            />
          )}

          <button
            type="button"
            onClick={toggleBomPanel}
            title="Toggle Bill of Materials (BOM) Table"
            className={`flex items-center gap-1 rounded border px-2 py-1 text-[11px] font-medium cursor-pointer transition-colors ${
              showBomPanel
                ? 'border-emerald-400/60 bg-emerald-600/20 text-emerald-200'
                : 'border-[#2a303c] bg-[#1c2029] text-slate-200 hover:border-emerald-500/50 hover:text-white'
            }`}
          >
            <Table2 className="h-3.5 w-3.5 text-emerald-400" />
            <span>BOM</span>
          </button>
        </div>
      )}

      {/* Right: Viewport Controls, Kernel Status & Exports */}
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          onClick={toggleSectionView}
          title="Dynamic 3D Section View"
          className={`flex h-7 items-center gap-1 rounded border px-2 text-[11px] font-medium cursor-pointer transition-colors ${
            sectionViewEnabled
              ? 'border-cyan-400/60 bg-cyan-600/25 text-cyan-200'
              : 'border-[#2a303c] bg-[#1c2029] text-slate-300 hover:border-cyan-500/40 hover:text-white'
          }`}
        >
          <Slice className="h-3.5 w-3.5 text-cyan-400" />
          <span className="hidden xl:inline">Section</span>
        </button>

        <button
          type="button"
          onClick={toggleMeasureTool}
          title="Interactive Measure Tool (Distance, Angle, Diameter)"
          className={`flex h-7 items-center gap-1 rounded border px-2 text-[11px] font-medium cursor-pointer transition-colors ${
            measureToolActive
              ? 'border-amber-400/60 bg-amber-600/25 text-amber-200'
              : 'border-[#2a303c] bg-[#1c2029] text-slate-300 hover:border-amber-500/40 hover:text-white'
          }`}
        >
          <Ruler className="h-3.5 w-3.5 text-amber-400" />
          <span className="hidden xl:inline">Measure</span>
        </button>

        <select
          aria-label="Display Mode"
          value={displayMode}
          onChange={(e) => setDisplayMode(e.target.value as DisplayMode)}
          className="h-7 rounded border border-[#2a303c] bg-[#1c2029] px-1.5 text-[11px] text-slate-200 outline-none focus:border-blue-500 cursor-pointer"
        >
          {displayOptions.map((opt) => (
            <option key={opt.id} value={opt.id}>
              {opt.label}
            </option>
          ))}
        </select>

        <button
          type="button"
          onClick={toggleAllOriginPlanes}
          title={showOriginPlanes ? 'Hide Origin Planes' : 'Show Origin Planes'}
          className={`flex h-7 w-7 items-center justify-center rounded border text-[11px] cursor-pointer transition-colors ${
            showOriginPlanes
              ? 'border-[#2a303c] bg-[#1c2029] text-slate-200 hover:border-slate-500'
              : 'border-transparent bg-transparent text-slate-500 hover:text-slate-300'
          }`}
        >
          {showOriginPlanes ? (
            <Eye className="h-3.5 w-3.5 text-blue-400" />
          ) : (
            <EyeOff className="h-3.5 w-3.5" />
          )}
        </button>

        <button
          type="button"
          onClick={() => triggerCameraCommand('fit')}
          title="Fit Model to View"
          className="flex h-7 w-7 items-center justify-center rounded border border-[#2a303c] bg-[#1c2029] text-slate-300 hover:border-slate-500 hover:text-white cursor-pointer"
        >
          <Maximize2 className="h-3.5 w-3.5" />
        </button>

        <div className="h-5 w-px bg-[#2a303c]" />

        <button
          type="button"
          onClick={() => handleExport('step')}
          disabled={
            (studioMode === 'part'
              ? bodies.length === 0
              : activeAssemblyInstances.length === 0) ||
            exportingFormat !== null
          }
          title={
            studioMode === 'assembly'
              ? 'Export Assembly as .STEP'
              : 'Export exact B-Rep as .STEP'
          }
          className="flex h-7 items-center gap-1 rounded border border-blue-500/40 bg-blue-600/20 px-2 text-[11px] font-medium text-blue-200 hover:bg-blue-600/35 disabled:opacity-40 disabled:pointer-events-none cursor-pointer transition-colors"
        >
          <Download className="h-3 w-3" />
          <span>{exportingFormat === 'step' ? '…' : 'STEP'}</span>
        </button>
        <button
          type="button"
          onClick={() => handleExport('stl')}
          disabled={
            (studioMode === 'part'
              ? bodies.length === 0
              : activeAssemblyInstances.length === 0) ||
            exportingFormat !== null
          }
          title={
            studioMode === 'assembly'
              ? 'Export Assembly as binary .STL'
              : 'Export tessellated mesh as binary .STL'
          }
          className="flex h-7 items-center gap-1 rounded border border-[#2a303c] bg-[#1c2029] px-2 text-[11px] font-medium text-slate-200 hover:border-slate-500 hover:text-white disabled:opacity-40 disabled:pointer-events-none cursor-pointer transition-colors"
        >
          <Download className="h-3 w-3" />
          <span>{exportingFormat === 'stl' ? '…' : 'STL'}</span>
        </button>
        {studioMode === 'part' && (
          <>
            <input
              ref={importInputRef}
              type="file"
              accept=".step,.stp,.stl"
              multiple
              onChange={handleImportFile}
              className="hidden"
            />
            <button
              type="button"
              disabled={importingCad}
              onClick={() => importInputRef.current?.click()}
              title="Import .STEP / .STL solid into Part Studio"
              className="flex h-7 items-center gap-1 rounded border border-[#2a303c] bg-[#1c2029] px-2 text-[11px] font-medium text-lime-300 hover:border-lime-500/50 hover:text-white disabled:opacity-40 cursor-pointer transition-colors"
            >
              <Upload className="h-3 w-3" />
              <span>{importingCad ? 'Importing…' : 'Import'}</span>
            </button>
          </>
        )}
        {studioMode === 'part' && (
          <button
            type="button"
            onClick={() =>
              activeOrSelectedSketch && downloadSketchDXF(activeOrSelectedSketch)
            }
            disabled={
              !activeOrSelectedSketch ||
              activeOrSelectedSketch.entities.length === 0
            }
            title={
              activeOrSelectedSketch
                ? `Export ${activeOrSelectedSketch.name} to .DXF`
                : 'Select a Sketch with entities to export DXF'
            }
            className="flex h-7 items-center gap-1 rounded border border-[#2a303c] bg-[#1c2029] px-2 text-[11px] font-medium text-sky-300 hover:border-sky-500/50 hover:text-white disabled:opacity-40 disabled:pointer-events-none cursor-pointer transition-colors"
          >
            <Download className="h-3 w-3" />
            <span>DXF</span>
          </button>
        )}

        {studioMode === 'part' && (
          <button
            type="button"
            onClick={() => setShowDrawings(true)}
            disabled={bodies.length === 0}
            title="Open 2D Engineering Drawings Sheet (SVG / Print)"
            className="flex h-7 items-center gap-1 rounded border border-[#2a303c] bg-[#1c2029] px-2 text-[11px] font-medium text-sky-300 hover:border-sky-500/50 hover:text-white disabled:opacity-40 cursor-pointer"
          >
            <span>Draw</span>
          </button>
        )}
        <button
          type="button"
          onClick={() => setShowRenderStudio((v) => !v)}
          title="Open Render Studio & PNG Capture"
          className={`flex h-7 items-center gap-1 rounded border px-2 text-[11px] font-medium cursor-pointer ${
            showRenderStudio
              ? 'border-amber-400/60 bg-amber-600/20 text-amber-200'
              : 'border-[#2a303c] bg-[#1c2029] text-amber-300 hover:text-white'
          }`}
        >
          <span>Render</span>
        </button>

        {/* Kernel Status Pill */}
        <div
          className="hidden 2xl:flex items-center gap-1.5 rounded-full border border-[#2a303c] bg-[#0f1115] px-2.5 py-1 text-[10px] text-slate-400 tabular-nums"
          title="OpenCascade WASM Kernel Status"
        >
          <span
            className={`h-1.5 w-1.5 rounded-full ${
              kernelStatus === 'ready'
                ? 'bg-emerald-400'
                : kernelStatus === 'error'
                  ? 'bg-red-500'
                  : 'bg-amber-400 animate-pulse'
            }`}
          />
          <span>
            {kernelStatus === 'booting'
              ? 'WASM Boot'
              : kernelStatus === 'regenerating'
                ? 'Solving…'
                : kernelStatus === 'error'
                  ? 'Error'
                  : lastRegenMs !== null
                    ? `${lastRegenMs.toFixed(0)} ms`
                    : 'Ready'}
          </span>
        </div>
      </div>
    </header>
      <CapabilitiesModal
        open={showCapabilities}
        onClose={() => setShowCapabilities(false)}
      />
      <CommandSearchModal
        open={showCommandSearch}
        onClose={() => setShowCommandSearch(false)}
      />
      <DrawingStudioModal
        open={showDrawings}
        onClose={() => setShowDrawings(false)}
      />
      <RenderStudioModal
        open={showRenderStudio}
        onClose={() => setShowRenderStudio(false)}
      />
    </>
  );
}
