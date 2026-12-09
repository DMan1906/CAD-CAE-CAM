import {
  AlertCircle,
  FunctionSquare,
  Layers,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import { useState } from 'react';
import { useCadStore } from '../../store/useCadStore';
import type { GlobalVariable } from '../../types/cad';

export function ParametersDrawer() {
  const showParametersPanel = useCadStore((s) => s.showParametersPanel);
  const toggleParametersPanel = useCadStore((s) => s.toggleParametersPanel);
  const globalVariables = useCadStore((s) => s.history.present.globalVariables);
  const configurations = useCadStore((s) => s.configurations);
  const activeConfigurationId = useCadStore((s) => s.activeConfigurationId);
  const applyConfiguration = useCadStore((s) => s.applyConfiguration);
  const addConfiguration = useCadStore((s) => s.addConfiguration);
  const deleteConfiguration = useCadStore((s) => s.deleteConfiguration);
  const addGlobalVariable = useCadStore((s) => s.addGlobalVariable);
  const updateGlobalVariable = useCadStore((s) => s.updateGlobalVariable);
  const deleteGlobalVariable = useCadStore((s) => s.deleteGlobalVariable);
  const snapshotForUndo = useCadStore((s) => s.snapshotForUndo);

  const [newCfgName, setNewCfgName] = useState('');

  if (!showParametersPanel) return null;

  return (
    <section className="flex h-60 shrink-0 flex-col border-t border-[#2a303c] bg-[#15181e] text-xs">
      {/* Configurations Preset Bar */}
      <div className="flex h-8 shrink-0 items-center justify-between gap-2 border-b border-[#222834] bg-[#12151b] px-3 overflow-x-auto">
        <div className="flex items-center gap-1.5">
          <span className="flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400 pr-1">
            <Layers className="h-3 w-3 text-purple-400" />
            <span>Configs:</span>
          </span>
          {configurations.map((cfg) => {
            const active = activeConfigurationId === cfg.id;
            return (
              <div
                key={cfg.id}
                className={`flex items-center rounded border text-[10px] ${
                  active
                    ? 'border-purple-400/60 bg-purple-600/25 text-purple-100'
                    : 'border-[#2a303c] bg-[#1c2029] text-slate-300 hover:border-purple-500/40'
                }`}
              >
                <button
                  type="button"
                  onClick={() => applyConfiguration(cfg.id)}
                  className="px-2 py-0.5 font-medium cursor-pointer"
                >
                  {cfg.name}
                </button>
                {configurations.length > 1 && (
                  <button
                    type="button"
                    onClick={() => deleteConfiguration(cfg.id)}
                    title="Delete Configuration"
                    className="pr-1.5 text-slate-500 hover:text-rose-400 cursor-pointer"
                  >
                    ×
                  </button>
                )}
              </div>
            );
          })}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            addConfiguration(newCfgName);
            setNewCfgName('');
          }}
          className="flex shrink-0 items-center gap-1"
        >
          <input
            type="text"
            value={newCfgName}
            onChange={(e) => setNewCfgName(e.target.value)}
            placeholder="New config…"
            className="h-5 w-24 rounded border border-[#2a303c] bg-[#0f1115] px-1.5 text-[10px] text-slate-200 outline-none focus:border-purple-500"
          />
          <button
            type="submit"
            className="rounded border border-purple-500/40 bg-purple-600/20 px-1.5 py-0.5 text-[10px] text-purple-200 hover:bg-purple-600/35 cursor-pointer"
          >
            Save
          </button>
        </form>
      </div>

      <div className="flex h-8 shrink-0 items-center justify-between border-b border-[#2a303c] px-3">
        <div className="flex items-center gap-2">
          <FunctionSquare className="h-3.5 w-3.5 text-amber-400" />
          <span className="font-semibold text-slate-200">
            Global Parameters
          </span>
          <span className="rounded bg-[#1c2029] px-1.5 py-0.5 text-[10px] text-slate-400 tabular-nums">
            {globalVariables.length}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => addGlobalVariable()}
            className="flex items-center gap-1 rounded border border-[#2a303c] bg-[#1c2029] px-2 py-0.5 text-[11px] text-amber-300 hover:border-amber-500/50 hover:text-white cursor-pointer"
          >
            <Plus className="h-3 w-3" />
            <span>Add Parameter</span>
          </button>
          <button
            type="button"
            onClick={toggleParametersPanel}
            title="Close Global Parameters"
            className="rounded p-1 text-slate-400 hover:bg-[#1c2029] hover:text-white cursor-pointer"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-auto">
        {globalVariables.length === 0 ? (
          <div className="flex h-full items-center justify-center text-[11px] text-slate-500">
            No global parameters defined. Click &ldquo;Add Parameter&rdquo; to
            create formula-driven dimensions.
          </div>
        ) : (
          <table className="w-full border-collapse text-left text-[11px]">
            <thead className="sticky top-0 bg-[#181c24] text-[10px] font-semibold uppercase tracking-wider text-slate-500">
              <tr className="border-b border-[#2a303c]">
                <th className="px-3 py-1.5 w-36">Name</th>
                <th className="px-3 py-1.5 w-48">Expression</th>
                <th className="px-3 py-1.5 w-28 text-right">Value</th>
                <th className="px-3 py-1.5 w-20">Unit</th>
                <th className="px-3 py-1.5">Comment</th>
                <th className="px-2 py-1.5 w-10 text-center" />
              </tr>
            </thead>
            <tbody className="divide-y divide-[#222834]">
              {globalVariables.map((gv) => (
                <tr key={gv.id} className="hover:bg-[#1a1f28]">
                  <td className="px-3 py-1">
                    <input
                      type="text"
                      value={gv.name}
                      onFocus={snapshotForUndo}
                      onChange={(e) =>
                        updateGlobalVariable(
                          gv.id,
                          { name: e.target.value },
                          { recordHistory: false },
                        )
                      }
                      className="w-full rounded border border-transparent bg-transparent px-1.5 py-0.5 font-mono text-[11px] text-amber-300 outline-none focus:border-blue-500 focus:bg-[#0f1115]"
                    />
                  </td>
                  <td className="px-3 py-1">
                    <input
                      type="text"
                      value={gv.expression}
                      onFocus={snapshotForUndo}
                      onChange={(e) =>
                        updateGlobalVariable(
                          gv.id,
                          { expression: e.target.value },
                          { recordHistory: false },
                        )
                      }
                      className={`w-full rounded border bg-[#0f1115] px-1.5 py-0.5 font-mono text-[11px] outline-none ${
                        gv.error
                          ? 'border-rose-500/70 text-rose-300'
                          : 'border-[#2a303c] text-slate-100 focus:border-blue-500'
                      }`}
                    />
                  </td>
                  <td className="px-3 py-1 text-right tabular-nums">
                    {gv.error ? (
                      <span
                        className="inline-flex items-center gap-1 text-[10px] text-rose-400"
                        title={gv.error}
                      >
                        <AlertCircle className="h-3 w-3 shrink-0" />
                        <span>Error</span>
                      </span>
                    ) : (
                      <span className="text-slate-200">
                        {gv.value.toFixed(3).replace(/\.?0+$/, '')}
                      </span>
                    )}
                  </td>
                  <td className="px-3 py-1">
                    <select
                      value={gv.unit}
                      onChange={(e) =>
                        updateGlobalVariable(gv.id, {
                          unit: e.target.value as GlobalVariable['unit'],
                        })
                      }
                      className="rounded border border-[#2a303c] bg-[#0f1115] px-1 py-0.5 text-[10px] text-slate-300 outline-none cursor-pointer"
                    >
                      <option value="mm">mm</option>
                      <option value="deg">deg</option>
                      <option value="unitless">—</option>
                    </select>
                  </td>
                  <td className="px-3 py-1">
                    <input
                      type="text"
                      value={gv.comment ?? ''}
                      placeholder="Notes…"
                      onFocus={snapshotForUndo}
                      onChange={(e) =>
                        updateGlobalVariable(
                          gv.id,
                          { comment: e.target.value },
                          { recordHistory: false },
                        )
                      }
                      className="w-full rounded border border-transparent bg-transparent px-1.5 py-0.5 text-[11px] text-slate-400 outline-none focus:border-blue-500 focus:bg-[#0f1115] focus:text-slate-200"
                    />
                  </td>
                  <td className="px-2 py-1 text-center">
                    <button
                      type="button"
                      onClick={() => deleteGlobalVariable(gv.id)}
                      title="Delete parameter"
                      className="rounded p-1 text-slate-500 hover:text-rose-400 cursor-pointer"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </section>
  );
}
