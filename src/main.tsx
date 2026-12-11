import { Component, StrictMode, type ErrorInfo, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import { App } from './App';

class RootErrorBoundary extends Component<
  { children: ReactNode },
  { error: Error | null }
> {
  state: { error: Error | null } = { error: null };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('VektorCAD UI crash caught by RootErrorBoundary:', error, info);
  }

  render() {
    if (this.state.error) {
      return (
        <div className="flex h-screen w-screen flex-col items-center justify-center bg-[#0f1115] p-6 text-slate-200">
          <div className="max-w-xl space-y-3 rounded-lg border border-rose-500/40 bg-[#15181e] p-5 shadow-2xl">
            <div className="text-sm font-semibold text-rose-300">
              VektorCAD UI Error
            </div>
            <pre className="max-h-48 overflow-auto rounded border border-[#2a303c] bg-[#0f1115] p-3 text-[11px] text-rose-200 whitespace-pre-wrap">
              {this.state.error.message}
              {this.state.error.stack ? `\n\n${this.state.error.stack}` : ''}
            </pre>
            <button
              type="button"
              onClick={() => {
                try {
                  localStorage.removeItem('vektorcad.workspace.v2');
                } catch {
                  // ignore storage errors
                }
                window.location.reload();
              }}
              className="rounded border border-sky-500/50 bg-sky-600/25 px-3 py-1.5 text-xs font-medium text-sky-200 hover:bg-sky-600/40 cursor-pointer"
            >
              Reset Saved Workspace &amp; Reload
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <RootErrorBoundary>
      <App />
    </RootErrorBoundary>
  </StrictMode>,
);
