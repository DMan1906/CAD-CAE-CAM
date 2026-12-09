import type { RefObject } from 'react';
import { useCadStore } from '../../store/useCadStore';
import type { CameraPreset } from '../../types/cad';

interface ViewCubeProps {
  cubeRef: RefObject<HTMLDivElement | null>;
}

const CUBE_HALF = 32;

const FACES: Array<{
  preset: CameraPreset;
  label: string;
  transform: string;
}> = [
  {
    preset: 'front',
    label: 'FRONT',
    transform: `translateZ(${CUBE_HALF}px)`,
  },
  {
    preset: 'back',
    label: 'BACK',
    transform: `rotateY(180deg) translateZ(${CUBE_HALF}px)`,
  },
  {
    preset: 'right',
    label: 'RIGHT',
    transform: `rotateY(90deg) translateZ(${CUBE_HALF}px)`,
  },
  {
    preset: 'left',
    label: 'LEFT',
    transform: `rotateY(-90deg) translateZ(${CUBE_HALF}px)`,
  },
  {
    preset: 'top',
    label: 'TOP',
    transform: `rotateX(90deg) translateZ(${CUBE_HALF}px)`,
  },
  {
    preset: 'bottom',
    label: 'BOTTOM',
    transform: `rotateX(-90deg) translateZ(${CUBE_HALF}px)`,
  },
];

const QUICK_VIEWS: Array<{ preset: CameraPreset; label: string }> = [
  { preset: 'iso', label: 'ISO' },
  { preset: 'top', label: 'TOP' },
  { preset: 'front', label: 'FRONT' },
  { preset: 'right', label: 'RIGHT' },
];

export function ViewCube({ cubeRef }: ViewCubeProps) {
  const triggerCameraCommand = useCadStore((s) => s.triggerCameraCommand);
  const projectionMode = useCadStore((s) => s.projectionMode);
  const toggleProjectionMode = useCadStore((s) => s.toggleProjectionMode);

  return (
    <div className="pointer-events-none absolute top-3 right-3 z-20 flex flex-col items-end gap-2">
      {/* Interactive CSS 3D Cube */}
      <div className="pointer-events-auto relative flex h-24 w-24 items-center justify-center rounded-lg border border-[#2a303c]/80 bg-[#15181e]/75 backdrop-blur-sm shadow-lg">
        <div
          style={{
            width: `${CUBE_HALF * 2}px`,
            height: `${CUBE_HALF * 2}px`,
            perspective: '420px',
          }}
        >
          <div
            ref={cubeRef}
            style={{
              width: '100%',
              height: '100%',
              position: 'relative',
              transformStyle: 'preserve-3d',
            }}
          >
            {FACES.map((face) => (
              <button
                key={face.preset}
                type="button"
                onClick={() => triggerCameraCommand(face.preset)}
                title={`Snap to ${face.label} view`}
                style={{
                  position: 'absolute',
                  inset: 0,
                  transform: face.transform,
                  backfaceVisibility: 'hidden',
                }}
                className="flex items-center justify-center border border-[#3a4354] bg-[#1e2430]/92 text-[9px] font-semibold tracking-wider text-slate-300 transition-colors hover:border-blue-400 hover:bg-blue-600/35 hover:text-white cursor-pointer"
              >
                {face.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Quick Presets & Projection Pill */}
      <div className="pointer-events-auto flex items-center gap-1 rounded-md border border-[#2a303c] bg-[#15181e]/90 p-1 backdrop-blur-sm shadow">
        {QUICK_VIEWS.map((view) => (
          <button
            key={view.preset}
            type="button"
            onClick={() => triggerCameraCommand(view.preset)}
            className="rounded px-1.5 py-0.5 text-[10px] font-medium text-slate-300 hover:bg-[#252b37] hover:text-white cursor-pointer transition-colors"
          >
            {view.label}
          </button>
        ))}
        <div className="mx-0.5 h-3 w-px bg-[#2a303c]" />
        <button
          type="button"
          onClick={toggleProjectionMode}
          title="Toggle Perspective / Orthographic projection"
          className="rounded px-1.5 py-0.5 text-[10px] font-medium text-blue-400 hover:bg-blue-500/15 cursor-pointer transition-colors"
        >
          {projectionMode === 'perspective' ? 'Persp' : 'Ortho'}
        </button>
      </div>
    </div>
  );
}
