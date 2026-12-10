import { Download, FileSpreadsheet, Printer, X } from 'lucide-react';
import { useMemo } from 'react';
import { useCadStore } from '../../store/useCadStore';
import { generateEngineeringDrawingSVG } from '../../utils/drawingProjection';

export function DrawingStudioModal({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const bodies = useCadStore((s) => s.bodies);
  const partMaterialId = useCadStore((s) => s.partMaterialId);

  const svg = useMemo(
    () =>
      generateEngineeringDrawingSVG(
        bodies,
        'VektorCAD Engineering Drawing',
        partMaterialId,
      ),
    [bodies, partMaterialId],
  );

  if (!open) return null;

  const handleDownloadSvg = () => {
    const blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'vektorcad-drawing.svg';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
      <div className="flex h-[88vh] w-full max-w-5xl flex-col overflow-hidden rounded-xl border border-[#2a303c] bg-[#15181e] shadow-2xl">
        <div className="flex items-center justify-between border-b border-[#2a303c] px-4 py-2.5">
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-100">
            <FileSpreadsheet className="h-4 w-4 text-sky-400" />
            <span>2D Engineering Drawing Sheet (4 Views ISO A3)</span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleDownloadSvg}
              className="flex items-center gap-1 rounded border border-sky-500/50 bg-sky-600/20 px-2.5 py-1 text-[11px] font-medium text-sky-200 hover:bg-sky-600/35 cursor-pointer"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Export .SVG</span>
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="flex items-center gap-1 rounded border border-[#2a303c] bg-[#1c2029] px-2.5 py-1 text-[11px] font-medium text-slate-200 hover:text-white cursor-pointer"
            >
              <Printer className="h-3.5 w-3.5" />
              <span>Print / PDF</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="rounded p-1 text-slate-400 hover:bg-[#1c2029] hover:text-white cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
        <div className="flex-1 overflow-auto bg-[#0f1115] p-4 flex items-center justify-center">
          <div
            className="max-w-full rounded border border-[#2a303c] bg-white shadow-xl"
            dangerouslySetInnerHTML={{ __html: svg }}
          />
        </div>
      </div>
    </div>
  );
}
