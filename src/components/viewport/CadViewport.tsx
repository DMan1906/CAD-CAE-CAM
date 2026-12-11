import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { Html } from '@react-three/drei';
import { Canvas } from '@react-three/fiber';
import { syncFaces } from 'replicad-threejs-helper';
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

function InContextGhostInstances() {
  const inContext = useCadStore((s) => s.inContextAssemblyPreview);
  const instances = useCadStore((s) => s.assembly.instances);
  const solvedTransforms = useCadStore((s) => s.solvedAssemblyTransforms);
  const libraryMeshes = useCadStore((s) => s.libraryMeshes);

  const items = useMemo(() => {
    if (!inContext) return [];
    return instances
      .filter((inst) => !inst.suppressed && inst.partId !== 'part-studio-1')
      .map((inst) => {
        const mesh = libraryMeshes[inst.partId];
        if (!mesh) return null;
        const geo = new THREE.BufferGeometry();
        syncFaces(geo, mesh.faces);
        const m = new THREE.Matrix4().fromArray(
          solvedTransforms[inst.id] ?? inst.transform,
        );
        const pos = new THREE.Vector3();
        const quat = new THREE.Quaternion();
        const scale = new THREE.Vector3();
        m.decompose(pos, quat, scale);
        return { id: inst.id, geo, pos, quat, scale };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);
  }, [inContext, instances, solvedTransforms, libraryMeshes]);

  if (!inContext || items.length === 0) return null;
  return (
    <group name="in-context-ghost-assembly">
      {items.map((it) => (
        <mesh
          key={it.id}
          geometry={it.geo}
          position={it.pos}
          quaternion={it.quat}
          scale={it.scale}
        >
          <meshStandardMaterial color="#38bdf8" transparent opacity={0.22} depthWrite={false} />
        </mesh>
      ))}
    </group>
  );
}

function DecalTexturePlane({
  imageDataUrl,
  width,
  height,
  rotationDeg,
  position,
  quaternion,
}: {
  imageDataUrl: string;
  width: number;
  height: number;
  rotationDeg: number;
  position: [number, number, number];
  quaternion: THREE.Quaternion;
}) {
  const [texture, setTexture] = useState<THREE.Texture | null>(null);

  useEffect(() => {
    let cancelled = false;
    const loader = new THREE.TextureLoader();
    const tex = loader.load(imageDataUrl, (loaded) => {
      if (cancelled) {
        loaded.dispose();
        return;
      }
      loaded.colorSpace = THREE.SRGBColorSpace;
      setTexture(loaded);
    });
    return () => {
      cancelled = true;
      tex.dispose();
    };
  }, [imageDataUrl]);

  if (!texture) return null;

  return (
    <group position={position} quaternion={quaternion}>
      <mesh rotation={[0, 0, (rotationDeg * Math.PI) / 180]}>
        <planeGeometry args={[width, height]} />
        <meshBasicMaterial
          map={texture}
          transparent
          side={THREE.DoubleSide}
          polygonOffset
          polygonOffsetFactor={-1}
        />
      </mesh>
    </group>
  );
}

function PartDecalOverlays() {
  const features = useCadStore((s) => s.history.present.features);
  const bodies = useCadStore((s) => s.bodies);
  const decals = features.filter((f) => f.type === 'decal' && !f.suppressed);
  if (decals.length === 0 || bodies.length === 0) return null;
  return (
    <group name="part-decals">
      {decals.map((d) => {
        if (d.type !== 'decal') return null;
        const b = bodies.find((x) => x.id === d.targetBodyId) ?? bodies[0];
        const f = b?.faceInfos[d.faceIndex] ?? b?.faceInfos[0];
        const frame = f?.frame;
        const normal = frame ? frame.normal : ([0, 0, 1] as [number, number, number]);
        const origin = frame ? frame.origin : ([0, 0, 10] as [number, number, number]);
        const pos: [number, number, number] = [
          origin[0] + normal[0] * 0.15,
          origin[1] + normal[1] * 0.15,
          origin[2] + normal[2] * 0.15,
        ];
        const m = new THREE.Matrix4().makeBasis(
          new THREE.Vector3(...(frame?.xDir ?? [1, 0, 0])),
          new THREE.Vector3(...(frame?.yDir ?? [0, 1, 0])),
          new THREE.Vector3(...normal),
        );
        const quat = new THREE.Quaternion().setFromRotationMatrix(m);
        if (d.imageDataUrl) {
          return (
            <DecalTexturePlane
              key={d.id}
              imageDataUrl={d.imageDataUrl}
              width={d.width}
              height={d.height}
              rotationDeg={d.rotationDeg ?? 0}
              position={pos}
              quaternion={quat}
            />
          );
        }
        return (
          <Html key={d.id} position={pos} center>
            <div className="rounded border border-emerald-400/60 bg-[#0f1115]/90 px-2 py-0.5 text-[10px] font-bold tracking-wider text-emerald-200 shadow">
              {d.label}
            </div>
          </Html>
        );
      })}
    </group>
  );
}

export function CadViewport() {
  const bodies = useCadStore((s) => s.bodies);
  const kernelStatus = useCadStore((s) => s.kernelStatus);
  const kernelError = useCadStore((s) => s.kernelError);
  const activeSketchId = useCadStore((s) => s.activeSketchId);
  const setSelection = useCadStore((s) => s.setSelection);
  const setHoveredFace = useCadStore((s) => s.setHoveredFace);
  const setHoveredEdge = useCadStore((s) => s.setHoveredEdge);
  const renderPreset = useCadStore((s) => s.renderStudioPreset);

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
          preserveDrawingBuffer: true,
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
        <color
          attach="background"
          args={[
            renderPreset === 'softbox-light'
              ? '#e2e8f0'
              : renderPreset === 'studio-dark'
                ? '#07080b'
                : renderPreset === 'blueprint-clay'
                  ? '#1e3a5f'
                  : '#0f1115',
          ]}
        />

        {/* Three-point engineering CAD / Render Studio lighting */}
        <ambientLight
          intensity={
            renderPreset === 'softbox-light'
              ? 1.15
              : renderPreset === 'blueprint-clay'
                ? 0.9
                : renderPreset === 'studio-dark'
                  ? 0.25
                  : 0.55
          }
        />
        <directionalLight
          position={[120, -140, 200]}
          intensity={renderPreset === 'studio-dark' ? 1.8 : 1.15}
        />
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

        <InContextGhostInstances />
        <PartDecalOverlays />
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
