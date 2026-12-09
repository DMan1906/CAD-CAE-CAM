import { FlipVertical, Slice, X } from 'lucide-react';
import * as THREE from 'three';
import { useCadStore } from '../../store/useCadStore';
import type { OriginPlaneId } from '../../types/cad';

export function SectionPlaneGizmo3D() {
  const sectionView = useCadStore((s) => s.sectionView);
  if (!sectionView.enabled) return null;

  const pos: [number, number, number] =
    sectionView.plane === 'XY'
      ? [0, 0, sectionView.offsetMm]
      : sectionView.plane === 'XZ'
        ? [0, sectionView.offsetMm, 0]
        : [sectionView.offsetMm, 0, 0];

  const rot: [number, number, number] =
    sectionView.plane === 'XY'
      ? [0, 0, 0]
      : sectionView.plane === 'XZ'
        ? [Math.PI / 2, 0, 0]
        : [0, Math.PI / 2, 0];

  return (
    <mesh position={pos} rotation={rot} renderOrder={2}>
      <planeGeometry args={[180, 180]} />
      <meshBasicMaterial
        color="#22d3ee"
        transparent
        opacity={0.08}
        side={THREE.DoubleSide}
        depthWrite={false}
      />
    </mesh>
  );
}

export function SectionViewHud() {
  const sectionView = useCadStore((s) => s.sectionView);
  const setSectionView = useCadStore((s) => s.setSectionView);
  const toggleSectionView = useCadStore((s) => s.toggleSectionView);

  if (!sectionView.enabled) return null;

  return (
    <div className="pointer-events-none absolute top-3 left-3 z-30">
      <div className="pointer-events-auto w-56 space-y-2 rounded-lg border border-cyan-500/40 bg-[#15181e]/95 p-2.5 text-xs shadow-xl backdrop-blur-sm">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-1.5 font-semibold text-cyan-300">
            <Slice className="h-3.5 w-3.5" />
            <span>Section View</span>
          </div>
          <button
            type="button"
            onClick={toggleSectionView}
            className="rounded p-0.5 text-slate-400 hover:text-white cursor-pointer"
            title="Close Section View"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="grid grid-cols-3 gap-1 rounded border border-[#2a303c] bg-[#0f1115] p-0.5">
          {(['XY', 'XZ', 'YZ'] as OriginPlaneId[]).map((pid) => (
            <button
              key={pid}
              type="button"
              onClick={() => setSectionView({ plane: pid })}
              className={`rounded py-1 text-[10px] font-medium cursor-pointer ${
                sectionView.plane === pid
                  ? 'bg-cyan-600/30 text-cyan-200 border border-cyan-500/40'
                  : 'border border-transparent text-slate-400 hover:text-slate-200'
              }`}
            >
              {pid}
            </button>
          ))}
        </div>

        <div className="space-y-1">
          <div className="flex items-center justify-between text-[10px] text-slate-400 tabular-nums">
            <span>Plane Offset</span>
            <span className="text-slate-200">
              {sectionView.offsetMm.toFixed(1)} mm
            </span>
          </div>
          <input
            type="range"
            min={-120}
            max={120}
            step={0.5}
            value={sectionView.offsetMm}
            onChange={(e) =>
              setSectionView({ offsetMm: parseFloat(e.target.value) })
            }
            className="h-1 w-full cursor-pointer appearance-none rounded bg-[#2a303c] accent-cyan-400"
          />
        </div>

        <button
          type="button"
          onClick={() => setSectionView({ flipped: !sectionView.flipped })}
          className="flex w-full items-center justify-center gap-1.5 rounded border border-[#2a303c] bg-[#1c2029] py-1 text-[11px] text-slate-200 hover:border-cyan-500/40 hover:text-white cursor-pointer"
        >
          <FlipVertical className="h-3 w-3 text-cyan-400" />
          <span>Flip Cut Side</span>
        </button>
      </div>
    </div>
  );
}
