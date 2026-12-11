import type {
  ReplicadMeshedEdges,
  ReplicadMeshedFaces,
} from 'replicad-threejs-helper';
import type {
  AssemblyPartId,
  InterferencePair,
  Matrix4Tuple,
} from '../assembly/types';
import type {
  BodySummary,
  ConstructionPlaneInfo,
  EdgeInfo,
  ExportFormat,
  FaceInfo,
  FeatureNode,
  GlobalVariable,
  SketchPlaneFrame,
} from '../types/cad';

export interface MeshTessellationOptions {
  tolerance: number;
  angularTolerance: number;
}

export interface SerializedBodyMesh {
  id: string;
  name: string;
  color: string;
  faces: ReplicadMeshedFaces;
  edges: ReplicadMeshedEdges;
  faceInfos: FaceInfo[];
  edgeInfos: EdgeInfo[];
  summary: BodySummary;
}

export interface AssemblyExportInstance {
  name: string;
  partId: AssemblyPartId;
  color: string;
  transform: Matrix4Tuple;
}

export type CadWorkerRequest =
  | {
      type: 'INIT';
    }
  | {
      type: 'LOAD_LIBRARY';
      requestId: number;
    }
  | {
      type: 'REGENERATE';
      requestId: number;
      tabId?: string;
      features: FeatureNode[];
      globalVariables: GlobalVariable[];
      stopBeforeFeatureId?: string | null;
      meshOptions?: MeshTessellationOptions;
    }
  | {
      type: 'EXPORT';
      requestId: number;
      format: ExportFormat;
      filename: string;
    }
  | {
      type: 'EXPORT_ASSEMBLY';
      requestId: number;
      format: ExportFormat;
      filename: string;
      instances: AssemblyExportInstance[];
    }
  | {
      type: 'IMPORT_CAD_FILE';
      requestId: number;
      importId: string;
      fileName: string;
      format: ExportFormat;
      buffer: ArrayBuffer;
    }
  | {
      type: 'CHECK_INTERFERENCE';
      requestId: number;
      instances: Array<{
        instanceId: string;
        name: string;
        partId: AssemblyPartId;
        transform: Matrix4Tuple;
      }>;
    };

export type CadWorkerResponse =
  | {
      type: 'READY';
      initDurationMs: number;
    }
  | {
      type: 'LIBRARY_LOADED';
      requestId: number;
      parts: Record<string, SerializedBodyMesh>;
    }
  | {
      type: 'REGENERATED';
      requestId: number;
      bodies: SerializedBodyMesh[];
      resolvedSketchFrames: Record<string, SketchPlaneFrame>;
      constructionPlanes: ConstructionPlaneInfo[];
      durationMs: number;
      warnings: string[];
    }
  | {
      type: 'EXPORTED';
      requestId: number;
      format: ExportFormat;
      filename: string;
      buffer: ArrayBuffer;
    }
  | {
      type: 'IMPORTED_FILE';
      requestId: number;
      importId: string;
      fileName: string;
      format: ExportFormat;
    }
  | {
      type: 'INTERFERENCE_RESULT';
      requestId: number;
      pairs: InterferencePair[];
    }
  | {
      type: 'ERROR';
      requestId?: number;
      message: string;
    };
