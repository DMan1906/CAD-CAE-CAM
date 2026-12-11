import type { SerializedBodyMesh } from '../kernel/protocol';
import type { AxisId } from '../types/cad';
import type { MaterialPresetId } from '../utils/materials';

/**
 * Phase 4 Assembly Studio data structures.
 * Defines part instances, library catalog, and rigid-body mate constraints.
 */

export type Matrix4Tuple = [
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
];

export type LibraryPartId = 'lib-shaft' | 'lib-plate' | 'lib-spacer';

export const LIBRARY_PART_IDS: readonly LibraryPartId[] = [
  'lib-shaft',
  'lib-plate',
  'lib-spacer',
];

export function isLibraryPartId(id: string): id is LibraryPartId {
  return id === 'lib-shaft' || id === 'lib-plate' || id === 'lib-spacer';
}

/**
 * Identifies either a built-in library part (`lib-*`) or any Part Studio tab ID
 * (`'part-studio-1'`, `'part-studio-2'`, etc.).
 */
export type AssemblyPartId = string;

export interface LibraryPartCatalogItem {
  id: LibraryPartId;
  name: string;
  description: string;
  color: string;
}

export const LIBRARY_PART_CATALOG: LibraryPartCatalogItem[] = [
  {
    id: 'lib-shaft',
    name: 'Stepped Shaft',
    description: 'Ø18 mm × 44 mm shaft with Ø28 mm flange collar',
    color: '#94a3b8',
  },
  {
    id: 'lib-plate',
    name: 'Cover Plate',
    description: '80 × 50 × 10 mm plate with Ø18 mm center bore',
    color: '#7aa2c4',
  },
  {
    id: 'lib-spacer',
    name: 'Spacer Ring',
    description: 'Ø28 mm OD / Ø18 mm ID × 10 mm precision spacer',
    color: '#a3b1c6',
  },
];

export type OnshapeMateType =
  | 'fastened'
  | 'revolute'
  | 'slider'
  | 'planar'
  | 'cylindrical'
  | 'ball'
  | 'parallel'
  | 'pin_slot'
  | 'tangent'
  | 'width';

export type LegacyMateType = 'coincident' | 'concentric' | 'offset';

export type MateType = OnshapeMateType | LegacyMateType;

export interface MateTypeMeta {
  id: MateType;
  label: string;
  shortLabel: string;
  dof: string;
  requires: 'planar' | 'cylindrical' | 'any';
  supportsAngle: boolean;
  supportsTravel: boolean;
  supportsOffset: boolean;
}

export const ONSHAPE_MATE_META: MateTypeMeta[] = [
  { id: 'fastened', label: 'Fastened', shortLabel: 'Fast', dof: '0 DOF', requires: 'any', supportsAngle: true, supportsTravel: false, supportsOffset: true },
  { id: 'revolute', label: 'Revolute', shortLabel: 'Rev', dof: '1 DOF (Rot)', requires: 'any', supportsAngle: true, supportsTravel: false, supportsOffset: true },
  { id: 'slider', label: 'Slider', shortLabel: 'Slide', dof: '1 DOF (Trans)', requires: 'any', supportsAngle: false, supportsTravel: true, supportsOffset: false },
  { id: 'planar', label: 'Planar', shortLabel: 'Planar', dof: '3 DOF', requires: 'planar', supportsAngle: false, supportsTravel: false, supportsOffset: true },
  { id: 'cylindrical', label: 'Cylindrical', shortLabel: 'Cyl', dof: '2 DOF', requires: 'any', supportsAngle: true, supportsTravel: true, supportsOffset: false },
  { id: 'pin_slot', label: 'Pin Slot', shortLabel: 'PinSlot', dof: '2 DOF', requires: 'any', supportsAngle: true, supportsTravel: true, supportsOffset: true },
  { id: 'ball', label: 'Ball', shortLabel: 'Ball', dof: '3 DOF (Rot)', requires: 'any', supportsAngle: false, supportsTravel: false, supportsOffset: false },
  { id: 'parallel', label: 'Parallel', shortLabel: 'Par', dof: '4 DOF', requires: 'any', supportsAngle: false, supportsTravel: false, supportsOffset: false },
  { id: 'tangent', label: 'Tangent', shortLabel: 'Tang', dof: 'Tangent', requires: 'any', supportsAngle: false, supportsTravel: false, supportsOffset: true },
  { id: 'width', label: 'Width', shortLabel: 'Width', dof: 'Center', requires: 'planar', supportsAngle: false, supportsTravel: false, supportsOffset: true },
  { id: 'coincident', label: 'Coincident', shortLabel: 'Coinc', dof: 'Planar', requires: 'planar', supportsAngle: false, supportsTravel: false, supportsOffset: false },
  { id: 'concentric', label: 'Concentric', shortLabel: 'Conc', dof: 'Axial', requires: 'cylindrical', supportsAngle: true, supportsTravel: true, supportsOffset: false },
  { id: 'offset', label: 'Offset', shortLabel: 'Offset', dof: 'Offset', requires: 'planar', supportsAngle: false, supportsTravel: false, supportsOffset: true },
];

export function getMateTypeMeta(type: MateType): MateTypeMeta {
  return (
    ONSHAPE_MATE_META.find((m) => m.id === type) ?? ONSHAPE_MATE_META[0]
  );
}

export interface MateReference {
  instanceId: string;
  topologyKind: 'face' | 'axis' | 'origin';
  topologyIndex: number;
}

export interface MateConstraint {
  id: string;
  name: string;
  type: MateType;
  suppressed: boolean;
  referenceA: MateReference;
  referenceB: MateReference;
  referenceA2?: MateReference;
  referenceB2?: MateReference;
  offsetMm?: number;
  flipped?: boolean;
  /** Kinematic driven angle (deg) for revolute / cylindrical / pin_slot / fastened */
  angleDeg?: number;
  minAngleDeg?: number;
  maxAngleDeg?: number;
  /** Kinematic driven translation (mm) for slider / cylindrical / pin_slot */
  travelMm?: number;
  minTravelMm?: number;
  maxTravelMm?: number;
  /** Live animation toggle */
  animate?: boolean;
  animateSpeed?: number;
}

export interface MateDiagnostic {
  satisfied: boolean;
  residualMm: number;
  error?: string;
}

export interface PartInstance {
  id: string;
  partId: AssemblyPartId;
  name: string;
  color?: string;
  materialId?: MaterialPresetId;
  grounded: boolean;
  suppressed: boolean;
  hidden?: boolean;
  transparent?: boolean;
  /** Column-major 4x4 homogeneous transform (Three.js Matrix4.elements) */
  transform: Matrix4Tuple;
}

export type AssemblyRelationKind = 'gear' | 'rack_pinion' | 'screw' | 'linear';

export interface AssemblyRelation {
  id: string;
  name: string;
  kind: AssemblyRelationKind;
  mateAId: string;
  mateBId: string;
  ratio: number;
  reverse?: boolean;
  suppressed?: boolean;
}

export interface InterferencePair {
  instanceAId: string;
  instanceAName: string;
  instanceBId: string;
  instanceBName: string;
  volumeMm3: number;
  center: [number, number, number];
}

export interface AssemblyGroup {
  id: string;
  name: string;
  instanceIds: string[];
  /** Relative transform from member[0] to each memberId: T_member = T_leader * rel */
  relativeTransforms: Record<string, Matrix4Tuple>;
  suppressed: boolean;
}

export interface AssemblyPattern {
  id: string;
  name: string;
  kind: 'linear' | 'circular' | 'curve' | 'fill';
  sourceInstanceId: string;
  count: number;
  spacingMm: number;
  axis: AxisId;
  totalAngleDeg: number;
  curveRadiusMm?: number;
  fillRows?: number;
  fillCols?: number;
  fillSpacingY?: number;
  suppressed: boolean;
}

export interface AssemblyMirror {
  id: string;
  name: string;
  sourceInstanceId: string;
  plane: 'XY' | 'XZ' | 'YZ';
  offsetMm: number;
  suppressed: boolean;
}

export interface AssemblyNamedPosition {
  id: string;
  name: string;
  mateValues: Record<
    string,
    { angleDeg?: number; travelMm?: number; offsetMm?: number }
  >;
  instanceTransforms: Record<string, Matrix4Tuple>;
}

export interface AssemblyConfiguration {
  id: string;
  name: string;
  overrides: Record<string, { suppressed?: boolean; offsetMm?: number; angleDeg?: number }>;
}

export interface AssemblyCutFeature {
  id: string;
  name: string;
  kind: 'hole' | 'cut';
  targetInstanceId: string;
  radius: number;
  depth: number;
  position: [number, number, number];
  axis: AxisId;
  suppressed: boolean;
}

export interface ExplodeConfig {
  enabled: boolean;
  factor: number;
  distanceScale: number;
  customVectors: Record<string, [number, number, number]>;
}

export interface AssemblyDocument {
  id: string;
  name: string;
  instances: PartInstance[];
  mates: MateConstraint[];
  relations: AssemblyRelation[];
  groups: AssemblyGroup[];
  patterns: AssemblyPattern[];
  mirrors?: AssemblyMirror[];
  namedPositions?: AssemblyNamedPosition[];
  configurations?: AssemblyConfiguration[];
  activeConfigurationId?: string | null;
  assemblyFeatures?: AssemblyCutFeature[];
  explode: ExplodeConfig;
}

export type AssemblySelectionTarget =
  | { kind: 'instance'; instanceId: string }
  | { kind: 'face'; instanceId: string; faceIndex: number }
  | { kind: 'mate'; mateId: string }
  | { kind: 'relation'; relationId: string }
  | { kind: 'group'; groupId: string }
  | { kind: 'pattern'; patternId: string }
  | { kind: 'mirror'; mirrorId: string }
  | { kind: 'asm-feature'; featureId: string }
  | null;

export interface MateCreationDraft {
  active: boolean;
  type: MateType;
  refA: MateReference | null;
  refB: MateReference | null;
  offsetMm: number;
  flipped: boolean;
}

export type AssemblyMeshesMap = Record<string, SerializedBodyMesh | undefined>;
