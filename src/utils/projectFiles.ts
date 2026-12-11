import type {
  VektorProjectFileV2,
  WorkspacePartStudioTab,
  WorkspaceTab,
} from '../types/workspace';

export const WORKSPACE_STORAGE_KEY = 'vektorcad.workspace.v2';

export function serializeWorkspaceProject(
  projectName: string,
  activeTabId: string,
  tabs: WorkspaceTab[],
): string {
  const payload: VektorProjectFileV2 = {
    format: 'vektorcad-project',
    version: 2,
    projectName: projectName.trim() || 'Untitled Project',
    savedAt: new Date().toISOString(),
    activeTabId,
    tabs: structuredClone(tabs),
  };
  return JSON.stringify(payload, null, 2);
}

export function parseWorkspaceProject(rawJson: string): VektorProjectFileV2 {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch (err) {
    throw new Error(
      `Invalid JSON project file: ${err instanceof Error ? err.message : String(err)}`,
    );
  }
  if (!parsed || typeof parsed !== 'object') {
    throw new Error('Invalid VektorCAD project file: expected JSON object.');
  }
  const obj = parsed as Record<string, unknown>;
  if (obj.format !== 'vektorcad-project' || obj.version !== 2) {
    throw new Error('Unsupported project format (expected vektorcad-project v2).');
  }
  if (!Array.isArray(obj.tabs) || obj.tabs.length === 0) {
    throw new Error('Invalid project file: tabs array is missing or empty.');
  }
  for (const tab of obj.tabs) {
    if (
      !tab ||
      typeof tab !== 'object' ||
      typeof (tab as { id?: unknown }).id !== 'string' ||
      ((tab as { kind?: unknown }).kind !== 'part-studio' &&
        (tab as { kind?: unknown }).kind !== 'assembly')
    ) {
      throw new Error('Invalid project file: malformed workspace tab entry.');
    }
  }
  const normalizedTabs: WorkspaceTab[] = (obj.tabs as unknown[]).map((rawTab, idx) => {
    const t = structuredClone(rawTab) as Record<string, unknown>;
    if (t.kind === 'part-studio') {
      return {
        id: typeof t.id === 'string' && t.id ? t.id : `part-studio-${idx + 1}`,
        kind: 'part-studio',
        name:
          typeof t.name === 'string' && t.name.trim()
            ? t.name
            : `Part Studio ${idx + 1}`,
        features: Array.isArray(t.features) ? t.features : [],
        globalVariables: Array.isArray(t.globalVariables) ? t.globalVariables : [],
        configurations: Array.isArray(t.configurations) ? t.configurations : [],
        activeConfigurationId:
          typeof t.activeConfigurationId === 'string'
            ? t.activeConfigurationId
            : null,
        partMaterialId:
          typeof t.partMaterialId === 'string'
            ? (t.partMaterialId as WorkspacePartStudioTab['partMaterialId'])
            : 'aluminum-6061',
      };
    }
    const asm =
      t.assembly && typeof t.assembly === 'object'
        ? (t.assembly as Record<string, unknown>)
        : {};
    const explode =
      asm.explode && typeof asm.explode === 'object'
        ? (asm.explode as Record<string, unknown>)
        : {};
    return {
      id: typeof t.id === 'string' && t.id ? t.id : `asm-tab-${idx + 1}`,
      kind: 'assembly',
      name:
        typeof t.name === 'string' && t.name.trim()
          ? t.name
          : `Assembly ${idx + 1}`,
      assembly: {
        id: typeof asm.id === 'string' && asm.id ? asm.id : `asm-${idx + 1}`,
        name:
          typeof asm.name === 'string' && asm.name.trim()
            ? asm.name
            : `Assembly ${idx + 1}`,
        instances: Array.isArray(asm.instances) ? asm.instances : [],
        mates: Array.isArray(asm.mates) ? asm.mates : [],
        relations: Array.isArray(asm.relations) ? asm.relations : [],
        groups: Array.isArray(asm.groups) ? asm.groups : [],
        patterns: Array.isArray(asm.patterns) ? asm.patterns : [],
        mirrors: Array.isArray(asm.mirrors) ? asm.mirrors : [],
        namedPositions: Array.isArray(asm.namedPositions) ? asm.namedPositions : [],
        configurations: Array.isArray(asm.configurations) ? asm.configurations : [],
        activeConfigurationId:
          typeof asm.activeConfigurationId === 'string'
            ? asm.activeConfigurationId
            : null,
        assemblyFeatures: Array.isArray(asm.assemblyFeatures)
          ? asm.assemblyFeatures
          : [],
        explode: {
          enabled: Boolean(explode.enabled),
          factor: typeof explode.factor === 'number' ? explode.factor : 0.65,
          distanceScale:
            typeof explode.distanceScale === 'number' ? explode.distanceScale : 55,
          customVectors:
            explode.customVectors && typeof explode.customVectors === 'object'
              ? (explode.customVectors as Record<string, [number, number, number]>)
              : {},
        },
      },
    };
  });

  return {
    format: 'vektorcad-project',
    version: 2,
    projectName:
      typeof obj.projectName === 'string' && obj.projectName.trim()
        ? obj.projectName
        : 'Imported Project',
    savedAt:
      typeof obj.savedAt === 'string' ? obj.savedAt : new Date().toISOString(),
    activeTabId:
      typeof obj.activeTabId === 'string'
        ? obj.activeTabId
        : normalizedTabs[0].id,
    tabs: normalizedTabs,
  };
}

/**
 * Merges incoming tabs into an existing workspace without ID collisions.
 * Any colliding Part Studio IDs are remapped and references in merged Assembly tabs
 * (`instance.partId`) are rewritten so cross-file links stay intact.
 */
export function mergeImportedTabs(
  existingTabs: WorkspaceTab[],
  incomingTabs: WorkspaceTab[],
): WorkspaceTab[] {
  const usedIds = new Set(existingTabs.map((t) => t.id));
  const idRemap = new Map<string, string>();

  const allocateUniqueId = (baseId: string, prefix: string): string => {
    if (!usedIds.has(baseId)) {
      usedIds.add(baseId);
      return baseId;
    }
    let idx = 2;
    while (usedIds.has(`${prefix}-${idx}`)) idx++;
    const next = `${prefix}-${idx}`;
    usedIds.add(next);
    return next;
  };

  // Pass 1: allocate IDs for all incoming tabs and record remap
  const intermediate: WorkspaceTab[] = incomingTabs.map((tab) => {
    const clone = structuredClone(tab);
    const prefix =
      clone.kind === 'part-studio' ? 'part-studio' : 'assembly-tab';
    const nextId = allocateUniqueId(clone.id, prefix);
    if (nextId !== clone.id) {
      idRemap.set(clone.id, nextId);
      clone.name = `${clone.name} (Imported)`;
    }
    clone.id = nextId;
    return clone;
  });

  // Pass 2: rewrite assembly instance partId links to remapped Part Studio IDs
  const finalized = intermediate.map((tab): WorkspaceTab => {
    if (tab.kind !== 'assembly') return tab;
    return {
      ...tab,
      assembly: {
        ...tab.assembly,
        id: allocateUniqueId(tab.assembly.id, 'asm'),
        instances: tab.assembly.instances.map((inst) => ({
          ...inst,
          partId: idRemap.get(inst.partId) ?? inst.partId,
        })),
      },
    };
  });

  return [...existingTabs, ...finalized];
}

export function getActivePartStudioFromTabs(
  tabs: WorkspaceTab[],
  activeTabId: string,
): WorkspacePartStudioTab | undefined {
  const active = tabs.find(
    (t): t is WorkspacePartStudioTab =>
      t.id === activeTabId && t.kind === 'part-studio',
  );
  return (
    active ??
    tabs.find((t): t is WorkspacePartStudioTab => t.kind === 'part-studio')
  );
}

export function saveWorkspaceToLocalStorage(project: VektorProjectFileV2): void {
  if (typeof window === 'undefined' || typeof window.localStorage === 'undefined') {
    return;
  }
  try {
    window.localStorage.setItem(
      WORKSPACE_STORAGE_KEY,
      JSON.stringify(project),
    );
  } catch {
    // Ignore quota/storage errors in restricted environments
  }
}

export function loadWorkspaceFromLocalStorage(): VektorProjectFileV2 | null {
  if (typeof window === 'undefined' || typeof window.localStorage === 'undefined') {
    return null;
  }
  try {
    const raw = window.localStorage.getItem(WORKSPACE_STORAGE_KEY);
    if (!raw) return null;
    return parseWorkspaceProject(raw);
  } catch {
    return null;
  }
}

export function downloadProjectJson(projectName: string, json: string): void {
  const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
  const slug =
    projectName
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9-_]+/g, '-') || 'vektorcad-project';
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${slug}.vcad.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function downloadProjectFile(
  projectName: string,
  activeTabId: string,
  tabs: WorkspaceTab[],
): void {
  downloadProjectJson(
    projectName,
    serializeWorkspaceProject(projectName, activeTabId, tabs),
  );
}
