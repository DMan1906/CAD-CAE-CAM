export type MaterialPresetId =
  | 'aluminum-6061'
  | 'steel-1018'
  | 'stainless-304'
  | 'titanium-ti64'
  | 'brass-c360'
  | 'abs'
  | 'pla';

export interface MaterialPreset {
  id: MaterialPresetId;
  name: string;
  densityGPerCm3: number;
  defaultColor: string;
}

export const MATERIAL_PRESETS: MaterialPreset[] = [
  {
    id: 'aluminum-6061',
    name: 'Aluminum 6061-T6',
    densityGPerCm3: 2.7,
    defaultColor: '#94a3b8',
  },
  {
    id: 'steel-1018',
    name: 'Carbon Steel 1018',
    densityGPerCm3: 7.87,
    defaultColor: '#64748b',
  },
  {
    id: 'stainless-304',
    name: 'Stainless Steel 304',
    densityGPerCm3: 8.0,
    defaultColor: '#cbd5e1',
  },
  {
    id: 'titanium-ti64',
    name: 'Titanium Ti-6Al-4V',
    densityGPerCm3: 4.43,
    defaultColor: '#9ca3af',
  },
  {
    id: 'brass-c360',
    name: 'Brass C360',
    densityGPerCm3: 8.5,
    defaultColor: '#d4af37',
  },
  {
    id: 'abs',
    name: 'ABS Polymer',
    densityGPerCm3: 1.04,
    defaultColor: '#475569',
  },
  {
    id: 'pla',
    name: 'PLA 3D Print',
    densityGPerCm3: 1.24,
    defaultColor: '#38bdf8',
  },
];

export function getMaterialPreset(
  id: MaterialPresetId = 'aluminum-6061',
): MaterialPreset {
  return (
    MATERIAL_PRESETS.find((m) => m.id === id) ?? MATERIAL_PRESETS[0]
  );
}

/**
 * Computes part mass in grams from B-Rep volume in mm^3 and material density.
 */
export function computeMassGrams(
  volumeMm3: number | undefined,
  materialId: MaterialPresetId = 'aluminum-6061',
): number {
  if (!volumeMm3 || volumeMm3 <= 0) return 0;
  const preset = getMaterialPreset(materialId);
  return (volumeMm3 / 1000) * preset.densityGPerCm3;
}
