import * as THREE from 'three';
import type { Matrix4Tuple } from '../assembly/types';
import type {
  EdgeInfo,
  FaceInfo,
  MeasurePick,
  SectionViewConfig,
} from '../types/cad';

/**
 * Constructs a Three.js clipping plane from SectionViewConfig.
 * Note: Three.js clips points where plane.distanceToPoint(p) < 0,
 * so normal points toward the KEPT half-space.
 */
export function buildSectionClipPlane(
  cfg: SectionViewConfig,
): THREE.Plane | null {
  if (!cfg.enabled) return null;

  const baseNormal =
    cfg.plane === 'XY'
      ? new THREE.Vector3(0, 0, -1)
      : cfg.plane === 'XZ'
        ? new THREE.Vector3(0, 1, 0)
        : new THREE.Vector3(-1, 0, 0);

  if (cfg.flipped) {
    baseNormal.negate();
  }

  const planeOrigin =
    cfg.plane === 'XY'
      ? new THREE.Vector3(0, 0, cfg.offsetMm)
      : cfg.plane === 'XZ'
        ? new THREE.Vector3(0, cfg.offsetMm, 0)
        : new THREE.Vector3(cfg.offsetMm, 0, 0);

  return new THREE.Plane().setFromNormalAndCoplanarPoint(
    baseNormal,
    planeOrigin,
  );
}

export interface MeasurementSummary {
  distanceMm: number | null;
  dx: number | null;
  dy: number | null;
  dz: number | null;
  angleDeg: number | null;
}

export function computeMeasurementSummary(
  picks: MeasurePick[],
): MeasurementSummary {
  if (picks.length < 2) {
    return {
      distanceMm: null,
      dx: null,
      dy: null,
      dz: null,
      angleDeg: null,
    };
  }

  const a = picks[0];
  const b = picks[1];
  const dx = Math.abs(b.point[0] - a.point[0]);
  const dy = Math.abs(b.point[1] - a.point[1]);
  const dz = Math.abs(b.point[2] - a.point[2]);
  const distanceMm = Math.hypot(dx, dy, dz);

  let angleDeg: number | null = null;
  const dirA = a.normal ?? a.axisDir;
  const dirB = b.normal ?? b.axisDir;
  if (dirA && dirB) {
    const vA = new THREE.Vector3(...dirA).normalize();
    const vB = new THREE.Vector3(...dirB).normalize();
    const dot = THREE.MathUtils.clamp(vA.dot(vB), -1, 1);
    angleDeg = THREE.MathUtils.radToDeg(Math.acos(dot));
  }

  return { distanceMm, dx, dy, dz, angleDeg };
}

export function buildFaceMeasurePick(
  label: string,
  faceInfo: FaceInfo | undefined,
  hitPoint: [number, number, number],
  worldMatrix?: Matrix4Tuple,
): MeasurePick {
  const mat = worldMatrix ? new THREE.Matrix4().fromArray(worldMatrix) : null;
  const rawOrigin = faceInfo?.axis?.origin ?? faceInfo?.frame?.origin ?? hitPoint;
  const ptVec = new THREE.Vector3(...rawOrigin);
  if (mat && (faceInfo?.axis || faceInfo?.frame)) {
    ptVec.applyMatrix4(mat);
  }

  let normal: [number, number, number] | undefined;
  if (faceInfo?.frame?.normal) {
    const nVec = new THREE.Vector3(...faceInfo.frame.normal);
    if (mat) nVec.transformDirection(mat);
    nVec.normalize();
    normal = [nVec.x, nVec.y, nVec.z];
  }

  let axisDir: [number, number, number] | undefined;
  if (faceInfo?.axis?.direction) {
    const aVec = new THREE.Vector3(...faceInfo.axis.direction);
    if (mat) aVec.transformDirection(mat);
    aVec.normalize();
    axisDir = [aVec.x, aVec.y, aVec.z];
  }

  return {
    id: `mp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    label,
    point: faceInfo?.axis
      ? [ptVec.x, ptVec.y, ptVec.z]
      : hitPoint,
    normal,
    axisDir,
    radius: faceInfo?.axis?.radius,
  };
}

export function buildEdgeMeasurePick(
  label: string,
  edgeInfo: EdgeInfo | undefined,
  hitPoint: [number, number, number],
): MeasurePick {
  const mid: [number, number, number] = edgeInfo
    ? [
        (edgeInfo.startPoint[0] + edgeInfo.endPoint[0]) / 2,
        (edgeInfo.startPoint[1] + edgeInfo.endPoint[1]) / 2,
        (edgeInfo.startPoint[2] + edgeInfo.endPoint[2]) / 2,
      ]
    : hitPoint;

  let axisDir: [number, number, number] | undefined;
  if (edgeInfo) {
    const d = new THREE.Vector3(
      edgeInfo.endPoint[0] - edgeInfo.startPoint[0],
      edgeInfo.endPoint[1] - edgeInfo.startPoint[1],
      edgeInfo.endPoint[2] - edgeInfo.startPoint[2],
    );
    if (d.lengthSq() > 1e-6) {
      d.normalize();
      axisDir = [d.x, d.y, d.z];
    }
  }

  return {
    id: `mp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    label,
    point: mid,
    axisDir,
    length: edgeInfo?.length,
  };
}
