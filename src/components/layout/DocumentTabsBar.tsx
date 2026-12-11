import { Copy, FolderOpen, Layers, Plus, Save, Upload, X } from 'lucide-react';
import { useRef, useState } from 'react';
import { useCadStore } from '../../store/useCadStore';
import { downloadProjectFile } from '../../utils/projectFiles';

export function DocumentTabsBar() {
  const projectName = useCadStore((s) => s.projectName);
  const setProjectName = useCadStore((s) => s.setProjectName);
  const workspaceTabs = useCadStore((s) => s.workspaceTabs);
  const activeTabId = useCadStore((s) => s.activeTabId);
  const switchWorkspaceTab = useCadStore((s) => s.switchWorkspaceTab);
  const createPartStudioTab = useCadStore((s) => s.createPartStudioTab);
  const createAssemblyTab = useCadStore((s) => s.createAssemblyTab);
  const duplicateWorkspaceTab = useCadStore((s) => s.duplicateWorkspaceTab);
  const renameWorkspaceTab = useCadStore((s) => s.renameWorkspaceTab);
  const deleteWorkspaceTab = useCadStore((s) => s.deleteWorkspaceTab);
  const loadProjectFromJson = useCadStore((s) => s.loadProjectFromJson);
  const exportCurrentProjectJson = useCadStore((s) => s.exportCurrentProjectJson);
  const persistWorkspaceSnapshot = useCadStore((s) => s.persistWorkspaceSnapshot);

  const [editingTabId, setEditingTabId] = useState<string | null>(null);
  const [editingName, setEditingName] = useState('');
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const openInputRef = useRef<HTMLInputElement | null>(null);
  const mergeInputRef = useRef<HTMLInputElement | null>(null);

  const handleDownloadProject = () => {
    persistWorkspaceSnapshot();
    const json = exportCurrentProjectJson();
    void json;
    const state = useCadStore.getState();
    downloadProjectFile(state.projectName, state.activeTabId, state.workspaceTabs);
    setStatusNotice('Saved .vcad.json');
    window.setTimeout(() => setStatusNotice(null), 2000);
  };

  const handleOpenFiles = async (
    e: React.ChangeEvent<HTMLInputElement>,
    mode: 'replace' | 'merge',
  ) => {
    const files = Array.from(e.target.files ?? []);
    e.target.value = '';
    if (files.length === 0) return;

    let totalAdded = 0;
    for (let i = 0; i < files.length; i++) {
      const text = await files[i].text();
      const effectiveMode = mode === 'replace' && i === 0 ? 'replace' : 'merge';
      const res = loadProjectFromJson(text, effectiveMode);
      if (res.error) {
        setStatusNotice(res.error);
        return;
      }
      totalAdded += res.addedCount;
    }
    setStatusNotice(
      mode === 'replace'
        ? `Opened ${files.length} file(s)`
        : `Merged +${totalAdded} tab(s)`,
    );
    window.setTimeout(() => setStatusNotice(null), 2500);
  };

  return (
    <div className="flex h-8 shrink-0 items-center justify-between border-t border-[#2a303c] bg-[#12151b] px-2 text-[11px] select-none">
      {/* Left: Project Name + Multi-File Open/Save + Multi-Tab Strips */}
      <div className="flex min-w-0 flex-1 items-center gap-1.5 overflow-x-auto">
        <input
          type="text"
          value={projectName}
          onChange={(e) => setProjectName(e.target.value)}
          title="Project / Document Name"
          className="w-36 shrink-0 rounded border border-transparent bg-[#181c24] px-2 py-0.5 text-[11px] font-medium text-slate-200 hover:border-[#2a303c] focus:border-blue-500 focus:outline-none"
        />

        <div className="flex shrink-0 items-center gap-1 border-r border-[#2a303c] pr-2">
          <button
            type="button"
            onClick={handleDownloadProject}
            title="Save Multi-Tab Project (.vcad.json) & Browser Autosave (Ctrl+S)"
            className="flex items-center gap-1 rounded border border-[#2a303c] bg-[#1c2029] px-1.5 py-0.5 text-[10px] text-emerald-300 hover:border-emerald-500/50 cursor-pointer"
          >
            <Save className="h-3 w-3" />
            <span>Save</span>
          </button>
          <input
            ref={openInputRef}
            type="file"
            accept=".json,.vcad.json"
            multiple
            onChange={(e) => void handleOpenFiles(e, 'replace')}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => openInputRef.current?.click()}
            title="Open .vcad.json project file(s)"
            className="flex items-center gap-1 rounded border border-[#2a303c] bg-[#1c2029] px-1.5 py-0.5 text-[10px] text-slate-300 hover:text-white cursor-pointer"
          >
            <FolderOpen className="h-3 w-3 text-sky-400" />
            <span>Open</span>
          </button>
          <input
            ref={mergeInputRef}
            type="file"
            accept=".json,.vcad.json"
            multiple
            onChange={(e) => void handleOpenFiles(e, 'merge')}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => mergeInputRef.current?.click()}
            title="Import / Merge multiple .vcad.json files as additional tabs"
            className="flex items-center gap-1 rounded border border-[#2a303c] bg-[#1c2029] px-1.5 py-0.5 text-[10px] text-slate-300 hover:text-white cursor-pointer"
          >
            <Upload className="h-3 w-3 text-amber-400" />
            <span>Merge Files</span>
          </button>
        </div>

        {/* Workspace Document Tabs */}
        <div className="flex items-center gap-1">
          {workspaceTabs.map((tab) => {
            const isActive = tab.id === activeTabId;
            const isPart = tab.kind === 'part-studio';
            return (
              <div
                key={tab.id}
                onClick={() => switchWorkspaceTab(tab.id)}
                onDoubleClick={() => {
                  setEditingTabId(tab.id);
                  setEditingName(tab.name);
                }}
                className={`group flex items-center gap-1.5 rounded-t border px-2 py-0.5 text-[11px] cursor-pointer transition-colors ${
                  isActive
                    ? isPart
                      ? 'border-blue-500/60 bg-[#1c2331] text-white font-medium'
                      : 'border-emerald-500/60 bg-[#162724] text-white font-medium'
                    : 'border-[#2a303c]/70 bg-[#15181e] text-slate-400 hover:text-slate-200'
                }`}
              >
                <Layers
                  className={`h-3 w-3 shrink-0 ${
                    isPart ? 'text-blue-400' : 'text-emerald-400'
                  }`}
                />
                {editingTabId === tab.id ? (
                  <input
                    autoFocus
                    type="text"
                    value={editingName}
                    onClick={(e) => e.stopPropagation()}
                    onChange={(e) => setEditingName(e.target.value)}
                    onBlur={() => {
                      renameWorkspaceTab(tab.id, editingName);
                      setEditingTabId(null);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        renameWorkspaceTab(tab.id, editingName);
                        setEditingTabId(null);
                      } else if (e.key === 'Escape') {
                        setEditingTabId(null);
                      }
                    }}
                    className="w-24 rounded border border-blue-500 bg-[#0f1115] px-1 text-[10px] text-white outline-none"
                  />
                ) : (
                  <span className="max-w-[120px] truncate">{tab.name}</span>
                )}
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    duplicateWorkspaceTab(tab.id);
                  }}
                  title="Duplicate tab"
                  className="opacity-0 group-hover:opacity-100 text-slate-400 hover:text-sky-300 cursor-pointer"
                >
                  <Copy className="h-2.5 w-2.5" />
                </button>
                {workspaceTabs.length > 1 && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      deleteWorkspaceTab(tab.id);
                    }}
                    title="Close tab"
                    className="opacity-0 group-hover:opacity-100 text-slate-400 hover:text-rose-400 cursor-pointer"
                  >
                    <X className="h-2.5 w-2.5" />
                  </button>
                )}
              </div>
            );
          })}
        </div>

        <button
          type="button"
          onClick={() => createPartStudioTab()}
          title="New Part Studio Tab"
          className="flex shrink-0 items-center gap-0.5 rounded border border-[#2a303c] bg-[#1c2029] px-1.5 py-0.5 text-[10px] text-blue-300 hover:border-blue-500/50 cursor-pointer"
        >
          <Plus className="h-3 w-3" />
          <span>Part</span>
        </button>
        <button
          type="button"
          onClick={() => createAssemblyTab()}
          title="New Assembly Studio Tab"
          className="flex shrink-0 items-center gap-0.5 rounded border border-[#2a303c] bg-[#1c2029] px-1.5 py-0.5 text-[10px] text-emerald-300 hover:border-emerald-500/50 cursor-pointer"
        >
          <Plus className="h-3 w-3" />
          <span>Assembly</span>
        </button>
      </div>

      {statusNotice && (
        <span className="ml-2 shrink-0 rounded bg-sky-600/20 px-2 py-0.5 text-[10px] text-sky-200">
          {statusNotice}
        </span>
      )}
    </div>
  );
}
