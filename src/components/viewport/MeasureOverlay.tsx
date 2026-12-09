import { Html, Line } from '@react-three/drei';
import { Ruler, Trash2, X } from 'lucide-react';
import { useCadStore } from '../../store/useCadStore';
import { computeMeasurementSummary } from '../../utils/inspection';

export function MeasureOverlay3D() {
  const measureTool = useCadStore((s) => s.measureTool);
  if (!measureTool.active || measureTool.picks.length === 0) return null;

  const picks = measureTool.picks;
  const summary = computeMeasurementSummary(picks);
  const mid: [number, number, number] | null =
    picks.length >= 2
      ? [
          (picks[0].point[0] + picks[1].point[0]) / 2,
          (picks[0].point[1] + picks[1].point[1]) / 2,
          (picks[0].point[2] + picks[1].point[2]) / 2,
        ]
      : null;

  return (
    <group name="measure-overlay-3d">
      {picks.map((p, idx) => (
        <mesh key={p.id} position={p.point}>
          <sphereGeometry args={[1.4, 16, 16]} />
          <meshBasicMaterial
            color={idx === 0 ? '#22d3ee' : '#facc15'}
            depthTest={false}
          />
        </mesh>
      ))}

      {picks.length >= 2 && mid && summary.distanceMm !== null && (
        <>
          <Line
            points={[picks[0].point, picks[1].point]}
            color="#22d3ee"
            lineWidth={2}
            dashed
            dashSize={2.5}
            gapSize={1.5}
            depthTest={false}
          />
          <Html position={mid} center zIndexRange={[30, 0]}>
            <div className="rounded border border-cyan-400/60 bg-[#0f1115]/95 px-2 py-0.5 text-[11px] font-semibold text-cyan-200 shadow-lg whitespace-nowrap tabular-nums">
              {summary.distanceMm.toFixed(2)} mm
              {summary.angleDeg !== null
                ? ` • ${summary.angleDeg.toFixed(1)}°`
                : ''}
            </div>
          </Html>
        </>
      )}
    </group>
  );
}

export function MeasureHudOverlay() {
  const measureTool = useCadStore((s) => s.measureTool);
  const toggleMeasureTool = useCadStore((s) => s.toggleMeasureTool);
  const clearMeasurePicks = useCadStore((s) => s.clearMeasurePicks);

  if (!measureTool.active) return null;

  const { picks } = measureTool;
  const summary = computeMeasurementSummary(picks);

  return (
    <div className="pointer-events-none absolute bottom-14 right-3 z-30">
      <div className="pointer-events-auto w-64 space-y-2 rounded-lg border border-amber-500/40 bg-[#15181e]/95 p-2.5 text-xs shadow-xl backdrop-blur-sm">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-1.5 font-semibold text-amber-300">
            <Ruler className="h-3.5 w-3.5" />
            <span>Measure Tool</span>
          </div>
          <div className="flex items-center gap-1">
            {picks.length > 0 && (
              <button
                type="button"
                onClick={clearMeasurePicks}
                className="rounded p-0.5 text-slate-400 hover:text-amber-200 cursor-pointer"
                title="Clear picks"
              >
                <Trash2 className="h-3 w-3" />
              </button>
            )}
            <button
              type="button"
              onClick={toggleMeasureTool}
              className="rounded p-0.5 text-slate-400 hover:text-white cursor-pointer"
              title="Close Measure"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        {picks.length === 0 ? (
          <div className="text-[11px] text-slate-400">
            Click any 1 or 2 faces / edges to measure length, diameter, distance,
            and angle.
          </div>
        ) : (
          <div className="space-y-1.5 text-[11px] tabular-nums">
            {picks.map((p, i) => (
              <div
                key={p.id}
                className="rounded border border-[#2a303c] bg-[#0f1115] px-2 py-1"
              >
                <div className="flex items-center justify-between">
                  <span
                    className={
                      i === 0 ? 'font-medium text-cyan-300' : 'font-medium text-amber-300'
                    }
                  >
                    #{i + 1} {p.label}
                  </span>
                  {p.length !== undefined && (
                    <span className="text-slate-300">L {p.length.toFixed(2)}mm</span>
                  )}
                  {p.radius !== undefined && (
                    <span className="text-slate-300">
                      Ø {(p.radius * 2).toFixed(2)}mm
                    </span>
                  )}
                </div>
                <div className="text-[10px] text-slate-500">
                  [{p.point.map((v) => v.toFixed(1)).join(', ')}] mm
                </div>
              </div>
            ))}

            {summary.distanceMm !== null && (
              <div className="rounded border border-cyan-500/35 bg-cyan-950/30 p-2 space-y-1">
                <div className="flex justify-between font-semibold text-cyan-200">
                  <span>3D Distance</span>
                  <span>{summary.distanceMm.toFixed(3)} mm</span>
                </div>
                <div className="flex justify-between text-[10px] text-slate-400">
                  <span>ΔX / ΔY / ΔZ</span>
                  <span>
                    {summary.dx?.toFixed(2)} / {summary.dy?.toFixed(2)} /{' '}
                    {summary.dz?.toFixed(2)}
                  </span>
                </div>
                {summary.angleDeg !== null && (
                  <div className="flex justify-between text-[10px] text-amber-300">
                    <span>Angle</span>
                    <span>{summary.angleDeg.toFixed(2)}°</span>
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
