import { useMemo } from 'react';
import * as THREE from 'three';
import { useCadStore } from '../../store/useCadStore';
import type { OriginPlaneId, SketchPlaneFrame } from '../../types/cad';

interface PlaneConfig {
  id: OriginPlaneId;
  rotation: [number, number, number];
  color: string;
  selectedColor: string;
}

const PLANE_SIZE = 120;

const PLANES: PlaneConfig[] = [
  {
    id: 'XY',
    rotation: [0, 0, 0],
    color: '#3b82f6',
    selectedColor: '#60a5fa',
  },
  {
    id: 'XZ',
    rotation: [Math.PI / 2, 0, 0],
    color: '#10b981',
    selectedColor: '#34d399',
  },
  {
    id: 'YZ',
    rotation: [0, Math.PI / 2, 0],
    color: '#f59e0b',
    selectedColor: '#fbbf24',
  },
];

function createPlaneOutline(): THREE.BufferGeometry {
  const half = PLANE_SIZE / 2;
  const pts = [
    new THREE.Vector3(-half, -half, 0),
    new THREE.Vector3(half, -half, 0),
    new THREE.Vector3(half, half, 0),
    new THREE.Vector3(-half, half, 0),
  ];
  return new THREE.BufferGeometry().setFromPoints(pts);
}

function makeFrameQuat(frame: SketchPlaneFrame): THREE.Quaternion {
  const m = new THREE.Matrix4().makeBasis(
    new THREE.Vector3(...frame.xDir),
    new THREE.Vector3(...frame.yDir),
    new THREE.Vector3(...frame.normal),
  );
  return new THREE.Quaternion().setFromRotationMatrix(m);
}

export function OriginPlanes() {
  const showOriginPlanes = useCadStore((s) => s.showOriginPlanes);
  const planeVisibility = useCadStore((s) => s.planeVisibility);
  const constructionPlanes = useCadStore((s) => s.constructionPlanes);
  const selection = useCadStore((s) => s.selection);
  const setSelection = useCadStore((s) => s.setSelection);
  const pickingSketchPlane = useCadStore((s) => s.pickingSketchPlane);
  const activeSketchId = useCadStore((s) => s.activeSketchId);
  const createSketchOnOriginPlane = useCadStore(
    (s) => s.createSketchOnOriginPlane,
  );
  const createSketchOnPlaneFeature = useCadStore(
    (s) => s.createSketchOnPlaneFeature,
  );

  const outlineGeom = useMemo(() => createPlaneOutline(), []);

  const axisLines = useMemo(() => {
    const mkAxis = (end: [number, number, number]) =>
      new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(0, 0, 0),
        new THREE.Vector3(...end),
      ]);
    return {
      x: mkAxis([42, 0, 0]),
      y: mkAxis([0, 42, 0]),
      z: mkAxis([0, 0, 42]),
    };
  }, []);

  return (
    <group name="origin-reference">
      {/* Subtle CAD XY reference grid (rotated from Three.js XZ default to Z-up XY) */}
      <gridHelper
        args={[300, 30, '#2a3241', '#1c212b']}
        rotation={[Math.PI / 2, 0, 0]}
        position={[0, 0, -0.02]}
      />

      {/* Origin Triad Axes */}
      <lineSegments geometry={axisLines.x}>
        <lineBasicMaterial color="#ef4444" transparent opacity={0.85} />
      </lineSegments>
      <lineSegments geometry={axisLines.y}>
        <lineBasicMaterial color="#22c55e" transparent opacity={0.85} />
      </lineSegments>
      <lineSegments geometry={axisLines.z}>
        <lineBasicMaterial color="#3b82f6" transparent opacity={0.85} />
      </lineSegments>

      {/* Interactive Reference Planes */}
      {(showOriginPlanes || pickingSketchPlane) &&
        !activeSketchId &&
        PLANES.map((plane) => {
          if (!pickingSketchPlane && !planeVisibility[plane.id]) return null;
          const isSelected =
            selection?.kind === 'plane' && selection.planeId === plane.id;
          const tint = pickingSketchPlane
            ? '#38bdf8'
            : isSelected
              ? plane.selectedColor
              : plane.color;

          return (
            <group key={plane.id} rotation={plane.rotation}>
              <mesh
                onClick={(e) => {
                  e.stopPropagation();
                  if (pickingSketchPlane) {
                    createSketchOnOriginPlane(plane.id);
                  } else {
                    setSelection({ kind: 'plane', planeId: plane.id });
                  }
                }}
              >
                <planeGeometry args={[PLANE_SIZE, PLANE_SIZE]} />
                <meshBasicMaterial
                  color={tint}
                  transparent
                  opacity={pickingSketchPlane ? 0.14 : isSelected ? 0.16 : 0.055}
                  side={THREE.DoubleSide}
                  depthWrite={false}
                />
              </mesh>
              <lineLoop geometry={outlineGeom}>
                <lineBasicMaterial
                  color={tint}
                  transparent
                  opacity={
                    pickingSketchPlane ? 0.85 : isSelected ? 0.95 : 0.45
                  }
                />
              </lineLoop>
            </group>
          );
        })}

      {/* Custom Offset / Angled Construction Planes */}
      {!activeSketchId &&
        constructionPlanes.map((cp) => {
          const isSelected =
            selection?.kind === 'feature' &&
            selection.featureId === cp.featureId;
          const tint = pickingSketchPlane
            ? '#38bdf8'
            : isSelected
              ? '#c084fc'
              : '#a855f7';
          const quat = makeFrameQuat(cp.frame);
          return (
            <group
              key={cp.featureId}
              position={cp.frame.origin}
              quaternion={quat}
            >
              <mesh
                onClick={(e) => {
                  e.stopPropagation();
                  if (pickingSketchPlane) {
                    createSketchOnPlaneFeature(cp.featureId);
                  } else {
                    setSelection({ kind: 'feature', featureId: cp.featureId });
                  }
                }}
              >
                <planeGeometry args={[PLANE_SIZE * 0.9, PLANE_SIZE * 0.9]} />
                <meshBasicMaterial
                  color={tint}
                  transparent
                  opacity={pickingSketchPlane ? 0.16 : isSelected ? 0.2 : 0.08}
                  side={THREE.DoubleSide}
                  depthWrite={false}
                />
              </mesh>
              <lineLoop geometry={outlineGeom} scale={[0.9, 0.9, 1]}>
                <lineBasicMaterial
                  color={tint}
                  transparent
                  opacity={
                    pickingSketchPlane ? 0.9 : isSelected ? 0.95 : 0.6
                  }
                />
              </lineLoop>
            </group>
          );
        })}
    </group>
  );
}
