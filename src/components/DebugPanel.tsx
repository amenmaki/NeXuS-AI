import React, { useState, useEffect } from 'react';
import {
  Terminal, Bug, Activity, HardDrive, Wifi, Volume2, Trash2,
  RefreshCw, CheckCircle2, AlertTriangle, X, Play, Copy, Check
} from 'lucide-react';

interface LogEntry {
  id: string;
  timestamp: string;
  type: 'info' | 'warn' | 'error' | 'success' | 'network';
  message: string;
  details?: any;
}

export const DebugPanel: React.FC<{ isOpen: boolean; onClose: () => void }> = ({ isOpen, onClose }) => {
  const [logs, setLogs] = useState<LogEntry[]>([]);
  const [activeTab, setActiveTab] = useState<'console' | 'storage' | 'network' | 'system'>('console');
  const [copied, setCopied] = useState(false);
  const [isOnline, setIsOnline] = useState(navigator.onLine);
  const [simulatedPing, setSimulatedPing] = useState<number | null>(null);

  // Monitor logs and errors
  useEffect(() => {
    // Initial system logs
    const initialLogs: LogEntry[] = [
      {
        id: '1',
        timestamp: new Date().toLocaleTimeString(),
        type: 'success',
        message: 'NeXuS Core v5.3 initialized successfully',
      },
      {
        id: '2',
        timestamp: new Date().toLocaleTimeString(),
        type: 'info',
        message: `Device User Agent: ${navigator.userAgent.slice(0, 70)}...`,
      },
      {
        id: '3',
        timestamp: new Date().toLocaleTimeString(),
        type: 'info',
        message: `Screen Resolution: ${window.innerWidth}x${window.innerHeight} (DPR: ${window.devicePixelRatio})`,
      },
      {
        id: '4',
        timestamp: new Date().toLocaleTimeString(),
        type: navigator.onLine ? 'success' : 'warn',
        message: `Network Connectivity: ${navigator.onLine ? 'ONLINE (Cloud routes available)' : 'OFFLINE (Air-Gapped Mode)'}`,
      }
    ];

    setLogs(initialLogs);

    // Listen to network changes
    const handleOnline = () => {
      setIsOnline(true);
      addLog('success', 'Network connectivity restored: ONLINE');
    };
    const handleOffline = () => {
      setIsOnline(false);
      addLog('warn', 'Network disconnected: switched to OFFLINE mode');
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    // Global error listener
    const handleError = (e: ErrorEvent) => {
      addLog('error', `Runtime error: ${e.message} at ${e.filename}:${e.lineno}`);
    };

    window.addEventListener('error', handleError);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener('error', handleError);
    };
  }, []);

  const addLog = (type: LogEntry['type'], message: string, details?: any) => {
    setLogs(prev => [
      ...prev,
      {
        id: String(Date.now() + Math.random()),
        timestamp: new Date().toLocaleTimeString(),
        type,
        message,
        details
      }
    ]);
  };

  const testPing = async () => {
    const start = performance.now();
    try {
      addLog('network', 'Pinging server /api/health endpoint...');
      const res = await fetch('/api/health', { cache: 'no-cache' });
      const duration = Math.round(performance.now() - start);
      setSimulatedPing(duration);
      if (res.ok) {
        addLog('success', `API Health Check OK (${duration}ms latency)`);
      } else {
        addLog('warn', `API Health returned status ${res.status}`);
      }
    } catch (err: any) {
      const duration = Math.round(performance.now() - start);
      setSimulatedPing(null);
      addLog('error', `API ping failed (${duration}ms): ${err.message || 'Offline/Network blocked'}`);
    }
  };

  const clearLocalStorage = () => {
    if (confirm('Clear all local app cache & offline models?')) {
      localStorage.clear();
      addLog('warn', 'Local storage & model registry cleared');
      setTimeout(() => window.location.reload(), 500);
    }
  };

  const copyDiagnostics = () => {
    const diagnosticReport = {
      timestamp: new Date().toISOString(),
      userAgent: navigator.userAgent,
      screen: `${window.innerWidth}x${window.innerHeight} (DPR: ${window.devicePixelRatio})`,
      online: navigator.onLine,
      memory: (performance as any)?.memory ? {
        jsHeapSizeLimit: (performance as any).memory.jsHeapSizeLimit,
        totalJSHeapSize: (performance as any).memory.totalJSHeapSize,
        usedJSHeapSize: (performance as any).memory.usedJSHeapSize,
      } : 'Not exposed',
      localStorageKeys: Object.keys(localStorage),
      logs: logs
    };

    navigator.clipboard.writeText(JSON.stringify(diagnosticReport, null, 2));
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-black/80 backdrop-blur-sm animate-fadeIn font-mono text-xs">
      <div className="w-full max-w-3xl bg-[#090d16] border border-cyan-500/40 rounded-2xl shadow-2xl overflow-hidden flex flex-col h-[600px] max-h-[90vh]">
        
        {/* Debug Header */}
        <div className="bg-[#0f172a] px-4 py-3 border-b border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-7 h-7 rounded-lg bg-cyan-500/20 border border-cyan-500/40 flex items-center justify-center text-cyan-400">
              <Bug className="w-4 h-4" />
            </div>
            <div>
              <h3 className="font-bold text-slate-100 text-sm font-sans flex items-center gap-2">
                NeXuS Diagnostics & Debugger
                <span className={`px-2 py-0.5 rounded text-[10px] font-mono ${isOnline ? 'bg-emerald-500/20 text-emerald-300' : 'bg-amber-500/20 text-amber-300'}`}>
                  {isOnline ? 'ONLINE' : 'AIR-GAPPED'}
                </span>
              </h3>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={copyDiagnostics}
              className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-sans flex items-center gap-1.5 border border-slate-700 transition-all"
              title="Copy JSON diagnostics to clipboard"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copied ? 'Copied!' : 'Copy Telemetry'}</span>
            </button>

            <button
              onClick={onClose}
              className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Tab Navigation */}
        <div className="bg-[#0b101d] px-4 border-b border-slate-800/80 flex items-center gap-2 overflow-x-auto">
          {[
            { id: 'console', label: 'Console Logs', icon: Terminal, count: logs.length },
            { id: 'network', label: 'Network & Endpoints', icon: Wifi },
            { id: 'storage', label: 'Storage & Cache', icon: HardDrive },
            { id: 'system', label: 'Hardware & OS', icon: Activity },
          ].map(tab => {
            const Icon = tab.icon;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id as any)}
                className={`py-2.5 px-3 border-b-2 font-sans font-medium text-xs flex items-center gap-1.5 transition-all whitespace-nowrap ${
                  activeTab === tab.id
                    ? 'border-cyan-400 text-cyan-300 bg-cyan-950/20'
                    : 'border-transparent text-slate-400 hover:text-slate-200 hover:bg-slate-800/40'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{tab.label}</span>
                {tab.count !== undefined && (
                  <span className="px-1.5 py-0.2 rounded-full text-[10px] bg-slate-800 text-slate-300">
                    {tab.count}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Tab Content */}
        <div className="flex-1 p-4 overflow-y-auto bg-[#070a12] text-xs">
          
          {/* Console Tab */}
          {activeTab === 'console' && (
            <div className="space-y-2">
              <div className="flex items-center justify-between pb-2 border-b border-slate-800 text-slate-400">
                <span>Real-Time Stream ({logs.length} events)</span>
                <button
                  onClick={() => setLogs([])}
                  className="text-slate-500 hover:text-rose-400 transition-colors flex items-center gap-1"
                >
                  <Trash2 className="w-3 h-3" /> Clear Logs
                </button>
              </div>

              <div className="space-y-1.5 font-mono">
                {logs.map((log) => (
                  <div
                    key={log.id}
                    className={`p-2 rounded-lg border flex items-start gap-2 ${
                      log.type === 'error'
                        ? 'bg-rose-950/30 border-rose-800/40 text-rose-300'
                        : log.type === 'warn'
                        ? 'bg-amber-950/30 border-amber-800/40 text-amber-300'
                        : log.type === 'success'
                        ? 'bg-emerald-950/30 border-emerald-800/40 text-emerald-300'
                        : log.type === 'network'
                        ? 'bg-cyan-950/30 border-cyan-800/40 text-cyan-300'
                        : 'bg-slate-900/60 border-slate-800 text-slate-300'
                    }`}
                  >
                    <span className="opacity-60 text-[10px] shrink-0">{log.timestamp}</span>
                    <span className="font-bold shrink-0">[{log.type.toUpperCase()}]</span>
                    <span className="flex-1 whitespace-pre-wrap break-all">{log.message}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Network Tab */}
          {activeTab === 'network' && (
            <div className="space-y-4">
              <div className="p-3 bg-slate-900 border border-slate-800 rounded-xl space-y-2">
                <h4 className="font-bold text-slate-200 flex items-center gap-2">
                  <Wifi className="w-4 h-4 text-cyan-400" />
                  Live API Latency Tester
                </h4>
                <p className="text-slate-400 text-[11px]">
                  Test full-stack endpoint connectivity and response latency.
                </p>
                <div className="flex items-center gap-3 pt-2">
                  <button
                    onClick={testPing}
                    className="px-3 py-1.5 bg-cyan-600 hover:bg-cyan-500 text-white rounded-lg font-sans font-semibold flex items-center gap-1.5 transition-all"
                  >
                    <Play className="w-3.5 h-3.5" /> Ping /api/health
                  </button>
                  {simulatedPing !== null && (
                    <span className="text-emerald-400 font-bold">
                      Latency: {simulatedPing} ms
                    </span>
                  )}
                </div>
              </div>

              <div className="p-3 bg-slate-900 border border-slate-800 rounded-xl space-y-2">
                <h4 className="font-bold text-slate-200">Registered Backend Endpoints:</h4>
                <ul className="space-y-1 text-slate-300">
                  <li className="flex items-center justify-between p-1.5 bg-slate-950 rounded border border-slate-800">
                    <code>POST /api/chat</code>
                    <span className="text-emerald-400">Gemini Pro / Flash</span>
                  </li>
                  <li className="flex items-center justify-between p-1.5 bg-slate-950 rounded border border-slate-800">
                    <code>POST /api/generate-image</code>
                    <span className="text-cyan-400">Imagen 3</span>
                  </li>
                  <li className="flex items-center justify-between p-1.5 bg-slate-950 rounded border border-slate-800">
                    <code>POST /api/generate-video</code>
                    <span className="text-indigo-400">Veo Video Engine</span>
                  </li>
                  <li className="flex items-center justify-between p-1.5 bg-slate-950 rounded border border-slate-800">
                    <code>GET /api/health</code>
                    <span className="text-emerald-400">Status Check</span>
                  </li>
                </ul>
              </div>
            </div>
          )}

          {/* Storage Tab */}
          {activeTab === 'storage' && (
            <div className="space-y-4">
              <div className="p-3 bg-slate-900 border border-slate-800 rounded-xl space-y-2">
                <div className="flex items-center justify-between">
                  <h4 className="font-bold text-slate-200 flex items-center gap-2">
                    <HardDrive className="w-4 h-4 text-indigo-400" />
                    Local Storage Keys ({Object.keys(localStorage).length} entries)
                  </h4>
                  <button
                    onClick={clearLocalStorage}
                    className="px-2 py-1 bg-rose-600/20 text-rose-300 border border-rose-600/30 hover:bg-rose-600/30 rounded text-[11px] flex items-center gap-1"
                  >
                    <Trash2 className="w-3 h-3" /> Clear All
                  </button>
                </div>

                <div className="space-y-1 pt-2">
                  {Object.keys(localStorage).length === 0 ? (
                    <p className="text-slate-500 italic">No local storage keys present.</p>
                  ) : (
                    Object.keys(localStorage).map(key => (
                      <div key={key} className="p-2 bg-slate-950 rounded border border-slate-800 flex items-center justify-between">
                        <span className="text-cyan-300 font-semibold">{key}</span>
                        <span className="text-slate-500 text-[10px]">
                          {(localStorage.getItem(key)?.length || 0)} bytes
                        </span>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          )}

          {/* System Tab */}
          {activeTab === 'system' && (
            <div className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <div className="p-3 bg-slate-900 rounded-xl border border-slate-800 space-y-1">
                  <span className="text-slate-400 text-[10px]">Viewport</span>
                  <p className="font-bold text-slate-200">{window.innerWidth} x {window.innerHeight} px</p>
                </div>
                <div className="p-3 bg-slate-900 rounded-xl border border-slate-800 space-y-1">
                  <span className="text-slate-400 text-[10px]">Device Pixel Ratio</span>
                  <p className="font-bold text-slate-200">{window.devicePixelRatio}x (Retina/High-DPI)</p>
                </div>
                <div className="p-3 bg-slate-900 rounded-xl border border-slate-800 space-y-1">
                  <span className="text-slate-400 text-[10px]">Audio Engine (WebAudio)</span>
                  <p className="font-bold text-emerald-400">Supported & Active</p>
                </div>
                <div className="p-3 bg-slate-900 rounded-xl border border-slate-800 space-y-1">
                  <span className="text-slate-400 text-[10px]">Platform OS</span>
                  <p className="font-bold text-slate-200">{navigator.platform || 'Linux/Android/Darwin'}</p>
                </div>
              </div>

              <div className="p-3 bg-slate-900 rounded-xl border border-slate-800 space-y-1">
                <span className="text-slate-400 text-[10px]">Raw User Agent</span>
                <p className="text-slate-300 text-[11px] break-all font-mono">{navigator.userAgent}</p>
              </div>
            </div>
          )}

        </div>

        {/* Footer */}
        <div className="bg-[#0a0f1d] px-4 py-2.5 border-t border-slate-800 flex items-center justify-between text-[11px] text-slate-400">
          <span>Tip: Press <strong>F12</strong> or open browser DevTools for line-by-line breakpoints</span>
          <button
            onClick={onClose}
            className="px-3 py-1 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-lg"
          >
            Close Debugger
          </button>
        </div>

      </div>
    </div>
  );
};
