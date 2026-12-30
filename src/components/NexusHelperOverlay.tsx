import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  Mic,
  MicOff,
  X,
  Send,
  ShieldCheck,
  Volume2,
  VolumeX,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Sliders,
  Sparkles,
  Smartphone,
  Terminal,
  PlugZap,
  Radio,
  Plus,
  Trash2,
  Play
} from 'lucide-react';
import { GEMINI_VOICES, GeminiVoiceName } from './VoiceStudioModal';
import {
  HelperSettings,
  WakeVoiceSlot,
  WakeVoiceSlotIndex,
  loadHelperSettings,
  saveHelperSettings,
  matchWakePhrase,
  recordWakeVoiceSample,
} from '../utils/nexusHelperStore';
import {
  loadSystemConnectors,
  NexusSystemConnector,
  SYSTEM_CONNECTORS_UPDATED_EVENT,
} from '../data/nexusCustomization';

export type WorkspaceTabId = 'ailab' | 'live' | 'studio' | 'music' | 'bots' | 'build' | 'explore' | 'asi' | 'games' | 'dev' | 'security';
export type StudioSubTabId = 'story' | 'video' | 'image' | 'voice' | 'music' | 'transcribe' | 'editor' | 'saved';

interface HelperCommandLog {
  id: string;
  command: string;
  actionType: string;
  reply: string;
  voiceLabel?: string;
  timestamp: number;
  connectorResult?: string;
}

interface PermissionCheckRow {
  key: string;
  label: string;
  description: string;
  state: 'granted' | 'prompt' | 'denied' | 'unsupported';
}

export interface NexusHelperOverlayProps {
  activeTab: WorkspaceTabId;
  themeMode: 'dark' | 'light';
  isCloudConnected: boolean;
  userId?: string | null;
  onNavigateTab: (tab: WorkspaceTabId, studioSubTab?: StudioSubTabId) => void;
  onSetThemeMode: (mode: 'dark' | 'light') => void;
  onToggleCloud: (connect: boolean) => void;
  onTriggerSync: () => void;
  onOpenModal: (modal: 'api' | 'debug' | 'parental') => void;
}

const QUICK_HELPER_COMMANDS = [
  'Open ASI Interest Chat',
  'Open Games Arcade',
  'Open Voice Generator',
  'Open Talk Live',
  'Open Video Studio',
  'Open Dev Portal APK',
  'Switch to Dark Mode',
  'Switch to Light Mode',
  'Sync Cloud Now',
  'Open Get API',
];

export const NexusHelperOverlay: React.FC<NexusHelperOverlayProps> = ({
  activeTab,
  themeMode,
  isCloudConnected,
  userId,
  onNavigateTab,
  onSetThemeMode,
  onToggleCloud,
  onTriggerSync,
  onOpenModal,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [sheetTab, setSheetTab] = useState<'assistant' | 'voices' | 'permissions'>('assistant');
  const [settings, setSettings] = useState<HelperSettings>(() => loadHelperSettings(userId));
  const [connectors, setConnectors] = useState<NexusSystemConnector[]>(() => loadSystemConnectors(userId));

  const [commandInput, setCommandInput] = useState('');
  const [isProcessing, setIsProcessing] = useState(false);
  const [isListeningOnce, setIsListeningOnce] = useState(false);
  const [enrollingSlot, setEnrollingSlot] = useState<number | null>(null);
  const [testingSlot, setTestingSlot] = useState<number | null>(null);
  const [enrollError, setEnrollError] = useState<string | null>(null);
  const [enrollSuccess, setEnrollSuccess] = useState<string | null>(null);
  const [statusBanner, setStatusBanner] = useState<string | null>(null);
  const [lastTriggeredSlot, setLastTriggeredSlot] = useState<WakeVoiceSlot | null>(null);
  const [logs, setLogs] = useState<HelperCommandLog[]>([]);
  const [permissions, setPermissions] = useState<PermissionCheckRow[]>([]);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const wakeRecRef = useRef<any>(null);
  const singleRecRef = useRef<any>(null);
  const settingsRef = useRef(settings);
  settingsRef.current = settings;

  // Reload per-user helper settings and connected systems cleanly
  useEffect(() => {
    setSettings(loadHelperSettings(userId));
    setConnectors(loadSystemConnectors(userId));
  }, [userId]);

  useEffect(() => {
    const syncConnectors = () => setConnectors(loadSystemConnectors(userId));
    const toggleHelper = () => setIsOpen(prev => !prev);
    window.addEventListener(SYSTEM_CONNECTORS_UPDATED_EVENT, syncConnectors);
    window.addEventListener('nexus-open-helper', toggleHelper);
    return () => {
      window.removeEventListener(SYSTEM_CONNECTORS_UPDATED_EVENT, syncConnectors);
      window.removeEventListener('nexus-open-helper', toggleHelper);
    };
  }, [userId]);

  const updateSettings = useCallback(
    (updater: (prev: HelperSettings) => HelperSettings) => {
      setSettings(prev => {
        const next = updater(prev);
        saveHelperSettings(userId, next);
        return next;
      });
    },
    [userId]
  );

  const refreshPermissionStates = useCallback(async () => {
    const queryPerm = async (name: string): Promise<'granted' | 'prompt' | 'denied' | 'unsupported'> => {
      try {
        if (!navigator.permissions || typeof navigator.permissions.query !== 'function') return 'prompt';
        const status = await navigator.permissions.query({ name: name as PermissionName });
        if (status.state === 'granted' || status.state === 'denied' || status.state === 'prompt') {
          return status.state;
        }
        return 'prompt';
      } catch {
        return 'prompt';
      }
    };

    const [micState, camState, geoState] = await Promise.all([
      queryPerm('microphone'),
      queryPerm('camera'),
      queryPerm('geolocation'),
    ]);

    const notifState: 'granted' | 'prompt' | 'denied' | 'unsupported' =
      typeof Notification === 'undefined'
        ? 'unsupported'
        : Notification.permission === 'granted'
          ? 'granted'
          : Notification.permission === 'denied'
            ? 'denied'
            : 'prompt';

    const usbSupported = Boolean((navigator as any).usb && typeof (navigator as any).usb.requestDevice === 'function');
    const clipSupported = Boolean(navigator.clipboard);

    setPermissions([
      {
        key: 'microphone',
        label: 'Microphone (1–4 Wake Voices)',
        description: 'Hear wake words, dictate commands & enroll 1–4 speaker voices',
        state: navigator.mediaDevices ? micState : 'unsupported',
      },
      {
        key: 'notifications',
        label: 'System Notifications & Alerts',
        description: 'Wake confirmations, long story completions & background alerts',
        state: notifState,
      },
      {
        key: 'camera',
        label: 'Camera & Vision Input',
        description: 'Capture reference images and live visual questions',
        state: navigator.mediaDevices ? camState : 'unsupported',
      },
      {
        key: 'geolocation',
        label: 'Location Context',
        description: 'Location-aware weather, local lookups & context routing',
        state: navigator.geolocation ? geoState : 'unsupported',
      },
      {
        key: 'clipboard',
        label: 'Clipboard & Quick Actions',
        description: 'Read/copy generated code, commands & API responses',
        state: clipSupported ? 'granted' : 'unsupported',
      },
      {
        key: 'usb',
        label: 'USB ADB Hardware Bridge',
        description: 'Authorize Android APK debugging & direct USB device inspection',
        state: usbSupported ? 'prompt' : 'unsupported',
      },
    ]);
  }, []);

  useEffect(() => {
    if (isOpen && sheetTab === 'permissions') {
      void refreshPermissionStates();
    }
  }, [isOpen, sheetTab, refreshPermissionStates]);

  const speakHelperReply = useCallback(
    async (text: string, voiceName: GeminiVoiceName, forcePlay = false) => {
      if ((!forcePlay && !settingsRef.current.speakReplies) || !text.trim()) return;
      try {
        const res = await fetch('/api/tts', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ text: text.slice(0, 360), voiceName }),
        });
        const data = await res.json().catch(() => ({}));
        if (res.ok && data?.base64Audio) {
          if (!audioRef.current) audioRef.current = new Audio();
          audioRef.current.pause();
          audioRef.current.src = `data:${data.mimeType || 'audio/wav'};base64,${data.base64Audio}`;
          await audioRef.current.play().catch(() => {});
          return;
        }
      } catch {
        // Fallback silently to browser speechSynthesis
      }
      if ('speechSynthesis' in window) {
        try {
          window.speechSynthesis.cancel();
          const u = new SpeechSynthesisUtterance(text);
          window.speechSynthesis.speak(u);
        } catch {
          // ignore
        }
      }
    },
    []
  );

  const executeHelperCommand = useCallback(
    async (rawCommand: string, matchedSlot: WakeVoiceSlot | null = null) => {
      const cmd = rawCommand.trim();
      if (!cmd) return;

      if (matchedSlot) setLastTriggeredSlot(matchedSlot);
      setIsProcessing(true);
      setStatusBanner(null);

      try {
        const res = await fetch('/api/helper/command', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            command: cmd,
            currentTab: activeTab,
            themeMode,
            wakeSlotLabel: matchedSlot?.speakerName || settingsRef.current.slots[0]?.speakerName || 'Primary Voice',
            connectors: connectors.map(c => ({
              id: c.id,
              name: c.name,
              category: c.category,
              description: c.description,
              active: c.active,
            })),
          }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data?.error || `HTTP ${res.status}`);

        const actionType = String(data.actionType || 'reply_only');
        const target = String(data.target || '');
        const payload = data.payload || {};
        let reply = String(data.spokenReply || 'Done.');
        let connectorResult: string | undefined;

        if (actionType === 'navigate') {
          const validTab: WorkspaceTabId =
            target === 'live' ||
            target === 'studio' ||
            target === 'music' ||
            target === 'bots' ||
            target === 'build' ||
            target === 'explore' ||
            target === 'asi' ||
            target === 'games' ||
            target === 'dev' ||
            target === 'security' ||
            target === 'ailab'
              ? target
              : 'ailab';
          onNavigateTab(validTab, payload.studioSubTab as StudioSubTabId | undefined);
        } else if (actionType === 'theme') {
          onSetThemeMode(target === 'light' ? 'light' : 'dark');
        } else if (actionType === 'sync') {
          if (target === 'offline') onToggleCloud(false);
          else {
            if (!isCloudConnected) onToggleCloud(true);
            onTriggerSync();
          }
        } else if (actionType === 'modal') {
          if (target === 'api' || target === 'debug' || target === 'parental') {
            onOpenModal(target);
          } else if (target === 'permissions') {
            setIsOpen(true);
            setSheetTab('permissions');
          } else if (target === 'wake_voices') {
            setIsOpen(true);
            setSheetTab('voices');
          }
        } else if (actionType === 'system_connector') {
          const targetConn = connectors.find(c => c.id === target);
          if (targetConn) {
            let mergedPayload: any = { message: payload.message || cmd };
            if (targetConn.defaultPayloadJson) {
              try {
                mergedPayload = { ...JSON.parse(targetConn.defaultPayloadJson), ...mergedPayload };
              } catch {
                // ignore malformed template JSON
              }
            }
            const sysRes = await fetch('/api/system-connector/execute', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                endpointUrl: targetConn.endpointUrl,
                method: targetConn.method,
                authHeaderName: targetConn.authHeaderName,
                authToken: targetConn.authToken,
                payload: mergedPayload,
              }),
            });
            const sysData = await sysRes.json().catch(() => ({}));
            connectorResult = sysRes.ok
              ? `${targetConn.name} responded (${sysData.status || 200})`
              : `${targetConn.name} failed (${sysData.error || sysRes.status})`;
            reply = sysRes.ok
              ? `${targetConn.name} executed cleanly.`
              : `Could not complete ${targetConn.name}: ${sysData.error || sysRes.status}`;
          }
        } else if (actionType === 'device_intent') {
          reply = `${reply} (Hardware intents run natively inside the Android APK Assistant Mode.)`;
        }

        const logItem: HelperCommandLog = {
          id: `cmd_${Date.now()}`,
          command: cmd,
          actionType,
          reply,
          voiceLabel: matchedSlot?.speakerName,
          timestamp: Date.now(),
          connectorResult,
        };
        setLogs(prev => [logItem, ...prev].slice(0, 12));
        setCommandInput('');

        const voiceToUse =
          matchedSlot?.responseVoice || settingsRef.current.slots[0]?.responseVoice || 'Kore';
        void speakHelperReply(reply, voiceToUse);
      } catch (err: any) {
        setStatusBanner(err?.message || 'NeXuS Helper could not execute that command.');
      } finally {
        setIsProcessing(false);
      }
    },
    [
      activeTab,
      connectors,
      isCloudConnected,
      onNavigateTab,
      onOpenModal,
      onSetThemeMode,
      onToggleCloud,
      onTriggerSync,
      speakHelperReply,
      themeMode,
    ]
  );

  // Continuous 1-to-4 Wake Word Listener (when enabled by user)
  useEffect(() => {
    if (!settings.alwaysListening) {
      if (wakeRecRef.current) {
        try {
          wakeRecRef.current.onend = null;
          wakeRecRef.current.stop();
        } catch {
          // ignore
        }
        wakeRecRef.current = null;
      }
      return;
    }

    const SpeechRecognitionCtor =
      (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRecognitionCtor) {
      setStatusBanner('Browser speech recognition unavailable here; use Push-to-Talk or the Android APK service.');
      updateSettings(prev => ({ ...prev, alwaysListening: false }));
      return;
    }

    let cancelled = false;
    const startWakeRec = () => {
      if (cancelled || !settingsRef.current.alwaysListening) return;
      try {
        const rec = new SpeechRecognitionCtor();
        rec.continuous = true;
        rec.interimResults = false;
        rec.lang = 'en-US';
        rec.onresult = (event: any) => {
          const lastIdx = event.results.length - 1;
          const transcript = String(event.results[lastIdx]?.[0]?.transcript || '').trim();
          if (!transcript) return;
          const { matchedSlot, remainderCommand } = matchWakePhrase(transcript, settingsRef.current);
          if (matchedSlot) {
            setIsOpen(true);
            setSheetTab('assistant');
            setLastTriggeredSlot(matchedSlot);
            if (remainderCommand) {
              void executeHelperCommand(remainderCommand, matchedSlot);
            } else {
              void speakHelperReply(`Yes, ${matchedSlot.speakerName}. How can I help?`, matchedSlot.responseVoice);
            }
          }
        };
        rec.onerror = () => {
          // Avoid tight restart loops on permission denial
        };
        rec.onend = () => {
          if (!cancelled && settingsRef.current.alwaysListening) {
            window.setTimeout(startWakeRec, 700);
          }
        };
        wakeRecRef.current = rec;
        rec.start();
      } catch {
        // ignore duplicate start
      }
    };

    startWakeRec();
    return () => {
      cancelled = true;
      if (wakeRecRef.current) {
        try {
          wakeRecRef.current.onend = null;
          wakeRecRef.current.stop();
        } catch {
          // ignore
        }
        wakeRecRef.current = null;
      }
    };
  }, [settings.alwaysListening, executeHelperCommand, speakHelperReply, updateSettings]);

  const handlePushToTalk = async () => {
    if (isListeningOnce) {
      try {
        singleRecRef.current?.stop();
      } catch {
        // ignore
      }
      setIsListeningOnce(false);
      return;
    }

    const SpeechRecognitionCtor =
      (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;

    if (SpeechRecognitionCtor) {
      setStatusBanner(null);
      setIsListeningOnce(true);
      try {
        const rec = new SpeechRecognitionCtor();
        rec.continuous = false;
        rec.interimResults = false;
        rec.lang = 'en-US';
        rec.onresult = (event: any) => {
          const transcript = String(event.results?.[0]?.[0]?.transcript || '').trim();
          setIsListeningOnce(false);
          if (transcript) {
            const { matchedSlot, remainderCommand } = matchWakePhrase(transcript, settingsRef.current);
            const finalCmd = matchedSlot ? remainderCommand || transcript : transcript;
            setCommandInput(finalCmd);
            void executeHelperCommand(finalCmd, matchedSlot);
          }
        };
        rec.onerror = () => setIsListeningOnce(false);
        rec.onend = () => setIsListeningOnce(false);
        singleRecRef.current = rec;
        rec.start();
        return;
      } catch {
        setIsListeningOnce(false);
      }
    }

    // MediaRecorder + /api/transcribe fallback when SpeechRecognition is absent
    try {
      setStatusBanner('Recording 3.5s voice command...');
      setIsListeningOnce(true);
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      const chunks: Blob[] = [];
      recorder.ondataavailable = e => {
        if (e.data && e.data.size > 0) chunks.push(e.data);
      };
      recorder.onstop = async () => {
        stream.getTracks().forEach(t => t.stop());
        setIsListeningOnce(false);
        try {
          const blob = new Blob(chunks, { type: recorder.mimeType || 'audio/webm' });
          const reader = new FileReader();
          const b64 = await new Promise<string>(resolve => {
            reader.onloadend = () => resolve(String(reader.result || '').split(',')[1] || '');
            reader.readAsDataURL(blob);
          });
          const res = await fetch('/api/transcribe', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ audioBase64: b64, mimeType: blob.type || 'audio/webm' }),
          });
          const data = await res.json().catch(() => ({}));
          const text = String(data?.text || '').trim();
          setStatusBanner(null);
          if (text) {
            const { matchedSlot, remainderCommand } = matchWakePhrase(text, settingsRef.current);
            const cmd = matchedSlot ? remainderCommand || text : text;
            setCommandInput(cmd);
            void executeHelperCommand(cmd, matchedSlot);
          } else {
            setStatusBanner('No speech detected. Try speaking clearly closer to your mic.');
          }
        } catch {
          setStatusBanner('Could not transcribe voice command.');
        }
      };
      recorder.start();
      window.setTimeout(() => {
        if (recorder.state !== 'inactive') recorder.stop();
      }, 3500);
    } catch (err: any) {
      setIsListeningOnce(false);
      setStatusBanner(err?.message || 'Microphone permission denied.');
    }
  };

  const handleEnrollVoiceSlot = async (slotIndex: WakeVoiceSlotIndex) => {
    setEnrollError(null);
    setEnrollSuccess(null);
    setEnrollingSlot(slotIndex);
    try {
      const sample = await recordWakeVoiceSample(2000);
      const targetSlot = settingsRef.current.slots.find(s => s.slotIndex === slotIndex);
      updateSettings(prev => ({
        ...prev,
        slots: prev.slots.map(s =>
          s.slotIndex === slotIndex
            ? {
                ...s,
                enabled: true,
                sampleDurationMs: sample.sampleDurationMs,
                avgPitchHz: sample.avgPitchHz,
                energyLevel: sample.energyLevel,
                enrolledAt: Date.now(),
              }
            : s
        ),
      }));
      setEnrollSuccess(
        `Voice saved for "${targetSlot?.speakerName || `Voice ${slotIndex}`}" (~${sample.avgPitchHz} Hz, energy ${sample.energyLevel}%).`
      );
    } catch (err: any) {
      setEnrollError(
        `${err?.message || 'Microphone permission needed to record a sample.'} You can still customize the wake phrase and reply voice below — it saves automatically.`
      );
    } finally {
      setEnrollingSlot(null);
    }
  };

  const handleAddVoiceSlot = () => {
    setEnrollError(null);
    setEnrollSuccess(null);
    const currentCount = settingsRef.current.activeVoiceCount;
    if (currentCount >= 4) {
      setEnrollError('Maximum 4 wake voices reached. Remove one to add a different voice.');
      return;
    }
    const nextCount = (currentCount + 1) as WakeVoiceSlotIndex;
    updateSettings(prev => ({
      ...prev,
      activeVoiceCount: nextCount,
      slots: prev.slots.map(s =>
        s.slotIndex === nextCount
          ? {
              ...s,
              enabled: true,
              speakerName: s.speakerName.trim() || `Voice ${nextCount}`,
              wakePhrase: s.wakePhrase.trim() || `Hey NeXuS ${nextCount}`,
            }
          : s
      ),
    }));
    setEnrollSuccess(`Added Wake Voice Slot ${nextCount}. Edit its name, phrase, or tap Test / Record below.`);
  };

  const handleRemoveVoiceSlot = (slotIndex: WakeVoiceSlotIndex) => {
    setEnrollError(null);
    setEnrollSuccess(null);
    const currentCount = settingsRef.current.activeVoiceCount;
    if (currentCount <= 1) return;

    const remaining = settingsRef.current.slots
      .filter(s => s.slotIndex <= currentCount && s.slotIndex !== slotIndex)
      .map(s => ({ ...s }));
    const inactive = settingsRef.current.slots
      .filter(s => s.slotIndex > currentCount || s.slotIndex === slotIndex)
      .map(s => ({ ...s, enabled: false }));
    const nextCount = (currentCount - 1) as WakeVoiceSlotIndex;

    const reindexed = [...remaining, ...inactive].slice(0, 4).map((slot, idx) => ({
      ...slot,
      slotIndex: (idx + 1) as WakeVoiceSlotIndex,
      enabled: idx + 1 <= nextCount,
    }));

    updateSettings(prev => ({
      ...prev,
      activeVoiceCount: nextCount,
      slots: reindexed,
    }));
    setEnrollSuccess(`Removed Wake Slot ${slotIndex}. ${nextCount} ${nextCount === 1 ? 'voice' : 'voices'} active.`);
  };

  const handleTestVoiceSlot = async (slot: WakeVoiceSlot) => {
    setEnrollError(null);
    setTestingSlot(slot.slotIndex);
    try {
      await speakHelperReply(
        `Hello! ${slot.speakerName || `Voice ${slot.slotIndex}`} is active with wake phrase ${slot.wakePhrase || 'Hey NeXuS'}.`,
        slot.responseVoice,
        true
      );
      setEnrollSuccess(`Previewed ${slot.responseVoice} voice for "${slot.speakerName || `Voice ${slot.slotIndex}`}".`);
    } finally {
      setTestingSlot(null);
    }
  };

  const handleGrantAllPermissions = async () => {
    setStatusBanner(null);
    try {
      if (navigator.mediaDevices?.getUserMedia) {
        const s = await navigator.mediaDevices.getUserMedia({ audio: true, video: true }).catch(async () => {
          return navigator.mediaDevices.getUserMedia({ audio: true });
        });
        s.getTracks().forEach(t => t.stop());
      }
    } catch {
      // user cancelled or camera absent
    }

    if (typeof Notification !== 'undefined' && Notification.permission === 'default') {
      try {
        await Notification.requestPermission();
      } catch {
        // ignore
      }
    }

    if (navigator.geolocation) {
      await new Promise<void>(resolve => {
        navigator.geolocation.getCurrentPosition(
          () => resolve(),
          () => resolve(),
          { timeout: 3000 }
        );
      });
    }

    await refreshPermissionStates();
    setStatusBanner('Permissions scan complete. Granted capabilities are ready.');
  };

  const handleGrantSinglePermission = async (key: string) => {
    try {
      if (key === 'microphone') {
        const s = await navigator.mediaDevices.getUserMedia({ audio: true });
        s.getTracks().forEach(t => t.stop());
      } else if (key === 'camera') {
        const s = await navigator.mediaDevices.getUserMedia({ video: true });
        s.getTracks().forEach(t => t.stop());
      } else if (key === 'notifications' && typeof Notification !== 'undefined') {
        await Notification.requestPermission();
      } else if (key === 'geolocation' && navigator.geolocation) {
        await new Promise<void>(resolve => {
          navigator.geolocation.getCurrentPosition(() => resolve(), () => resolve(), { timeout: 3000 });
        });
      } else if (key === 'usb' && (navigator as any).usb?.requestDevice) {
        await (navigator as any).usb.requestDevice({
          filters: [{ classCode: 0xff, subclassCode: 0x42, protocolCode: 0x01 }],
        });
      }
    } catch {
      // user dismissed prompt
    } finally {
      await refreshPermissionStates();
    }
  };

  const activeConnectorCount = connectors.filter(c => c.active).length;

  return (
    <>
      {/* Compact Floating Bixby-Style Launcher Orb (desktop/tablet; phones use header & More menu to avoid blocking chat Send button) */}
      {!isOpen && (
        <button
          type="button"
          onClick={() => setIsOpen(true)}
          aria-label="Open NeXuS Bixby Helper"
          className={`hidden md:flex fixed bottom-4 right-4 z-40 h-12 px-4 rounded-full shadow-2xl border items-center gap-2.5 transition-all cursor-pointer whitespace-nowrap shrink-0 ${
            settings.alwaysListening
              ? 'bg-gradient-to-r from-cyan-600 to-indigo-600 border-cyan-300/60 text-white'
              : 'bg-slate-900 dark:bg-indigo-600 border-indigo-400/50 text-white hover:scale-105'
          }`}
        >
          <Sparkles className="w-4 h-4 text-cyan-300 shrink-0" />
          <span className="text-xs font-extrabold tracking-tight">NeXuS Helper</span>
          <span className="text-[11px] font-mono text-cyan-200 tabular-nums">
            {settings.alwaysListening ? `Wake ${settings.activeVoiceCount}/4` : `${settings.activeVoiceCount}V`}
          </span>
        </button>
      )}

      {/* Expandable Bixby-Style Control Drawer / Modal */}
      {isOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/65 backdrop-blur-sm flex items-end sm:items-center justify-center sm:p-4">
          <div className="w-full sm:max-w-2xl max-h-[88dvh] bg-white dark:bg-[#0d1425] border border-slate-200 dark:border-slate-800 rounded-t-3xl sm:rounded-2xl shadow-2xl flex flex-col overflow-hidden">
            {/* Header */}
            <div className="px-4 sm:px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-indigo-500 dark:text-cyan-400 shrink-0" />
                  <h2 className="text-sm sm:text-base font-extrabold text-slate-900 dark:text-white truncate">
                    NeXuS System Helper
                  </h2>
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums truncate">
                  {settings.activeVoiceCount} Wake {settings.activeVoiceCount === 1 ? 'Voice' : 'Voices'} Active ·{' '}
                  {activeConnectorCount} Connected Systems · {lastTriggeredSlot ? `Matched: ${lastTriggeredSlot.speakerName}` : 'Ready'}
                </p>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => updateSettings(p => ({ ...p, speakReplies: !p.speakReplies }))}
                  title={settings.speakReplies ? 'Mute spoken replies' : 'Unmute spoken replies'}
                  className="min-w-[40px] min-h-[40px] rounded-xl bg-slate-100 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 flex items-center justify-center text-slate-600 dark:text-slate-300 cursor-pointer"
                >
                  {settings.speakReplies ? <Volume2 className="w-4 h-4 text-cyan-500" /> : <VolumeX className="w-4 h-4" />}
                </button>
                <button
                  type="button"
                  onClick={() => setIsOpen(false)}
                  aria-label="Close NeXuS Helper"
                  className="min-w-[40px] min-h-[40px] rounded-xl bg-slate-100 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 flex items-center justify-center text-slate-600 dark:text-slate-300 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Sub-Navigation */}
            <div className="px-4 sm:px-5 pt-3 pb-2 border-b border-slate-200 dark:border-slate-800/70 flex items-center gap-2 overflow-x-auto no-scrollbar">
              <button
                type="button"
                onClick={() => setSheetTab('assistant')}
                className={`min-h-[40px] px-3.5 rounded-xl text-xs font-bold flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer ${
                  sheetTab === 'assistant'
                    ? 'bg-indigo-600 text-white'
                    : 'bg-slate-100 dark:bg-slate-900 text-slate-600 dark:text-slate-300'
                }`}
              >
                <Mic className="w-3.5 h-3.5" />
                <span>Assistant &amp; Control</span>
              </button>
              <button
                type="button"
                onClick={() => setSheetTab('voices')}
                className={`min-h-[40px] px-3.5 rounded-xl text-xs font-bold flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer ${
                  sheetTab === 'voices'
                    ? 'bg-indigo-600 text-white'
                    : 'bg-slate-100 dark:bg-slate-900 text-slate-600 dark:text-slate-300'
                }`}
              >
                <Radio className="w-3.5 h-3.5" />
                <span className="tabular-nums">Wake Voices ({settings.activeVoiceCount}/4)</span>
              </button>
              <button
                type="button"
                onClick={() => setSheetTab('permissions')}
                className={`min-h-[40px] px-3.5 rounded-xl text-xs font-bold flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer ${
                  sheetTab === 'permissions'
                    ? 'bg-emerald-600 text-white'
                    : 'bg-slate-100 dark:bg-slate-900 text-slate-600 dark:text-slate-300'
                }`}
              >
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>All Permissions</span>
              </button>
            </div>

            {/* Body */}
            <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
              {statusBanner && (
                <div className="p-3 rounded-xl bg-amber-500/15 border border-amber-500/35 text-xs text-amber-800 dark:text-amber-200 flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 text-amber-500 mt-0.5" />
                  <span>{statusBanner}</span>
                </div>
              )}

              {sheetTab === 'assistant' && (
                <div className="space-y-4">
                  {/* Hands-Free Wake & Mic Orb Control Bar */}
                  <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-900/90 border border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row items-center justify-between gap-4">
                    <div className="flex items-center gap-3.5">
                      <button
                        type="button"
                        onClick={() => void handlePushToTalk()}
                        className={`w-14 h-14 rounded-2xl flex items-center justify-center shadow-lg transition-all cursor-pointer shrink-0 ${
                          isListeningOnce
                            ? 'bg-rose-600 text-white'
                            : 'bg-gradient-to-br from-indigo-600 to-cyan-600 text-white hover:brightness-110'
                        }`}
                        title="Push to Talk command"
                      >
                        {isListeningOnce ? <MicOff className="w-6 h-6" /> : <Mic className="w-6 h-6" />}
                      </button>
                      <div>
                        <div className="text-sm font-extrabold text-slate-900 dark:text-white">
                          {isListeningOnce ? 'Listening for Command...' : 'Tap Mic or Say Your Wake Phrase'}
                        </div>
                        <div className="text-xs text-slate-500 dark:text-slate-400">
                          Active phrases:{' '}
                          {settings.slots
                            .filter(s => s.slotIndex <= settings.activeVoiceCount)
                            .map(s => `"${s.wakePhrase}"`)
                            .join(' · ')}
                        </div>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => updateSettings(p => ({ ...p, alwaysListening: !p.alwaysListening }))}
                      className={`min-h-[42px] px-3.5 rounded-xl border text-xs font-bold flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer ${
                        settings.alwaysListening
                          ? 'bg-cyan-500/15 border-cyan-500/40 text-cyan-700 dark:text-cyan-300'
                          : 'bg-white dark:bg-slate-800 border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200'
                      }`}
                    >
                      <Radio className="w-3.5 h-3.5" />
                      <span>{settings.alwaysListening ? 'Always-On Wake: ON' : 'Enable Continuous Wake'}</span>
                    </button>
                  </div>

                  {/* Command Input */}
                  <form
                    onSubmit={e => {
                      e.preventDefault();
                      void executeHelperCommand(commandInput);
                    }}
                    className="flex items-center gap-2"
                  >
                    <input
                      type="text"
                      value={commandInput}
                      onChange={e => setCommandInput(e.target.value)}
                      placeholder='Ask or control anything (e.g. "Open Voice Generator", "Dark mode", "Sync cloud")'
                      className="flex-1 min-h-[44px] bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl px-3.5 text-sm text-slate-900 dark:text-white focus:outline-none focus:border-indigo-500"
                    />
                    <button
                      type="submit"
                      disabled={isProcessing || !commandInput.trim()}
                      className="min-h-[44px] px-4 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold flex items-center gap-1.5 disabled:opacity-50 cursor-pointer shrink-0"
                    >
                      {isProcessing ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                      <span>Run</span>
                    </button>
                  </form>

                  {/* Quick Control Actions */}
                  <div className="space-y-1.5">
                    <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      Instant System &amp; Workspace Actions
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {QUICK_HELPER_COMMANDS.map(cmd => (
                        <button
                          key={cmd}
                          type="button"
                          onClick={() => void executeHelperCommand(cmd)}
                          className="min-h-[36px] px-3 rounded-lg bg-slate-100 dark:bg-slate-800/90 hover:bg-indigo-500/15 border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer whitespace-nowrap"
                        >
                          {cmd}
                        </button>
                      ))}
                      {connectors
                        .filter(c => c.active)
                        .map(c => (
                          <button
                            key={c.id}
                            type="button"
                            onClick={() => void executeHelperCommand(`Run ${c.name}`)}
                            className="min-h-[36px] px-3 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-xs font-semibold text-emerald-700 dark:text-emerald-300 flex items-center gap-1 cursor-pointer whitespace-nowrap"
                          >
                            <PlugZap className="w-3 h-3" />
                            <span>{c.name}</span>
                          </button>
                        ))}
                    </div>
                  </div>

                  {/* Execution History */}
                  <div className="space-y-2">
                    <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      Recent Helper Executions
                    </div>
                    {logs.length === 0 ? (
                      <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
                        Say one of your configured wake phrases or pick any system action above.
                      </div>
                    ) : (
                      logs.map(log => (
                        <div
                          key={log.id}
                          className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-900/80 border border-slate-200 dark:border-slate-800 space-y-1"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-bold text-slate-900 dark:text-white truncate">
                              &ldquo;{log.command}&rdquo;
                            </span>
                            <span className="text-[11px] font-mono text-indigo-600 dark:text-cyan-400 shrink-0">
                              {log.actionType}
                              {log.voiceLabel ? ` · ${log.voiceLabel}` : ''}
                            </span>
                          </div>
                          <p className="text-xs text-slate-600 dark:text-slate-300">{log.reply}</p>
                          {log.connectorResult && (
                            <p className="text-[11px] font-mono text-emerald-600 dark:text-emerald-400">
                              {log.connectorResult}
                            </p>
                          )}
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}

              {sheetTab === 'voices' && (
                <div className="space-y-4">
                  {/* 1 to 4 Voices Header + Direct + Add Voice Action */}
                  <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-900/90 border border-slate-200 dark:border-slate-800 space-y-3">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div>
                        <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
                          Wake Voices ({settings.activeVoiceCount}/4 Active)
                        </h3>
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                          Add up to 4 custom voices, give each its own wake phrase, test the reply voice, and record a 2s mic sample.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={handleAddVoiceSlot}
                        disabled={settings.activeVoiceCount >= 4}
                        className="min-h-[40px] px-4 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-45 text-white text-xs font-extrabold flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer shadow"
                      >
                        <Plus className="w-4 h-4" />
                        <span>{settings.activeVoiceCount >= 4 ? 'Max 4 Voices' : 'Add Voice'}</span>
                      </button>
                    </div>
                    <div className="grid grid-cols-4 gap-2">
                      {([1, 2, 3, 4] as WakeVoiceSlotIndex[]).map(count => (
                        <button
                          key={count}
                          type="button"
                          onClick={() => {
                            setEnrollError(null);
                            updateSettings(prev => ({ ...prev, activeVoiceCount: count }));
                            setEnrollSuccess(`${count} wake ${count === 1 ? 'voice' : 'voices'} active and saved.`);
                          }}
                          className={`min-h-[40px] rounded-xl text-xs font-extrabold border transition-all cursor-pointer tabular-nums ${
                            settings.activeVoiceCount === count
                              ? 'bg-indigo-600 border-indigo-400 text-white shadow'
                              : 'bg-white dark:bg-slate-950 border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                          }`}
                        >
                          {count} {count === 1 ? 'Voice' : 'Voices'}
                        </button>
                      ))}
                    </div>
                  </div>

                  {enrollSuccess && (
                    <div className="p-3 rounded-xl bg-emerald-500/15 border border-emerald-500/35 text-xs text-emerald-700 dark:text-emerald-200 flex items-start gap-2">
                      <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-500 mt-0.5" />
                      <span>{enrollSuccess}</span>
                    </div>
                  )}

                  {enrollError && (
                    <div className="p-3 rounded-xl bg-rose-500/15 border border-rose-500/35 text-xs text-rose-700 dark:text-rose-200 flex items-start gap-2">
                      <AlertCircle className="w-4 h-4 shrink-0 text-rose-500 mt-0.5" />
                      <span>{enrollError}</span>
                    </div>
                  )}

                  {/* Active 1..4 Voice Cards */}
                  <div className="space-y-3">
                    {settings.slots
                      .filter(s => s.slotIndex <= settings.activeVoiceCount)
                      .map(slot => (
                        <div
                          key={slot.slotIndex}
                          className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-900/80 border border-slate-200 dark:border-slate-800 space-y-3"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="text-xs font-extrabold text-indigo-600 dark:text-cyan-400 tabular-nums">
                              Wake Slot {slot.slotIndex}
                            </span>
                            <div className="flex items-center gap-2">
                              <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                                {slot.enrolledAt
                                  ? `Enrolled · ~${slot.avgPitchHz} Hz · Energy ${slot.energyLevel}%`
                                  : 'Saved (Tap Record to add mic print)'}
                              </span>
                              {settings.activeVoiceCount > 1 && (
                                <button
                                  type="button"
                                  onClick={() => handleRemoveVoiceSlot(slot.slotIndex)}
                                  title={`Remove Wake Slot ${slot.slotIndex}`}
                                  className="min-h-[30px] px-2 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/30 text-rose-600 dark:text-rose-300 text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                                >
                                  <Trash2 className="w-3 h-3" />
                                  <span>Remove</span>
                                </button>
                              )}
                            </div>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                            <div>
                              <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                                Speaker Name
                              </label>
                              <input
                                type="text"
                                value={slot.speakerName}
                                onChange={e =>
                                  updateSettings(prev => ({
                                    ...prev,
                                    slots: prev.slots.map(s =>
                                      s.slotIndex === slot.slotIndex ? { ...s, speakerName: e.target.value } : s
                                    ),
                                  }))
                                }
                                placeholder="e.g. Alex"
                                className="w-full min-h-[40px] bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg px-2.5 text-xs text-slate-900 dark:text-white"
                              />
                            </div>
                            <div>
                              <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                                Wake Phrase
                              </label>
                              <input
                                type="text"
                                value={slot.wakePhrase}
                                onChange={e =>
                                  updateSettings(prev => ({
                                    ...prev,
                                    slots: prev.slots.map(s =>
                                      s.slotIndex === slot.slotIndex ? { ...s, wakePhrase: e.target.value } : s
                                    ),
                                  }))
                                }
                                placeholder="e.g. Hey NeXuS"
                                className="w-full min-h-[40px] bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg px-2.5 text-xs text-slate-900 dark:text-white"
                              />
                            </div>
                            <div>
                              <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                                Reply Voice
                              </label>
                              <select
                                value={slot.responseVoice}
                                onChange={e =>
                                  updateSettings(prev => ({
                                    ...prev,
                                    slots: prev.slots.map(s =>
                                      s.slotIndex === slot.slotIndex
                                        ? { ...s, responseVoice: e.target.value as GeminiVoiceName }
                                        : s
                                    ),
                                  }))
                                }
                                className="w-full min-h-[40px] bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg px-2.5 text-xs text-slate-900 dark:text-white"
                              >
                                {GEMINI_VOICES.map(v => (
                                  <option key={v.name} value={v.name}>
                                    {v.name} ({v.gender})
                                  </option>
                                ))}
                              </select>
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center justify-end gap-2">
                            <button
                              type="button"
                              onClick={() => void handleTestVoiceSlot(slot)}
                              disabled={testingSlot !== null}
                              className="min-h-[40px] px-3.5 rounded-xl bg-slate-200 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 text-slate-900 dark:text-white text-xs font-bold flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
                            >
                              {testingSlot === slot.slotIndex ? (
                                <>
                                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                  <span>Playing...</span>
                                </>
                              ) : (
                                <>
                                  <Play className="w-3.5 h-3.5" />
                                  <span>Test Voice</span>
                                </>
                              )}
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleEnrollVoiceSlot(slot.slotIndex)}
                              disabled={enrollingSlot !== null}
                              className="min-h-[40px] px-3.5 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-bold flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
                            >
                              {enrollingSlot === slot.slotIndex ? (
                                <>
                                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                  <span>Sampling 2s Voice...</span>
                                </>
                              ) : (
                                <>
                                  <Mic className="w-3.5 h-3.5" />
                                  <span>{slot.enrolledAt ? 'Re-record 2s Sample' : 'Record 2s Voice Sample'}</span>
                                </>
                              )}
                            </button>
                          </div>
                        </div>
                      ))}
                  </div>
                </div>
              )}

              {sheetTab === 'permissions' && (
                <div className="space-y-4">
                  <div className="p-4 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
                        Full System &amp; Device Permissions
                      </h3>
                      <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
                        Grant browser hardware &amp; OS capabilities so NeXuS Helper can act across voice, camera, location, alerts, USB, and external systems.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleGrantAllPermissions()}
                      className="min-h-[42px] px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-extrabold whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      Grant All Browser Permissions
                    </button>
                  </div>

                  <div className="space-y-2.5">
                    {permissions.map(p => (
                      <div
                        key={p.key}
                        className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-900/80 border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3"
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-slate-900 dark:text-white">{p.label}</div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400">{p.description}</div>
                        </div>
                        {p.state === 'granted' ? (
                          <span className="text-[11px] font-bold text-emerald-600 dark:text-emerald-400 flex items-center gap-1 shrink-0">
                            <CheckCircle2 className="w-3.5 h-3.5" /> Granted
                          </span>
                        ) : p.state === 'unsupported' ? (
                          <span className="text-[11px] font-mono text-slate-400 shrink-0">Unavailable</span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => void handleGrantSinglePermission(p.key)}
                            className="min-h-[36px] px-3 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-[11px] font-bold shrink-0 cursor-pointer"
                          >
                            {p.state === 'denied' ? 'Retry Grant' : 'Grant'}
                          </button>
                        )}
                      </div>
                    ))}
                  </div>

                  {/* Android Bixby APK Permission Summary */}
                  <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-900/80 border border-slate-200 dark:border-slate-800 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 text-xs font-extrabold text-slate-900 dark:text-white">
                        <Smartphone className="w-4 h-4 text-cyan-500" />
                        <span>Android APK Bixby System Access</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setIsOpen(false);
                          onNavigateTab('dev');
                        }}
                        className="text-xs font-bold text-indigo-600 dark:text-cyan-400 flex items-center gap-1 cursor-pointer"
                      >
                        <Terminal className="w-3.5 h-3.5" />
                        <span>Open APK Portal</span>
                      </button>
                    </div>
                    <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">
                      The Android build in <code className="font-mono">app/</code> now includes the Samsung startup crash fix,{' '}
                      <code className="font-mono">VoiceInteractionService</code> (Default Digital Assistant),{' '}
                      <code className="font-mono">AccessibilityService</code> (Home/Back/Recents/App launch), foreground Wake-Voice listener,
                      and 1–4 wake voice slots.
                    </p>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
};
