import { useEffect, useRef } from 'react';
import { cadClient } from './kernel/cadClient';
import {
  computeEffectiveStopBeforeFeatureId,
  useCadStore,
} from './store/useCadStore';
import { TopToolbar } from './components/layout/TopToolbar';
import { StatusBar } from './components/layout/StatusBar';
import { FeatureTreePanel } from './components/panels/FeatureTreePanel';
import { ParametersDrawer } from './components/panels/ParametersDrawer';
import { PropertiesPanel } from './components/panels/PropertiesPanel';
import { CadViewport } from './components/viewport/CadViewport';
import { AssemblyTreePanel } from './components/assembly/AssemblyTreePanel';
import { AssemblyViewport } from './components/assembly/AssemblyViewport';
import { AssemblyPropertiesPanel } from './components/assembly/AssemblyPropertiesPanel';
import { BomDrawer } from './components/assembly/BomDrawer';

export function App() {
  const features = useCadStore((s) => s.history.present.features);
  const globalVariables = useCadStore((s) => s.history.present.globalVariables);
  const pickingEdgesForFeatureId = useCadStore(
    (s) => s.pickingEdgesForFeatureId,
  );
  const pickingFacesForFeatureId = useCadStore(
    (s) => s.pickingFacesForFeatureId,
  );
  const rollbackAfterFeatureId = useCadStore((s) => s.rollbackAfterFeatureId);
  const studioMode = useCadStore((s) => s.studioMode);
  const showBomPanel = useCadStore((s) => s.showBomPanel);
  const setKernelStatus = useCadStore((s) => s.setKernelStatus);
  const setRegenerationResult = useCadStore((s) => s.setRegenerationResult);
  const setLibraryMeshes = useCadStore((s) => s.setLibraryMeshes);
  const undo = useCadStore((s) => s.undo);
  const redo = useCadStore((s) => s.redo);

  const isFirstRegen = useRef(true);

  // Boot OpenCascade WASM worker and load Assembly companion library meshes on mount
  useEffect(() => {
    let cancelled = false;
    cadClient
      .initKernel()
      .then(async () => {
        if (!cancelled) {
          setKernelStatus('ready');
        }
        try {
          const libParts = await cadClient.loadLibraryParts();
          if (!cancelled) {
            setLibraryMeshes(libParts);
          }
        } catch (err) {
          console.error('Failed to load assembly library parts:', err);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setKernelStatus(
            'error',
            err instanceof Error ? err.message : String(err),
          );
        }
      });

    return () => {
      cancelled = true;
    };
  }, [setKernelStatus, setLibraryMeshes]);

  // Top-down parametric regeneration triggered whenever Feature Tree, Global Variables, or Rollback Pick changes
  useEffect(() => {
    const delayMs = isFirstRegen.current ? 0 : 75;
    isFirstRegen.current = false;

    const timer = window.setTimeout(async () => {
      const currentStatus = useCadStore.getState().kernelStatus;
      if (currentStatus !== 'booting') {
        setKernelStatus('regenerating');
      }
      try {
        const stopId = computeEffectiveStopBeforeFeatureId(
          features,
          rollbackAfterFeatureId,
          pickingEdgesForFeatureId,
          pickingFacesForFeatureId,
        );
        const result = await cadClient.regenerate(
          features,
          globalVariables,
          undefined,
          stopId,
        );
        if (result) {
          setRegenerationResult(result);
        }
      } catch (err) {
        setKernelStatus(
          'error',
          err instanceof Error ? err.message : String(err),
        );
      }
    }, delayMs);

    return () => {
      window.clearTimeout(timer);
    };
  }, [
    features,
    globalVariables,
    pickingEdgesForFeatureId,
    pickingFacesForFeatureId,
    rollbackAfterFeatureId,
    setKernelStatus,
    setRegenerationResult,
  ]);

  // Global CAD Undo / Redo / Tool / Delete / Escape keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isTextInput =
        target?.tagName === 'INPUT' ||
        target?.tagName === 'TEXTAREA' ||
        target?.tagName === 'SELECT';
      if (isTextInput) return;

      const state = useCadStore.getState();

      if (e.key === 'Escape') {
        state.cancelSketchPicking();
        state.cancelMateCreation();
        if (state.pickingEdgesForFeatureId) {
          state.stopPickingEdgesForFeature();
        }
        if (state.pickingFacesForFeatureId) {
          state.stopPickingFacesForFeature();
        }
        return;
      }

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) {
          redo();
        } else {
          undo();
        }
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        redo();
        return;
      }

      if (e.ctrlKey || e.metaKey || e.altKey) return;

      const key = e.key.toLowerCase();

      if (key === 'delete' || key === 'backspace') {
        if (state.activeSketchId && state.selectedSketchEntityId) {
          e.preventDefault();
          state.deleteSketchEntity(
            state.activeSketchId,
            state.selectedSketchEntityId,
          );
        } else if (
          state.studioMode === 'part' &&
          !state.activeSketchId &&
          state.selection?.kind === 'feature'
        ) {
          e.preventDefault();
          state.deleteFeature(state.selection.featureId);
        }
        return;
      }

      if (state.studioMode !== 'part') return;

      // Active 2D Sketch tool shortcuts
      if (state.activeSketchId) {
        if (key === 'v') state.setSketchTool('select');
        else if (key === 'd') state.setSketchTool('dimension');
        else if (key === 'l') state.setSketchTool('line');
        else if (key === 'r') state.setSketchTool('rectangle');
        else if (key === 'c') state.setSketchTool('circle');
        else if (key === 'a') state.setSketchTool('arc');
        return;
      }

      // Global Part Studio shortcuts
      if (key === 'f') {
        state.triggerCameraCommand('fit');
      } else if (key === 's') {
        state.startSketchPicking();
      } else if (key === 'e') {
        state.addExtrudeFromSketch();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [undo, redo]);

  return (
    <div className="flex h-screen w-screen flex-col overflow-hidden bg-[#0f1115] text-slate-200">
      <TopToolbar />

      <main className="relative flex min-h-0 flex-1 overflow-hidden">
        {studioMode === 'part' ? (
          <>
            <FeatureTreePanel />
            <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
              <div className="relative min-h-0 flex-1">
                <CadViewport />
              </div>
              <ParametersDrawer />
            </div>
            <PropertiesPanel />
          </>
        ) : (
          <>
            <AssemblyTreePanel />
            <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
              <div className="relative min-h-0 flex-1">
                <AssemblyViewport />
              </div>
              {showBomPanel && <BomDrawer />}
            </div>
            <AssemblyPropertiesPanel />
          </>
        )}
      </main>

      <StatusBar />
    </div>
  );
}

export default App;
