import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { Line } from '@react-three/drei';
import {
  getEdgeIndex,
  getFaceIndex,
  syncFaces,
  syncLines,
} from 'replicad-threejs-helper';
import type { ThreeEvent } from '@react-three/fiber';
import type { SerializedBodyMesh } from '../../kernel/protocol';
import { useCadStore } from '../../store/useCadStore';
import {
  buildEdgeMeasurePick,
  buildFaceMeasurePick,
  buildSectionClipPlane,
} from '../../utils/inspection';

interface BRepMeshProps {
  body: SerializedBodyMesh;
}

function buildSubsetEdgePointPairs(
  lines: number[],
  edgeGroups: Array<{ start: number; count: number }> | undefined,
  indices: number[],
): Array<[number, number, number]> {
  if (!edgeGroups || indices.length === 0) return [];
  const pts: Array<[number, number, number]> = [];
  for (const idx of indices) {
    const group = edgeGroups[idx];
    if (!group) continue;
    const end = group.start + group.count;
    for (let v = group.start; v < end; v++) {
      const base = v * 3;
      if (base + 2 < lines.length) {
        pts.push([lines[base], lines[base + 1], lines[base + 2]]);
      }
    }
  }
  return pts;
}

export function BRepMesh({ body }: BRepMeshProps) {
  const displayMode = useCadStore((s) => s.displayMode);
  const selection = useCadStore((s) => s.selection);
  const selectionFilter = useCadStore((s) => s.selectionFilter);
  const hoveredFace = useCadStore((s) => s.hoveredFace);
  const hoveredEdge = useCadStore((s) => s.hoveredEdge);
  const hoveredFeatureId = useCadStore((s) => s.hoveredFeatureId);
  const pickingEdgesForFeatureId = useCadStore(
    (s) => s.pickingEdgesForFeatureId,
  );
  const pickingFacesForFeatureId = useCadStore(
    (s) => s.pickingFacesForFeatureId,
  );
  const features = useCadStore((s) => s.history.present.features);

  const setSelection = useCadStore((s) => s.setSelection);
  const setHoveredFace = useCadStore((s) => s.setHoveredFace);
  const setHoveredEdge = useCadStore((s) => s.setHoveredEdge);
  const toggleEdgeSelection = useCadStore((s) => s.toggleEdgeSelection);
  const toggleFeatureEdgeIndex = useCadStore((s) => s.toggleFeatureEdgeIndex);
  const toggleFeatureFaceIndex = useCadStore((s) => s.toggleFeatureFaceIndex);
  const activeSketchId = useCadStore((s) => s.activeSketchId);
  const pickingSketchPlane = useCadStore((s) => s.pickingSketchPlane);
  const createSketchOnFace = useCadStore((s) => s.createSketchOnFace);
  const sectionView = useCadStore((s) => s.sectionView);
  const measureToolActive = useCadStore((s) => s.measureTool.active);
  const addMeasurePick = useCadStore((s) => s.addMeasurePick);

  const faceGeometry = useMemo(() => new THREE.BufferGeometry(), []);
  const edgeGeometry = useMemo(() => new THREE.BufferGeometry(), []);

  // Multi-material array aligned to group.materialIndex:
  // 0 = Default CAD body material
  // 1 = Hovered face (amber/gold highlight)
  // 2 = Selected face (CAD selection blue)
  // 3 = Feature highlight (all faces owned by hovered/selected Feature)
  const faceMaterials = useMemo(() => {
    const baseMat = new THREE.MeshStandardMaterial({
      color: body.color,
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

    const featureMat = new THREE.MeshStandardMaterial({
      color: '#60a5fa',
      emissive: '#0284c7',
      emissiveIntensity: 0.28,
      metalness: 0.2,
      roughness: 0.38,
      polygonOffset: true,
      polygonOffsetFactor: 1,
      polygonOffsetUnits: 1,
      side: THREE.DoubleSide,
    });

    return [baseMat, hoverMat, selectedMat, featureMat];
  }, [body.color]);

  const clipPlanes = useMemo(() => {
    const plane = buildSectionClipPlane(sectionView);
    return plane ? [plane] : [];
  }, [sectionView]);

  const edgeMaterial = useMemo(
    () =>
      new THREE.LineBasicMaterial({
        color: '#0f172a',
        transparent: true,
        opacity: 0.85,
      }),
    [],
  );

  useEffect(() => {
    for (const m of faceMaterials) {
      m.clippingPlanes = clipPlanes;
      m.needsUpdate = true;
    }
    edgeMaterial.clippingPlanes = clipPlanes;
    edgeMaterial.needsUpdate = true;
  }, [faceMaterials, edgeMaterial, clipPlanes]);

  useEffect(() => {
    return () => {
      edgeMaterial.dispose();
    };
  }, [edgeMaterial]);

  useEffect(() => {
    syncFaces(faceGeometry, body.faces);
    syncLines(edgeGeometry, body.edges);
  }, [faceGeometry, edgeGeometry, body.faces, body.edges]);

  const activeFeatureHighlightId = useMemo(() => {
    if (pickingEdgesForFeatureId) return null;
    if (hoveredFeatureId) return hoveredFeatureId;
    if (
      selectionFilter === 'feature' &&
      hoveredFace?.bodyId === body.id
    ) {
      return body.faceInfos[hoveredFace.faceIndex]?.ownerFeatureId ?? null;
    }
    if (selection?.kind === 'feature') return selection.featureId;
    return null;
  }, [
    pickingEdgesForFeatureId,
    hoveredFeatureId,
    selectionFilter,
    hoveredFace,
    body.id,
    body.faceInfos,
    selection,
  ]);

  const pickedFacesForActiveFeature = useMemo(() => {
    if (!pickingFacesForFeatureId) return null;
    const feat = features.find((f) => f.id === pickingFacesForFeatureId);
    if (feat) {
      if (
        (feat.type === 'shell' ||
          feat.type === 'draft' ||
          feat.type === 'move-face' ||
          feat.type === 'thicken' ||
          feat.type === 'surface' ||
          feat.type === 'delete-face') &&
        feat.targetBodyId === body.id
      ) {
        return new Set(feat.faceIndices);
      }
      if (feat.type === 'face-blend' && feat.targetBodyId === body.id) {
        return new Set(feat.faceIndicesA);
      }
      if (
        (feat.type === 'replace-face' || feat.type === 'decal') &&
        feat.targetBodyId === body.id
      ) {
        return new Set([feat.faceIndex]);
      }
    }
    return null;
  }, [pickingFacesForFeatureId, features, body.id]);

  useEffect(() => {
    const selectedFaceIndex =
      selection?.kind === 'face' && selection.bodyId === body.id
        ? selection.faceIndex
        : null;
    const isWholeBodySelected =
      selection?.kind === 'body' && selection.bodyId === body.id;
    const hoveredFaceIndex =
      hoveredFace?.bodyId === body.id ? hoveredFace.faceIndex : null;

    faceGeometry.groups.forEach((group, groupIdx) => {
      let nextMat = 0;
      const faceOwner = body.faceInfos[groupIdx]?.ownerFeatureId;
      if (
        isWholeBodySelected ||
        selectedFaceIndex === groupIdx ||
        pickedFacesForActiveFeature?.has(groupIdx)
      ) {
        nextMat = 2;
      } else if (
        hoveredFaceIndex === groupIdx &&
        selectionFilter !== 'feature'
      ) {
        nextMat = 1;
      } else if (
        activeFeatureHighlightId &&
        faceOwner === activeFeatureHighlightId
      ) {
        nextMat = 3;
      }
      group.materialIndex = nextMat;
    });
  }, [
    faceGeometry,
    selection,
    hoveredFace,
    selectionFilter,
    activeFeatureHighlightId,
    pickedFacesForActiveFeature,
    body.id,
    body.faceInfos,
  ]);

  const pickingFeature = useMemo(
    () =>
      pickingEdgesForFeatureId
        ? features.find(
            (f) =>
              f.id === pickingEdgesForFeatureId &&
              (f.type === 'fillet' ||
                f.type === 'chamfer' ||
                f.type === 'modify-fillet'),
          ) ?? null
        : null,
    [pickingEdgesForFeatureId, features],
  );

  const selectedEdgeIndices = useMemo(() => {
    if (
      pickingFeature &&
      (pickingFeature.type === 'fillet' ||
        pickingFeature.type === 'chamfer' ||
        pickingFeature.type === 'modify-fillet') &&
      pickingFeature.targetBodyId === body.id
    ) {
      return pickingFeature.edgeIndices;
    }
    if (selection?.kind === 'edges' && selection.bodyId === body.id) {
      return selection.edgeIndices;
    }
    return [];
  }, [pickingFeature, selection, body.id]);

  const selectedEdgePoints = useMemo(
    () =>
      buildSubsetEdgePointPairs(
        body.edges.lines,
        body.edges.edgeGroups,
        selectedEdgeIndices,
      ),
    [body.edges, selectedEdgeIndices],
  );

  const hoveredEdgeIndex =
    hoveredEdge?.bodyId === body.id ? hoveredEdge.edgeIndex : null;

  const hoveredEdgePoints = useMemo(
    () =>
      hoveredEdgeIndex !== null
        ? buildSubsetEdgePointPairs(body.edges.lines, body.edges.edgeGroups, [
            hoveredEdgeIndex,
          ])
        : [],
    [body.edges, hoveredEdgeIndex],
  );

  useEffect(() => {
    return () => {
      faceGeometry.dispose();
      edgeGeometry.dispose();
      faceMaterials.forEach((mat) => mat.dispose());
    };
  }, [faceGeometry, edgeGeometry, faceMaterials]);

  const canPickFaces =
    displayMode !== 'wireframe' &&
    activeSketchId === null &&
    pickingEdgesForFeatureId === null &&
    (pickingSketchPlane || selectionFilter !== 'edge');

  const canPickEdges =
    activeSketchId === null &&
    !pickingSketchPlane &&
    selectionFilter !== 'face' &&
    selectionFilter !== 'feature';

  const findEdgeHitInIntersections = (
    e: ThreeEvent<PointerEvent | MouseEvent>,
  ): number | null => {
    if (!canPickEdges) return null;
    const edgeHit = e.intersections.find(
      (hit) =>
        hit.object.userData?.isCadEdges === true &&
        hit.object.userData?.bodyId === body.id &&
        hit.distance <= e.distance + 4.5,
    );
    if (!edgeHit || edgeHit.index == null) return null;
    const idx = getEdgeIndex(edgeHit.index, edgeGeometry);
    return idx >= 0 ? idx : null;
  };

  const handleFacePointerMove = (e: ThreeEvent<PointerEvent>) => {
    if (!canPickFaces && !canPickEdges) return;

    // Edge-priority check in Auto mode so edges are never blocked by faces
    if (selectionFilter === 'auto' && !pickingSketchPlane) {
      const priorityEdgeIdx = findEdgeHitInIntersections(e);
      if (priorityEdgeIdx !== null) {
        e.stopPropagation();
        if (hoveredFace?.bodyId === body.id) {
          setHoveredFace(null);
        }
        if (
          hoveredEdge?.bodyId !== body.id ||
          hoveredEdge.edgeIndex !== priorityEdgeIdx
        ) {
          setHoveredEdge({ bodyId: body.id, edgeIndex: priorityEdgeIdx });
        }
        return;
      }
    }

    if (!canPickFaces) return;
    e.stopPropagation();
    if (e.faceIndex == null) return;
    const brepFaceIdx = getFaceIndex(e.faceIndex, faceGeometry);
    if (brepFaceIdx < 0) return;

    if (pickingSketchPlane) {
      const info = body.faceInfos[brepFaceIdx];
      if (!info?.isPlanar) {
        if (hoveredFace?.bodyId === body.id) {
          setHoveredFace(null);
        }
        return;
      }
    }

    if (hoveredEdge?.bodyId === body.id) {
      setHoveredEdge(null);
    }

    if (
      hoveredFace?.bodyId !== body.id ||
      hoveredFace.faceIndex !== brepFaceIdx
    ) {
      setHoveredFace({ bodyId: body.id, faceIndex: brepFaceIdx });
    }
  };

  const handleFacePointerOut = (e: ThreeEvent<PointerEvent>) => {
    e.stopPropagation();
    if (hoveredFace?.bodyId === body.id) {
      setHoveredFace(null);
    }
  };

  const handleFaceClick = (e: ThreeEvent<MouseEvent>) => {
    if (selectionFilter === 'auto' && !pickingSketchPlane) {
      const priorityEdgeIdx = findEdgeHitInIntersections(e);
      if (priorityEdgeIdx !== null) {
        e.stopPropagation();
        if (measureToolActive) {
          addMeasurePick(
            buildEdgeMeasurePick(
              `Edge #${priorityEdgeIdx + 1}`,
              body.edgeInfos[priorityEdgeIdx],
              [e.point.x, e.point.y, e.point.z],
            ),
          );
          return;
        }
        if (pickingEdgesForFeatureId) {
          toggleFeatureEdgeIndex(
            pickingEdgesForFeatureId,
            body.id,
            priorityEdgeIdx,
          );
        } else {
          toggleEdgeSelection(body.id, priorityEdgeIdx, e.shiftKey);
        }
        return;
      }
    }

    if (!canPickFaces) return;
    e.stopPropagation();
    if (e.faceIndex == null) return;
    const brepFaceIdx = getFaceIndex(e.faceIndex, faceGeometry);
    if (brepFaceIdx < 0) return;

    if (measureToolActive) {
      addMeasurePick(
        buildFaceMeasurePick(
          `${body.name} F#${brepFaceIdx + 1}`,
          body.faceInfos[brepFaceIdx],
          [e.point.x, e.point.y, e.point.z],
        ),
      );
      return;
    }

    if (pickingSketchPlane) {
      const info = body.faceInfos[brepFaceIdx];
      if (info?.isPlanar && info.frame) {
        createSketchOnFace(body.id, brepFaceIdx, info.frame);
      }
      return;
    }

    if (pickingFacesForFeatureId) {
      toggleFeatureFaceIndex(pickingFacesForFeatureId, body.id, brepFaceIdx);
      return;
    }

    if (selectionFilter === 'feature') {
      const ownerId = body.faceInfos[brepFaceIdx]?.ownerFeatureId;
      if (ownerId) {
        setSelection({ kind: 'feature', featureId: ownerId });
        return;
      }
    }

    setSelection({ kind: 'face', bodyId: body.id, faceIndex: brepFaceIdx });
  };

  const handleFaceDoubleClick = (e: ThreeEvent<MouseEvent>) => {
    if (!canPickFaces || pickingSketchPlane) return;
    e.stopPropagation();
    if (e.faceIndex == null) return;
    const brepFaceIdx = getFaceIndex(e.faceIndex, faceGeometry);
    if (brepFaceIdx < 0) return;
    const ownerId = body.faceInfos[brepFaceIdx]?.ownerFeatureId;
    if (ownerId) {
      setSelection({ kind: 'feature', featureId: ownerId });
    }
  };

  const handleEdgePointerMove = (e: ThreeEvent<PointerEvent>) => {
    if (!canPickEdges) return;
    if (e.index == null) return;
    const edgeIdx = getEdgeIndex(e.index, edgeGeometry);
    if (edgeIdx < 0) return;

    e.stopPropagation();
    if (hoveredFace?.bodyId === body.id) {
      setHoveredFace(null);
    }
    if (hoveredEdge?.bodyId !== body.id || hoveredEdge.edgeIndex !== edgeIdx) {
      setHoveredEdge({ bodyId: body.id, edgeIndex: edgeIdx });
    }
  };

  const handleEdgePointerOut = (e: ThreeEvent<PointerEvent>) => {
    if (!canPickEdges) return;
    e.stopPropagation();
    if (hoveredEdge?.bodyId === body.id) {
      setHoveredEdge(null);
    }
  };

  const handleEdgeClick = (e: ThreeEvent<MouseEvent>) => {
    if (!canPickEdges) return;
    if (e.index == null) return;
    const edgeIdx = getEdgeIndex(e.index, edgeGeometry);
    if (edgeIdx < 0) return;
    e.stopPropagation();

    if (measureToolActive) {
      addMeasurePick(
        buildEdgeMeasurePick(
          `Edge #${edgeIdx + 1}`,
          body.edgeInfos[edgeIdx],
          [e.point.x, e.point.y, e.point.z],
        ),
      );
      return;
    }

    if (pickingEdgesForFeatureId) {
      toggleFeatureEdgeIndex(pickingEdgesForFeatureId, body.id, edgeIdx);
    } else {
      toggleEdgeSelection(body.id, edgeIdx, e.shiftKey);
    }
  };

  const showFaces = displayMode !== 'wireframe';
  const showVisibleEdges =
    displayMode === 'shaded-edges' || displayMode === 'wireframe';
  const renderEdgeSegments = showVisibleEdges || canPickEdges;

  useEffect(() => {
    edgeMaterial.color.set(displayMode === 'wireframe' ? '#93c5fd' : '#0f172a');
    edgeMaterial.opacity = showVisibleEdges
      ? displayMode === 'wireframe'
        ? 0.95
        : 0.85
      : 0;
  }, [edgeMaterial, displayMode, showVisibleEdges]);

  return (
    <group name={body.name}>
      {showFaces && (
        <mesh
          geometry={faceGeometry}
          material={faceMaterials}
          castShadow
          receiveShadow
          onPointerMove={handleFacePointerMove}
          onPointerOut={handleFacePointerOut}
          onClick={handleFaceClick}
          onDoubleClick={handleFaceDoubleClick}
        />
      )}

      {renderEdgeSegments && (
        <lineSegments
          geometry={edgeGeometry}
          material={edgeMaterial}
          userData={{ isCadEdges: true, bodyId: body.id }}
          onPointerMove={handleEdgePointerMove}
          onPointerOut={handleEdgePointerOut}
          onClick={handleEdgeClick}
        />
      )}

      {/* Thick Anti-Aliased Selected B-Rep Edges Overlay */}
      {selectedEdgePoints.length >= 2 && (
        <Line
          points={selectedEdgePoints}
          segments
          color="#22d3ee"
          lineWidth={4}
          depthTest={false}
          renderOrder={6}
        />
      )}

      {/* Thick Anti-Aliased Hovered B-Rep Edge Overlay */}
      {hoveredEdgePoints.length >= 2 && (
        <Line
          points={hoveredEdgePoints}
          segments
          color="#f59e0b"
          lineWidth={4.5}
          depthTest={false}
          renderOrder={7}
        />
      )}
    </group>
  );
}
