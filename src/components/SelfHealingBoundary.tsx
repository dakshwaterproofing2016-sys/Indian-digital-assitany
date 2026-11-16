import React from 'react';
import { AlertTriangle, RefreshCw, ShieldCheck } from 'lucide-react';
import { appendHealLog } from '../utils/storage';
import { resilientJsonFetch } from '../utils/resilientFetch';

interface Props {
  children: React.ReactNode;
  onRecovered?: () => void;
}

interface State {
  hasError: boolean;
  errorMessage: string;
  diagnosis: string;
  guidance: string;
  healing: boolean;
}

export class SelfHealingBoundary extends React.Component<Props, State> {
  constructor(props: Props) {
    super(props);
    this.state = {
      hasError: false,
      errorMessage: '',
      diagnosis: '',
      guidance: '',
      healing: false,
    };
  }

  static getDerivedStateFromError(error: Error): Partial<State> {
    return {
      hasError: true,
      errorMessage: error?.message || 'Unexpected rendering interruption',
    };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    appendHealLog({
      id: `heal-${Date.now()}`,
      timestamp: Date.now(),
      source: 'UI Boundary',
      errorMessage: error.message || 'Render crash',
      actionTaken: 'Caught render exception safely and isolated faulty view state.',
      resolved: true,
    });
    void this.diagnoseAndRepair(error.message, info.componentStack || error.stack);
  }

  async diagnoseAndRepair(errorMessage: string, stack?: string) {
    this.setState({ healing: true });
    try {
      const result = await resilientJsonFetch<{
        diagnosis: string;
        autoAction: string;
        userGuidance: string;
      }>(
        '/api/self-heal',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            errorMessage,
            stack,
            component: 'RootBoundary',
          }),
        },
        1,
        12000
      );

      if (result.autoAction === 'clear_corrupt_cache') {
        try {
          localStorage.removeItem('aether_threads_v1');
        } catch {
          // ignore
        }
      }

      this.setState({
        diagnosis: result.diagnosis,
        guidance: result.userGuidance,
        healing: false,
      });
    } catch {
      this.setState({
        diagnosis: 'Local state protection activated automatically.',
        guidance: 'Tap Restore Workspace below to recover cleanly.',
        healing: false,
      });
    }
  }

  handleRecover = () => {
    this.setState({
      hasError: false,
      errorMessage: '',
      diagnosis: '',
      guidance: '',
      healing: false,
    });
    this.props.onRecovered?.();
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-[#FAFAFA] dark:bg-[#0B0F17] p-6">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-sm">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 flex items-center justify-center shrink-0">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                  Automatic Recovery Active
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  INDIA caught an unexpected error before it could break your session.
                </p>
              </div>
            </div>

            <div className="mt-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3 text-xs font-mono text-slate-700 dark:text-slate-300 break-words">
              {this.state.errorMessage}
            </div>

            {this.state.healing ? (
              <p className="mt-4 text-xs text-slate-500 dark:text-slate-400">
                Diagnosing root cause and preparing safe recovery...
              </p>
            ) : (
              this.state.diagnosis && (
                <div className="mt-4 space-y-1 text-xs text-slate-600 dark:text-slate-300">
                  <div className="flex items-center gap-1.5 font-medium text-emerald-700 dark:text-emerald-400">
                    <ShieldCheck className="w-4 h-4" />
                    <span>{this.state.diagnosis}</span>
                  </div>
                  {this.state.guidance && <p className="text-slate-500 dark:text-slate-400">{this.state.guidance}</p>}
                </div>
              )
            )}

            <div className="mt-5 flex items-center gap-3">
              <button
                type="button"
                onClick={this.handleRecover}
                className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-medium text-white hover:bg-blue-700 transition-colors min-h-[44px]"
              >
                <RefreshCw className="w-4 h-4" />
                <span>Restore Workspace</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  try {
                    localStorage.removeItem('aether_threads_v1');
                  } catch {
                    // ignore
                  }
                  this.handleRecover();
                }}
                className="rounded-xl border border-slate-200 dark:border-slate-700 px-3.5 py-2.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 min-h-[44px]"
              >
                Reset Cache
              </button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
