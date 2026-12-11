import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { Canvas, useFrame, type ThreeEvent } from '@react-three/fiber';
import { Line, TransformControls } from '@react-three/drei';
import { getFaceIndex, syncFaces, syncLines } from 'replicad-threejs-helper';
import { X } from 'lucide-react';
import {
  computeExplodedTransforms,
  expandAssemblyPatterns,
} from '../../assembly/mateSolver';
import {
  getMateTypeMeta,
  type AssemblyMeshesMap,
  type Matrix4Tuple,
  type PartInstance,
} from '../../assembly/types';
import type { SerializedBodyMesh } from '../../kernel/protocol';
import { useCadStore } from '../../store/useCadStore';
import {
  buildFaceMeasurePick,
  buildSectionClipPlane,
} from '../../utils/inspection';
import { CameraRig } from '../viewport/CameraRig';
import { MeasureHudOverlay, MeasureOverlay3D } from '../viewport/MeasureOverlay';
import { OriginPlanes } from '../viewport/OriginPlanes';
import {
  SectionPlaneGizmo3D,
  SectionViewHud,
} from '../viewport/SectionViewOverlay';
import { ViewCube } from '../viewport/ViewCube';

interface InstanceMeshProps {
  instance: PartInstance;
  meshData: SerializedBodyMesh;
  transform: Matrix4Tuple;
}

function AssemblyInstanceMesh({
  instance,
  meshData,
  transform,
}: InstanceMeshProps) {
  const displayMode = useCadStore((s) => s.displayMode);
  const assemblySelection = useCadStore((s) => s.assemblySelection);
  const hoveredAssemblyFace = useCadStore((s) => s.hoveredAssemblyFace);
  const mateCreator = useCadStore((s) => s.mateCreator);
  const setAssemblySelection = useCadStore((s) => s.setAssemblySelection);
  const setHoveredAssemblyFace = useCadStore((s) => s.setHoveredAssemblyFace);
  const pickMateFace = useCadStore((s) => s.pickMateFace);
  const sectionView = useCadStore((s) => s.sectionView);
  const measureToolActive = useCadStore((s) => s.measureTool.active);
  const addMeasurePick = useCadStore((s) => s.addMeasurePick);

  const faceGeometry = useMemo(() => new THREE.BufferGeometry(), []);
  const edgeGeometry = useMemo(() => new THREE.BufferGeometry(), []);

  const { position, quaternion, scale } = useMemo(() => {
    const m = new THREE.Matrix4().fromArray(transform);
    const pos = new THREE.Vector3();
    const quat = new THREE.Quaternion();
    const scl = new THREE.Vector3();
    m.decompose(pos, quat, scl);
    return { position: pos, quaternion: quat, scale: scl };
  }, [transform]);

  // 0 = Base, 1 = Hovered, 2 = Selected, 3 = Mate Ref A (emerald)
  const faceMaterials = useMemo(() => {
    const baseMat = new THREE.MeshStandardMaterial({
      color: instance.color ?? meshData.color,
      metalness: 0.25,
      roughness: 0.42,
      polygonOffset: true,
      polygonOffsetFactor: 1,
      polygonOffsetUnits: 1,
      side: THREE.DoubleSide,
    });
    const hoverMat = new THREE.MeshStandardMaterial({
      color: '#f59e0b',
      emissive: '#92400e',
      emissiveIntensity: 0.3,
      metalness: 0.15,
      roughness: 0.35,
      polygonOffset: true,
      polygonOffsetFactor: 1,
      polygonOffsetUnits: 1,
      side: THREE.DoubleSide,
    });
    const selectedMat = new THREE.MeshStandardMaterial({
      color: '#3b82f6',
      emissive: '#1d4ed8',
      emissiveIntensity: 0.35,
      metalness: 0.15,
      roughness: 0.35,
      polygonOffset: true,
      polygonOffsetFactor: 1,
      polygonOffsetUnits: 1,
      side: THREE.DoubleSide,
    });
    const mateRefMat = new THREE.MeshStandardMaterial({
      color: '#10b981',
      emissive: '#047857',
      emissiveIntensity: 0.4,
      metalness: 0.15,
      roughness: 0.35,
      polygonOffset: true,
      polygonOffsetFactor: 1,
      polygonOffsetUnits: 1,
      side: THREE.DoubleSide,
    });
    return [baseMat, hoverMat, selectedMat, mateRefMat];
  }, [instance.color, meshData.color]);

  const clipPlanes = useMemo(() => {
    const p = buildSectionClipPlane(sectionView);
    return p ? [p] : [];
  }, [sectionView]);

  useEffect(() => {
    const isGhost = Boolean(instance.transparent);
    for (const m of faceMaterials) {
      m.clippingPlanes = clipPlanes;
      m.transparent = isGhost;
      m.opacity = isGhost ? 0.32 : 1;
      m.depthWrite = !isGhost;
      m.needsUpdate = true;
    }
  }, [faceMaterials, clipPlanes, instance.transparent]);

  useEffect(() => {
    syncFaces(faceGeometry, meshData.faces);
    syncLines(edgeGeometry, meshData.edges);
  }, [faceGeometry, edgeGeometry, meshData.faces, meshData.edges]);

  useEffect(() => {
    const isWholeSelected =
      assemblySelection?.kind === 'instance' &&
      assemblySelection.instanceId === instance.id;
    const selectedFaceIdx =
      assemblySelection?.kind === 'face' &&
      assemblySelection.instanceId === instance.id
        ? assemblySelection.faceIndex
        : null;
    const hoveredIdx =
      hoveredAssemblyFace?.instanceId === instance.id
        ? hoveredAssemblyFace.faceIndex
        : null;
    const mateRefIdx =
      mateCreator.active && mateCreator.refA?.instanceId === instance.id
        ? mateCreator.refA.topologyIndex
        : null;

    faceGeometry.groups.forEach((group, groupIdx) => {
      let nextMat = 0;
      if (mateRefIdx === groupIdx) {
        nextMat = 3;
      } else if (isWholeSelected || selectedFaceIdx === groupIdx) {
        nextMat = 2;
      } else if (hoveredIdx === groupIdx) {
        nextMat = 1;
      }
      group.materialIndex = nextMat;
    });
  }, [
    faceGeometry,
    assemblySelection,
    hoveredAssemblyFace,
    mateCreator,
    instance.id,
  ]);

  useEffect(() => {
    return () => {
      faceGeometry.dispose();
      edgeGeometry.dispose();
      faceMaterials.forEach((m) => m.dispose());
    };
  }, [faceGeometry, edgeGeometry, faceMaterials]);

  const isFaceValidForMate = (faceIndex: number): boolean => {
    if (!mateCreator.active) return true;
    if (mateCreator.refA && mateCreator.refA.instanceId === instance.id) {
      return false;
    }
    const info = meshData.faceInfos[faceIndex];
    if (!info) return false;
    const req = getMateTypeMeta(mateCreator.type).requires;
    if (req === 'cylindrical') {
      return Boolean(info.axis);
    }
    if (req === 'planar') {
      return info.isPlanar;
    }
    return info.isPlanar || Boolean(info.axis);
  };

  const handlePointerMove = (e: ThreeEvent<PointerEvent>) => {
    if (displayMode === 'wireframe') return;
    e.stopPropagation();
    if (e.faceIndex == null) return;
    const brepFaceIdx = getFaceIndex(e.faceIndex, faceGeometry);
    if (brepFaceIdx < 0) return;

    if (!isFaceValidForMate(brepFaceIdx)) {
      if (hoveredAssemblyFace?.instanceId === instance.id) {
        setHoveredAssemblyFace(null);
      }
      return;
    }

    if (
      hoveredAssemblyFace?.instanceId !== instance.id ||
      hoveredAssemblyFace.faceIndex !== brepFaceIdx
    ) {
      setHoveredAssemblyFace({
        instanceId: instance.id,
        faceIndex: brepFaceIdx,
      });
    }
  };

  const handlePointerOut = (e: ThreeEvent<PointerEvent>) => {
    e.stopPropagation();
    if (hoveredAssemblyFace?.instanceId === instance.id) {
      setHoveredAssemblyFace(null);
    }
  };

  const handleClick = (e: ThreeEvent<MouseEvent>) => {
    if (displayMode === 'wireframe') return;
    e.stopPropagation();
    if (e.faceIndex == null) return;
    const brepFaceIdx = getFaceIndex(e.faceIndex, faceGeometry);
    if (brepFaceIdx < 0) return;

    if (mateCreator.active) {
      if (isFaceValidForMate(brepFaceIdx)) {
        pickMateFace(instance.id, brepFaceIdx);
      }
      return;
    }

    if (measureToolActive) {
      addMeasurePick(
        buildFaceMeasurePick(
          `${instance.name} F#${brepFaceIdx + 1}`,
          meshData.faceInfos[brepFaceIdx],
          [e.point.x, e.point.y, e.point.z],
          transform,
        ),
      );
      return;
    }

    setAssemblySelection({
      kind: 'face',
      instanceId: instance.id,
      faceIndex: brepFaceIdx,
    });
  };

  const showFaces = displayMode !== 'wireframe';
  const showEdges = displayMode === 'shaded-edges' || displayMode === 'wireframe';

  return (
    <group
      name={instance.name}
      position={position}
      quaternion={quaternion}
      scale={scale}
    >
      {showFaces && (
        <mesh
          geometry={faceGeometry}
          material={faceMaterials}
          castShadow
          receiveShadow
          onPointerMove={handlePointerMove}
          onPointerOut={handlePointerOut}
          onClick={handleClick}
        />
      )}
      {showEdges && (
        <lineSegments geometry={edgeGeometry}>
          <lineBasicMaterial
            color={displayMode === 'wireframe' ? '#93c5fd' : '#0f172a'}
            transparent
            opacity={displayMode === 'wireframe' ? 0.95 : 0.85}
          />
        </lineSegments>
      )}
    </group>
  );
}

function MateConnectorTriad({
  origin,
  normal,
  xAxis,
}: {
  origin: [number, number, number];
  normal: [number, number, number];
  xAxis?: [number, number, number];
}) {
  const { px, py, pz, ringPts } = useMemo(() => {
    const o = new THREE.Vector3(...origin);
    const z = new THREE.Vector3(...normal).normalize();
    let x = xAxis
      ? new THREE.Vector3(...xAxis).normalize()
      : Math.abs(z.z) < 0.9
        ? new THREE.Vector3(0, 0, 1).cross(z).normalize()
        : new THREE.Vector3(1, 0, 0).cross(z).normalize();
    const y = z.clone().cross(x).normalize();
    x = y.clone().cross(z).normalize();
    const len = 14;
    const ring: Array<[number, number, number]> = [];
    for (let i = 0; i <= 24; i++) {
      const a = (i / 24) * Math.PI * 2;
      const p = o
        .clone()
        .addScaledVector(x, Math.cos(a) * 4.5)
        .addScaledVector(y, Math.sin(a) * 4.5);
      ring.push([p.x, p.y, p.z]);
    }
    const endX = o.clone().addScaledVector(x, len);
    const endY = o.clone().addScaledVector(y, len);
    const endZ = o.clone().addScaledVector(z, len);
    return {
      px: [origin, [endX.x, endX.y, endX.z]] as Array<[number, number, number]>,
      py: [origin, [endY.x, endY.y, endY.z]] as Array<[number, number, number]>,
      pz: [origin, [endZ.x, endZ.y, endZ.z]] as Array<[number, number, number]>,
      ringPts: ring,
    };
  }, [origin, normal, xAxis]);

  return (
    <group name="mate-connector-triad">
      <Line points={px} color="#ef4444" lineWidth={2} />
      <Line points={py} color="#22c55e" lineWidth={2} />
      <Line points={pz} color="#3b82f6" lineWidth={2} />
      <Line points={ringPts} color="#22d3ee" lineWidth={1.5} />
    </group>
  );
}

function MateVisualIndicators() {
  const mates = useCadStore((s) => s.assembly.mates);
  const instances = useCadStore((s) => s.assembly.instances);
  const solvedTransforms = useCadStore((s) => s.solvedAssemblyTransforms);
  const assemblySelection = useCadStore((s) => s.assemblySelection);
  const mateCreator = useCadStore((s) => s.mateCreator);
  const bodies = useCadStore((s) => s.bodies);
  const partStudioMeshesById = useCadStore((s) => s.partStudioMeshesById);
  const libraryMeshes = useCadStore((s) => s.libraryMeshes);

  const lineObjects = useMemo(() => {
    const objs: THREE.Line[] = [];
    for (const mate of mates) {
      if (mate.suppressed) continue;
      if (
        mate.type !== 'concentric' &&
        mate.type !== 'revolute' &&
        mate.type !== 'slider' &&
        mate.type !== 'cylindrical'
      ) {
        continue;
      }
      const instA = instances.find((i) => i.id === mate.referenceA.instanceId);
      if (!instA) continue;
      const meshA =
        partStudioMeshesById[instA.partId]?.[0] ??
        libraryMeshes[instA.partId] ??
        (instA.partId === 'part-studio-1' ? bodies[0] : undefined);
      const faceA = meshA?.faceInfos[mate.referenceA.topologyIndex];
      const dirRaw = faceA?.axis?.direction ?? faceA?.frame?.normal;
      const origRaw = faceA?.axis?.origin ?? faceA?.frame?.origin;
      if (!dirRaw || !origRaw) continue;

      const matA = new THREE.Matrix4().fromArray(
        solvedTransforms[instA.id] ?? instA.transform,
      );
      const origin = new THREE.Vector3(...origRaw).applyMatrix4(matA);
      const dir = new THREE.Vector3(...dirRaw)
        .transformDirection(matA)
        .normalize();

      const pStart = origin.clone().addScaledVector(dir, -40);
      const pEnd = origin.clone().addScaledVector(dir, 90);
      const geom = new THREE.BufferGeometry().setFromPoints([pStart, pEnd]);
      const mat = new THREE.LineBasicMaterial({
        color: '#22d3ee',
        transparent: true,
        opacity: 0.75,
      });
      objs.push(new THREE.Line(geom, mat));
    }
    return objs;
  }, [mates, instances, solvedTransforms, bodies, libraryMeshes]);

  useEffect(() => {
    return () => {
      lineObjects.forEach((obj) => {
        obj.geometry.dispose();
        (obj.material as THREE.Material).dispose();
      });
    };
  }, [lineObjects]);

  const activeTriads = useMemo(() => {
    const triads: Array<{
      key: string;
      origin: [number, number, number];
      normal: [number, number, number];
      xAxis?: [number, number, number];
    }> = [];

    const pushRef = (
      key: string,
      ref: { instanceId: string; topologyIndex: number } | null | undefined,
    ) => {
      if (!ref) return;
      const inst = instances.find((i) => i.id === ref.instanceId);
      if (!inst || inst.hidden || inst.suppressed) return;
      const mesh =
        partStudioMeshesById[inst.partId]?.[0] ??
        libraryMeshes[inst.partId] ??
        (inst.partId === 'part-studio-1' ? bodies[0] : undefined);
      const face = mesh?.faceInfos[ref.topologyIndex];
      const origRaw = face?.axis?.origin ?? face?.frame?.origin;
      const normRaw = face?.axis?.direction ?? face?.frame?.normal;
      if (!origRaw || !normRaw) return;

      const mat = new THREE.Matrix4().fromArray(
        solvedTransforms[inst.id] ?? inst.transform,
      );
      const o = new THREE.Vector3(...origRaw).applyMatrix4(mat);
      const n = new THREE.Vector3(...normRaw)
        .transformDirection(mat)
        .normalize();
      const x = face?.frame?.xDir
        ? new THREE.Vector3(...face.frame.xDir)
            .transformDirection(mat)
            .normalize()
        : undefined;
      triads.push({
        key,
        origin: [o.x, o.y, o.z],
        normal: [n.x, n.y, n.z],
        xAxis: x ? [x.x, x.y, x.z] : undefined,
      });
    };

    if (mateCreator.active && mateCreator.refA) {
      pushRef('creator-refA', mateCreator.refA);
    }
    if (assemblySelection?.kind === 'mate') {
      const selMate = mates.find((m) => m.id === assemblySelection.mateId);
      if (selMate) {
        pushRef(`${selMate.id}-a`, selMate.referenceA);
        pushRef(`${selMate.id}-b`, selMate.referenceB);
      }
    }
    return triads;
  }, [
    mates,
    instances,
    solvedTransforms,
    assemblySelection,
    mateCreator.active,
    mateCreator.refA,
    bodies,
    partStudioMeshesById,
    libraryMeshes,
  ]);

  return (
    <group name="mate-indicators">
      {lineObjects.map((obj, idx) => (
        <primitive key={idx} object={obj} />
      ))}
      {activeTriads.map((t) => (
        <MateConnectorTriad
          key={t.key}
          origin={t.origin}
          normal={t.normal}
          xAxis={t.xAxis}
        />
      ))}
    </group>
  );
}

function MateAnimator() {
  const stepAnimatedMates = useCadStore((s) => s.stepAnimatedMates);
  const stepMotionStudy = useCadStore((s) => s.stepMotionStudy);
  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05);
    stepAnimatedMates(dt);
    stepMotionStudy(dt);
  });
  return null;
}

const EMPTY_LIST: never[] = [];

export function AssemblyViewport() {
  const instances = useCadStore((s) => s.assembly.instances);
  const patterns = useCadStore((s) => s.assembly.patterns);
  const rawMirrors = useCadStore((s) => s.assembly.mirrors);
  const rawAssemblyFeatures = useCadStore((s) => s.assembly.assemblyFeatures);
  const mirrors = rawMirrors ?? EMPTY_LIST;
  const assemblyFeatures = rawAssemblyFeatures ?? EMPTY_LIST;
  const explode = useCadStore((s) => s.assembly.explode);
  const solvedTransforms = useCadStore((s) => s.solvedAssemblyTransforms);
  const bodies = useCadStore((s) => s.bodies);
  const partStudioMeshesById = useCadStore((s) => s.partStudioMeshesById);
  const libraryMeshes = useCadStore((s) => s.libraryMeshes);
  const interferencePairs = useCadStore((s) => s.interferencePairs);
  const mateCreator = useCadStore((s) => s.mateCreator);
  const assemblySelection = useCadStore((s) => s.assemblySelection);
  const assemblyTransformMode = useCadStore((s) => s.assemblyTransformMode);
  const updateInstancePose = useCadStore((s) => s.updateInstancePose);
  const cancelMateCreation = useCadStore((s) => s.cancelMateCreation);
  const setAssemblySelection = useCadStore((s) => s.setAssemblySelection);
  const setHoveredAssemblyFace = useCadStore((s) => s.setHoveredAssemblyFace);

  const cubeRef = useRef<HTMLDivElement>(null);
  const triadPivotRef = useRef<THREE.Group>(null);

  const meshesByPartId = useMemo<AssemblyMeshesMap>(() => {
    const map: AssemblyMeshesMap = { ...libraryMeshes };
    for (const [tabId, tabBodies] of Object.entries(partStudioMeshesById)) {
      if (tabBodies[0]) map[tabId] = tabBodies[0];
    }
    if (bodies[0] && !map['part-studio-1']) {
      map['part-studio-1'] = bodies[0];
    }
    return map;
  }, [bodies, libraryMeshes, partStudioMeshesById]);

  const derivedInstances = useMemo(
    () =>
      expandAssemblyPatterns(instances, patterns, solvedTransforms, mirrors),
    [instances, patterns, solvedTransforms, mirrors],
  );

  const selectedTransformInst =
    assemblyTransformMode !== 'none' &&
    (assemblySelection?.kind === 'instance' || assemblySelection?.kind === 'face')
      ? instances.find((i) => i.id === assemblySelection.instanceId && !i.grounded) ?? null
      : null;

  const explodeResult = useMemo(
    () => computeExplodedTransforms(derivedInstances, explode, meshesByPartId),
    [derivedInstances, explode, meshesByPartId],
  );

  const refAInstance = mateCreator.refA
    ? instances.find((i) => i.id === mateCreator.refA?.instanceId)
    : null;
  const activeMateMeta = getMateTypeMeta(mateCreator.type);

  return (
    <div className="relative h-full w-full overflow-hidden bg-[#0f1115]">
      <Canvas
        shadows
        dpr={[1, 2]}
        gl={{
          antialias: true,
          preserveDrawingBuffer: true,
          localClippingEnabled: true,
        }}
        onPointerMissed={() => {
          setAssemblySelection(null);
          setHoveredAssemblyFace(null);
        }}
      >
        <color attach="background" args={['#0f1115']} />

        <ambientLight intensity={0.55} />
        <directionalLight position={[120, -140, 200]} intensity={1.15} />
        <directionalLight
          position={[-140, 120, 100]}
          intensity={0.55}
          color="#cbd5e1"
        />
        <directionalLight
          position={[0, 80, -140]}
          intensity={0.35}
          color="#94a3b8"
        />

        <CameraRig cubeRef={cubeRef} />
        <OriginPlanes />
        <SectionPlaneGizmo3D />
        <MeasureOverlay3D />
        <MateAnimator />

        <group name="assembly-instances">
          {derivedInstances.map((item) => {
            if (item.sourceInstance.hidden) return null;
            const meshData = meshesByPartId[item.sourceInstance.partId];
            if (!meshData) return null;
            const displayTransform =
              explodeResult.transforms[item.renderKey] ?? item.transform;

            return (
              <AssemblyInstanceMesh
                key={item.renderKey}
                instance={item.sourceInstance}
                meshData={meshData}
                transform={displayTransform}
              />
            );
          })}
        </group>

        {/* B-Rep Interference Clash Markers */}
        {interferencePairs.map((pair, idx) => (
          <mesh key={`clash-${idx}`} position={pair.center}>
            <sphereGeometry args={[6, 16, 16]} />
            <meshBasicMaterial
              color="#ef4444"
              wireframe
              transparent
              opacity={0.85}
            />
          </mesh>
        ))}

        {/* Exploded View Trace Lines */}
        {explode.enabled &&
          explodeResult.traceLines.map((seg, i) => (
            <Line
              key={`explode-trace-${i}`}
              points={[seg.start, seg.end]}
              color="#f59e0b"
              lineWidth={1.2}
              dashed
              dashSize={3}
              gapSize={2}
              transparent
              opacity={0.75}
            />
          ))}

        <MateVisualIndicators />

        {/* Assembly Move / Rotate Triad */}
        {selectedTransformInst && (() => {
          const mat = new THREE.Matrix4().fromArray(
            solvedTransforms[selectedTransformInst.id] ?? selectedTransformInst.transform,
          );
          const pos = new THREE.Vector3();
          const quat = new THREE.Quaternion();
          const scl = new THREE.Vector3();
          mat.decompose(pos, quat, scl);
          return (
            <TransformControls
              mode={assemblyTransformMode === 'rotate' ? 'rotate' : 'translate'}
              position={pos}
              quaternion={quat}
              size={0.75}
              onObjectChange={(e) => {
                const obj = (e?.target as { object?: THREE.Object3D } | undefined)?.object;
                if (!obj) return;
                const euler = new THREE.Euler().setFromQuaternion(obj.quaternion, 'XYZ');
                updateInstancePose(
                  selectedTransformInst.id,
                  [obj.position.x, obj.position.y, obj.position.z],
                  [
                    THREE.MathUtils.radToDeg(euler.x),
                    THREE.MathUtils.radToDeg(euler.y),
                    THREE.MathUtils.radToDeg(euler.z),
                  ],
                );
              }}
            >
              <group ref={triadPivotRef} />
            </TransformControls>
          );
        })()}

        {/* Assembly Features (Hole / Cut Tool Envelopes) */}
        {assemblyFeatures
          .filter((f) => !f.suppressed)
          .map((f) => (
            <mesh key={f.id} position={f.position}>
              <cylinderGeometry args={[f.radius, f.radius, f.depth, 20]} />
              <meshBasicMaterial color="#f43f5e" wireframe transparent opacity={0.75} />
            </mesh>
          ))}
      </Canvas>

      <ViewCube cubeRef={cubeRef} />
      <SectionViewHud />
      <MeasureHudOverlay />

      {/* Interactive Mate Creation Banner */}
      {mateCreator.active && (
        <div className="pointer-events-none absolute top-3 left-1/2 z-30 -translate-x-1/2">
          <div className="pointer-events-auto flex items-center gap-3 rounded-lg border border-emerald-500/45 bg-[#15181e]/95 px-4 py-2 text-xs shadow-xl backdrop-blur-sm">
            <span className="rounded bg-emerald-500/20 px-2 py-0.5 text-[10px] font-semibold uppercase text-emerald-300">
              {activeMateMeta.label} Mate ({activeMateMeta.dof})
            </span>
            <span className="text-slate-200">
              {!mateCreator.refA
                ? activeMateMeta.requires === 'cylindrical'
                  ? 'Step 1/2: Click first cylindrical face'
                  : activeMateMeta.requires === 'planar'
                    ? 'Step 1/2: Click first planar face'
                    : 'Step 1/2: Click first face (planar or cylindrical)'
                : `Step 2/2: Click target face on another part (A: ${refAInstance?.name ?? ''})`}
            </span>
            <button
              type="button"
              onClick={cancelMateCreation}
              className="flex items-center gap-1 rounded border border-[#2a303c] bg-[#1c2029] px-2 py-1 text-[11px] text-slate-300 hover:text-white cursor-pointer"
            >
              <X className="h-3 w-3" />
              <span>Cancel</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
