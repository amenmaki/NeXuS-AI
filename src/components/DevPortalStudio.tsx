import React, { useState } from 'react';
import {
  Smartphone,
  Globe,
  Usb,
  Cpu,
  KeyRound,
  Play,
  Loader2,
  Copy,
  Check,
  Terminal,
  AlertCircle,
  Sparkles,
  CheckCircle2,
  Unplug,
  X,
  Code2,
  ShieldCheck,
  Monitor,
  Tablet,
  RotateCw,
  RefreshCw,
  Download,
  Mic,
  Volume2,
  CalendarClock
} from 'lucide-react';
import { MarkdownMessage } from './MarkdownMessage';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import { LATEST_BUILD_HTML_KEY } from './BuildStudioTab';
import {
  getWeeklyUpdateStatus,
  forceCheckNexusUpdate,
  WeeklyUpdateStatus
} from '../utils/autoUpdate';

type PortalTarget = 'apk' | 'web' | 'adb' | 'test' | 'jarvis';

interface UsbDeviceInfo {
  productName: string;
  manufacturerName: string;
  serialNumber: string;
  vendorId: number;
  productId: number;
  adbInterfaceFound: boolean;
}

interface AgenticResponse {
  usedExternalAgentKey: boolean;
  summary: string;
  steps: string[];
  codeLanguage: string;
  code: string;
  adbCommands: string[];
}

const QUICK_DEV_PROMPTS: Record<PortalTarget, string[]> = {
  apk: [
    'Fix Jetpack Compose APK release build signing or ProGuard crash',
    'Add USB ADB debug logging and crash handler to MainActivity.kt',
    'Create an Android offline Room + Coroutines sync repository',
  ],
  web: [
    'Audit Express API routes and React state for production bundle optimization',
    'Add Service Worker offline fallback handling for PWA requests',
    'Fix TypeScript build errors and clean Tailwind v4 dark/light classes',
  ],
  adb: [
    'Troubleshoot adb devices unauthorized or device not found over USB cable',
    'Stream live AndroidRuntime crash logs and inspect APK install failures',
    'Forward local web dev port 3000 over USB using adb reverse',
  ],
  test: [
    'Check responsive layout breakpoints across 390px phone and 768px tablet',
    'Audit touch target sizes and safe-area padding on mobile screens',
    'Test PWA offline cache behavior and reload recovery',
  ],
  jarvis: [
    'Customize Android VoiceInteractionService wake-word sensitivity',
    'Configure Windows PyAutoGUI global hotkey pause/resume shortcut',
    'Set up iOS Back Tap shortcut to launch NeXuS Talk Live instantly',
  ],
};

export const DevPortalStudio: React.FC = () => {
  const isOnline = useOnlineStatus();
  const [target, setTarget] = useState<PortalTarget>(() => {
    try {
      const pending = sessionStorage.getItem('nexus_dev_initial_tab');
      if (pending === 'test' || pending === 'jarvis' || pending === 'web' || pending === 'adb' || pending === 'apk') {
        sessionStorage.removeItem('nexus_dev_initial_tab');
        return pending;
      }
    } catch {
      // ignore
    }
    return 'apk';
  });

  // Ephemeral Agentic API key: kept strictly in React RAM — NEVER saved to localStorage/Firestore
  const [agenticKey, setAgenticKey] = useState<string>('');
  const [agenticKeyDraft, setAgenticKeyDraft] = useState<string>('');
  const [showAgenticModal, setShowAgenticModal] = useState<boolean>(false);

  // WebUSB ADB Device Bridge state
  const [usbDevice, setUsbDevice] = useState<UsbDeviceInfo | null>(null);
  const [usbError, setUsbError] = useState<string | null>(null);
  const [isConnectingUsb, setIsConnectingUsb] = useState<boolean>(false);

  // Agentic Coding / Debugging Assistant state
  const [taskPrompt, setTaskPrompt] = useState<string>('');
  const [codeSnippet, setCodeSnippet] = useState<string>('');
  const [isRunningAgent, setIsRunningAgent] = useState<boolean>(false);
  const [agentError, setAgentError] = useState<string | null>(null);
  const [agentResult, setAgentResult] = useState<AgenticResponse | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Live App Test Screen simulator state
  const [simSource, setSimSource] = useState<'build' | 'live' | 'url'>(() => {
    try {
      return localStorage.getItem(LATEST_BUILD_HTML_KEY) ? 'build' : 'live';
    } catch {
      return 'live';
    }
  });
  const [simDevice, setSimDevice] = useState<'phone' | 'tablet' | 'desktop'>('phone');
  const [simLandscape, setSimLandscape] = useState(false);
  const [simZoom, setSimZoom] = useState<number>(85);
  const [simCustomUrl, setSimCustomUrl] = useState<string>('');
  const [simReloadKey, setSimReloadKey] = useState<number>(0);

  // Weekly Auto-Update status
  const [updateStatus, setUpdateStatus] = useState<WeeklyUpdateStatus>(() => getWeeklyUpdateStatus());
  const [checkingUpdate, setCheckingUpdate] = useState<boolean>(false);
  const [updateMessage, setUpdateMessage] = useState<string | null>(null);

  // Custom Jarvis Outside-App Wake settings
  const [wakePhrase, setWakePhrase] = useState<string>(() => {
    try {
      return localStorage.getItem('nexus_custom_wake_phrase') || 'Hey NeXuS';
    } catch {
      return 'Hey NeXuS';
    }
  });
  const [jarvisPlatform, setJarvisPlatform] = useState<'desktop' | 'android' | 'ios'>('desktop');

  const handleCopyText = (id: string, text: string) => {
    navigator.clipboard.writeText(text).catch(() => {});
    setCopiedId(id);
    window.setTimeout(() => setCopiedId(prev => (prev === id ? null : prev)), 1800);
  };

  const handleConnectUsbDevice = async () => {
    setUsbError(null);
    const navUsb = (navigator as any).usb;
    if (!navUsb || typeof navUsb.requestDevice !== 'function') {
      setUsbError(
        'WebUSB ADB requires Chrome/Edge over HTTPS or localhost (use "Open in app" top-right if blocked in preview frame). You can still run the ADB CLI commands below on your computer.'
      );
      return;
    }

    setIsConnectingUsb(true);
    try {
      const device = await navUsb.requestDevice({
        filters: [
          // Standard Android ADB USB interface (Vendor-specific 0xFF, Subclass 0x42, Protocol 0x01)
          { classCode: 0xff, subclassCode: 0x42, protocolCode: 0x01 },
        ],
      });

      const hasAdbInterface = Boolean(
        device?.configurations?.some((cfg: any) =>
          cfg.interfaces?.some((iface: any) =>
            iface.alternates?.some(
              (alt: any) =>
                alt.interfaceClass === 0xff &&
                alt.interfaceSubclass === 0x42 &&
                alt.interfaceProtocol === 0x01
            )
          )
        )
      );

      setUsbDevice({
        productName: device.productName || 'Android USB Device',
        manufacturerName: device.manufacturerName || 'Unknown Vendor',
        serialNumber: device.serialNumber || 'USB-ADB-Authorized',
        vendorId: Number(device.vendorId || 0),
        productId: Number(device.productId || 0),
        adbInterfaceFound: hasAdbInterface,
      });
    } catch (err: any) {
      const msg = String(err?.message || err || '');
      if (msg.includes('No device selected') || err?.name === 'NotFoundError') {
        setUsbError(
          'No USB device selected. Connect your phone via USB cable, enable Developer Options -> USB Debugging, then retry.'
        );
      } else {
        setUsbError(msg || 'USB connection cancelled or blocked by frame policy.');
      }
    } finally {
      setIsConnectingUsb(false);
    }
  };

  const handleDisconnectUsb = () => {
    setUsbDevice(null);
    setUsbError(null);
  };

  const handleSaveAgenticKey = (e: React.FormEvent) => {
    e.preventDefault();
    setAgenticKey(agenticKeyDraft.trim());
    setShowAgenticModal(false);
    setAgentError(null);
  };

  const handleRunAgenticAssist = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!taskPrompt.trim() || isRunningAgent) return;
    if (!isOnline) {
      setAgentError('Internet connection required for Agentic AI requests. Local ADB commands still work offline.');
      return;
    }

    setAgentError(null);
    setIsRunningAgent(true);

    try {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (agenticKey.trim()) {
        headers['x-agent-api-key'] = agenticKey.trim();
      }

      const projectContext = [
        target === 'apk'
          ? 'Android Gradle App: applicationId=com.example, minSdk=27 (Android 8.1 Oreo+), targetSdk=36, Jetpack Compose, Room, Firebase AI, debug/release signing in app/build.gradle.kts.'
          : target === 'adb'
            ? 'USB ADB Bridge Debugging for Android APK & WebView/PWA port 3000 reverse tunneling.'
            : 'Full-Stack Web Workspace: React 19, Vite 6, Tailwind v4, Express 5, TypeScript, PWA Service Worker.',
        codeSnippet.trim() ? `Submitted Source / Log:\n${codeSnippet.trim()}` : '',
      ]
        .filter(Boolean)
        .join('\n\n');

      const res = await fetch('/api/agentic/assist', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          prompt: taskPrompt.trim(),
          targetType: target,
          projectSnapshot: projectContext,
          adbDeviceName: usbDevice ? `${usbDevice.manufacturerName} ${usbDevice.productName}` : undefined,
        }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);

      setAgentResult({
        usedExternalAgentKey: Boolean(data.usedExternalAgentKey),
        summary: data.summary,
        steps: data.steps || [],
        codeLanguage: data.codeLanguage || 'kotlin',
        code: data.code || '',
        adbCommands: data.adbCommands || [],
      });
    } catch (err: any) {
      setAgentError(err?.message || 'Agentic analysis failed.');
    } finally {
      setIsRunningAgent(false);
    }
  };

  const adbCommandPack =
    target === 'apk'
      ? [
          { id: 'cmd_build', label: 'Build Debug APK', cmd: './gradlew assembleDebug' },
          { id: 'cmd_devices', label: 'Verify USB Device', cmd: 'adb devices -l' },
          {
            id: 'cmd_install',
            label: 'Install APK to USB Phone',
            cmd: 'adb install -r app/build/outputs/apk/debug/app-debug.apk',
          },
          { id: 'cmd_logcat', label: 'Live USB Crash & Logcat', cmd: 'adb logcat -s NeXuS:* AndroidRuntime:E' },
        ]
      : target === 'adb'
        ? [
            { id: 'cmd_restart', label: 'Reset ADB USB Daemon', cmd: 'adb kill-server && adb start-server && adb devices' },
            { id: 'cmd_reverse', label: 'Bridge Localhost:3000 to USB Phone', cmd: 'adb reverse tcp:3000 tcp:3000' },
            { id: 'cmd_log_all', label: 'Filter Errors via USB', cmd: 'adb logcat *:E' },
            { id: 'cmd_wifi', label: 'Wireless ADB over TCP', cmd: 'adb tcpip 5555 && adb connect PHONE_IP:5555' },
          ]
        : [
            { id: 'cmd_dev', label: 'Run Full-Stack Web Server', cmd: 'npm run dev' },
            { id: 'cmd_lint', label: 'TypeScript & Syntax Check', cmd: 'npm run lint' },
            { id: 'cmd_build_web', label: 'Build Offline PWA Bundle', cmd: 'npm run build' },
            { id: 'cmd_usb_web', label: 'Test Web App on USB Android Chrome', cmd: 'adb reverse tcp:3000 tcp:3000' },
          ];

  return (
    <div className="space-y-6">
      {/* Top Dev Portal Header & Agentic Button */}
      <div className="bg-white dark:bg-[#0f1629] border border-slate-200 dark:border-slate-800 rounded-2xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 shadow-xl">
        <div className="space-y-1">
          <h2 className="text-lg font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
            <Code2 className="w-5 h-5 text-cyan-500 dark:text-cyan-400" />
            NeXuS APK & Web Developer Portal
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Build Android APKs or Web apps, inspect USB ADB hardware connections, and tap Agentic to connect any AI key for engineering help.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          {/* Target Switcher */}
          <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-950 p-1 rounded-xl border border-slate-200 dark:border-slate-800">
            <button
              type="button"
              onClick={() => setTarget('apk')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
                target === 'apk'
                  ? 'bg-emerald-600 text-white shadow'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Smartphone className="w-3.5 h-3.5" />
              <span>Android APK</span>
            </button>
            <button
              type="button"
              onClick={() => setTarget('web')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
                target === 'web'
                  ? 'bg-indigo-600 text-white shadow'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Globe className="w-3.5 h-3.5" />
              <span>Web Portal</span>
            </button>
            <button
              type="button"
              onClick={() => setTarget('adb')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
                target === 'adb'
                  ? 'bg-cyan-600 text-white shadow'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Usb className="w-3.5 h-3.5" />
              <span>USB Debug</span>
            </button>
            <button
              type="button"
              onClick={() => setTarget('test')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
                target === 'test'
                  ? 'bg-amber-500 text-slate-950 shadow'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Monitor className="w-3.5 h-3.5" />
              <span>Test Screen</span>
            </button>
            <button
              type="button"
              onClick={() => setTarget('jarvis')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
                target === 'jarvis'
                  ? 'bg-fuchsia-600 text-white shadow'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Mic className="w-3.5 h-3.5" />
              <span>Jarvis Wake</span>
            </button>
          </div>

          {/* AGENTIC BUTTON */}
          <button
            type="button"
            id="agentic-connect-btn"
            onClick={() => {
              setAgenticKeyDraft(agenticKey);
              setShowAgenticModal(true);
            }}
            className={`px-4 py-2 rounded-xl text-xs font-extrabold flex items-center gap-2 shadow-lg transition-all cursor-pointer whitespace-nowrap ${
              agenticKey
                ? 'bg-gradient-to-r from-emerald-500 to-cyan-500 text-slate-950'
                : 'bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-500 hover:to-indigo-500 text-white'
            }`}
          >
            <Cpu className="w-4 h-4" />
            <span>{agenticKey ? 'Agentic Connected' : 'Agentic'}</span>
          </button>
        </div>
      </div>

      {/* Agentic API Key Modal */}
      {showAgenticModal && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveAgenticKey}
            className="w-full max-w-md bg-white dark:bg-[#0f1629] border border-slate-200 dark:border-slate-700 rounded-2xl p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-slate-900 dark:text-white font-bold text-base">
                <KeyRound className="w-5 h-5 text-purple-500" />
                <span>Connect Agentic AI Key</span>
              </div>
              <button
                type="button"
                onClick={() => setShowAgenticModal(false)}
                className="text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              Enter your API key to connect NeXuS Agentic coding assistant to your key for building apps, debugging Android APKs, and fixing errors.
              Your key stays strictly in memory for this session only and is never saved to disk or cloud.
            </p>

            <div>
              <label className="block text-[11px] font-bold uppercase text-slate-500 dark:text-slate-400 mb-1.5">
                API Key (Leave empty to use built-in NeXuS host key)
              </label>
              <input
                type="password"
                value={agenticKeyDraft}
                onChange={e => setAgenticKeyDraft(e.target.value)}
                placeholder="Paste your API key here..."
                className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl px-3.5 py-2.5 text-sm text-slate-900 dark:text-white font-mono focus:outline-none focus:border-purple-500"
              />
            </div>

            <div className="flex items-center justify-between gap-2 pt-2">
              {agenticKey && (
                <button
                  type="button"
                  onClick={() => {
                    setAgenticKey('');
                    setAgenticKeyDraft('');
                    setShowAgenticModal(false);
                  }}
                  className="px-3 py-2 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-600 dark:text-rose-300 text-xs font-bold cursor-pointer"
                >
                  Disconnect Key
                </button>
              )}
              <div className="flex items-center gap-2 ml-auto">
                <button
                  type="button"
                  onClick={() => setShowAgenticModal(false)}
                  className="px-3.5 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 text-xs font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-purple-600 hover:bg-purple-500 text-white text-xs font-bold cursor-pointer"
                >
                  {agenticKeyDraft.trim() ? 'Connect NeXuS Agentic' : 'Use Built-In NeXuS Engine'}
                </button>
              </div>
            </div>
          </form>
        </div>
      )}

      {/* Weekly Self-Update Status Bar */}
      <div className="bg-white dark:bg-[#0f1629] border border-slate-200 dark:border-slate-800 rounded-2xl px-4 py-3 flex flex-wrap items-center justify-between gap-3 shadow-md">
        <div className="flex items-center gap-2.5 text-xs">
          <CalendarClock className="w-4 h-4 text-emerald-500 shrink-0" />
          <div>
            <div className="font-extrabold text-slate-900 dark:text-white">
              Automatic Weekly Self-Update (Every 7 Days)
            </div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400">
              {updateStatus.lastCheckedAt
                ? `Last checked: ${new Date(updateStatus.lastCheckedAt).toLocaleDateString()} · Next auto-update: ${new Date(updateStatus.nextScheduledAt).toLocaleDateString()}`
                : `Next automatic weekly update: ${new Date(updateStatus.nextScheduledAt).toLocaleDateString()}`}
              {updateMessage ? ` · ${updateMessage}` : ''}
            </div>
          </div>
        </div>
        <button
          type="button"
          disabled={checkingUpdate}
          onClick={async () => {
            setCheckingUpdate(true);
            setUpdateMessage(null);
            const res = await forceCheckNexusUpdate();
            setUpdateStatus(res.status);
            setUpdateMessage(res.updated ? 'Update found! Reloading...' : 'Already on latest version.');
            setCheckingUpdate(false);
          }}
          className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${checkingUpdate ? 'animate-spin' : ''}`} />
          <span>{checkingUpdate ? 'Checking...' : 'Check Now'}</span>
        </button>
      </div>

      {/* LIVE APP TEST SCREEN SIMULATOR */}
      {target === 'test' && (() => {
        const buildHtml = (() => {
          try {
            return localStorage.getItem(LATEST_BUILD_HTML_KEY) || '';
          } catch {
            return '';
          }
        })();
        const baseW = simDevice === 'phone' ? (simLandscape ? 780 : 390) : simDevice === 'tablet' ? (simLandscape ? 1024 : 768) : 1120;
        const baseH = simDevice === 'phone' ? (simLandscape ? 390 : 720) : simDevice === 'tablet' ? (simLandscape ? 680 : 880) : 680;
        const scale = simDevice === 'desktop' ? 1 : simZoom / 100;

        return (
          <div className="bg-white dark:bg-[#0f1629] border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5 space-y-4 shadow-xl">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="space-y-0.5">
                <h3 className="text-sm sm:text-base font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                  <Monitor className="w-4 h-4 text-amber-500" />
                  <span>Interactive App Test Screen</span>
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Preview and touch-test your Build Studio app, live NeXuS workspace, or any HTTPS URL on Phone, Tablet, or Desktop sizes.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-950 p-1 rounded-xl border border-slate-200 dark:border-slate-800 text-xs">
                  {(['build', 'live', 'url'] as const).map(s => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => setSimSource(s)}
                      className={`px-2.5 py-1 rounded-lg font-bold cursor-pointer ${
                        simSource === s ? 'bg-amber-500 text-slate-950' : 'text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      {s === 'build' ? 'Build App' : s === 'live' ? 'Live NeXuS' : 'Custom URL'}
                    </button>
                  ))}
                </div>

                <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-950 p-1 rounded-xl border border-slate-200 dark:border-slate-800">
                  {[
                    { id: 'phone' as const, icon: <Smartphone className="w-3.5 h-3.5" />, label: 'Phone' },
                    { id: 'tablet' as const, icon: <Tablet className="w-3.5 h-3.5" />, label: 'Tablet' },
                    { id: 'desktop' as const, icon: <Monitor className="w-3.5 h-3.5" />, label: 'Desktop' },
                  ].map(d => (
                    <button
                      key={d.id}
                      type="button"
                      onClick={() => setSimDevice(d.id)}
                      className={`px-2.5 py-1 rounded-lg text-xs font-bold flex items-center gap-1 cursor-pointer ${
                        simDevice === d.id ? 'bg-cyan-600 text-white' : 'text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      {d.icon}
                      <span className="hidden sm:inline">{d.label}</span>
                    </button>
                  ))}
                </div>

                {simDevice !== 'desktop' && (
                  <>
                    <button
                      type="button"
                      onClick={() => setSimLandscape(v => !v)}
                      className="px-2.5 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold flex items-center gap-1 cursor-pointer"
                    >
                      <RotateCw className="w-3.5 h-3.5" />
                      <span>{simLandscape ? 'Landscape' : 'Portrait'}</span>
                    </button>
                    <select
                      value={simZoom}
                      onChange={e => setSimZoom(Number(e.target.value))}
                      className="px-2 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-mono font-bold text-slate-900 dark:text-white"
                    >
                      <option value={65}>65%</option>
                      <option value={85}>85%</option>
                      <option value={100}>100%</option>
                    </select>
                  </>
                )}

                <button
                  type="button"
                  onClick={() => setSimReloadKey(k => k + 1)}
                  className="px-2.5 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-bold flex items-center gap-1 cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" /> Reload
                </button>
              </div>
            </div>

            {simSource === 'url' && (
              <div className="flex gap-2">
                <input
                  type="url"
                  value={simCustomUrl}
                  onChange={e => setSimCustomUrl(e.target.value)}
                  placeholder="https://example.com (must allow iframe preview)"
                  className="flex-1 px-3.5 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-xs font-mono text-slate-900 dark:text-white"
                />
                <button
                  type="button"
                  onClick={() => setSimReloadKey(k => k + 1)}
                  className="px-4 py-2 rounded-xl bg-cyan-600 text-white text-xs font-bold cursor-pointer"
                >
                  Load
                </button>
              </div>
            )}

            <div className="w-full min-h-[540px] rounded-2xl bg-slate-900 border border-slate-700 p-4 flex items-center justify-center overflow-auto">
              <div
                style={{
                  width: simDevice === 'desktop' ? '100%' : `${Math.round(baseW * scale)}px`,
                  height: `${Math.round(baseH * scale)}px`,
                }}
                className={`relative bg-white overflow-hidden shadow-2xl transition-all duration-200 ${
                  simDevice === 'phone'
                    ? 'rounded-[36px] border-[10px] border-slate-800 ring-2 ring-cyan-500/40'
                    : simDevice === 'tablet'
                      ? 'rounded-[24px] border-[10px] border-slate-800 ring-2 ring-indigo-500/40'
                      : 'rounded-xl border border-slate-700'
                }`}
              >
                {simSource === 'build' ? (
                  buildHtml ? (
                    <iframe
                      key={`build_${simReloadKey}`}
                      title="Build Studio Test Screen"
                      srcDoc={buildHtml}
                      sandbox="allow-scripts allow-forms allow-modals"
                      className="w-full h-full border-0 bg-white"
                    />
                  ) : (
                    <div className="w-full h-full flex flex-col items-center justify-center p-6 text-center bg-slate-950 text-slate-300 gap-2">
                      <Sparkles className="w-6 h-6 text-cyan-400" />
                      <p className="text-sm font-bold text-white">No Build App Saved Yet</p>
                      <p className="text-xs">Open the Build tab to create an app, then come back here to test it across devices.</p>
                    </div>
                  )
                ) : simSource === 'live' ? (
                  <iframe
                    key={`live_${simReloadKey}`}
                    title="Live NeXuS Test Screen"
                    src="/"
                    className="w-full h-full border-0 bg-slate-950"
                  />
                ) : (
                  <iframe
                    key={`url_${simReloadKey}`}
                    title="Custom URL Test Screen"
                    src={simCustomUrl.trim() || 'about:blank'}
                    sandbox="allow-scripts allow-same-origin allow-forms"
                    className="w-full h-full border-0 bg-white"
                  />
                )}
              </div>
            </div>
          </div>
        );
      })()}

      {/* CUSTOM JARVIS OUTSIDE-APP WAKE & DEVICE CONTROL HUB */}
      {target === 'jarvis' && (() => {
        const cleanWake = wakePhrase.trim() || 'Hey NeXuS';
        const appUrl = typeof window !== 'undefined' ? window.location.origin : 'https://ais-pre-iaemgbnnd4ceizpqvepl7d-77442611407.europe-west3.run.app';
        const desktopCmd = `pip install opencv-python mediapipe pyautogui SpeechRecognition pyaudio pyttsx3 && python nexus_nexula_windows.py --wake "${cleanWake}" --voice --app-url "${appUrl}"`;
        const voiceOnlyCmd = `python nexus_nexula_windows.py --wake "${cleanWake}" --voice --no-camera --app-url "${appUrl}"`;
        const androidTermuxCmd = `pkg install python && termux-open-url "${appUrl}"`;

        return (
          <div className="bg-white dark:bg-[#0f1629] border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-5 shadow-xl">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="space-y-1">
                <h3 className="text-base font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                  <Mic className="w-5 h-5 text-fuchsia-500" />
                  <span>Custom Jarvis Wake &amp; Whole-Device Control</span>
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 max-w-2xl">
                  Wake NeXuS from outside the app on your Desktop, Android phone/tablet, or iPhone/iPad. Web browsers cannot listen in the background on their own, so install the companion script or OS trigger below for true hands-free system control.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label className="text-[11px] font-bold uppercase text-slate-500 dark:text-slate-400">
                  Your Custom Wake Phrase
                </label>
                <input
                  type="text"
                  value={wakePhrase}
                  onChange={e => {
                    setWakePhrase(e.target.value);
                    try {
                      localStorage.setItem('nexus_custom_wake_phrase', e.target.value);
                    } catch {
                      // ignore
                    }
                  }}
                  placeholder="Hey NeXuS"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-sm font-bold text-slate-900 dark:text-white focus:outline-none focus:border-fuchsia-500"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-[11px] font-bold uppercase text-slate-500 dark:text-slate-400">
                  Target Device
                </label>
                <div className="grid grid-cols-3 gap-1.5">
                  {([
                    { id: 'desktop', label: 'PC / Mac / Linux' },
                    { id: 'android', label: 'Android / Tab' },
                    { id: 'ios', label: 'iPhone / iPad' },
                  ] as const).map(p => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => setJarvisPlatform(p.id)}
                      className={`py-2.5 rounded-xl text-xs font-bold border cursor-pointer ${
                        jarvisPlatform === p.id
                          ? 'bg-fuchsia-600 text-white border-fuchsia-400'
                          : 'bg-slate-100 dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      {p.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {jarvisPlatform === 'desktop' && (
              <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-950/80 border border-slate-200 dark:border-slate-800 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-xs font-extrabold text-fuchsia-600 dark:text-fuchsia-300 flex items-center gap-1.5">
                    <Volume2 className="w-4 h-4" />
                    <span>Outside-App Voice Wake + Hand Desktop Controller</span>
                  </div>
                  <a
                    href="/nexus_nexula_windows.py"
                    download="nexus_nexula_windows.py"
                    className="px-3.5 py-1.5 rounded-xl bg-fuchsia-600 hover:bg-fuchsia-500 text-white text-xs font-bold flex items-center gap-1.5"
                  >
                    <Download className="w-3.5 h-3.5" /> Download Desktop Jarvis (.py)
                  </a>
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-300">
                  Supports <strong>&ldquo;{cleanWake}&rdquo;</strong> / <strong>&ldquo;Jarvis&rdquo;</strong> voice wake word to launch NeXuS, open apps (Chrome, YouTube, Calculator, Notes), adjust volume, play/pause media, take screenshots, scroll, click, lock screen, AND hand-gesture mouse control!
                </p>
                <div className="space-y-2">
                  {[
                    { id: 'j_full', label: 'Run Voice Wake + Hand Camera Control', cmd: desktopCmd },
                    { id: 'j_voice', label: 'Run Voice Wake-Word Only (No Camera)', cmd: voiceOnlyCmd },
                  ].map(item => (
                    <div key={item.id} className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                      <div className="min-w-0">
                        <div className="text-[10px] font-bold text-slate-500">{item.label}</div>
                        <code className="text-[11px] font-mono text-cyan-700 dark:text-cyan-300 block truncate">{item.cmd}</code>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleCopyText(item.id, item.cmd)}
                        className="p-1.5 rounded-lg hover:bg-slate-200 dark:hover:bg-slate-800 cursor-pointer shrink-0"
                      >
                        {copiedId === item.id ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {jarvisPlatform === 'android' && (
              <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-950/80 border border-slate-200 dark:border-slate-800 space-y-3 text-xs text-slate-700 dark:text-slate-300">
                <div className="font-extrabold text-emerald-600 dark:text-emerald-300">
                  Android Phone &amp; Tablet — Outside-App Wake Setup (Android 8.1+)
                </div>
                <ol className="list-decimal pl-5 space-y-1.5 leading-relaxed">
                  <li>Install the <strong>NeXuS APK</strong> from this project (includes <code className="font-mono">VoiceInteractionService</code>, <code className="font-mono">NexusWakeWordService</code>, and <code className="font-mono">AccessibilityService</code> inside <code className="font-mono">app/</code>).</li>
                  <li>Open Android <strong>Settings → Apps → Default Apps → Digital Assistant App</strong> and select <strong>NeXuS</strong>.</li>
                  <li>Enable <strong>Display Over Other Apps</strong> and <strong>Accessibility</strong> so the floating Jarvis orb works over Reels, Home Screen, and other apps.</li>
                  <li>No APK yet? Use <strong>MacroDroid / Tasker</strong>: Trigger = Hotword/Shake/Side Button → Action = <em>Open URL</em> <code className="font-mono">{appUrl}</code>.</li>
                </ol>
                <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                  <code className="text-[11px] font-mono text-cyan-700 dark:text-cyan-300 truncate">{androidTermuxCmd}</code>
                  <button
                    type="button"
                    onClick={() => handleCopyText('j_termux', androidTermuxCmd)}
                    className="p-1.5 rounded-lg hover:bg-slate-200 dark:hover:bg-slate-800 cursor-pointer shrink-0"
                  >
                    {copiedId === 'j_termux' ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
                  </button>
                </div>
              </div>
            )}

            {jarvisPlatform === 'ios' && (
              <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-950/80 border border-slate-200 dark:border-slate-800 space-y-3 text-xs text-slate-700 dark:text-slate-300">
                <div className="font-extrabold text-cyan-600 dark:text-cyan-300">
                  iPhone &amp; iPad — Instant Outside-App Wake Shortcut
                </div>
                <ol className="list-decimal pl-5 space-y-1.5 leading-relaxed">
                  <li>Open Apple <strong>Shortcuts</strong> and create a new shortcut named <strong>{cleanWake}</strong>.</li>
                  <li>Add action: <strong>Open URLs</strong> → paste <code className="font-mono">{appUrl}</code>.</li>
                  <li>Go to <strong>Settings → Accessibility → Touch → Back Tap</strong> (or <strong>Action Button</strong>) and assign your <strong>{cleanWake}</strong> shortcut.</li>
                  <li>Now say <em>&ldquo;Siri, {cleanWake}&rdquo;</em> or double-tap the back of your phone from anywhere to wake NeXuS immediately!</li>
                </ol>
              </div>
            )}
          </div>
        );
      })()}

      {target !== 'test' && target !== 'jarvis' && (
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left Column: USB ADB Bridge + Workspace Target Details */}
        <div className="lg:col-span-5 space-y-5">
          {/* USB Debugging (WebUSB ADB Bridge) */}
          <div className="bg-white dark:bg-[#0f1629] border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-4 shadow-xl">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Usb className="w-4 h-4 text-cyan-500 dark:text-cyan-400" />
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">USB Device & ADB Debugger</h3>
              </div>
              {usbDevice ? (
                <button
                  type="button"
                  onClick={handleDisconnectUsb}
                  className="px-2.5 py-1 rounded-lg bg-rose-500/15 border border-rose-500/30 text-rose-600 dark:text-rose-300 text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                >
                  <Unplug className="w-3 h-3" /> Detach
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleConnectUsbDevice}
                  disabled={isConnectingUsb}
                  className="px-3 py-1.5 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  {isConnectingUsb ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Usb className="w-3.5 h-3.5" />}
                  <span>Pair USB Phone</span>
                </button>
              )}
            </div>

            {usbDevice ? (
              <div className="p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 space-y-1.5">
                <div className="flex items-center gap-1.5 text-xs font-bold text-emerald-700 dark:text-emerald-300">
                  <CheckCircle2 className="w-4 h-4" />
                  <span>{usbDevice.manufacturerName} {usbDevice.productName}</span>
                </div>
                <div className="text-[11px] font-mono text-slate-600 dark:text-slate-300">
                  Serial: {usbDevice.serialNumber} · VID:{usbDevice.vendorId.toString(16)} PID:{usbDevice.productId.toString(16)}
                </div>
                <div className="text-[11px] text-emerald-700 dark:text-emerald-400">
                  {usbDevice.adbInterfaceFound
                    ? 'ADB USB Debugging Interface verified cleanly.'
                    : 'USB connected — verify USB Debugging RSA prompt on device.'}
                </div>
              </div>
            ) : (
              <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-900/80 border border-slate-200 dark:border-slate-800 space-y-2 text-xs text-slate-600 dark:text-slate-300">
                <div className="font-semibold text-slate-800 dark:text-slate-200">How to USB-Debug Your App:</div>
                <ol className="list-decimal pl-4 space-y-1 text-[11px]">
                  <li>Open Phone Settings, tap Build Number 7 times to unlock Developer Options.</li>
                  <li>Turn on USB Debugging and plug into your PC with a data USB cable.</li>
                  <li>Click Pair USB Phone above (or run ADB commands below in your terminal).</li>
                </ol>
              </div>
            )}

            {usbError && (
              <div className="p-3 rounded-xl bg-amber-500/15 border border-amber-500/30 text-[11px] text-amber-800 dark:text-amber-200 flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 text-amber-500 mt-0.5" />
                <span>{usbError}</span>
              </div>
            )}

            {/* Workspace Profile Card */}
            <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-2">
              <div className="flex items-center justify-between text-xs font-bold text-slate-800 dark:text-slate-200">
                <span>{target === 'apk' ? 'Android Gradle Project' : target === 'web' ? 'Vite + Express PWA' : 'ADB USB Tunnel'}</span>
                <span className="text-[10px] font-mono text-cyan-600 dark:text-cyan-400">
                  {target === 'apk' ? 'SDK 24 → 36' : target === 'web' ? 'Port 3000' : 'USB 0xFF/0x42'}
                </span>
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                {target === 'apk'
                  ? 'Configured in app/build.gradle.kts (Compose, Room, Firebase AI, debug/release signing configs).'
                  : target === 'web'
                    ? 'Full-stack TypeScript web workspace with offline Service Worker & Express API routes.'
                    : 'Direct USB debugging logcat inspection, APK sideloading, and localhost port bridging.'}
              </div>
            </div>

            {target === 'apk' && (
              <div className="p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 space-y-2 text-[11px] text-slate-700 dark:text-slate-200">
                <div className="font-bold text-emerald-700 dark:text-emerald-300 flex items-center gap-1.5">
                  <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                  <span>Samsung Crash Fix &amp; Bixby System Mode Ready</span>
                </div>
                <ul className="space-y-1 text-slate-600 dark:text-slate-300 leading-relaxed">
                  <li>· Startup crash (&ldquo;NeXuS has stopped.&rdquo;): guarded <code className="font-mono">enableEdgeToEdge()</code>, switched to Material dark theme for Android 7/8, added <code className="font-mono">NexusApplication</code> crash handler, and made TTS/mic init lazy.</li>
                  <li>· Bixby System Helper: <code className="font-mono">VoiceInteractionService</code>, <code className="font-mono">AccessibilityService</code>, <code className="font-mono">NexusWakeWordService</code>, and 1–4 wake-voice slots enabled in <code className="font-mono">app/</code>.</li>
                  <li>· Rebuild &amp; reinstall cleanly over USB: <code className="font-mono">./gradlew assembleDebug &amp;&amp; adb install -r -d app/build/outputs/apk/debug/app-debug.apk</code></li>
                </ul>
              </div>
            )}

            {/* Copyable Commands */}
            <div className="space-y-2">
              <div className="text-[11px] font-bold uppercase text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                <Terminal className="w-3.5 h-3.5" />
                <span>Quick Build & USB ADB Commands</span>
              </div>
              {adbCommandPack.map(item => (
                <div
                  key={item.id}
                  className="flex items-center justify-between gap-2 bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2"
                >
                  <div className="min-w-0">
                    <div className="text-[10px] font-semibold text-slate-500 dark:text-slate-400">{item.label}</div>
                    <code className="text-[11px] font-mono text-slate-900 dark:text-cyan-300 block truncate">
                      {item.cmd}
                    </code>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleCopyText(item.id, item.cmd)}
                    className="p-1.5 rounded-lg hover:bg-slate-200 dark:hover:bg-slate-800 text-slate-500 dark:text-slate-400 cursor-pointer shrink-0"
                    title="Copy command"
                  >
                    {copiedId === item.id ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Right Column: Agentic Coding & Debugging Workbench */}
        <div className="lg:col-span-7 space-y-5">
          <form
            onSubmit={handleRunAgenticAssist}
            className="bg-white dark:bg-[#0f1629] border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-4 shadow-xl"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-purple-500 dark:text-purple-400" />
                <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
                  Agentic Code & Debug Workbench
                </h3>
              </div>
              <span className="text-[11px] font-semibold flex items-center gap-1 text-emerald-600 dark:text-emerald-400">
                <ShieldCheck className="w-3.5 h-3.5" />
                {agenticKey ? 'Using Connected Agentic Key' : 'NeXuS Built-In Engine'}
              </span>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {QUICK_DEV_PROMPTS[target].map((p, i) => (
                <button
                  key={i}
                  type="button"
                  onClick={() => setTaskPrompt(p)}
                  className="text-[11px] px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-900 hover:bg-slate-200 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 cursor-pointer"
                >
                  {p}
                </button>
              ))}
            </div>

            <div>
              <label className="block text-[11px] font-bold uppercase text-slate-500 dark:text-slate-400 mb-1">
                What do you want to build or debug?
              </label>
              <textarea
                value={taskPrompt}
                onChange={e => setTaskPrompt(e.target.value)}
                rows={3}
                placeholder="Describe your APK bug, Compose UI feature, Web route, or USB ADB error..."
                className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl px-3.5 py-2.5 text-sm text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-slate-500 focus:outline-none focus:border-purple-500"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold uppercase text-slate-500 dark:text-slate-400 mb-1">
                Paste Error Log, Logcat, or Source Code (Optional)
              </label>
              <textarea
                value={codeSnippet}
                onChange={e => setCodeSnippet(e.target.value)}
                rows={4}
                placeholder="Paste stack trace, MainActivity.kt, React code, or adb logcat output..."
                className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl px-3.5 py-2.5 text-xs font-mono text-slate-800 dark:text-slate-200 placeholder-slate-400 dark:placeholder-slate-600 focus:outline-none focus:border-cyan-500"
              />
            </div>

            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] text-slate-500 dark:text-slate-400">
                Need another API key? Tap <strong className="text-purple-600 dark:text-purple-300">Agentic</strong> top-right.
              </span>
              <button
                type="submit"
                disabled={isRunningAgent || !taskPrompt.trim()}
                className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-indigo-600 to-purple-600 hover:from-indigo-500 hover:to-purple-500 text-white text-xs font-bold flex items-center gap-2 shadow-lg cursor-pointer disabled:opacity-40"
              >
                {isRunningAgent ? <Loader2 className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4 fill-current" />}
                <span>{isRunningAgent ? 'Analyzing & Coding...' : 'Run Agentic Assistant'}</span>
              </button>
            </div>

            {agentError && (
              <div className="p-3 rounded-xl bg-rose-500/15 border border-rose-500/30 text-xs text-rose-700 dark:text-rose-200 flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 text-rose-500" />
                <span>{agentError}</span>
              </div>
            )}
          </form>

          {agentResult && (
            <div className="bg-white dark:bg-[#0f1629] border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-4 shadow-xl">
              <div className="flex items-center justify-between gap-2 border-b border-slate-200 dark:border-slate-800 pb-3">
                <h4 className="text-sm font-extrabold text-slate-900 dark:text-white">
                  Agentic Engineering Output
                </h4>
                <span className="text-[11px] font-mono text-emerald-600 dark:text-emerald-400">
                  {agentResult.usedExternalAgentKey ? 'Custom Agentic Key Active' : 'NeXuS Default Key'}
                </span>
              </div>

              <div className="p-3.5 rounded-xl bg-indigo-50 dark:bg-indigo-950/30 border border-indigo-200 dark:border-indigo-500/30 text-sm text-slate-800 dark:text-slate-100 nexus-answer-font">
                {agentResult.summary}
              </div>

              {agentResult.steps.length > 0 && (
                <div className="space-y-1.5">
                  <div className="text-[11px] font-bold uppercase text-slate-500 dark:text-slate-400">Implementation Steps</div>
                  <ol className="list-decimal pl-5 space-y-1 text-xs text-slate-700 dark:text-slate-200 nexus-answer-font">
                    {agentResult.steps.map((s, idx) => (
                      <li key={idx}>{s}</li>
                    ))}
                  </ol>
                </div>
              )}

              {agentResult.code && (
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-bold uppercase text-slate-500 dark:text-slate-400">
                      Generated Code ({agentResult.codeLanguage})
                    </span>
                    <button
                      type="button"
                      onClick={() => handleCopyText('gen_code', agentResult.code)}
                      className="text-[11px] font-semibold text-cyan-600 dark:text-cyan-400 flex items-center gap-1 cursor-pointer"
                    >
                      {copiedId === 'gen_code' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                      <span>Copy Code</span>
                    </button>
                  </div>
                  <MarkdownMessage text={`\`\`\`${agentResult.codeLanguage}\n${agentResult.code}\n\`\`\``} />
                </div>
              )}

              {agentResult.adbCommands.length > 0 && (
                <div className="space-y-1.5">
                  <div className="text-[11px] font-bold uppercase text-slate-500 dark:text-slate-400">
                    Suggested USB ADB / CLI Commands
                  </div>
                  <div className="space-y-1.5">
                    {agentResult.adbCommands.map((cmd, idx) => (
                      <div
                        key={idx}
                        className="flex items-center justify-between bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg px-3 py-1.5 text-xs font-mono text-slate-800 dark:text-cyan-300"
                      >
                        <span className="truncate">{cmd}</span>
                        <button
                          type="button"
                          onClick={() => handleCopyText(`adb_res_${idx}`, cmd)}
                          className="text-slate-500 hover:text-cyan-500 cursor-pointer ml-2 shrink-0"
                        >
                          {copiedId === `adb_res_${idx}` ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
      )}
    </div>
  );
};
