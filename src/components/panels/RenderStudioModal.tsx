import { Camera, Sparkles, X } from 'lucide-react';
import { useCadStore } from '../../store/useCadStore';

const PRESETS = [
  { id: 'cad-default', label: 'Engineering CAD', desc: 'Balanced 3-point studio lighting' },
  { id: 'studio-dark', label: 'Dramatic Dark Studio', desc: 'High-contrast rim lighting' },
  { id: 'softbox-light', label: 'Photo Softbox Light', desc: 'Bright showroom backdrop' },
  { id: 'blueprint-clay', label: 'Blueprint Clay', desc: 'Flat high-visibility inspection' },
] as const;

export function RenderStudioModal({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const renderPreset = useCadStore((s) => s.renderStudioPreset);
  const setRenderPreset = useCadStore((s) => s.setRenderStudioPreset);

  if (!open) return null;

  const handleCapturePng = () => {
    const canvas = document.querySelector('canvas');
    if (!canvas) return;
    const url = canvas.toDataURL('image/png');
    const a = document.createElement('a');
    a.href = url;
    a.download = `vektorcad-render-${renderPreset}.png`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  return (
    <div className="fixed bottom-4 right-4 z-50 w-72 rounded-xl border border-amber-500/40 bg-[#15181e]/95 p-3 text-xs shadow-2xl backdrop-blur-md">
      <div className="flex items-center justify-between border-b border-[#2a303c] pb-2">
        <div className="flex items-center gap-1.5 font-semibold text-amber-200">
          <Sparkles className="h-3.5 w-3.5 text-amber-400" />
          <span>Render Studio</span>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="rounded p-0.5 text-slate-400 hover:text-white cursor-pointer"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>
      <div className="mt-2.5 space-y-1.5">
        {PRESETS.map((p) => (
          <button
            key={p.id}
            type="button"
            onClick={() => setRenderPreset(p.id)}
            className={`flex w-full flex-col rounded border px-2.5 py-1.5 text-left cursor-pointer ${
              renderPreset === p.id
                ? 'border-amber-400/60 bg-amber-500/15 text-amber-100'
                : 'border-[#2a303c] bg-[#0f1115] text-slate-300 hover:text-white'
            }`}
          >
            <span className="text-[11px] font-medium">{p.label}</span>
            <span className="text-[9px] text-slate-400">{p.desc}</span>
          </button>
        ))}
      </div>
      <button
        type="button"
        onClick={handleCapturePng}
        className="mt-3 flex w-full items-center justify-center gap-1.5 rounded border border-emerald-500/50 bg-emerald-600/20 py-1.5 text-[11px] font-semibold text-emerald-200 hover:bg-emerald-600/35 cursor-pointer"
      >
        <Camera className="h-3.5 w-3.5" />
        <span>Capture HD PNG</span>
      </button>
    </div>
  );
}
