import * as THREE from 'three';
import type { AxisId, FaceInfo } from '../types/cad';
import type {
  AssemblyGroup,
  AssemblyMeshesMap,
  AssemblyMirror,
  AssemblyNamedPosition,
  AssemblyPattern,
  AssemblyRelation,
  ExplodeConfig,
  MateConstraint,
  MateDiagnostic,
  Matrix4Tuple,
  PartInstance,
} from './types';

export const IDENTITY_MATRIX4: Matrix4Tuple = [
  1, 0, 0, 0,
  0, 1, 0, 0,
  0, 0, 1, 0,
  0, 0, 0, 1,
];

export function composeMatrix4(
  pos: [number, number, number],
  rotDeg: [number, number, number],
): Matrix4Tuple {
  const euler = new THREE.Euler(
    THREE.MathUtils.degToRad(rotDeg[0]),
    THREE.MathUtils.degToRad(rotDeg[1]),
    THREE.MathUtils.degToRad(rotDeg[2]),
    'XYZ',
  );
  const quat = new THREE.Quaternion().setFromEuler(euler);
  const mat = new THREE.Matrix4().compose(
    new THREE.Vector3(...pos),
    quat,
    new THREE.Vector3(1, 1, 1),
  );
  return Array.from(mat.elements) as Matrix4Tuple;
}

export function decomposeMatrix4(m: Matrix4Tuple): {
  position: [number, number, number];
  rotationDeg: [number, number, number];
} {
  const mat = new THREE.Matrix4().fromArray(m);
  const pos = new THREE.Vector3();
  const quat = new THREE.Quaternion();
  const scale = new THREE.Vector3();
  mat.decompose(pos, quat, scale);
  const euler = new THREE.Euler().setFromQuaternion(quat, 'XYZ');
  return {
    position: [pos.x, pos.y, pos.z],
    rotationDeg: [
      THREE.MathUtils.radToDeg(euler.x),
      THREE.MathUtils.radToDeg(euler.y),
      THREE.MathUtils.radToDeg(euler.z),
    ],
  };
}

function orthoAxis(dir: THREE.Vector3): THREE.Vector3 {
  const cand =
    Math.abs(dir.z) < 0.9
      ? new THREE.Vector3(0, 0, 1)
      : new THREE.Vector3(1, 0, 0);
  return cand.cross(dir).normalize();
}

function rotationBetweenUnitVectors(
  from: THREE.Vector3,
  to: THREE.Vector3,
): THREE.Quaternion {
  const d = from.dot(to);
  if (d > 0.9999999) return new THREE.Quaternion();
  if (d < -0.999999) {
    return new THREE.Quaternion().setFromAxisAngle(orthoAxis(from), Math.PI);
  }
  return new THREE.Quaternion().setFromUnitVectors(from, to);
}

function rotateMatrixAroundWorldPoint(
  mat: THREE.Matrix4,
  pivotWorld: THREE.Vector3,
  quat: THREE.Quaternion,
) {
  const toOrigin = new THREE.Matrix4().makeTranslation(
    -pivotWorld.x,
    -pivotWorld.y,
    -pivotWorld.z,
  );
  const rot = new THREE.Matrix4().makeRotationFromQuaternion(quat);
  const back = new THREE.Matrix4().makeTranslation(
    pivotWorld.x,
    pivotWorld.y,
    pivotWorld.z,
  );
  mat.premultiply(toOrigin).premultiply(rot).premultiply(back);
}

function translateMatrix(mat: THREE.Matrix4, delta: THREE.Vector3) {
  const tr = new THREE.Matrix4().makeTranslation(delta.x, delta.y, delta.z);
  mat.premultiply(tr);
}

function transformPoint(
  mat: THREE.Matrix4,
  pt: [number, number, number],
): THREE.Vector3 {
  return new THREE.Vector3(pt[0], pt[1], pt[2]).applyMatrix4(mat);
}

function transformDirection(
  mat: THREE.Matrix4,
  dir: [number, number, number],
): THREE.Vector3 {
  return new THREE.Vector3(dir[0], dir[1], dir[2])
    .transformDirection(mat)
    .normalize();
}

interface WorldConnector {
  origin: THREE.Vector3;
  zDir: THREE.Vector3;
  xDir: THREE.Vector3;
  isPlanar: boolean;
  isCylinder: boolean;
  radius: number;
}

function getWorldConnector(
  face: FaceInfo,
  mat: THREE.Matrix4,
): WorldConnector | null {
  if (face.isPlanar && face.frame) {
    const origin = transformPoint(mat, face.frame.origin);
    const zDir = transformDirection(mat, face.frame.normal);
    const xDir = transformDirection(mat, face.frame.xDir);
    return { origin, zDir, xDir, isPlanar: true, isCylinder: false, radius: 0 };
  }
  if (face.axis) {
    const origin = transformPoint(mat, face.axis.origin);
    const zDir = transformDirection(mat, face.axis.direction);
    const baseLocalX =
      Math.abs(face.axis.direction[2]) < 0.9
        ? ([0, 0, 1] as [number, number, number])
        : ([1, 0, 0] as [number, number, number]);
    const xRaw = transformDirection(mat, baseLocalX);
    const xDir = xRaw.sub(zDir.clone().multiplyScalar(xRaw.dot(zDir)));
    if (xDir.lengthSq() < 1e-8) {
      xDir.copy(orthoAxis(zDir));
    } else {
      xDir.normalize();
    }
    return {
      origin,
      zDir,
      xDir,
      isPlanar: false,
      isCylinder: true,
      radius: face.axis.radius,
    };
  }
  return null;
}

export function clampMateAngle(mate: MateConstraint): number {
  let a = mate.angleDeg ?? 0;
  if (mate.minAngleDeg !== undefined) a = Math.max(mate.minAngleDeg, a);
  if (mate.maxAngleDeg !== undefined) a = Math.min(mate.maxAngleDeg, a);
  return a;
}

export function clampMateTravel(mate: MateConstraint): number {
  let t = mate.travelMm ?? 0;
  if (mate.minTravelMm !== undefined) t = Math.max(mate.minTravelMm, t);
  if (mate.maxTravelMm !== undefined) t = Math.min(mate.maxTravelMm, t);
  return t;
}

function alignXAroundZ(
  cAnchor: WorldConnector,
  cMovable: WorldConnector,
  axisWorld: THREE.Vector3,
  desiredAngleDeg: number,
  matMovable: THREE.Matrix4,
): number {
  const projA = cAnchor.xDir
    .clone()
    .sub(axisWorld.clone().multiplyScalar(cAnchor.xDir.dot(axisWorld)));
  const projM = cMovable.xDir
    .clone()
    .sub(axisWorld.clone().multiplyScalar(cMovable.xDir.dot(axisWorld)));
  if (projA.lengthSq() < 1e-8 || projM.lengthSq() < 1e-8) return 0;
  projA.normalize();
  projM.normalize();

  const desiredX = projA
    .clone()
    .applyAxisAngle(axisWorld, THREE.MathUtils.degToRad(desiredAngleDeg))
    .normalize();
  const angle = Math.atan2(
    axisWorld.dot(projM.clone().cross(desiredX)),
    THREE.MathUtils.clamp(projM.dot(desiredX), -1, 1),
  );
  if (Math.abs(angle) > 1e-6) {
    const q = new THREE.Quaternion().setFromAxisAngle(axisWorld, angle);
    rotateMatrixAroundWorldPoint(matMovable, cMovable.origin, q);
    return Math.abs(angle) * 5;
  }
  return 0;
}

function solveSingleMatePair(
  mate: MateConstraint,
  faceAnchor: FaceInfo,
  faceMovable: FaceInfo,
  matAnchor: THREE.Matrix4,
  matMovable: THREE.Matrix4,
  swap: boolean,
  anchorFace2?: FaceInfo,
  movableFace2?: FaceInfo,
): number {
  const cA = getWorldConnector(faceAnchor, matAnchor);
  let cM = getWorldConnector(faceMovable, matMovable);
  if (!cA || !cM) return 0;

  let maxStep = 0;
  const bothPlanar = cA.isPlanar && cM.isPlanar;
  const defaultFlip = bothPlanar ? !mate.flipped : Boolean(mate.flipped);

  // Determine target Z orientation
  const nTarget = defaultFlip ? cA.zDir.clone().negate() : cA.zDir.clone();

  if (mate.type === 'ball') {
    const shift = cA.origin.clone().sub(cM.origin);
    const len = shift.length();
    if (len > 1e-6) {
      translateMatrix(matMovable, shift);
      maxStep = Math.max(maxStep, len);
    }
    return maxStep;
  }

  if (mate.type === 'parallel') {
    const rotQ = rotationBetweenUnitVectors(cM.zDir, nTarget);
    const ang = cM.zDir.angleTo(nTarget);
    if (ang > 1e-6) {
      rotateMatrixAroundWorldPoint(matMovable, cM.origin, rotQ);
      maxStep = Math.max(maxStep, ang * 10);
    }
    return maxStep;
  }

  if (mate.type === 'tangent') {
    if (cA.isCylinder && cM.isPlanar) {
      // Cylinder anchor, planar movable: make movable normal perp to cyl axis and tangent at radius
      const radVec = cM.origin.clone().sub(cA.origin);
      radVec.sub(cA.zDir.clone().multiplyScalar(radVec.dot(cA.zDir)));
      const radialDir =
        radVec.lengthSq() > 1e-6 ? radVec.normalize() : cA.xDir.clone();
      const targetNormal = mate.flipped
        ? radialDir.clone().negate()
        : radialDir.clone();
      const rotQ = rotationBetweenUnitVectors(cM.zDir, targetNormal);
      const ang = cM.zDir.angleTo(targetNormal);
      if (ang > 1e-6) {
        rotateMatrixAroundWorldPoint(matMovable, cM.origin, rotQ);
        cM = getWorldConnector(faceMovable, matMovable)!;
        maxStep = Math.max(maxStep, ang * 10);
      }
      const signedDist = cM.origin.clone().sub(cA.origin).dot(radialDir);
      const desiredDist = cA.radius + (mate.offsetMm ?? 0);
      const delta = desiredDist - signedDist;
      if (Math.abs(delta) > 1e-6) {
        translateMatrix(matMovable, radialDir.multiplyScalar(delta));
        maxStep = Math.max(maxStep, Math.abs(delta));
      }
      return maxStep;
    }

    if (cA.isPlanar && cM.isCylinder) {
      // Plane anchor, cylinder movable: orient cyl axis parallel to plane and offset by radius
      const perpProj = cM.zDir
        .clone()
        .sub(cA.zDir.clone().multiplyScalar(cM.zDir.dot(cA.zDir)));
      const cylTargetAxis =
        perpProj.lengthSq() > 1e-6 ? perpProj.normalize() : cA.xDir.clone();
      const rotQ = rotationBetweenUnitVectors(cM.zDir, cylTargetAxis);
      const ang = cM.zDir.angleTo(cylTargetAxis);
      if (ang > 1e-6) {
        rotateMatrixAroundWorldPoint(matMovable, cM.origin, rotQ);
        cM = getWorldConnector(faceMovable, matMovable)!;
        maxStep = Math.max(maxStep, ang * 10);
      }
      const side = mate.flipped ? -1 : 1;
      const desiredDist = side * (cM.radius + (mate.offsetMm ?? 0));
      const curDist = cM.origin.clone().sub(cA.origin).dot(cA.zDir);
      const shiftScalar = desiredDist - curDist;
      if (Math.abs(shiftScalar) > 1e-6) {
        translateMatrix(matMovable, cA.zDir.clone().multiplyScalar(shiftScalar));
        maxStep = Math.max(maxStep, Math.abs(shiftScalar));
      }
      return maxStep;
    }

    if (cA.isCylinder && cM.isCylinder) {
      // Cylinder-to-cylinder external tangency
      const rotQ = rotationBetweenUnitVectors(cM.zDir, cA.zDir);
      const ang = cM.zDir.angleTo(cA.zDir);
      if (ang > 1e-6) {
        rotateMatrixAroundWorldPoint(matMovable, cM.origin, rotQ);
        cM = getWorldConnector(faceMovable, matMovable)!;
        maxStep = Math.max(maxStep, ang * 10);
      }
      const rad = cM.origin.clone().sub(cA.origin);
      rad.sub(cA.zDir.clone().multiplyScalar(rad.dot(cA.zDir)));
      const curR = rad.length();
      const radialDir = curR > 1e-6 ? rad.normalize() : cA.xDir.clone();
      const targetR = cA.radius + cM.radius + (mate.offsetMm ?? 0);
      const delta = targetR - curR;
      if (Math.abs(delta) > 1e-6) {
        translateMatrix(matMovable, radialDir.multiplyScalar(delta));
        maxStep = Math.max(maxStep, Math.abs(delta));
      }
      return maxStep;
    }
  }

  // Align Z-axis / normal for coincident, offset, fastened, revolute, slider, cylindrical, planar, pin_slot, concentric
  const rotQ = rotationBetweenUnitVectors(cM.zDir, nTarget);
  const angleDelta = cM.zDir.angleTo(nTarget);
  if (angleDelta > 1e-7) {
    rotateMatrixAroundWorldPoint(matMovable, cM.origin, rotQ);
    cM = getWorldConnector(faceMovable, matMovable)!;
    maxStep = Math.max(maxStep, angleDelta * 10);
  }

  if (mate.type === 'width') {
    const cA2 = anchorFace2 ? getWorldConnector(anchorFace2, matAnchor) : null;
    const midA = cA2
      ? cA.origin.clone().add(cA2.origin).multiplyScalar(0.5)
      : cA.origin.clone().addScaledVector(cA.zDir, (mate.offsetMm ?? 0) * 0.5 * (swap ? -1 : 1));
    const rotQ = rotationBetweenUnitVectors(cM.zDir, nTarget);
    const ang = cM.zDir.angleTo(nTarget);
    if (ang > 1e-6) {
      rotateMatrixAroundWorldPoint(matMovable, cM.origin, rotQ);
      cM = getWorldConnector(faceMovable, matMovable)!;
      maxStep = Math.max(maxStep, ang * 10);
    }
    const cM2 = movableFace2 ? getWorldConnector(movableFace2, matMovable) : null;
    const midM = cM2 ? cM.origin.clone().add(cM2.origin).multiplyScalar(0.5) : cM.origin.clone();
    const signedErr = midM.sub(midA).dot(cA.zDir);
    if (Math.abs(signedErr) > 1e-6) {
      translateMatrix(matMovable, cA.zDir.clone().multiplyScalar(-signedErr));
      maxStep = Math.max(maxStep, Math.abs(signedErr));
    }
    return maxStep;
  }

  if (mate.type === 'coincident' || mate.type === 'offset' || mate.type === 'planar') {
    const rawOffset =
      mate.type === 'coincident' ? 0 : (mate.offsetMm ?? 0);
    const desiredSignedOffset = swap
      ? mate.flipped
        ? -rawOffset
        : rawOffset
      : rawOffset;
    const currentSigned = cM.origin.clone().sub(cA.origin).dot(cA.zDir);
    const shiftScalar = desiredSignedOffset - currentSigned;
    if (Math.abs(shiftScalar) > 1e-7) {
      translateMatrix(matMovable, cA.zDir.clone().multiplyScalar(shiftScalar));
      maxStep = Math.max(maxStep, Math.abs(shiftScalar));
    }
    return maxStep;
  }

  if (mate.type === 'concentric') {
    const delta = cA.origin.clone().sub(cM.origin);
    const radialShift = delta.sub(
      cA.zDir.clone().multiplyScalar(delta.dot(cA.zDir)),
    );
    const radialLen = radialShift.length();
    if (radialLen > 1e-7) {
      translateMatrix(matMovable, radialShift);
      maxStep = Math.max(maxStep, radialLen);
    }
    if (mate.angleDeg !== undefined) {
      maxStep = Math.max(
        maxStep,
        alignXAroundZ(
          cA,
          cM,
          cA.zDir,
          swap ? -clampMateAngle(mate) : clampMateAngle(mate),
          matMovable,
        ),
      );
    }
    if (mate.travelMm !== undefined) {
      const travel = clampMateTravel(mate) * (swap ? -1 : 1);
      const curAxial = cM.origin.clone().sub(cA.origin).dot(cA.zDir);
      const dAx = travel - curAxial;
      if (Math.abs(dAx) > 1e-6) {
        translateMatrix(matMovable, cA.zDir.clone().multiplyScalar(dAx));
        maxStep = Math.max(maxStep, Math.abs(dAx));
      }
    }
    return maxStep;
  }

  if (
    mate.type === 'fastened' ||
    mate.type === 'revolute' ||
    mate.type === 'slider' ||
    mate.type === 'cylindrical' ||
    mate.type === 'pin_slot'
  ) {
    // 1. Apply driven axial angle (fastened / revolute / cylindrical / pin_slot) or lock 0 deg (slider)
    const drivenAngle =
      mate.type === 'slider'
        ? 0
        : (swap ? -clampMateAngle(mate) : clampMateAngle(mate));
    if (
      mate.type === 'fastened' ||
      mate.type === 'slider' ||
      mate.angleDeg !== undefined
    ) {
      maxStep = Math.max(
        maxStep,
        alignXAroundZ(cA, cM, cA.zDir, drivenAngle, matMovable),
      );
      cM = getWorldConnector(faceMovable, matMovable)!;
    }

    // 2. Determine target world origin along Z or slot X
    const targetOrigin = cA.origin.clone();
    if (mate.type === 'fastened' || mate.type === 'revolute') {
      const off = (mate.offsetMm ?? 0) * (swap ? -1 : 1);
      targetOrigin.addScaledVector(cA.zDir, off);
      const shift = targetOrigin.sub(cM.origin);
      if (shift.lengthSq() > 1e-10) {
        translateMatrix(matMovable, shift);
        maxStep = Math.max(maxStep, shift.length());
      }
    } else if (mate.type === 'slider' || mate.type === 'cylindrical') {
      const travel = clampMateTravel(mate) * (swap ? -1 : 1);
      if (mate.travelMm !== undefined || mate.type === 'slider') {
        targetOrigin.addScaledVector(cA.zDir, travel);
        const shift = targetOrigin.sub(cM.origin);
        if (shift.lengthSq() > 1e-10) {
          translateMatrix(matMovable, shift);
          maxStep = Math.max(maxStep, shift.length());
        }
      } else {
        // Cylindrical with radial lock only when travelMm unset
        const delta = cA.origin.clone().sub(cM.origin);
        const radial = delta.sub(
          cA.zDir.clone().multiplyScalar(delta.dot(cA.zDir)),
        );
        if (radial.lengthSq() > 1e-10) {
          translateMatrix(matMovable, radial);
          maxStep = Math.max(maxStep, radial.length());
        }
      }
    } else if (mate.type === 'pin_slot') {
      const travel = clampMateTravel(mate) * (swap ? -1 : 1);
      const zOff = (mate.offsetMm ?? 0) * (swap ? -1 : 1);
      targetOrigin.addScaledVector(cA.xDir, travel).addScaledVector(cA.zDir, zOff);
      const shift = targetOrigin.sub(cM.origin);
      if (shift.lengthSq() > 1e-10) {
        translateMatrix(matMovable, shift);
        maxStep = Math.max(maxStep, shift.length());
      }
    }
    return maxStep;
  }

  return maxStep;
}

function evaluateMateResidual(
  mate: MateConstraint,
  matA: THREE.Matrix4,
  matB: THREE.Matrix4,
  meshesByPartId: AssemblyMeshesMap,
  instA: PartInstance,
  instB: PartInstance,
): MateDiagnostic {
  const faceA = meshesByPartId[instA.partId]?.faceInfos[mate.referenceA.topologyIndex];
  const faceB = meshesByPartId[instB.partId]?.faceInfos[mate.referenceB.topologyIndex];
  if (!faceA || !faceB) {
    return { satisfied: false, residualMm: 0, error: 'Referenced face missing' };
  }

  const cA = getWorldConnector(faceA, matA);
  const cB = getWorldConnector(faceB, matB);
  if (!cA || !cB) {
    return { satisfied: false, residualMm: 0, error: 'Invalid topology connector' };
  }

  if (mate.type === 'ball') {
    const dist = cA.origin.distanceTo(cB.origin);
    return { satisfied: dist < 0.05, residualMm: dist };
  }

  if (mate.type === 'parallel') {
    const nTarget = cA.isPlanar && cB.isPlanar && !mate.flipped ? cA.zDir.clone().negate() : cA.zDir.clone();
    const angErr = cB.zDir.angleTo(nTarget) * 10;
    return { satisfied: angErr < 0.05, residualMm: angErr };
  }

  if (mate.type === 'tangent') {
    if (cA.isCylinder && cB.isPlanar) {
      const radial = cB.origin.clone().sub(cA.origin);
      radial.sub(cA.zDir.clone().multiplyScalar(radial.dot(cA.zDir)));
      const err = Math.abs(radial.length() - (cA.radius + (mate.offsetMm ?? 0)));
      return { satisfied: err < 0.08, residualMm: err };
    }
    if (cA.isPlanar && cB.isCylinder) {
      const dist = Math.abs(cB.origin.clone().sub(cA.origin).dot(cA.zDir));
      const err = Math.abs(dist - (cB.radius + (mate.offsetMm ?? 0)));
      return { satisfied: err < 0.08, residualMm: err };
    }
    if (cA.isCylinder && cB.isCylinder) {
      const radial = cB.origin.clone().sub(cA.origin);
      radial.sub(cA.zDir.clone().multiplyScalar(radial.dot(cA.zDir)));
      const err = Math.abs(
        radial.length() - (cA.radius + cB.radius + (mate.offsetMm ?? 0)),
      );
      return { satisfied: err < 0.08, residualMm: err };
    }
  }

  if (mate.type === 'width') {
    const refA2 = mate.referenceA2
      ? meshesByPartId[instA.partId]?.faceInfos[mate.referenceA2.topologyIndex]
      : undefined;
    const refB2 = mate.referenceB2
      ? meshesByPartId[instB.partId]?.faceInfos[mate.referenceB2.topologyIndex]
      : undefined;
    const cA2 = refA2 ? getWorldConnector(refA2, matA) : null;
    const cB2 = refB2 ? getWorldConnector(refB2, matB) : null;
    const midA = cA2
      ? cA.origin.clone().add(cA2.origin).multiplyScalar(0.5)
      : cA.origin.clone().addScaledVector(cA.zDir, (mate.offsetMm ?? 0) * 0.5);
    const midB = cB2 ? cB.origin.clone().add(cB2.origin).multiplyScalar(0.5) : cB.origin.clone();
    const distErr = Math.abs(midB.sub(midA).dot(cA.zDir));
    const nTarget = cA.isPlanar && cB.isPlanar && !mate.flipped ? cA.zDir.clone().negate() : cA.zDir.clone();
    const angErr = cB.zDir.angleTo(nTarget);
    return { satisfied: distErr < 0.05 && angErr < 1e-3, residualMm: distErr + angErr * 10 };
  }

  const bothPlanar = cA.isPlanar && cB.isPlanar;
  const flip = bothPlanar ? !mate.flipped : Boolean(mate.flipped);
  const targetDir = flip ? cA.zDir.clone().negate() : cA.zDir.clone();
  const angleErr = cB.zDir.angleTo(targetDir);

  if (mate.type === 'coincident' || mate.type === 'offset' || mate.type === 'planar') {
    const desiredOffset = mate.type === 'coincident' ? 0 : (mate.offsetMm ?? 0);
    const signedDist = cB.origin.clone().sub(cA.origin).dot(cA.zDir);
    const distErr = Math.abs(signedDist - desiredOffset);
    const residualMm = distErr + angleErr * 10;
    return { satisfied: distErr < 0.05 && angleErr < 1e-3, residualMm };
  }

  const delta = cA.origin.clone().sub(cB.origin);
  const radialVec = delta.clone().sub(cA.zDir.clone().multiplyScalar(delta.dot(cA.zDir)));
  const radialErr =
    mate.type === 'pin_slot'
      ? Math.abs(cB.origin.clone().sub(cA.origin).dot(cA.zDir) - (mate.offsetMm ?? 0))
      : radialVec.length();
  const residualMm = radialErr + angleErr * 10;

  return {
    satisfied: radialErr < 0.08 && angleErr < 1e-3,
    residualMm,
  };
}

export function computeGroupRelativeTransforms(
  instanceIds: string[],
  currentTransforms: Record<string, Matrix4Tuple>,
): Record<string, Matrix4Tuple> {
  if (instanceIds.length === 0) return {};
  const leaderMat = new THREE.Matrix4().fromArray(
    currentTransforms[instanceIds[0]] ?? IDENTITY_MATRIX4,
  );
  const invLeader = leaderMat.clone().invert();
  const rels: Record<string, Matrix4Tuple> = {};
  for (const id of instanceIds) {
    const m = new THREE.Matrix4().fromArray(
      currentTransforms[id] ?? IDENTITY_MATRIX4,
    );
    const rel = invLeader.clone().multiply(m);
    rels[id] = Array.from(rel.elements) as Matrix4Tuple;
  }
  return rels;
}

/**
 * Applies kinematic Assembly Relations (gear, rack_pinion, screw, linear)
 * propagating Mate A DOFs into coupled Mate B angleDeg / travelMm.
 */
export function applyAssemblyRelations(
  mates: MateConstraint[],
  relations: AssemblyRelation[] = [],
): MateConstraint[] {
  const activeRelations = relations.filter((r) => !r.suppressed);
  if (activeRelations.length === 0) return mates;

  const working = mates.map((m) => ({ ...m }));
  const mateById = new Map(working.map((m) => [m.id, m]));

  for (const rel of activeRelations) {
    const mateA = mateById.get(rel.mateAId);
    const mateB = mateById.get(rel.mateBId);
    if (!mateA || !mateB || mateA.suppressed || mateB.suppressed) continue;

    const sign = rel.reverse ? -1 : 1;
    const ratio = Number.isFinite(rel.ratio) ? rel.ratio : 1;
    const angleA = mateA.angleDeg ?? 0;
    const travelA = mateA.travelMm ?? 0;

    if (rel.kind === 'gear') {
      mateB.angleDeg = sign * angleA * ratio;
    } else if (rel.kind === 'rack_pinion') {
      mateB.travelMm = sign * ((angleA * Math.PI) / 180) * ratio;
    } else if (rel.kind === 'screw') {
      mateB.travelMm = sign * (angleA / 360) * ratio;
    } else if (rel.kind === 'linear') {
      mateB.travelMm = sign * travelA * ratio;
    }
  }

  return working;
}

/**
 * Iterative rigid-body mate & group solver using 4x4 homogeneous transformations.
 * Supports all 9 Onshape mates (Fastened, Revolute, Slider, Planar, Cylindrical,
 * Pin Slot, Ball, Parallel, Tangent), legacy aliases, Assembly Relations, and Groups.
 */
export function solveAssemblyMates(
  instances: PartInstance[],
  matesInput: MateConstraint[],
  meshesByPartId: AssemblyMeshesMap,
  groups: AssemblyGroup[] = [],
  relations: AssemblyRelation[] = [],
): {
  transforms: Record<string, Matrix4Tuple>;
  diagnostics: Record<string, MateDiagnostic>;
} {
  const mates = applyAssemblyRelations(matesInput, relations);
  const instanceMap = new Map(instances.map((i) => [i.id, i]));
  const workingMats = new Map<string, THREE.Matrix4>();

  for (const inst of instances) {
    workingMats.set(inst.id, new THREE.Matrix4().fromArray(inst.transform));
  }

  const diagnostics: Record<string, MateDiagnostic> = {};
  const MAX_ITERATIONS = 24;

  for (let iter = 0; iter < MAX_ITERATIONS; iter++) {
    let maxStep = 0;

    for (const mate of mates) {
      if (mate.suppressed) continue;

      const instA = instanceMap.get(mate.referenceA.instanceId);
      const instB = instanceMap.get(mate.referenceB.instanceId);
      if (!instA || !instB || instA.suppressed || instB.suppressed) continue;
      if (instA.id === instB.id) continue;

      const faceA = meshesByPartId[instA.partId]?.faceInfos[mate.referenceA.topologyIndex];
      const faceB = meshesByPartId[instB.partId]?.faceInfos[mate.referenceB.topologyIndex];
      if (!faceA || !faceB) continue;
      if (instA.grounded && instB.grounded) continue;

      const swap = instB.grounded && !instA.grounded;
      const anchorInst = swap ? instB : instA;
      const movableInst = swap ? instA : instB;
      const anchorFace = swap ? faceB : faceA;
      const movableFace = swap ? faceA : faceB;

      const anchorFace2 = swap
        ? (mate.referenceB2 ? meshesByPartId[anchorInst.partId]?.faceInfos[mate.referenceB2.topologyIndex] : undefined)
        : (mate.referenceA2 ? meshesByPartId[anchorInst.partId]?.faceInfos[mate.referenceA2.topologyIndex] : undefined);
      const movableFace2 = swap
        ? (mate.referenceA2 ? meshesByPartId[movableInst.partId]?.faceInfos[mate.referenceA2.topologyIndex] : undefined)
        : (mate.referenceB2 ? meshesByPartId[movableInst.partId]?.faceInfos[mate.referenceB2.topologyIndex] : undefined);

      const step = solveSingleMatePair(
        mate,
        anchorFace,
        movableFace,
        workingMats.get(anchorInst.id)!,
        workingMats.get(movableInst.id)!,
        swap,
        anchorFace2,
        movableFace2,
      );
      maxStep = Math.max(maxStep, step);
    }

    // Apply rigid Assembly Groups
    for (const group of groups) {
      if (group.suppressed || group.instanceIds.length < 2) continue;
      const leaderId =
        group.instanceIds.find((id) => instanceMap.get(id)?.grounded) ??
        group.instanceIds[0];
      const leaderMat = workingMats.get(leaderId);
      if (!leaderMat) continue;

      const leaderRel = new THREE.Matrix4().fromArray(
        group.relativeTransforms[leaderId] ?? IDENTITY_MATRIX4,
      );
      const baseOrigin = leaderMat.clone().multiply(leaderRel.invert());

      for (const memberId of group.instanceIds) {
        if (memberId === leaderId) continue;
        const memberInst = instanceMap.get(memberId);
        if (!memberInst || memberInst.grounded || memberInst.suppressed) continue;
        const rel = new THREE.Matrix4().fromArray(
          group.relativeTransforms[memberId] ?? IDENTITY_MATRIX4,
        );
        const targetMat = baseOrigin.clone().multiply(rel);
        const curMat = workingMats.get(memberId)!;
        const diff =
          new THREE.Vector3()
            .setFromMatrixPosition(targetMat)
            .distanceTo(new THREE.Vector3().setFromMatrixPosition(curMat));
        if (diff > 1e-6) maxStep = Math.max(maxStep, diff);
        curMat.copy(targetMat);
      }
    }

    if (maxStep < 1e-5) break;
  }

  for (const mate of mates) {
    if (mate.suppressed) {
      diagnostics[mate.id] = { satisfied: true, residualMm: 0 };
      continue;
    }
    const instA = instanceMap.get(mate.referenceA.instanceId);
    const instB = instanceMap.get(mate.referenceB.instanceId);
    if (!instA || !instB || instA.suppressed || instB.suppressed) {
      diagnostics[mate.id] = {
        satisfied: false,
        residualMm: 0,
        error: 'Instance missing or suppressed',
      };
      continue;
    }
    if (instA.id === instB.id) {
      diagnostics[mate.id] = {
        satisfied: false,
        residualMm: 0,
        error: 'Cannot mate an instance to itself',
      };
      continue;
    }

    diagnostics[mate.id] = evaluateMateResidual(
      mate,
      workingMats.get(instA.id)!,
      workingMats.get(instB.id)!,
      meshesByPartId,
      instA,
      instB,
    );
  }

  const transforms: Record<string, Matrix4Tuple> = {};
  for (const inst of instances) {
    transforms[inst.id] = Array.from(
      workingMats.get(inst.id)!.elements,
    ) as Matrix4Tuple;
  }

  return { transforms, diagnostics };
}

function axisVec3(axis: AxisId): THREE.Vector3 {
  if (axis === 'X') return new THREE.Vector3(1, 0, 0);
  if (axis === 'Y') return new THREE.Vector3(0, 1, 0);
  return new THREE.Vector3(0, 0, 1);
}

export interface DerivedAssemblyInstance {
  renderKey: string;
  sourceInstance: PartInstance;
  displayName: string;
  transform: Matrix4Tuple;
  patternId?: string;
}

export function expandAssemblyPatterns(
  instances: PartInstance[],
  patterns: AssemblyPattern[],
  baseTransforms: Record<string, Matrix4Tuple>,
  mirrors: AssemblyMirror[] = [],
): DerivedAssemblyInstance[] {
  const result: DerivedAssemblyInstance[] = [];
  const activeMap = new Map(instances.map((i) => [i.id, i]));

  for (const inst of instances) {
    if (inst.suppressed) continue;
    result.push({
      renderKey: inst.id,
      sourceInstance: inst,
      displayName: inst.name,
      transform: baseTransforms[inst.id] ?? inst.transform,
    });
  }

  for (const pat of patterns) {
    if (pat.suppressed || pat.count < 2) continue;
    const src = activeMap.get(pat.sourceInstanceId);
    if (!src || src.suppressed) continue;
    const baseMat = new THREE.Matrix4().fromArray(
      baseTransforms[src.id] ?? src.transform,
    );
    const dir = axisVec3(pat.axis);

    if (pat.kind === 'fill') {
      const rows = Math.max(1, pat.fillRows ?? 2);
      const cols = Math.max(1, pat.fillCols ?? Math.ceil(pat.count / rows));
      const sy = pat.fillSpacingY ?? pat.spacingMm;
      let idx = 0;
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          if (r === 0 && c === 0) continue;
          idx++;
          const shift = new THREE.Vector3(c * pat.spacingMm, r * sy, 0);
          const mat = new THREE.Matrix4()
            .makeTranslation(shift.x, shift.y, shift.z)
            .multiply(baseMat);
          result.push({
            renderKey: `${pat.id}-fill-${idx}`,
            sourceInstance: src,
            displayName: `${src.name} (${pat.name} #${idx + 1})`,
            transform: Array.from(mat.elements) as Matrix4Tuple,
            patternId: pat.id,
          });
        }
      }
      continue;
    }

    for (let k = 1; k < pat.count; k++) {
      let mat: THREE.Matrix4;
      if (pat.kind === 'linear') {
        const shift = dir.clone().multiplyScalar(pat.spacingMm * k);
        mat = new THREE.Matrix4()
          .makeTranslation(shift.x, shift.y, shift.z)
          .multiply(baseMat);
      } else if (pat.kind === 'curve') {
        const R = Math.max(5, pat.curveRadiusMm ?? 60);
        const arcAngle = (k * pat.spacingMm) / R;
        const dx = R * Math.sin(arcAngle);
        const dy = R * (1 - Math.cos(arcAngle));
        const rot = new THREE.Matrix4().makeRotationZ(arcAngle);
        const tr = new THREE.Matrix4().makeTranslation(dx, dy, 0);
        mat = tr.multiply(rot).multiply(baseMat);
      } else {
        const stepDeg =
          Math.abs(pat.totalAngleDeg) >= 359.9
            ? pat.totalAngleDeg / pat.count
            : pat.totalAngleDeg / Math.max(1, pat.count - 1);
        const rot = new THREE.Matrix4().makeRotationAxis(
          dir,
          THREE.MathUtils.degToRad(stepDeg * k),
        );
        mat = rot.multiply(baseMat);
      }

      result.push({
        renderKey: `${pat.id}-${k}`,
        sourceInstance: src,
        displayName: `${src.name} (${pat.name} #${k + 1})`,
        transform: Array.from(mat.elements) as Matrix4Tuple,
        patternId: pat.id,
      });
    }
  }

  for (const mir of mirrors) {
    if (mir.suppressed) continue;
    const src = activeMap.get(mir.sourceInstanceId);
    if (!src || src.suppressed) continue;
    const baseMat = new THREE.Matrix4().fromArray(
      baseTransforms[src.id] ?? src.transform,
    );
    const sx = mir.plane === 'YZ' ? -1 : 1;
    const sy = mir.plane === 'XZ' ? -1 : 1;
    const sz = mir.plane === 'XY' ? -1 : 1;
    const tx = mir.plane === 'YZ' ? 2 * mir.offsetMm : 0;
    const ty = mir.plane === 'XZ' ? 2 * mir.offsetMm : 0;
    const tz = mir.plane === 'XY' ? 2 * mir.offsetMm : 0;
    const reflectMat = new THREE.Matrix4()
      .makeScale(sx, sy, sz)
      .premultiply(new THREE.Matrix4().makeTranslation(tx, ty, tz));
    const mirrored = reflectMat.multiply(baseMat);
    result.push({
      renderKey: `${mir.id}-mir`,
      sourceInstance: src,
      displayName: `${src.name} (${mir.name})`,
      transform: Array.from(mirrored.elements) as Matrix4Tuple,
      patternId: mir.id,
    });
  }

  return result;
}

export function interpolateNamedPositions(
  posA: AssemblyNamedPosition,
  posB: AssemblyNamedPosition,
  t: number,
): {
  mateValues: Record<string, { angleDeg?: number; travelMm?: number; offsetMm?: number }>;
  instanceTransforms: Record<string, Matrix4Tuple>;
} {
  const k = Math.max(0, Math.min(1, t));
  const lerp = (a: number, b: number) => a + (b - a) * k;
  const mateValues: Record<string, { angleDeg?: number; travelMm?: number; offsetMm?: number }> = {};
  const allMateIds = new Set([...Object.keys(posA.mateValues), ...Object.keys(posB.mateValues)]);
  for (const mid of allMateIds) {
    const va = posA.mateValues[mid] ?? {};
    const vb = posB.mateValues[mid] ?? {};
    mateValues[mid] = {
      angleDeg: va.angleDeg !== undefined || vb.angleDeg !== undefined ? lerp(va.angleDeg ?? 0, vb.angleDeg ?? 0) : undefined,
      travelMm: va.travelMm !== undefined || vb.travelMm !== undefined ? lerp(va.travelMm ?? 0, vb.travelMm ?? 0) : undefined,
      offsetMm: va.offsetMm !== undefined || vb.offsetMm !== undefined ? lerp(va.offsetMm ?? 0, vb.offsetMm ?? 0) : undefined,
    };
  }
  const instanceTransforms: Record<string, Matrix4Tuple> = {};
  const allInstIds = new Set([
    ...Object.keys(posA.instanceTransforms),
    ...Object.keys(posB.instanceTransforms),
  ]);
  for (const iid of allInstIds) {
    const ma = new THREE.Matrix4().fromArray(posA.instanceTransforms[iid] ?? IDENTITY_MATRIX4);
    const mb = new THREE.Matrix4().fromArray(posB.instanceTransforms[iid] ?? IDENTITY_MATRIX4);
    const pa = new THREE.Vector3(), pb = new THREE.Vector3();
    const qa = new THREE.Quaternion(), qb = new THREE.Quaternion();
    const sa = new THREE.Vector3(), sb = new THREE.Vector3();
    ma.decompose(pa, qa, sa);
    mb.decompose(pb, qb, sb);
    pa.lerp(pb, k);
    qa.slerp(qb, k);
    sa.lerp(sb, k);
    const out = new THREE.Matrix4().compose(pa, qa, sa);
    instanceTransforms[iid] = Array.from(out.elements) as Matrix4Tuple;
  }
  return { mateValues, instanceTransforms };
}

export function computeExplodedTransforms(
  items: DerivedAssemblyInstance[],
  explode: ExplodeConfig,
  meshesByPartId: AssemblyMeshesMap,
): {
  transforms: Record<string, Matrix4Tuple>;
  traceLines: Array<{ start: [number, number, number]; end: [number, number, number] }>;
} {
  const transforms: Record<string, Matrix4Tuple> = {};
  const traceLines: Array<{
    start: [number, number, number];
    end: [number, number, number];
  }> = [];

  if (!explode.enabled || explode.factor <= 1e-4 || items.length === 0) {
    for (const item of items) {
      transforms[item.renderKey] = item.transform;
    }
    return { transforms, traceLines };
  }

  // Compute world-space bbox centers
  const centers = new Map<string, THREE.Vector3>();
  const centroid = new THREE.Vector3();

  for (const item of items) {
    const mesh = meshesByPartId[item.sourceInstance.partId];
    const localCenter = mesh
      ? new THREE.Vector3(
          (mesh.summary.boundingBox.min[0] + mesh.summary.boundingBox.max[0]) / 2,
          (mesh.summary.boundingBox.min[1] + mesh.summary.boundingBox.max[1]) / 2,
          (mesh.summary.boundingBox.min[2] + mesh.summary.boundingBox.max[2]) / 2,
        )
      : new THREE.Vector3();
    const worldCenter = localCenter.applyMatrix4(
      new THREE.Matrix4().fromArray(item.transform),
    );
    centers.set(item.renderKey, worldCenter);
    centroid.add(worldCenter);
  }
  centroid.divideScalar(items.length);

  for (let idx = 0; idx < items.length; idx++) {
    const item = items[idx];
    if (item.sourceInstance.grounded && !item.patternId) {
      transforms[item.renderKey] = item.transform;
      continue;
    }

    const center = centers.get(item.renderKey)!;
    const custom = explode.customVectors[item.sourceInstance.id];
    let dirVec: THREE.Vector3;
    if (custom) {
      dirVec = new THREE.Vector3(...custom);
    } else {
      dirVec = center.clone().sub(centroid);
      if (dirVec.lengthSq() < 1e-3) {
        dirVec = new THREE.Vector3(0, 0, 1);
      } else {
        dirVec.normalize();
      }
      // Slightly stagger index along Z so concentric parts separate cleanly
      dirVec.z += 0.35 * (idx % 2 === 0 ? 1 : -1);
      dirVec.normalize();
    }

    const offsetDist = explode.factor * explode.distanceScale * (1 + idx * 0.25);
    const delta = dirVec.multiplyScalar(offsetDist);
    const mat = new THREE.Matrix4().fromArray(item.transform);
    translateMatrix(mat, delta);
    transforms[item.renderKey] = Array.from(mat.elements) as Matrix4Tuple;

    traceLines.push({
      start: [center.x, center.y, center.z],
      end: [center.x + delta.x, center.y + delta.y, center.z + delta.z],
    });
  }

  return { transforms, traceLines };
}
