/**
 * Modular 2D Geometric Constraint Solver interfaces (Phase 2 ready).
 * Designed to wrap either `planegcs` (WASM) or a custom Newton-Raphson solver.
 */

export type SketchEntityId = string;
export type SketchConstraintId = string;

export interface SketchPoint2D {
  id: SketchEntityId;
  kind: 'point';
  x: number;
  y: number;
  fixed?: boolean;
}

export interface SketchLine2D {
  id: SketchEntityId;
  kind: 'line';
  startId: SketchEntityId;
  endId: SketchEntityId;
  construction?: boolean;
}

export interface SketchCircle2D {
  id: SketchEntityId;
  kind: 'circle';
  centerId: SketchEntityId;
  radius: number;
  construction?: boolean;
}

export interface SketchArc2D {
  id: SketchEntityId;
  kind: 'arc';
  centerId: SketchEntityId;
  startId: SketchEntityId;
  endId: SketchEntityId;
  radius: number;
  construction?: boolean;
}

export type SketchEntity2D =
  | SketchPoint2D
  | SketchLine2D
  | SketchCircle2D
  | SketchArc2D;

export type SketchConstraintType =
  | 'coincident'
  | 'horizontal'
  | 'vertical'
  | 'parallel'
  | 'perpendicular'
  | 'tangent'
  | 'equal'
  | 'distance'
  | 'radius'
  | 'angle'
  | 'concentric'
  | 'midpoint'
  | 'normal'
  | 'symmetric'
  | 'fix'
  | 'pierce'
  | 'curvature'
  | 'equal_curvature';

export interface SketchConstraint2D {
  id: SketchConstraintId;
  type: SketchConstraintType;
  entityIds: SketchEntityId[];
  value?: number;
  variableName?: string;
  driving?: boolean;
}

export interface SolverDiagnostics {
  converged: boolean;
  iterations: number;
  residual: number;
  degreesOfFreedom: number;
  overConstrainedIds: SketchConstraintId[];
}

export interface SolverResult {
  entities: SketchEntity2D[];
  diagnostics: SolverDiagnostics;
}

export interface IConstraintSolver {
  readonly name: string;
  solve(
    entities: SketchEntity2D[],
    constraints: SketchConstraint2D[],
  ): Promise<SolverResult>;
}
