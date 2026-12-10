import type {
  IConstraintSolver,
  SketchCircle2D,
  SketchConstraint2D,
  SketchEntity2D,
  SketchLine2D,
  SketchPoint2D,
  SolverResult,
} from './types';

function solveLinearSystem(A: number[][], b: number[]): number[] | null {
  const n = b.length;
  if (n === 0) return [];
  const mat = A.map((row, i) => [...row, b[i]]);

  for (let col = 0; col < n; col++) {
    let pivotRow = col;
    let maxAbs = Math.abs(mat[col][col]);
    for (let r = col + 1; r < n; r++) {
      const val = Math.abs(mat[r][col]);
      if (val > maxAbs) {
        maxAbs = val;
        pivotRow = r;
      }
    }
    if (maxAbs < 1e-12) return null;

    if (pivotRow !== col) {
      const tmp = mat[col];
      mat[col] = mat[pivotRow];
      mat[pivotRow] = tmp;
    }

    const pivot = mat[col][col];
    for (let r = col + 1; r < n; r++) {
      const factor = mat[r][col] / pivot;
      if (factor === 0) continue;
      for (let c = col; c <= n; c++) {
        mat[r][c] -= factor * mat[col][c];
      }
    }
  }

  const x = new Array<number>(n).fill(0);
  for (let r = n - 1; r >= 0; r--) {
    let sum = mat[r][n];
    for (let c = r + 1; c < n; c++) {
      sum -= mat[r][c] * x[c];
    }
    x[r] = sum / mat[r][r];
  }
  return x;
}

/**
 * Damped Gauss-Newton / Newton-Raphson 2D geometric constraint solver.
 * Solves coincident, horizontal, vertical, distance, radius, parallel,
 * perpendicular, and equal constraints over free SketchPoint2D and SketchCircle2D parameters.
 */
export class NewtonRaphsonConstraintSolver implements IConstraintSolver {
  readonly name = 'Newton-Raphson 2D';

  private readonly maxIterations = 40;
  private readonly tolerance = 1e-6;

  async solve(
    entities: SketchEntity2D[],
    constraints: SketchConstraint2D[],
  ): Promise<SolverResult> {
    const pointMap = new Map<string, SketchPoint2D>();
    const lineMap = new Map<string, SketchLine2D>();
    const circleMap = new Map<string, SketchCircle2D>();

    const cloned: SketchEntity2D[] = entities.map((e) => ({ ...e }));
    for (const ent of cloned) {
      if (ent.kind === 'point') pointMap.set(ent.id, ent);
      else if (ent.kind === 'line') lineMap.set(ent.id, ent);
      else if (ent.kind === 'circle') circleMap.set(ent.id, ent);
    }

    // 'fix' constraints pin points before free DOFs are collected
    const resolvePoints = (id: string): SketchPoint2D[] => {
      const pt = pointMap.get(id);
      if (pt) return [pt];
      const ln = lineMap.get(id);
      if (ln) {
        return [pointMap.get(ln.startId), pointMap.get(ln.endId)].filter(
          (p): p is SketchPoint2D => !!p,
        );
      }
      const ci = circleMap.get(id);
      if (ci) {
        const cp = pointMap.get(ci.centerId);
        return cp ? [cp] : [];
      }
      return [];
    };
    for (const c of constraints) {
      if (c.type === 'fix') {
        for (const id of c.entityIds) {
          for (const p of resolvePoints(id)) p.fixed = true;
        }
      }
    }

    // Collect free degrees of freedom
    const varRefs: Array<{ get: () => number; set: (v: number) => void }> = [];
    for (const pt of pointMap.values()) {
      if (!pt.fixed) {
        varRefs.push({
          get: () => pt.x,
          set: (v) => {
            pt.x = v;
          },
        });
        varRefs.push({
          get: () => pt.y,
          set: (v) => {
            pt.y = v;
          },
        });
      }
    }
    for (const circ of circleMap.values()) {
      varRefs.push({
        get: () => circ.radius,
        set: (v) => {
          circ.radius = Math.max(0.05, v);
        },
      });
    }

    const evaluateResiduals = (): {
      residuals: number[];
      constraintRowCount: number;
    } => {
      const residuals: number[] = [];

      const getLinePoints = (
        lineId: string,
      ): [SketchPoint2D, SketchPoint2D] | null => {
        const line = lineMap.get(lineId);
        if (!line) return null;
        const p1 = pointMap.get(line.startId);
        const p2 = pointMap.get(line.endId);
        if (!p1 || !p2) return null;
        return [p1, p2];
      };

      for (const c of constraints) {
        switch (c.type) {
          case 'coincident': {
            const p1 = pointMap.get(c.entityIds[0]);
            const p2 = pointMap.get(c.entityIds[1]);
            if (p1 && p2) {
              residuals.push(p1.x - p2.x, p1.y - p2.y);
            }
            break;
          }
          case 'horizontal': {
            const pts = getLinePoints(c.entityIds[0]);
            if (pts) {
              residuals.push(pts[0].y - pts[1].y);
            } else {
              const p1 = pointMap.get(c.entityIds[0]);
              const p2 = pointMap.get(c.entityIds[1]);
              if (p1 && p2) residuals.push(p1.y - p2.y);
            }
            break;
          }
          case 'vertical': {
            const pts = getLinePoints(c.entityIds[0]);
            if (pts) {
              residuals.push(pts[0].x - pts[1].x);
            } else {
              const p1 = pointMap.get(c.entityIds[0]);
              const p2 = pointMap.get(c.entityIds[1]);
              if (p1 && p2) residuals.push(p1.x - p2.x);
            }
            break;
          }
          case 'distance': {
            const target = c.value ?? 10;
            const pts =
              c.entityIds.length === 1
                ? getLinePoints(c.entityIds[0])
                : (() => {
                    const p1 = pointMap.get(c.entityIds[0]);
                    const p2 = pointMap.get(c.entityIds[1]);
                    return p1 && p2 ? ([p1, p2] as [SketchPoint2D, SketchPoint2D]) : null;
                  })();
            if (pts) {
              const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
              residuals.push(dist - target);
            }
            break;
          }
          case 'radius': {
            const circ = circleMap.get(c.entityIds[0]);
            if (circ && c.value !== undefined) {
              residuals.push(circ.radius - c.value);
            }
            break;
          }
          case 'parallel': {
            const l1 = getLinePoints(c.entityIds[0]);
            const l2 = getLinePoints(c.entityIds[1]);
            if (l1 && l2) {
              const dx1 = l1[1].x - l1[0].x;
              const dy1 = l1[1].y - l1[0].y;
              const dx2 = l2[1].x - l2[0].x;
              const dy2 = l2[1].y - l2[0].y;
              residuals.push(dx1 * dy2 - dy1 * dx2);
            }
            break;
          }
          case 'perpendicular': {
            const l1 = getLinePoints(c.entityIds[0]);
            const l2 = getLinePoints(c.entityIds[1]);
            if (l1 && l2) {
              const dx1 = l1[1].x - l1[0].x;
              const dy1 = l1[1].y - l1[0].y;
              const dx2 = l2[1].x - l2[0].x;
              const dy2 = l2[1].y - l2[0].y;
              residuals.push(dx1 * dx2 + dy1 * dy2);
            }
            break;
          }
          case 'equal': {
            const l1 = getLinePoints(c.entityIds[0]);
            const l2 = getLinePoints(c.entityIds[1]);
            if (l1 && l2) {
              const len1 = Math.hypot(l1[1].x - l1[0].x, l1[1].y - l1[0].y);
              const len2 = Math.hypot(l2[1].x - l2[0].x, l2[1].y - l2[0].y);
              residuals.push(len1 - len2);
            } else {
              const c1 = circleMap.get(c.entityIds[0]);
              const c2 = circleMap.get(c.entityIds[1]);
              if (c1 && c2) residuals.push(c1.radius - c2.radius);
            }
            break;
          }
          case 'concentric': {
            const a = resolvePoints(c.entityIds[0])[0];
            const b = resolvePoints(c.entityIds[1])[0];
            if (a && b) residuals.push(a.x - b.x, a.y - b.y);
            break;
          }
          case 'midpoint': {
            const p = pointMap.get(c.entityIds[0]);
            const l = getLinePoints(c.entityIds[1]);
            if (p && l) {
              residuals.push(
                p.x - (l[0].x + l[1].x) / 2,
                p.y - (l[0].y + l[1].y) / 2,
              );
            }
            break;
          }
          case 'normal': {
            const l1 = getLinePoints(c.entityIds[0]);
            const l2 = getLinePoints(c.entityIds[1]);
            if (l1 && l2) {
              const dx1 = l1[1].x - l1[0].x;
              const dy1 = l1[1].y - l1[0].y;
              const dx2 = l2[1].x - l2[0].x;
              const dy2 = l2[1].y - l2[0].y;
              const n =
                Math.max(1e-6, Math.hypot(dx1, dy1)) *
                Math.max(1e-6, Math.hypot(dx2, dy2));
              residuals.push((dx1 * dx2 + dy1 * dy2) / n);
            }
            break;
          }
          case 'symmetric': {
            const p1 = pointMap.get(c.entityIds[0]);
            const p2 = pointMap.get(c.entityIds[1]);
            const l = getLinePoints(c.entityIds[2]);
            if (p1 && p2 && l) {
              const dx = l[1].x - l[0].x;
              const dy = l[1].y - l[0].y;
              const len = Math.max(1e-6, Math.hypot(dx, dy));
              const mx = (p1.x + p2.x) / 2 - l[0].x;
              const my = (p1.y + p2.y) / 2 - l[0].y;
              residuals.push(
                (mx * dy - my * dx) / len,
                ((p2.x - p1.x) * dx + (p2.y - p1.y) * dy) / len,
              );
            }
            break;
          }
          case 'tangent': {
            const l = getLinePoints(c.entityIds[0]);
            const ci = circleMap.get(c.entityIds[1]);
            if (l && ci) {
              const cp = pointMap.get(ci.centerId);
              if (cp) {
                const dx = l[1].x - l[0].x;
                const dy = l[1].y - l[0].y;
                const len = Math.max(1e-6, Math.hypot(dx, dy));
                const dist =
                  Math.abs((cp.x - l[0].x) * dy - (cp.y - l[0].y) * dx) / len;
                residuals.push(dist - ci.radius);
              }
              break;
            }
            const c1 = circleMap.get(c.entityIds[0]);
            const c2 = circleMap.get(c.entityIds[1]);
            if (c1 && c2) {
              const p1 = pointMap.get(c1.centerId);
              const p2 = pointMap.get(c2.centerId);
              if (p1 && p2) {
                const d = Math.hypot(p1.x - p2.x, p1.y - p2.y);
                const ext = d - (c1.radius + c2.radius);
                const int = d - Math.abs(c1.radius - c2.radius);
                residuals.push(Math.abs(ext) < Math.abs(int) ? ext : int);
              }
            }
            break;
          }
          case 'pierce': {
            const p = resolvePoints(c.entityIds[0])[0];
            const target = resolvePoints(c.entityIds[1])[0];
            if (p && target) {
              residuals.push(p.x - target.x, p.y - target.y);
            }
            break;
          }
          case 'curvature': {
            const circ = circleMap.get(c.entityIds[0]);
            const targetK = Math.max(1e-4, c.value ?? 0.1);
            if (circ) {
              const k = 1 / Math.max(0.05, circ.radius);
              residuals.push((k - targetK) * 10);
            }
            break;
          }
          case 'equal_curvature': {
            const c1 = circleMap.get(c.entityIds[0]);
            const c2 = circleMap.get(c.entityIds[1]);
            if (c1 && c2) {
              const k1 = 1 / Math.max(0.05, c1.radius);
              const k2 = 1 / Math.max(0.05, c2.radius);
              residuals.push((k1 - k2) * 10);
            }
            break;
          }
          default:
            break;
        }
      }

      return { residuals, constraintRowCount: residuals.length };
    };

    const nVars = varRefs.length;
    let iterations = 0;
    let normResidual = 0;
    let numRows = 0;

    if (nVars > 0 && constraints.length > 0) {
      const eps = 1e-6;
      const damping = 1e-5;

      for (iterations = 0; iterations < this.maxIterations; iterations++) {
        const { residuals, constraintRowCount } = evaluateResiduals();
        numRows = constraintRowCount;
        if (numRows === 0) break;

        normResidual = Math.sqrt(
          residuals.reduce((acc, r) => acc + r * r, 0),
        );
        if (normResidual < this.tolerance) {
          break;
        }

        // Finite-difference Jacobian J (m x nVars)
        const J: number[][] = Array.from({ length: numRows }, () =>
          new Array<number>(nVars).fill(0),
        );
        for (let j = 0; j < nVars; j++) {
          const orig = varRefs[j].get();
          varRefs[j].set(orig + eps);
          const perturbed = evaluateResiduals().residuals;
          varRefs[j].set(orig);
          for (let i = 0; i < numRows; i++) {
            J[i][j] = (perturbed[i] - residuals[i]) / eps;
          }
        }

        // Normal equations: (J^T J + lambda I) dq = -J^T r
        const JTJ: number[][] = Array.from({ length: nVars }, () =>
          new Array<number>(nVars).fill(0),
        );
        const rhs = new Array<number>(nVars).fill(0);

        for (let i = 0; i < nVars; i++) {
          for (let k = 0; k < numRows; k++) {
            rhs[i] -= J[k][i] * residuals[k];
          }
          for (let j = i; j < nVars; j++) {
            let sum = 0;
            for (let k = 0; k < numRows; k++) {
              sum += J[k][i] * J[k][j];
            }
            JTJ[i][j] = sum;
            JTJ[j][i] = sum;
          }
          JTJ[i][i] += damping;
        }

        const delta = solveLinearSystem(JTJ, rhs);
        if (!delta) break;

        for (let j = 0; j < nVars; j++) {
          varRefs[j].set(varRefs[j].get() + delta[j]);
        }
      }

      const finalRes = evaluateResiduals().residuals;
      normResidual = Math.sqrt(finalRes.reduce((acc, r) => acc + r * r, 0));
    }

    const dof = Math.max(0, nVars - numRows);
    const overConstrainedIds =
      numRows > nVars ? constraints.slice(nVars).map((c) => c.id) : [];

    return {
      entities: cloned,
      diagnostics: {
        converged: normResidual < 1e-4,
        iterations,
        residual: normResidual,
        degreesOfFreedom: dof,
        overConstrainedIds,
      },
    };
  }
}

export const newtonSketchSolver = new NewtonRaphsonConstraintSolver();
