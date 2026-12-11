import { useEffect, useRef, type ComponentRef, type RefObject } from 'react';
import * as THREE from 'three';
import { useFrame, useThree } from '@react-three/fiber';
import {
  OrbitControls,
  OrthographicCamera,
  PerspectiveCamera,
} from '@react-three/drei';
import { useCadStore } from '../../store/useCadStore';
import type { CameraPreset } from '../../types/cad';

// Ensure CAD Z-up coordinate convention across Three.js
THREE.Object3D.DEFAULT_UP.set(0, 0, 1);

interface CameraRigProps {
  cubeRef: RefObject<HTMLDivElement | null>;
}

const PRESET_DIRECTIONS: Record<CameraPreset, THREE.Vector3> = {
  iso: new THREE.Vector3(1, -1, 0.85).normalize(),
  // Slight Y epsilon prevents OrbitControls gimbal-lock when looking straight down Z
  top: new THREE.Vector3(0, -0.001, 1).normalize(),
  bottom: new THREE.Vector3(0, 0.001, -1).normalize(),
  front: new THREE.Vector3(0, -1, 0),
  back: new THREE.Vector3(0, 1, 0),
  right: new THREE.Vector3(1, 0, 0),
  left: new THREE.Vector3(-1, 0, 0),
};

// Maps ViewCube CSS-local axes (x=right, y=down, z=front) into Three.js Z-up world axes
const CUBE_TO_WORLD = new THREE.Matrix4().set(
  1, 0, 0, 0,
  0, 0, -1, 0,
  0, -1, 0, 0,
  0, 0, 0, 1,
);

const FLIP_CSS_Y = new THREE.Matrix4().makeScale(1, -1, 1);

export function CameraRig({ cubeRef }: CameraRigProps) {
  const projectionMode = useCadStore((s) => s.projectionMode);
  const cameraCommand = useCadStore((s) => s.cameraCommand);
  const bodies = useCadStore((s) => s.bodies);
  const activeSketchId = useCadStore((s) => s.activeSketchId);
  const sketchTool = useCadStore((s) => s.sketchTool);
  const isDraggingSketchEntity = useCadStore((s) => s.isDraggingSketchEntity);
  const lockLeftForSketch = activeSketchId !== null && sketchTool !== 'select';

  const controlsRef = useRef<ComponentRef<typeof OrbitControls>>(null);
  const perspRef = useRef<THREE.PerspectiveCamera>(null);
  const orthoRef = useRef<THREE.OrthographicCamera>(null);

  const { camera, size } = useThree();

  // Persistent camera state preserved across Persp <-> Ortho switches
  const targetVec = useRef(new THREE.Vector3(0, 0, 12));
  const offsetVec = useRef(new THREE.Vector3(110, -110, 95));
  const prevProjection = useRef(projectionMode);

  // Smooth camera transition state
  const animRef = useRef<{
    active: boolean;
    fromPos: THREE.Vector3;
    toPos: THREE.Vector3;
    fromTarget: THREE.Vector3;
    toTarget: THREE.Vector3;
    progress: number;
  } | null>(null);

  // Reusable math scratch objects for zero-GC 60fps ViewCube sync
  const scratchViewRot = useRef(new THREE.Matrix4());
  const scratchCubeMat = useRef(new THREE.Matrix4());

  // Sync camera pose when toggling Perspective <-> Orthographic
  useEffect(() => {
    if (prevProjection.current === projectionMode) return;
    prevProjection.current = projectionMode;

    const target = targetVec.current;
    const distance = offsetVec.current.length();

    if (projectionMode === 'orthographic' && orthoRef.current) {
      const cam = orthoRef.current;
      cam.position.copy(target).add(offsetVec.current);
      cam.up.set(0, 0, 1);
      cam.lookAt(target);
      // Match apparent size at target distance using a 45 deg FOV reference
      const visibleHeight = 2 * distance * Math.tan(THREE.MathUtils.degToRad(45 / 2));
      cam.zoom = size.height / Math.max(visibleHeight, 10);
      cam.updateProjectionMatrix();
    } else if (projectionMode === 'perspective' && perspRef.current) {
      const cam = perspRef.current;
      cam.position.copy(target).add(offsetVec.current);
      cam.up.set(0, 0, 1);
      cam.lookAt(target);
      cam.updateProjectionMatrix();
    }

    if (controlsRef.current) {
      controlsRef.current.target.copy(target);
      controlsRef.current.update();
    }
  }, [projectionMode, size.height]);

  // Execute preset or fit camera commands
  useEffect(() => {
    if (cameraCommand.nonce === 0) return;

    const currentTarget = controlsRef.current
      ? controlsRef.current.target.clone()
      : targetVec.current.clone();

    let nextTarget = currentTarget.clone();
    let dir = camera.position.clone().sub(currentTarget);
    let dist = dir.length() || 160;
    dir.normalize();

    if (cameraCommand.preset === 'align-plane' && cameraCommand.frame) {
      const frame = cameraCommand.frame;
      nextTarget = new THREE.Vector3(...frame.origin);
      dir = new THREE.Vector3(...frame.normal).normalize();

      // Nudge near-Z normals slightly so Z-up OrbitControls avoids polar gimbal lock
      if (Math.abs(dir.x) < 1e-4 && Math.abs(dir.y) < 1e-4) {
        dir.set(0, dir.z >= 0 ? -0.001 : 0.001, dir.z >= 0 ? 1 : -1).normalize();
      }

      dist = Math.min(220, Math.max(85, dist));
      if (projectionMode === 'orthographic' && orthoRef.current) {
        const visibleHeight =
          2 * dist * Math.tan(THREE.MathUtils.degToRad(42 / 2));
        orthoRef.current.zoom = size.height / Math.max(visibleHeight, 10);
        orthoRef.current.updateProjectionMatrix();
      }
    } else if (cameraCommand.preset === 'fit') {
      if (bodies.length > 0) {
        const min = new THREE.Vector3(Infinity, Infinity, Infinity);
        const max = new THREE.Vector3(-Infinity, -Infinity, -Infinity);
        for (const body of bodies) {
          min.min(new THREE.Vector3(...body.summary.boundingBox.min));
          max.max(new THREE.Vector3(...body.summary.boundingBox.max));
        }
        nextTarget = min.clone().add(max).multiplyScalar(0.5);
        const diag = max.distanceTo(min) || 80;
        dist = Math.max(diag * 1.85, 60);
      } else {
        nextTarget.set(0, 0, 0);
        dist = 160;
      }

      if (projectionMode === 'orthographic' && orthoRef.current) {
        orthoRef.current.zoom = Math.min(size.width, size.height) / (dist * 0.9);
        orthoRef.current.updateProjectionMatrix();
      }
    } else if (cameraCommand.preset !== 'align-plane') {
      dir = PRESET_DIRECTIONS[cameraCommand.preset].clone();
    }

    const toPos = nextTarget.clone().addScaledVector(dir, dist);
    animRef.current = {
      active: true,
      fromPos: camera.position.clone(),
      toPos,
      fromTarget: currentTarget,
      toTarget: nextTarget,
      progress: 0,
    };
  }, [cameraCommand, bodies, camera, projectionMode, size.width, size.height]);

  useFrame((_, delta) => {
    const controls = controlsRef.current;

    if (animRef.current?.active && controls) {
      const anim = animRef.current;
      anim.progress = Math.min(1, anim.progress + delta * 5.2);
      const t = 1 - Math.pow(1 - anim.progress, 3); // cubic ease-out

      camera.position.lerpVectors(anim.fromPos, anim.toPos, t);
      controls.target.lerpVectors(anim.fromTarget, anim.toTarget, t);
      controls.update();

      if (anim.progress >= 1) {
        anim.active = false;
      }
    }

    if (controls) {
      targetVec.current.copy(controls.target);
      offsetVec.current.copy(camera.position).sub(controls.target);
    }

    // Update ViewCube DOM CSS matrix3d directly without React re-render
    if (cubeRef.current) {
      camera.updateMatrixWorld();
      const viewRot = scratchViewRot.current.copy(camera.matrixWorldInverse);
      viewRot.setPosition(0, 0, 0);

      const cubeMat = scratchCubeMat.current
        .copy(FLIP_CSS_Y)
        .multiply(viewRot)
        .multiply(CUBE_TO_WORLD);

      const e = cubeMat.elements;
      cubeRef.current.style.transform = `matrix3d(${e[0]},${e[1]},${e[2]},${e[3]},${e[4]},${e[5]},${e[6]},${e[7]},${e[8]},${e[9]},${e[10]},${e[11]},${e[12]},${e[13]},${e[14]},${e[15]})`;
    }
  });

  return (
    <>
      <PerspectiveCamera
        ref={perspRef}
        makeDefault={projectionMode === 'perspective'}
        position={[110, -110, 95]}
        fov={42}
        near={0.5}
        far={5000}
        up={[0, 0, 1]}
      />
      <OrthographicCamera
        ref={orthoRef}
        makeDefault={projectionMode === 'orthographic'}
        position={[110, -110, 95]}
        zoom={4}
        near={-2000}
        far={5000}
        up={[0, 0, 1]}
      />
      <OrbitControls
        ref={controlsRef}
        makeDefault
        enabled={!isDraggingSketchEntity}
        mouseButtons={
          lockLeftForSketch
            ? {
                LEFT: undefined as unknown as THREE.MOUSE,
                MIDDLE: THREE.MOUSE.DOLLY,
                RIGHT: THREE.MOUSE.ROTATE,
              }
            : {
                LEFT: THREE.MOUSE.ROTATE,
                MIDDLE: THREE.MOUSE.DOLLY,
                RIGHT: THREE.MOUSE.PAN,
              }
        }
        enableDamping
        dampingFactor={0.08}
        target={[0, 0, 12]}
        minDistance={12}
        maxDistance={1800}
        onStart={() => {
          if (animRef.current) {
            animRef.current.active = false;
          }
        }}
      />
    </>
  );
}
