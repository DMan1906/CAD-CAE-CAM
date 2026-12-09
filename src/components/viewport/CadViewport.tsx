import { useCallback, useRef, useState } from 'react';
import { Canvas } from '@react-three/fiber';
import { useCadStore } from '../../store/useCadStore';
import { BRepMesh } from './BRepMesh';
import { CameraRig } from './CameraRig';
import { MeasureHudOverlay, MeasureOverlay3D } from './MeasureOverlay';
import { OriginPlanes } from './OriginPlanes';
import { SectionPlaneGizmo3D, SectionViewHud } from './SectionViewOverlay';
import { SketchCanvas3D, type SketchHudState } from './SketchCanvas3D';
import { SketchToolbarOverlay } from './SketchToolbarOverlay';
import { ViewCube } from './ViewCube';
import { ViewportContextBar } from './ViewportContextBar';

export function CadViewport() {
  const bodies = useCadStore((s) => s.bodies);
  const kernelStatus = useCadStore((s) => s.kernelStatus);
  const kernelError = useCadStore((s) => s.kernelError);
  const activeSketchId = useCadStore((s) => s.activeSketchId);
  const setSelection = useCadStore((s) => s.setSelection);
  const setHoveredFace = useCadStore((s) => s.setHoveredFace);
  const setHoveredEdge = useCadStore((s) => s.setHoveredEdge);

  const cubeRef = useRef<HTMLDivElement>(null);
  const [sketchHud, setSketchHud] = useState<SketchHudState | null>(null);
  const handleHudUpdate = useCallback((hud: SketchHudState | null) => {
    setSketchHud(hud);
  }, []);

  return (
    <div className="relative h-full w-full overflow-hidden bg-[#0f1115]">
      <Canvas
        shadows
        dpr={[1, 2]}
        onCreated={({ raycaster }) => {
          raycaster.params.Line.threshold = 2.2;
        }}
        gl={{
          antialias: true,
          preserveDrawingBuffer: false,
          localClippingEnabled: true,
        }}
        onPointerMissed={() => {
          if (!activeSketchId) {
            setSelection(null);
            setHoveredFace(null);
            setHoveredEdge(null);
          }
        }}
      >
        <color attach="background" args={['#0f1115']} />

        {/* Three-point engineering CAD studio lighting */}
        <ambientLight intensity={0.55} />
        <directionalLight position={[120, -140, 200]} intensity={1.15} />
        <directionalLight position={[-140, 120, 100]} intensity={0.55} color="#cbd5e1" />
        <directionalLight position={[0, 80, -140]} intensity={0.35} color="#94a3b8" />

        <CameraRig cubeRef={cubeRef} />
        <OriginPlanes />
        <SectionPlaneGizmo3D />
        <MeasureOverlay3D />

        <group name="brep-bodies">
          {bodies.map((body) => (
            <BRepMesh key={body.id} body={body} />
          ))}
        </group>

        <SketchCanvas3D onHudUpdate={handleHudUpdate} />
      </Canvas>

      <ViewCube cubeRef={cubeRef} />
      <ViewportContextBar />
      <SketchToolbarOverlay hud={sketchHud} />
      <SectionViewHud />
      <MeasureHudOverlay />

      {/* Kernel booting / regenerating overlay */}
      {kernelStatus === 'booting' && (
        <div className="pointer-events-none absolute inset-0 z-30 flex items-center justify-center bg-[#0f1115]/70 backdrop-blur-[1px]">
          <div className="flex items-center gap-3 rounded-lg border border-[#2a303c] bg-[#15181e] px-4 py-2.5 shadow-xl">
            <span className="h-3 w-3 animate-spin rounded-full border-2 border-blue-400 border-t-transparent" />
            <span className="text-xs font-medium text-slate-200">
              Initializing OpenCascade WASM kernel…
            </span>
          </div>
        </div>
      )}

      {kernelStatus === 'error' && kernelError && (
        <div className="absolute bottom-3 left-3 z-30 max-w-md rounded-md border border-red-500/40 bg-red-950/85 px-3 py-2 text-xs text-red-200 shadow-lg">
          <div className="font-semibold text-red-300">Kernel Error</div>
          <div className="mt-0.5 text-red-200/90">{kernelError}</div>
        </div>
      )}
    </div>
  );
}
