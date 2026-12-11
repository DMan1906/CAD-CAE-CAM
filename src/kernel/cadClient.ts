import type {
  AssemblyPartId,
  InterferencePair,
  Matrix4Tuple,
} from '../assembly/types';
import type {
  ConstructionPlaneInfo,
  ExportFormat,
  FeatureNode,
  GlobalVariable,
  SketchPlaneFrame,
} from '../types/cad';
import type {
  AssemblyExportInstance,
  CadWorkerRequest,
  CadWorkerResponse,
  MeshTessellationOptions,
  SerializedBodyMesh,
} from './protocol';

export interface RegenerationOutput {
  bodies: SerializedBodyMesh[];
  resolvedSketchFrames: Record<string, SketchPlaneFrame>;
  constructionPlanes: ConstructionPlaneInfo[];
  durationMs: number;
  warnings: string[];
}

interface PendingRequest<T> {
  resolve: (value: T) => void;
  reject: (error: Error) => void;
}

class CadKernelClient {
  private worker: Worker | null = null;
  private nextRequestId = 1;
  private latestRegenId = 0;
  private initPromise: Promise<number> | null = null;
  private pendingReady: PendingRequest<number> | null = null;
  private pendingLibrary = new Map<
    number,
    PendingRequest<Record<string, SerializedBodyMesh>>
  >();
  private pendingRegen = new Map<number, PendingRequest<RegenerationOutput>>();
  private pendingExport = new Map<
    number,
    PendingRequest<{ filename: string; format: ExportFormat; buffer: ArrayBuffer }>
  >();
  private pendingImport = new Map<
    number,
    PendingRequest<{ importId: string; fileName: string; format: ExportFormat }>
  >();
  private pendingInterference = new Map<
    number,
    PendingRequest<InterferencePair[]>
  >();

  private ensureWorker(): Worker {
    if (this.worker) return this.worker;

    const worker = new Worker(new URL('./cad.worker.ts', import.meta.url), {
      type: 'module',
    });

    worker.onmessage = (event: MessageEvent<CadWorkerResponse>) => {
      const msg = event.data;

      if (msg.type === 'READY') {
        this.pendingReady?.resolve(msg.initDurationMs);
        this.pendingReady = null;
        return;
      }

      if (msg.type === 'LIBRARY_LOADED') {
        const resolver = this.pendingLibrary.get(msg.requestId);
        if (resolver) {
          this.pendingLibrary.delete(msg.requestId);
          resolver.resolve(msg.parts);
        }
        return;
      }

      if (msg.type === 'REGENERATED') {
        const resolver = this.pendingRegen.get(msg.requestId);
        if (resolver) {
          this.pendingRegen.delete(msg.requestId);
          resolver.resolve({
            bodies: msg.bodies,
            resolvedSketchFrames: msg.resolvedSketchFrames,
            constructionPlanes: msg.constructionPlanes ?? [],
            durationMs: msg.durationMs,
            warnings: msg.warnings,
          });
        }
        return;
      }

      if (msg.type === 'EXPORTED') {
        const resolver = this.pendingExport.get(msg.requestId);
        if (resolver) {
          this.pendingExport.delete(msg.requestId);
          resolver.resolve({
            filename: msg.filename,
            format: msg.format,
            buffer: msg.buffer,
          });
        }
        return;
      }

      if (msg.type === 'IMPORTED_FILE') {
        const resolver = this.pendingImport.get(msg.requestId);
        if (resolver) {
          this.pendingImport.delete(msg.requestId);
          resolver.resolve({
            importId: msg.importId,
            fileName: msg.fileName,
            format: msg.format,
          });
        }
        return;
      }

      if (msg.type === 'INTERFERENCE_RESULT') {
        const resolver = this.pendingInterference.get(msg.requestId);
        if (resolver) {
          this.pendingInterference.delete(msg.requestId);
          resolver.resolve(msg.pairs);
        }
        return;
      }

      if (msg.type === 'ERROR') {
        const error = new Error(msg.message);
        if (msg.requestId !== undefined) {
          const libResolver = this.pendingLibrary.get(msg.requestId);
          if (libResolver) {
            this.pendingLibrary.delete(msg.requestId);
            libResolver.reject(error);
            return;
          }
          const regenResolver = this.pendingRegen.get(msg.requestId);
          if (regenResolver) {
            this.pendingRegen.delete(msg.requestId);
            regenResolver.reject(error);
            return;
          }
          const exportResolver = this.pendingExport.get(msg.requestId);
          if (exportResolver) {
            this.pendingExport.delete(msg.requestId);
            exportResolver.reject(error);
            return;
          }
          const importResolver = this.pendingImport.get(msg.requestId);
          if (importResolver) {
            this.pendingImport.delete(msg.requestId);
            importResolver.reject(error);
            return;
          }
          const intResolver = this.pendingInterference.get(msg.requestId);
          if (intResolver) {
            this.pendingInterference.delete(msg.requestId);
            intResolver.reject(error);
            return;
          }
        }
        if (this.pendingReady) {
          this.pendingReady.reject(error);
          this.pendingReady = null;
        }
      }
    };

    worker.onerror = (event) => {
      const err = new Error(event.message || 'CAD Worker encountered an error.');
      this.pendingReady?.reject(err);
      this.pendingReady = null;
      this.pendingLibrary.forEach((p) => p.reject(err));
      this.pendingLibrary.clear();
      this.pendingRegen.forEach((p) => p.reject(err));
      this.pendingRegen.clear();
      this.pendingExport.forEach((p) => p.reject(err));
      this.pendingExport.clear();
      this.pendingImport.forEach((p) => p.reject(err));
      this.pendingImport.clear();
      this.pendingInterference.forEach((p) => p.reject(err));
      this.pendingInterference.clear();
    };

    this.worker = worker;
    return worker;
  }

  initKernel(): Promise<number> {
    if (this.initPromise) return this.initPromise;

    const worker = this.ensureWorker();
    this.initPromise = new Promise<number>((resolve, reject) => {
      this.pendingReady = { resolve, reject };
      const req: CadWorkerRequest = { type: 'INIT' };
      worker.postMessage(req);
    });

    return this.initPromise;
  }

  loadLibraryParts(): Promise<Record<string, SerializedBodyMesh>> {
    const worker = this.ensureWorker();
    const requestId = this.nextRequestId++;
    return new Promise((resolve, reject) => {
      this.pendingLibrary.set(requestId, { resolve, reject });
      const req: CadWorkerRequest = { type: 'LOAD_LIBRARY', requestId };
      worker.postMessage(req);
    });
  }

  async regenerate(
    features: FeatureNode[],
    globalVariables: GlobalVariable[] = [],
    meshOptions?: MeshTessellationOptions,
    stopBeforeFeatureId?: string | null,
    tabId?: string,
  ): Promise<RegenerationOutput | null> {
    const worker = this.ensureWorker();
    const requestId = this.nextRequestId++;
    this.latestRegenId = requestId;

    const output = await new Promise<RegenerationOutput>((resolve, reject) => {
      this.pendingRegen.set(requestId, { resolve, reject });
      const req: CadWorkerRequest = {
        type: 'REGENERATE',
        requestId,
        tabId,
        features,
        globalVariables,
        stopBeforeFeatureId,
        meshOptions,
      };
      worker.postMessage(req);
    });

    if (requestId !== this.latestRegenId) {
      return null;
    }

    return output;
  }

  private triggerDownload(
    format: ExportFormat,
    filename: string,
    buffer: ArrayBuffer,
  ) {
    const mimeType =
      format === 'step' ? 'application/step' : 'application/sla';
    const blob = new Blob([buffer], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = filename;
    document.body.appendChild(anchor);
    anchor.click();
    document.body.removeChild(anchor);
    URL.revokeObjectURL(url);
  }

  async exportModel(format: ExportFormat, filename: string): Promise<void> {
    const worker = this.ensureWorker();
    const requestId = this.nextRequestId++;

    const result = await new Promise<{
      filename: string;
      format: ExportFormat;
      buffer: ArrayBuffer;
    }>((resolve, reject) => {
      this.pendingExport.set(requestId, { resolve, reject });
      const req: CadWorkerRequest = {
        type: 'EXPORT',
        requestId,
        format,
        filename,
      };
      worker.postMessage(req);
    });

    this.triggerDownload(result.format, result.filename, result.buffer);
  }

  async exportAssembly(
    format: ExportFormat,
    filename: string,
    instances: AssemblyExportInstance[],
  ): Promise<void> {
    const worker = this.ensureWorker();
    const requestId = this.nextRequestId++;

    const result = await new Promise<{
      filename: string;
      format: ExportFormat;
      buffer: ArrayBuffer;
    }>((resolve, reject) => {
      this.pendingExport.set(requestId, { resolve, reject });
      const req: CadWorkerRequest = {
        type: 'EXPORT_ASSEMBLY',
        requestId,
        format,
        filename,
        instances,
      };
      worker.postMessage(req);
    });

    this.triggerDownload(result.format, result.filename, result.buffer);
  }

  importCadFile(
    importId: string,
    fileName: string,
    format: ExportFormat,
    buffer: ArrayBuffer,
  ): Promise<{ importId: string; fileName: string; format: ExportFormat }> {
    const worker = this.ensureWorker();
    const requestId = this.nextRequestId++;
    return new Promise((resolve, reject) => {
      this.pendingImport.set(requestId, { resolve, reject });
      const req: CadWorkerRequest = {
        type: 'IMPORT_CAD_FILE',
        requestId,
        importId,
        fileName,
        format,
        buffer,
      };
      worker.postMessage(req, [buffer]);
    });
  }

  checkInterference(
    instances: Array<{
      instanceId: string;
      name: string;
      partId: AssemblyPartId;
      transform: Matrix4Tuple;
    }>,
  ): Promise<InterferencePair[]> {
    const worker = this.ensureWorker();
    const requestId = this.nextRequestId++;
    return new Promise((resolve, reject) => {
      this.pendingInterference.set(requestId, { resolve, reject });
      const req: CadWorkerRequest = {
        type: 'CHECK_INTERFERENCE',
        requestId,
        instances,
      };
      worker.postMessage(req);
    });
  }
}

export const cadClient = new CadKernelClient();
