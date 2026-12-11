import { Download, Table2, X } from 'lucide-react';
import { expandAssemblyPatterns } from '../../assembly/mateSolver';
import { useCadStore } from '../../store/useCadStore';
import { computeMassGrams, getMaterialPreset } from '../../utils/materials';

const EMPTY_LIST: never[] = [];

interface BomRow {
  itemNo: number;
  partName: string;
  partId: string;
  qty: number;
  materialName: string;
  volumeCm3: number;
  unitMassG: number;
  totalMassG: number;
}

export function BomDrawer() {
  const instances = useCadStore((s) => s.assembly.instances);
  const patterns = useCadStore((s) => s.assembly.patterns);
  const rawMirrors = useCadStore((s) => s.assembly.mirrors);
  const mirrors = rawMirrors ?? EMPTY_LIST;
  const solvedTransforms = useCadStore((s) => s.solvedAssemblyTransforms);
  const bodies = useCadStore((s) => s.bodies);
  const partStudioMeshesById = useCadStore((s) => s.partStudioMeshesById);
  const libraryMeshes = useCadStore((s) => s.libraryMeshes);
  const partMaterialId = useCadStore((s) => s.partMaterialId);
  const toggleBomPanel = useCadStore((s) => s.toggleBomPanel);

  const expanded = expandAssemblyPatterns(
    instances,
    patterns,
    solvedTransforms,
    mirrors,
  );

  const groupedMap = new Map<
    string,
    {
      partName: string;
      partId: string;
      qty: number;
      materialId: ReturnType<typeof getMaterialPreset>['id'];
      volumeMm3: number;
    }
  >();

  for (const item of expanded) {
    const inst = item.sourceInstance;
    const matId =
      inst.materialId ??
      (inst.partId === 'part-studio-1' ? partMaterialId : 'aluminum-6061');
    const mesh =
      partStudioMeshesById[inst.partId]?.[0] ??
      libraryMeshes[inst.partId] ??
      (inst.partId === 'part-studio-1' ? bodies[0] : undefined);
    const partLabel = mesh?.name ?? inst.name;
    const key = `${inst.partId}::${matId}`;

    const existing = groupedMap.get(key);
    if (existing) {
      existing.qty += 1;
    } else {
      groupedMap.set(key, {
        partName: partLabel,
        partId: inst.partId,
        qty: 1,
        materialId: matId,
        volumeMm3: mesh?.summary.volume ?? 0,
      });
    }
  }

  const rows: BomRow[] = Array.from(groupedMap.values()).map((entry, idx) => {
    const mat = getMaterialPreset(entry.materialId);
    const unitMassG = computeMassGrams(entry.volumeMm3, entry.materialId);
    return {
      itemNo: idx + 1,
      partName: entry.partName,
      partId: entry.partId,
      qty: entry.qty,
      materialName: mat.name,
      volumeCm3: entry.volumeMm3 / 1000,
      unitMassG,
      totalMassG: unitMassG * entry.qty,
    };
  });

  const totalAssemblyMassG = rows.reduce((acc, r) => acc + r.totalMassG, 0);
  const totalPartsCount = rows.reduce((acc, r) => acc + r.qty, 0);

  const handleExportCsv = () => {
    const header = [
      'Item #',
      'Part Name',
      'Part ID',
      'Qty',
      'Material',
      'Volume (cm3)',
      'Unit Mass (g)',
      'Total Mass (g)',
    ];
    const lines = [
      header.join(','),
      ...rows.map((r) =>
        [
          r.itemNo,
          `"${r.partName.replace(/"/g, '""')}"`,
          r.partId,
          r.qty,
          `"${r.materialName}"`,
          r.volumeCm3.toFixed(2),
          r.unitMassG.toFixed(2),
          r.totalMassG.toFixed(2),
        ].join(','),
      ),
    ];
    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'assembly-1-bom.csv';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  return (
    <section className="flex h-48 shrink-0 flex-col border-t border-[#2a303c] bg-[#15181e] text-xs">
      <div className="flex h-8 shrink-0 items-center justify-between border-b border-[#2a303c] px-3">
        <div className="flex items-center gap-2 font-semibold text-slate-200">
          <Table2 className="h-3.5 w-3.5 text-emerald-400" />
          <span>Bill of Materials (BOM)</span>
          <span className="rounded bg-[#0f1115] px-1.5 py-0.5 text-[10px] font-normal text-slate-400 tabular-nums">
            {rows.length} line{rows.length === 1 ? '' : 's'} / {totalPartsCount}{' '}
            part{totalPartsCount === 1 ? '' : 's'} /{' '}
            {totalAssemblyMassG >= 1000
              ? `${(totalAssemblyMassG / 1000).toFixed(3)} kg`
              : `${totalAssemblyMassG.toFixed(1)} g`}
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={handleExportCsv}
            disabled={rows.length === 0}
            className="flex items-center gap-1 rounded border border-[#2a303c] bg-[#1c2029] px-2 py-0.5 text-[10px] text-slate-200 hover:border-emerald-500/40 hover:text-white disabled:opacity-40 cursor-pointer"
          >
            <Download className="h-3 w-3 text-emerald-400" />
            <span>Export CSV</span>
          </button>
          <button
            type="button"
            onClick={toggleBomPanel}
            className="rounded p-1 text-slate-400 hover:text-white cursor-pointer"
            title="Close BOM"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-auto">
        <table className="w-full border-collapse text-left text-[11px] tabular-nums">
          <thead className="sticky top-0 bg-[#181c24] text-[10px] uppercase tracking-wider text-slate-400">
            <tr className="border-b border-[#2a303c]">
              <th className="px-3 py-1.5 font-semibold">#</th>
              <th className="px-3 py-1.5 font-semibold">Part Name</th>
              <th className="px-3 py-1.5 font-semibold">Part ID</th>
              <th className="px-3 py-1.5 font-semibold text-right">Qty</th>
              <th className="px-3 py-1.5 font-semibold">Material</th>
              <th className="px-3 py-1.5 font-semibold text-right">Vol (cm³)</th>
              <th className="px-3 py-1.5 font-semibold text-right">Unit Mass</th>
              <th className="px-3 py-1.5 font-semibold text-right">Total Mass</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#1f242f] text-slate-300">
            {rows.map((r) => (
              <tr key={`${r.partId}-${r.materialName}`} className="hover:bg-[#1c2029]">
                <td className="px-3 py-1.5 text-slate-500">{r.itemNo}</td>
                <td className="px-3 py-1.5 font-medium text-slate-100">
                  {r.partName}
                </td>
                <td className="px-3 py-1.5 font-mono text-[10px] text-slate-400">
                  {r.partId}
                </td>
                <td className="px-3 py-1.5 text-right font-semibold text-emerald-300">
                  {r.qty}
                </td>
                <td className="px-3 py-1.5 text-slate-300">{r.materialName}</td>
                <td className="px-3 py-1.5 text-right">{r.volumeCm3.toFixed(2)}</td>
                <td className="px-3 py-1.5 text-right">{r.unitMassG.toFixed(1)} g</td>
                <td className="px-3 py-1.5 text-right font-medium text-slate-100">
                  {r.totalMassG.toFixed(1)} g
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
