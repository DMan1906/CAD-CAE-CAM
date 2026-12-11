import opencascade from 'replicad-opencascadejs';
import replicadWasmUrl from 'replicad-opencascadejs/wasm?url';
import {
  exportSTEP,
  importSTEP,
  importSTL,
  makeCompound,
  setOC,
  type Shape3D,
} from 'replicad';
import {
  isLibraryPartId,
} from '../assembly/types';
import {
  buildLibraryPartMeshes,
  buildLibraryPartSolid,
  detectAssemblyInterferences,
  evaluateFeatureTree,
  transformShapeByMatrix4,
  type ActiveBodyRecord,
} from './evaluator';
import type {
  AssemblyExportInstance,
  CadWorkerRequest,
  CadWorkerResponse,
} from './protocol';

let initPromise: Promise<void> | null = null;
let activeTabId = 'part-studio-1';
const cachedSolidsByTab = new Map<string, ActiveBodyRecord[]>();
const importedShapesById = new Map<string, Shape3D>();

function clearTabSolids(tabId: string) {
  const prev = cachedSolidsByTab.get(tabId);
  if (!prev) return;
  for (const record of prev) {
    try {
      record.shape.delete();
    } catch {
      // Ignore already disposed OC wrappers
    }
  }
  cachedSolidsByTab.delete(tabId);
}

function getActiveTabSolids(): ActiveBodyRecord[] {
  return cachedSolidsByTab.get(activeTabId) ?? cachedSolidsByTab.get('part-studio-1') ?? [];
}

async function ensureOpenCascadeReady(): Promise<number> {
  const start = performance.now();
  if (!initPromise) {
    initPromise = (async () => {
      const oc = await opencascade({
        locateFile: (path: string) => {
          if (path.endsWith('.wasm')) {
            return replicadWasmUrl;
          }
          return path;
        },
      });
      setOC(oc);
    })();
  }
  await initPromise;
  return performance.now() - start;
}

function post(message: CadWorkerResponse, transfer?: Transferable[]) {
  if (transfer && transfer.length > 0) {
    self.postMessage(message, { transfer });
  } else {
    self.postMessage(message);
  }
}

async function exportShapesBlob(
  shapes: Array<{ shape: Shape3D; name: string; color: string }>,
  format: 'step' | 'stl',
): Promise<Blob> {
  if (format === 'step') {
    return exportSTEP(shapes, { unit: 'MM', modelUnit: 'MM' });
  }

  if (shapes.length === 1) {
    return shapes[0].shape.blobSTL({
      binary: true,
      tolerance: 0.05,
      angularTolerance: 15,
    });
  }

  const clones = shapes.map((s) => s.shape.clone());
  const compound = makeCompound(clones) as Shape3D;
  try {
    return compound.blobSTL({
      binary: true,
      tolerance: 0.05,
      angularTolerance: 15,
    });
  } finally {
    compound.delete();
  }
}

async function handleExport(
  requestId: number,
  format: 'step' | 'stl',
  filename: string,
) {
  const activeSolids = getActiveTabSolids();
  if (activeSolids.length === 0) {
    throw new Error('Cannot export: no active solid bodies in the Part Studio.');
  }

  const blob = await exportShapesBlob(activeSolids, format);
  const buffer = await blob.arrayBuffer();
  post(
    {
      type: 'EXPORTED',
      requestId,
      format,
      filename,
      buffer,
    },
    [buffer],
  );
}

async function handleExportAssembly(
  requestId: number,
  format: 'step' | 'stl',
  filename: string,
  instances: AssemblyExportInstance[],
) {
  if (instances.length === 0) {
    throw new Error('Cannot export: no active instances in the Assembly.');
  }

  const transformedRecords: Array<{
    shape: Shape3D;
    name: string;
    color: string;
  }> = [];

  try {
    for (const inst of instances) {
      if (!isLibraryPartId(inst.partId)) {
        const partSolids =
          cachedSolidsByTab.get(inst.partId) ?? getActiveTabSolids();
        for (let bIdx = 0; bIdx < partSolids.length; bIdx++) {
          const base = partSolids[bIdx];
          const moved = transformShapeByMatrix4(base.shape, inst.transform);
          transformedRecords.push({
            shape: moved,
            name:
              partSolids.length === 1
                ? inst.name
                : `${inst.name} (${base.name})`,
            color: inst.color || base.color,
          });
        }
      } else {
        const libRecord = buildLibraryPartSolid(inst.partId);
        try {
          const moved = transformShapeByMatrix4(
            libRecord.shape,
            inst.transform,
          );
          transformedRecords.push({
            shape: moved,
            name: inst.name,
            color: inst.color || libRecord.color,
          });
        } finally {
          libRecord.shape.delete();
        }
      }
    }

    if (transformedRecords.length === 0) {
      throw new Error('No solid geometry available to export in Assembly.');
    }

    const blob = await exportShapesBlob(transformedRecords, format);
    const buffer = await blob.arrayBuffer();
    post(
      {
        type: 'EXPORTED',
        requestId,
        format,
        filename,
        buffer,
      },
      [buffer],
    );
  } finally {
    for (const rec of transformedRecords) {
      try {
        rec.shape.delete();
      } catch {
        // Ignore already disposed wrapper
      }
    }
  }
}

self.onmessage = async (event: MessageEvent<CadWorkerRequest>) => {
  const msg = event.data;

  try {
    const initDurationMs = await ensureOpenCascadeReady();

    if (msg.type === 'INIT') {
      post({ type: 'READY', initDurationMs });
      return;
    }

    if (msg.type === 'LOAD_LIBRARY') {
      const parts = buildLibraryPartMeshes();
      post({
        type: 'LIBRARY_LOADED',
        requestId: msg.requestId,
        parts,
      });
      return;
    }

    if (msg.type === 'REGENERATE') {
      const t0 = performance.now();
      const targetTabId = msg.tabId ?? 'part-studio-1';
      activeTabId = targetTabId;
      clearTabSolids(targetTabId);
      const result = evaluateFeatureTree(
        msg.features,
        msg.globalVariables,
        msg.meshOptions,
        msg.stopBeforeFeatureId,
        importedShapesById,
      );
      cachedSolidsByTab.set(targetTabId, result.solids);

      post({
        type: 'REGENERATED',
        requestId: msg.requestId,
        bodies: result.bodies,
        resolvedSketchFrames: result.resolvedSketchFrames,
        constructionPlanes: result.constructionPlanes,
        durationMs: performance.now() - t0,
        warnings: result.warnings,
      });
      return;
    }

    if (msg.type === 'EXPORT') {
      await handleExport(msg.requestId, msg.format, msg.filename);
      return;
    }

    if (msg.type === 'EXPORT_ASSEMBLY') {
      await handleExportAssembly(
        msg.requestId,
        msg.format,
        msg.filename,
        msg.instances,
      );
      return;
    }

    if (msg.type === 'IMPORT_CAD_FILE') {
      const blob = new Blob([msg.buffer]);
      const imported =
        msg.format === 'step' ? await importSTEP(blob) : await importSTL(blob);
      const prev = importedShapesById.get(msg.importId);
      if (prev) {
        try {
          prev.delete();
        } catch {
          // ignore
        }
      }
      importedShapesById.set(msg.importId, imported as Shape3D);
      post({
        type: 'IMPORTED_FILE',
        requestId: msg.requestId,
        importId: msg.importId,
        fileName: msg.fileName,
        format: msg.format,
      });
      return;
    }

    if (msg.type === 'CHECK_INTERFERENCE') {
      const libTempShapes: Shape3D[] = [];
      try {
        const pairs = detectAssemblyInterferences(msg.instances, (partId) => {
          if (!isLibraryPartId(partId)) {
            const tabSolids = cachedSolidsByTab.get(partId) ?? getActiveTabSolids();
            return tabSolids[0]?.shape ?? null;
          }
          const rec = buildLibraryPartSolid(partId);
          libTempShapes.push(rec.shape);
          return rec.shape;
        });
        post({
          type: 'INTERFERENCE_RESULT',
          requestId: msg.requestId,
          pairs,
        });
      } finally {
        for (const s of libTempShapes) {
          try {
            s.delete();
          } catch {
            // ignore
          }
        }
      }
    }
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    post({
      type: 'ERROR',
      requestId: 'requestId' in msg ? msg.requestId : undefined,
      message,
    });
  }
};
