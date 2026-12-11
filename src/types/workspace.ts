import type { AssemblyDocument } from '../assembly/types';
import type {
  ConfigurationPreset,
  FeatureNode,
  GlobalVariable,
} from './cad';
import type { MaterialPresetId } from '../utils/materials';

export interface WorkspacePartStudioTab {
  id: string;
  kind: 'part-studio';
  name: string;
  features: FeatureNode[];
  globalVariables: GlobalVariable[];
  configurations: ConfigurationPreset[];
  activeConfigurationId: string | null;
  partMaterialId: MaterialPresetId;
}

export interface WorkspaceAssemblyTab {
  id: string;
  kind: 'assembly';
  name: string;
  assembly: AssemblyDocument;
}

export type WorkspaceTab = WorkspacePartStudioTab | WorkspaceAssemblyTab;

export interface VektorProjectFileV2 {
  format: 'vektorcad-project';
  version: 2;
  projectName: string;
  savedAt: string;
  activeTabId: string;
  tabs: WorkspaceTab[];
}
