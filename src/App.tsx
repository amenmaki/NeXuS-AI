import React, { useState, useEffect, useCallback, lazy, Suspense } from 'react';
import {
  Cloud,
  CloudOff,
  RefreshCw,
  ShieldCheck,
  ShieldAlert,
  Sparkles,
  Shield,
  Bug,
  Code2,
  Clock,
  Lock,
  AudioLines,
  Clapperboard,
  Terminal,
  Sun,
  Moon,
  WifiOff,
  Hand,
  Compass,
  AlertTriangle,
  BrainCircuit,
  Gamepad2,
  MoreHorizontal,
  X,
  Bot,
  Hammer,
  Command,
  Music
} from 'lucide-react';
import { INITIAL_USER } from './mockData';
import { UserAccount } from './types';
import { onIdTokenChanged, User as FirebaseUser } from 'firebase/auth';
import { doc, getDoc, setDoc, serverTimestamp } from 'firebase/firestore';
import { auth, db, OperationType, handleFirestoreError } from './firebase';
import AILab from './AILab';
import { BootIntro } from './components/BootIntro';
import { ErrorBoundary } from './components/ErrorBoundary';
import { PWAInstallButton } from './components/PWAInstallButton';
import { NexusHelperOverlay, StudioSubTabId, WorkspaceTabId } from './components/NexusHelperOverlay';
import { useOnlineStatus } from './hooks/useOnlineStatus';
import {
  MINERAL_THEMES,
  MineralThemeId,
  applyMineralTheme,
  getStoredMineralTheme,
} from './utils/mineralThemes';
import {
  AgeProfile,
  FirstTimeAgeGateModal,
  ParentalControlModal,
  getTodayIso,
  getRemainingSeconds,
  isInBedtimeWindow,
  formatCountdown
} from './components/AgeGateParentalModal';

// Lazy-load secondary workspace tabs & heavy overlays so initial load is blazing fast
const DebugPanel = lazy(() => import('./components/DebugPanel').then(m => ({ default: m.DebugPanel })));
const SecurityAuth = lazy(() => import('./components/SecurityAuth').then(m => ({ default: m.SecurityAuth })));
const NexusApiModal = lazy(() => import('./components/NexusApiModal').then(m => ({ default: m.NexusApiModal })));
const NexusLiveStudio = lazy(() => import('./components/NexusLiveStudio').then(m => ({ default: m.NexusLiveStudio })));
const MediaStoryStudio = lazy(() => import('./components/MediaStoryStudio').then(m => ({ default: m.MediaStoryStudio })));
const DevPortalStudio = lazy(() => import('./components/DevPortalStudio').then(m => ({ default: m.DevPortalStudio })));
const NexusIntelligenceHub = lazy(() => import('./components/NexusIntelligenceHub').then(m => ({ default: m.NexusIntelligenceHub })));
const JarvisHandHud = lazy(() => import('./components/JarvisHandHud').then(m => ({ default: m.JarvisHandHud })));
const AsiInterestChat = lazy(() => import('./components/AsiInterestChat').then(m => ({ default: m.AsiInterestChat })));
const NexusGamesArcade = lazy(() => import('./components/NexusGamesArcade').then(m => ({ default: m.NexusGamesArcade })));
const BuildStudioTab = lazy(() => import('./components/BuildStudioTab').then(m => ({ default: m.BuildStudioTab })));
const NexusCommandPalette = lazy(() => import('./components/NexusCommandPalette').then(m => ({ default: m.NexusCommandPalette })));
const SmartMemoryPanel = lazy(() => import('./components/SmartMemoryPanel').then(m => ({ default: m.SmartMemoryPanel })));
const FluxGalleryDrawer = lazy(() => import('./components/FluxGalleryDrawer').then(m => ({ default: m.FluxGalleryDrawer })));
const MineralFaceHud = lazy(() => import('./components/MineralFaceHud').then(m => ({ default: m.MineralFaceHud })));
const SunoMusicTab = lazy(() => import('./components/SunoMusicTab').then(m => ({ default: m.SunoMusicTab })));
const NexusBotsTab = lazy(() => import('./components/NexusBotsTab').then(m => ({ default: m.NexusBotsTab })));

const TabLoadingFallback = () => (
  <div className="flex items-center justify-center min-h-[40vh] text-xs font-semibold text-slate-400">
    <div className="flex items-center gap-2.5 px-4 py-2.5 rounded-xl bg-slate-900/60 border border-slate-800">
      <RefreshCw className="w-4 h-4 animate-spin text-cyan-400" />
      <span>Loading workspace...</span>
    </div>
  </div>
);

export default function App() {
  // Navigation: NeXuS Omni Lab, NeXuS Live Voice, Video & Story Studio, Maps/Research/Search, ASI Interest Chat, Games Arcade, APK/Web Dev Portal, Security & Auth
  const [activeTab, setActiveTab] = useState<'ailab' | 'live' | 'studio' | 'music' | 'bots' | 'build' | 'explore' | 'asi' | 'games' | 'dev' | 'security'>('ailab');
  const [themeMode, setThemeMode] = useState<'dark' | 'light'>(() => {
    try {
      return localStorage.getItem('nexus_theme_mode') === 'light' ? 'light' : 'dark';
    } catch {
      return 'dark';
    }
  });
  const isOnline = useOnlineStatus();
  const [showBootIntro, setShowBootIntro] = useState<boolean>(() => {
    try {
      return sessionStorage.getItem('nexus_boot_seen') !== '1';
    } catch {
      return false;
    }
  });
  const handleBootComplete = useCallback(() => {
    setShowBootIntro(false);
    try {
      sessionStorage.setItem('nexus_boot_seen', '1');
    } catch {
      // ignore storage errors
    }
  }, []);
  const [showDebugPanel, setShowDebugPanel] = useState<boolean>(false);
  const [showApiModal, setShowApiModal] = useState<boolean>(false);
  const [showParentalModal, setShowParentalModal] = useState<boolean>(false);
  const [jarvisHudOpen, setJarvisHudOpen] = useState<boolean>(false);
  const [jarvisMovedCount, setJarvisMovedCount] = useState<number>(0);
  const [mobileMoreOpen, setMobileMoreOpen] = useState<boolean>(false);
  const [mapsQuotaExceeded, setMapsQuotaExceeded] = useState<boolean>(false);
  const [isUpdatingApp, setIsUpdatingApp] = useState<boolean>(false);
  const [showAgeVerifyReopen, setShowAgeVerifyReopen] = useState<boolean>(false);
  const [showCommandPalette, setShowCommandPalette] = useState<boolean>(false);
  const [showMemoryPanel, setShowMemoryPanel] = useState<boolean>(false);
  const [showGalleryDrawer, setShowGalleryDrawer] = useState<boolean>(false);
  const [showMineralFaceHud, setShowMineralFaceHud] = useState<boolean>(false);
  const [mineralTheme, setMineralTheme] = useState<MineralThemeId>(() => getStoredMineralTheme());
  const [localOnlyPrivacy, setLocalOnlyPrivacy] = useState<boolean>(() => {
    try {
      return localStorage.getItem('nexus_local_only_privacy') === '1';
    } catch {
      return false;
    }
  });
  const [showPrivacyVaultModal, setShowPrivacyVaultModal] = useState<boolean>(false);
  const [confirmWipeStep, setConfirmWipeStep] = useState<boolean>(false);

  const handleSelectMineralTheme = useCallback((id: MineralThemeId) => {
    const def = applyMineralTheme(id);
    setMineralTheme(def.id);
    setThemeMode(def.mode);
  }, []);

  const handleToggleLocalOnlyPrivacy = useCallback((enabled: boolean) => {
    setLocalOnlyPrivacy(enabled);
    try {
      localStorage.setItem('nexus_local_only_privacy', enabled ? '1' : '0');
    } catch {
      // ignore storage errors
    }
    window.dispatchEvent(new CustomEvent('nexus-privacy-vault-changed', { detail: enabled }));
  }, []);

  const handleWipeLocalData = useCallback(() => {
    try {
      const keysToRemove: string[] = [];
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (k && k.startsWith('nexus_')) keysToRemove.push(k);
      }
      keysToRemove.forEach(k => localStorage.removeItem(k));
    } catch {
      // ignore storage errors
    }
    setConfirmWipeStep(false);
    setShowPrivacyVaultModal(false);
    window.dispatchEvent(new CustomEvent('nexus-clear-active-chat'));
    window.location.reload();
  }, []);

  // Apply saved mineral theme tokens on mount and change
  useEffect(() => {
    applyMineralTheme(mineralTheme);
  }, [mineralTheme]);

  // Global Ctrl+K / Cmd+K Command Palette shortcut
  useEffect(() => {
    const onGlobalKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setShowCommandPalette(prev => !prev);
      }
    };
    window.addEventListener('keydown', onGlobalKey);
    return () => window.removeEventListener('keydown', onGlobalKey);
  }, []);

  useEffect(() => {
    const onMovedCount = (ev: Event) => {
      const count = Number((ev as CustomEvent<number>).detail ?? 0);
      setJarvisMovedCount(Number.isFinite(count) ? count : 0);
    };
    const onQuotaExceeded = () => setMapsQuotaExceeded(true);
    const onUpdating = () => setIsUpdatingApp(true);
    const onOpenAgeVerify = () => setShowAgeVerifyReopen(true);
    const onOpenPrivacyVault = () => {
      setConfirmWipeStep(false);
      setShowPrivacyVaultModal(true);
    };
    const onOpenCommandPalette = () => setShowCommandPalette(true);
    window.addEventListener('nexus-jarvis-moved-count', onMovedCount);
    window.addEventListener('gmp-quota-exceeded', onQuotaExceeded);
    window.addEventListener('nexus-updating', onUpdating);
    window.addEventListener('nexus-open-age-verify', onOpenAgeVerify);
    window.addEventListener('nexus-open-privacy-vault', onOpenPrivacyVault);
    window.addEventListener('nexus-open-command-palette', onOpenCommandPalette);
    return () => {
      window.removeEventListener('nexus-jarvis-moved-count', onMovedCount);
      window.removeEventListener('gmp-quota-exceeded', onQuotaExceeded);
      window.removeEventListener('nexus-updating', onUpdating);
      window.removeEventListener('nexus-open-age-verify', onOpenAgeVerify);
      window.removeEventListener('nexus-open-privacy-vault', onOpenPrivacyVault);
      window.removeEventListener('nexus-open-command-palette', onOpenCommandPalette);
    };
  }, []);

  // Firebase Auth State
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
  const [authReady, setAuthReady] = useState<boolean>(false);

  // Sync Dark / Light theme mode on <html> element
  useEffect(() => {
    document.documentElement.classList.toggle('dark', themeMode === 'dark');
    try {
      localStorage.setItem('nexus_theme_mode', themeMode);
    } catch {
      // ignore storage errors
    }
  }, [themeMode]);

  useEffect(() => {
    const unsub = onIdTokenChanged(auth, user => {
      setFirebaseUser(user);
      setAuthReady(true);
    });
    return () => unsub();
  }, []);

  // App User State (Encrypted / Local & Cloud Sync)
  const [user, setUser] = useState<UserAccount>(() => {
    const saved = localStorage.getItem('nexus_user');
    return saved ? JSON.parse(saved) : INITIAL_USER;
  });

  const [isCloudConnected, setIsCloudConnected] = useState<boolean>(true);
  const [isSyncing, setIsSyncing] = useState<boolean>(false);
  const [syncTriggerCount, setSyncTriggerCount] = useState<number>(0);

  // Age Verification & Parental Control State (per UID / guest)
  const uid = firebaseUser?.uid || null;
  const ageStorageKey = uid ? `nexus_age_profile_${uid}` : 'nexus_age_profile_guest';
  const [ageProfile, setAgeProfile] = useState<AgeProfile | null>(() => {
    try {
      const saved = localStorage.getItem('nexus_age_profile_guest');
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  });
  const [ageProfileLoaded, setAgeProfileLoaded] = useState<boolean>(false);

  // Load AgeProfile from localStorage + Firestore when auth changes
  useEffect(() => {
    if (!authReady) return;
    let cancelled = false;

    const loadProfile = async () => {
      const localRaw = localStorage.getItem(ageStorageKey);
      let localParsed: AgeProfile | null = null;
      if (localRaw) {
        try {
          localParsed = JSON.parse(localRaw);
        } catch {
          localParsed = null;
        }
      }

      if (firebaseUser && firebaseUser.emailVerified && isCloudConnected && !localOnlyPrivacy && uid) {
        const profilePath = `users/${uid}/profile/settings`;
        try {
          const snap = await getDoc(doc(db, 'users', uid, 'profile', 'settings'));
          if (!cancelled) {
            if (snap.exists()) {
              const d = snap.data();
              const today = getTodayIso();
              const cloudProfile: AgeProfile = {
                ageGroup: d.ageGroup === 'under18' ? 'under18' : 'adult',
                birthYear: typeof d.birthYear === 'number' ? d.birthYear : undefined,
                dailyLimitMinutes: Number(d.dailyLimitMinutes || 30),
                usedSecondsToday: d.usageDate === today ? Number(d.usedSecondsToday || 0) : 0,
                usageDate: today,
                bonusMinutesToday: d.usageDate === today ? Number(d.bonusMinutesToday || 0) : 0,
                parentPinHash: String(d.parentPinHash || ''),
                bedtimeLockEnabled: Boolean(d.bedtimeLockEnabled),
                bedtimeStartHour: Number(d.bedtimeStartHour ?? 22),
                bedtimeEndHour: Number(d.bedtimeEndHour ?? 7),
                safeModeEnabled: Boolean(d.safeModeEnabled),
              };
              setAgeProfile(cloudProfile);
              localStorage.setItem(ageStorageKey, JSON.stringify(cloudProfile));
            } else {
              setAgeProfile(localParsed);
            }
          }
        } catch (err) {
          handleFirestoreError(err, OperationType.GET, profilePath);
        }
      } else if (!cancelled) {
        setAgeProfile(localParsed);
      }

      if (!cancelled) setAgeProfileLoaded(true);
    };

    void loadProfile();
    return () => {
      cancelled = true;
    };
  }, [authReady, firebaseUser, uid, isCloudConnected, localOnlyPrivacy, ageStorageKey]);

  const persistAgeProfileToCloud = useCallback(
    async (profile: AgeProfile) => {
      localStorage.setItem(ageStorageKey, JSON.stringify(profile));
      if (!firebaseUser || !firebaseUser.emailVerified || !isCloudConnected || localOnlyPrivacy || !uid) return;
      const profileRef = doc(db, 'users', uid, 'profile', 'settings');
      const profilePath = `users/${uid}/profile/settings`;
      try {
        const existingSnap = await getDoc(profileRef);
        const payload = {
          id: 'settings',
          userId: uid,
          ageGroup: profile.ageGroup,
          ...(typeof profile.birthYear === 'number' ? { birthYear: Math.floor(profile.birthYear) } : {}),
          dailyLimitMinutes: Math.max(5, Math.min(1440, Math.floor(profile.dailyLimitMinutes))),
          usedSecondsToday: Math.max(0, Math.min(86400, Math.floor(profile.usedSecondsToday))),
          usageDate: profile.usageDate,
          bonusMinutesToday: Math.max(0, Math.min(480, Math.floor(profile.bonusMinutesToday))),
          parentPinHash: profile.parentPinHash.slice(0, 128),
          bedtimeLockEnabled: Boolean(profile.bedtimeLockEnabled),
          bedtimeStartHour: Math.max(0, Math.min(23, Math.floor(profile.bedtimeStartHour))),
          bedtimeEndHour: Math.max(0, Math.min(23, Math.floor(profile.bedtimeEndHour))),
          safeModeEnabled: Boolean(profile.safeModeEnabled),
          updatedAt: serverTimestamp(),
          ...(existingSnap.exists() ? {} : { createdAt: serverTimestamp() }),
        };
        await setDoc(profileRef, payload, { merge: true });
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, profilePath);
      }
    },
    [ageStorageKey, firebaseUser, isCloudConnected, localOnlyPrivacy, uid]
  );

  const handleUpdateAgeProfile = useCallback(
    (next: AgeProfile) => {
      setAgeProfile(next);
      void persistAgeProfileToCloud(next);
    },
    [persistAgeProfileToCloud]
  );

  // Under-18 Live Session Timer (ticks locally every second, syncs to Firestore every 30s)
  useEffect(() => {
    if (!ageProfile || ageProfile.ageGroup !== 'under18' || showBootIntro) return;

    let ticksSinceCloudSave = 0;
    const interval = window.setInterval(() => {
      if (document.visibilityState !== 'visible') return;
      setAgeProfile(prev => {
        if (!prev || prev.ageGroup !== 'under18') return prev;
        const today = getTodayIso();
        const isNewDay = prev.usageDate !== today;
        const nextUsed = isNewDay ? 1 : prev.usedSecondsToday + 1;
        const allowed = (prev.dailyLimitMinutes + (isNewDay ? 0 : prev.bonusMinutesToday)) * 60;
        const clampedUsed = Math.min(allowed, nextUsed);
        const updated: AgeProfile = {
          ...prev,
          usageDate: today,
          bonusMinutesToday: isNewDay ? 0 : prev.bonusMinutesToday,
          usedSecondsToday: clampedUsed,
        };
        localStorage.setItem(ageStorageKey, JSON.stringify(updated));
        ticksSinceCloudSave += 1;
        if (ticksSinceCloudSave >= 30 || clampedUsed >= allowed) {
          ticksSinceCloudSave = 0;
          void persistAgeProfileToCloud(updated);
        }
        return updated;
      });
    }, 1000);

    return () => window.clearInterval(interval);
  }, [ageProfile?.ageGroup, showBootIntro, ageStorageKey, persistAgeProfileToCloud]);

  // Persist user changes
  useEffect(() => {
    localStorage.setItem('nexus_user', JSON.stringify(user));
  }, [user]);

  const handleSyncComplete = useCallback(() => {
    setIsSyncing(false);
    setUser(prev => ({ ...prev, lastCloudSync: Date.now() }));
  }, []);

  // Handle Cloud Sync Trigger
  const triggerManualSync = () => {
    setIsSyncing(true);
    setSyncTriggerCount(c => c + 1);
    setTimeout(() => {
      setIsSyncing(false);
    }, 1500);
  };

  // Toggle Cloud Connection
  const toggleCloudConnection = () => {
    if (isCloudConnected) {
      setIsCloudConnected(false);
    } else {
      setIsCloudConnected(true);
      triggerManualSync();
    }
  };

  const isSignedIn = Boolean(firebaseUser);
  const isVerified = Boolean(firebaseUser?.emailVerified);
  const effectiveCloudConnected = isCloudConnected && !localOnlyPrivacy;
  const remainingSeconds = getRemainingSeconds(ageProfile);
  const inBedtimeLock = isInBedtimeWindow(ageProfile);
  const isYouthTimeLocked = Boolean(
    ageProfile &&
      ageProfile.ageGroup === 'under18' &&
      (remainingSeconds <= 0 || inBedtimeLock)
  );
  const showFirstTimeAgeGate = Boolean(
    !showBootIntro && authReady && ageProfileLoaded && !ageProfile
  );

  return (
    <ErrorBoundary>
      <div id="nexus-app-root" className="min-h-[100dvh] w-full overflow-x-hidden bg-slate-50 dark:bg-[#080d1a] text-slate-900 dark:text-slate-100 flex flex-col font-['Plus_Jakarta_Sans',sans-serif] transition-colors">
        {/* 1. The Entering App (fast boot overlay on first open; click logo anytime to replay) */}
        {showBootIntro && (
          <BootIntro onComplete={handleBootComplete} />
        )}

        {/* Live System Diagnostics & Debugger Panel */}
        {showDebugPanel && (
          <Suspense fallback={null}>
            <DebugPanel isOpen={showDebugPanel} onClose={() => setShowDebugPanel(false)} />
          </Suspense>
        )}

        {/* NeXuS Developer API Modal ("Get API from NeXuS") */}
        {showApiModal && (
          <Suspense fallback={null}>
            <NexusApiModal
              isOpen={showApiModal}
              onClose={() => setShowApiModal(false)}
              firebaseUser={firebaseUser}
            />
          </Suspense>
        )}

        {/* First-Time / Reopenable Age Verification Gate */}
        <FirstTimeAgeGateModal
          isOpen={showFirstTimeAgeGate || showAgeVerifyReopen}
          onComplete={(next) => {
            handleUpdateAgeProfile(next);
            setShowAgeVerifyReopen(false);
          }}
          onClose={showFirstTimeAgeGate ? undefined : () => setShowAgeVerifyReopen(false)}
        />

        {/* Parent Control & Time Guard Modal */}
        {ageProfile && (
          <ParentalControlModal
            isOpen={showParentalModal}
            onClose={() => setShowParentalModal(false)}
            profile={ageProfile}
            onUpdateProfile={handleUpdateAgeProfile}
          />
        )}

        {/* Automatic Self-Update Notification Toast */}
        {isUpdatingApp && (
          <div className="fixed top-3 left-1/2 -translate-x-1/2 z-[100] px-4 py-2 rounded-full bg-indigo-600 text-white text-xs font-extrabold shadow-2xl border border-cyan-300/60 flex items-center gap-2 whitespace-nowrap">
            <RefreshCw className="w-3.5 h-3.5 animate-spin text-cyan-200" />
            <span>Updating NeXuS to the latest version...</span>
          </div>
        )}

        {/* Top Global Navigation Bar: Cloud Active Sync & User Profile */}
        <header id="nexus-header" className="sticky top-0 z-40 bg-white/90 dark:bg-[#0d1322]/90 backdrop-blur-md border-b border-slate-200 dark:border-slate-800/80 px-2.5 sm:px-4 lg:px-8 py-2.5 sm:py-3.5 flex items-center justify-between gap-2 shadow-xl">
          <div className="flex items-center gap-2 sm:gap-3.5 min-w-0">
            <button
              onClick={() => setShowBootIntro(true)}
              title="Click to replay Entering App Boot Sequence"
              className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl overflow-hidden flex items-center justify-center shadow-lg shadow-indigo-500/25 border border-indigo-400/30 bg-[#0d1322] hover:border-cyan-400 transition-all cursor-pointer group shrink-0"
            >
              <img src="/pwa-192x192.png" alt="NeXuS Logo" className="w-full h-full object-cover group-hover:scale-105 transition-transform" />
            </button>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 sm:gap-2">
                <span className="font-extrabold text-lg sm:text-xl tracking-tight bg-gradient-to-r from-slate-900 via-indigo-900 to-indigo-600 dark:from-white dark:via-slate-100 dark:to-indigo-200 bg-clip-text text-transparent">
                  NeXuS
                </span>
                <button
                  onClick={() => setShowBootIntro(true)}
                  className={`px-1.5 sm:px-2 py-0.5 text-[9px] sm:text-[10px] font-mono font-semibold uppercase tracking-wider rounded-full transition-all flex items-center gap-1 whitespace-nowrap cursor-pointer ${
                    isOnline
                      ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30 hover:bg-emerald-500/20'
                      : 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/40'
                  }`}
                  title={isOnline ? 'System Operational (Click to replay Entering App sequence)' : 'Offline Mode Active (Cached workspace)'}
                >
                  {isOnline ? (
                    <>
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 dark:bg-emerald-400 animate-pulse" />
                      <span className="hidden xs:inline sm:inline">ONLINE</span>
                    </>
                  ) : (
                    <>
                      <WifiOff className="w-2.5 h-2.5" />
                      OFFLINE
                    </>
                  )}
                </button>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 font-medium hidden sm:block">
                Executive AI Workspace &amp; Context Engine
              </p>
            </div>
          </div>

          {/* 2. Cloud Active Sync, Age Guard & Get NeXuS API Controls */}
          <div className="flex items-center gap-1.5 sm:gap-2.5 max-w-full shrink-0">
            {/* Age Tier / Parent Control Badge */}
            {ageProfile && (
              <button
                type="button"
                onClick={() => setShowParentalModal(true)}
                title={
                  ageProfile.ageGroup === 'under18'
                    ? 'Under-18 Protected Mode · Click for Parent Controls'
                    : '18+ Unlimited Access · Click to manage'
                }
                className={`hidden sm:flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs font-semibold transition-all cursor-pointer ${
                  ageProfile.ageGroup === 'under18'
                    ? isYouthTimeLocked
                      ? 'bg-rose-500/15 border-rose-500/40 text-rose-300'
                      : 'bg-amber-500/15 border-amber-500/30 text-amber-300 hover:bg-amber-500/25'
                    : 'bg-slate-800/70 border-slate-700 text-emerald-300 hover:bg-slate-800'
                }`}
              >
                {ageProfile.ageGroup === 'under18' ? (
                  <>
                    {isYouthTimeLocked ? <Lock className="w-3.5 h-3.5" /> : <Clock className="w-3.5 h-3.5" />}
                    <span className="font-mono text-[11px]">
                      {inBedtimeLock ? 'Curfew' : formatCountdown(remainingSeconds)}
                    </span>
                  </>
                ) : (
                  <>
                    <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
                    <span className="hidden lg:inline">18+ Unlimited</span>
                  </>
                )}
              </button>
            )}

            <PWAInstallButton />

            {/* Mobile-friendly NeXuS Helper Quick Button (replaces overlapping floating orb on phones) */}
            <button
              type="button"
              onClick={() => window.dispatchEvent(new CustomEvent('nexus-open-helper'))}
              title="Open NeXuS Voice Helper"
              aria-label="Open NeXuS Voice Helper"
              className="flex md:hidden items-center justify-center min-w-[40px] min-h-[40px] rounded-xl bg-indigo-600/20 dark:bg-indigo-600/30 border border-indigo-400/50 text-indigo-700 dark:text-cyan-300 cursor-pointer shrink-0 active:scale-95"
            >
              <Bot className="w-4 h-4" />
            </button>

            {/* Light / Black Theme Switch (desktop header; mobile in More sheet) */}
            <button
              type="button"
              onClick={() => setThemeMode(m => (m === 'dark' ? 'light' : 'dark'))}
              title={themeMode === 'dark' ? 'Switch to Light Mode' : 'Switch to Black Dark Mode'}
              className="hidden md:flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800/70 hover:bg-slate-200 dark:hover:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold transition-all cursor-pointer shrink-0"
            >
              {themeMode === 'dark' ? <Sun className="w-3.5 h-3.5 text-amber-400" /> : <Moon className="w-3.5 h-3.5 text-indigo-600" />}
              <span className="hidden xl:inline">{themeMode === 'dark' ? 'Light' : 'Black'}</span>
            </button>

            {/* Global NeXuLa Hand Gesture Control Toggle */}
            <button
              type="button"
              onClick={() => setJarvisHudOpen(prev => !prev)}
              title="Toggle NeXuLa Hand Gesture Control (Move chats & control all NeXuS features by hand)"
              className={`flex items-center justify-center gap-1.5 min-w-[40px] min-h-[40px] md:min-w-0 md:min-h-0 px-2.5 py-1.5 rounded-xl md:rounded-lg border text-xs font-bold transition-all cursor-pointer whitespace-nowrap shrink-0 active:scale-95 ${
                jarvisHudOpen
                  ? 'bg-gradient-to-r from-cyan-600 to-indigo-600 border-cyan-400 text-white shadow-md shadow-cyan-500/25'
                  : 'bg-slate-100 dark:bg-slate-800/70 hover:bg-slate-200 dark:hover:bg-slate-800 border-slate-300 dark:border-slate-700 text-cyan-700 dark:text-cyan-300'
              }`}
            >
              <Hand className={`w-4 h-4 md:w-3.5 md:h-3.5 ${jarvisHudOpen ? 'text-cyan-200' : 'text-cyan-600 dark:text-cyan-400'}`} />
              <span className="hidden md:inline">NeXuLa Hand</span>
            </button>

            {/* Global Command Palette (Ctrl+K) Trigger (visible on phones too) */}
            <button
              type="button"
              id="open-command-palette-btn"
              onClick={() => setShowCommandPalette(true)}
              title="Open Command Palette (Ctrl+K / Cmd+K)"
              className="flex items-center justify-center gap-1.5 min-w-[40px] min-h-[40px] md:min-w-0 md:min-h-0 px-2.5 py-1.5 rounded-xl md:rounded-lg bg-slate-100 dark:bg-slate-800/70 hover:bg-slate-200 dark:hover:bg-slate-800 border border-amber-400/35 text-slate-800 dark:text-amber-200 text-xs font-bold transition-all cursor-pointer whitespace-nowrap shrink-0"
            >
              <Command className="w-3.5 h-3.5 text-amber-500 dark:text-amber-400" />
              <span className="hidden xl:inline font-mono text-[11px]">Ctrl+K</span>
            </button>

            {/* Subtle NeXuS Shield & Privacy Vault Indicator */}
            <button
              type="button"
              onClick={() => {
                setConfirmWipeStep(false);
                setShowPrivacyVaultModal(true);
              }}
              title={localOnlyPrivacy ? 'Local-Only Privacy Vault Active' : 'Protected by NeXuS Shield'}
              className={`hidden lg:flex items-center gap-1 px-2 py-1.5 rounded-lg border text-[11px] font-semibold transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                localOnlyPrivacy
                  ? 'bg-emerald-500/15 border-emerald-400/45 text-emerald-700 dark:text-emerald-300'
                  : 'bg-slate-100 dark:bg-slate-800/60 border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-emerald-400/40'
              }`}
            >
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-500" />
              <span className="hidden 2xl:inline">{localOnlyPrivacy ? 'Local Vault' : 'Shield'}</span>
            </button>

            {/* Get NeXuS API Button (desktop header; mobile in More sheet) */}
            <button
              id="get-nexus-api-btn"
              onClick={() => setShowApiModal(true)}
              title="Get a NeXuS API Key to connect external websites or apps"
              className="hidden md:flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-cyan-500/15 dark:bg-cyan-600/20 hover:bg-cyan-500/25 dark:hover:bg-cyan-600/30 border border-cyan-500/40 text-cyan-700 dark:text-cyan-200 text-xs font-bold transition-all cursor-pointer whitespace-nowrap shrink-0"
            >
              <Code2 className="w-3.5 h-3.5 text-cyan-600 dark:text-cyan-400" />
              <span className="hidden sm:inline">Get API</span>
            </button>

            <button
              onClick={() => setShowDebugPanel(true)}
              title="Open NeXuS Live Debugger & System Diagnostics"
              className="hidden md:flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800/70 hover:bg-slate-200 dark:hover:bg-slate-800 border border-slate-300 dark:border-slate-700 text-cyan-700 dark:text-cyan-300 text-xs font-semibold transition-all cursor-pointer whitespace-nowrap shrink-0"
            >
              <Bug className="w-3.5 h-3.5 text-cyan-600 dark:text-cyan-400" />
              <span className="hidden xl:inline">Debug</span>
            </button>

            {/* Cloud Active Sync Toggle (desktop header; mobile in More sheet) */}
            <button
              id="toggle-cloud-sync-btn"
              onClick={toggleCloudConnection}
              title={isCloudConnected ? 'Cloud Sync Online (Click to toggle offline mode)' : 'Offline Mode Active (Click to connect to cloud)'}
              className={`hidden md:flex items-center gap-2 px-3 py-1.5 rounded-lg border text-xs font-semibold transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                isCloudConnected
                  ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-500/20'
                  : 'bg-amber-500/10 border-amber-500/30 text-amber-700 dark:text-amber-400 hover:bg-amber-500/20'
              }`}
            >
              {isCloudConnected ? <Cloud className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" /> : <CloudOff className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />}
              <span className="hidden md:inline">{isCloudConnected ? 'Cloud Active' : 'Offline Cache'}</span>
            </button>

            {/* Manual Force Sync Button (desktop header; mobile in More sheet) */}
            <button
              id="trigger-sync-btn"
              onClick={triggerManualSync}
              disabled={isSyncing}
              className="hidden md:flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800/80 hover:bg-slate-200 dark:hover:bg-slate-700/80 border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-300 transition-all disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin text-indigo-500 dark:text-indigo-400' : 'text-slate-500 dark:text-slate-400'}`} />
              <span className="hidden sm:inline">{isSyncing ? 'Syncing...' : 'Sync'}</span>
            </button>

            {/* 3. Security & Auth Profile Button */}
            <button
              id="user-profile-btn"
              onClick={() => setActiveTab('security')}
              className={`flex items-center gap-2.5 p-1 md:pl-2 md:pr-3 md:py-1 min-w-[40px] min-h-[40px] md:min-w-0 md:min-h-0 justify-center rounded-xl border transition-all text-left shrink-0 cursor-pointer ${
                activeTab === 'security'
                  ? 'bg-indigo-600/15 dark:bg-indigo-600/20 border-indigo-500/50 text-slate-900 dark:text-white'
                  : 'bg-slate-100 dark:bg-slate-800/50 hover:bg-slate-200 dark:hover:bg-slate-800 border-slate-300 dark:border-slate-700/70'
              }`}
            >
              {firebaseUser?.photoURL ? (
                <img src={firebaseUser.photoURL} alt="Avatar" className="w-7 h-7 rounded-full border border-indigo-400" />
              ) : (
                <div className="w-7 h-7 rounded-full bg-gradient-to-tr from-indigo-600 to-purple-500 flex items-center justify-center font-bold text-xs text-white shadow">
                  {(firebaseUser?.displayName || user.name)?.[0]?.toUpperCase() || 'U'}
                </div>
              )}
              <div className="hidden lg:block">
                <div className="text-xs font-semibold text-slate-900 dark:text-slate-200 leading-tight">
                  {firebaseUser?.displayName || firebaseUser?.email || 'Guest Session'}
                </div>
                <div className="text-[10px] text-indigo-400 leading-tight flex items-center gap-1">
                  {!isSignedIn ? (
                    <span className="text-amber-400 flex items-center gap-0.5">
                      <ShieldAlert className="w-2.5 h-2.5" /> Sign In to Sync
                    </span>
                  ) : isVerified ? (
                    <span className="text-emerald-400 flex items-center gap-0.5">
                      <ShieldCheck className="w-2.5 h-2.5" /> Email Verified
                    </span>
                  ) : (
                    <span className="text-amber-400 flex items-center gap-0.5">
                      <ShieldAlert className="w-2.5 h-2.5" /> Unverified Email
                    </span>
                  )}
                </div>
              </div>
            </button>
          </div>
        </header>

        {/* Main Tab Navigation (Desktop / Tablet top bar; Phones use thumb-friendly bottom nav bar below) */}
        <nav id="nexus-tab-nav" className="hidden md:flex bg-slate-100/90 dark:bg-[#0b101e] border-b border-slate-200 dark:border-slate-800/80 px-4 lg:px-8 gap-2 overflow-x-auto no-scrollbar py-2">
          <button
            id="tab-ailab"
            onClick={() => setActiveTab('ailab')}
            className={`flex items-center gap-2 px-4 sm:px-5 py-2 rounded-xl text-xs sm:text-sm font-semibold transition-all whitespace-nowrap shrink-0 cursor-pointer ${
              activeTab === 'ailab'
                ? 'bg-indigo-600 text-white shadow-lg shadow-indigo-600/30'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 hover:bg-slate-200/70 dark:hover:bg-slate-800/40 border border-transparent'
            }`}
          >
            <Sparkles className="w-4 h-4 text-cyan-500 dark:text-cyan-300" />
            <span>NeXuS Omni Lab</span>
          </button>

          <button
            id="tab-live"
            onClick={() => setActiveTab('live')}
            className={`flex items-center gap-2 px-4 sm:px-5 py-2 rounded-xl text-xs sm:text-sm font-semibold transition-all whitespace-nowrap shrink-0 cursor-pointer ${
              activeTab === 'live'
                ? 'bg-gradient-to-r from-cyan-600 to-indigo-600 text-white shadow-lg shadow-cyan-600/25'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 hover:bg-slate-200/70 dark:hover:bg-slate-800/40 border border-transparent'
            }`}
          >
            <AudioLines className="w-4 h-4 text-cyan-500 dark:text-cyan-300" />
            <span>Talk Live</span>
          </button>

          <button
            id="tab-studio"
            onClick={() => setActiveTab('studio')}
            className={`flex items-center gap-2 px-4 sm:px-5 py-2 rounded-xl text-xs sm:text-sm font-semibold transition-all whitespace-nowrap shrink-0 cursor-pointer ${
              activeTab === 'studio'
                ? 'bg-gradient-to-r from-purple-600 to-indigo-600 text-white shadow-lg shadow-purple-600/25'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 hover:bg-slate-200/70 dark:hover:bg-slate-800/40 border border-transparent'
            }`}
          >
            <Clapperboard className="w-4 h-4 text-purple-500 dark:text-purple-300" />
            <span>Video &amp; Story Studio</span>
          </button>

          <button
            id="tab-music"
            onClick={() => setActiveTab('music')}
            className={`flex items-center gap-2 px-4 sm:px-5 py-2 rounded-xl text-xs sm:text-sm font-semibold transition-all whitespace-nowrap shrink-0 cursor-pointer ${
              activeTab === 'music'
                ? 'bg-gradient-to-r from-violet-600 to-amber-500 text-white shadow-lg shadow-violet-600/25'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 hover:bg-slate-200/70 dark:hover:bg-slate-800/40 border border-transparent'
            }`}
          >
            <Music className="w-4 h-4 text-violet-500 dark:text-amber-300" />
            <span>Music</span>
          </button>

          <button
            id="tab-bots"
            onClick={() => setActiveTab('bots')}
            className={`flex items-center gap-2 px-4 sm:px-5 py-2 rounded-xl text-xs sm:text-sm font-semibold transition-all whitespace-nowrap shrink-0 cursor-pointer ${
              activeTab === 'bots'
                ? 'bg-gradient-to-r from-amber-500 to-blue-600 text-white shadow-lg shadow-amber-500/25'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 hover:bg-slate-200/70 dark:hover:bg-slate-800/40 border border-transparent'
            }`}
          >
            <Bot className="w-4 h-4 text-amber-500 dark:text-amber-300" />
            <span>My Bots</span>
          </button>

          <button
            id="tab-build"
            onClick={() => setActiveTab('build')}
            className={`flex items-center gap-2 px-4 sm:px-5 py-2 rounded-xl text-xs sm:text-sm font-semibold transition-all whitespace-nowrap shrink-0 cursor-pointer ${
              activeTab === 'build'
                ? 'bg-gradient-to-r from-cyan-500 to-indigo-600 text-white shadow-lg shadow-cyan-500/25'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 hover:bg-slate-200/70 dark:hover:bg-slate-800/40 border border-transparent'
            }`}
          >
            <Hammer className="w-4 h-4 text-cyan-500 dark:text-cyan-300" />
            <span>Build</span>
          </button>

          <button
            id="tab-explore"
            onClick={() => setActiveTab('explore')}
            className={`flex items-center gap-2 px-4 sm:px-5 py-2 rounded-xl text-xs sm:text-sm font-semibold transition-all whitespace-nowrap shrink-0 cursor-pointer ${
              activeTab === 'explore'
                ? 'bg-gradient-to-r from-cyan-600 to-teal-600 text-white shadow-lg shadow-cyan-600/25'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 hover:bg-slate-200/70 dark:hover:bg-slate-800/40 border border-transparent'
            }`}
          >
            <Compass className="w-4 h-4 text-cyan-500 dark:text-cyan-300" />
            <span>Maps, Research &amp; Match</span>
          </button>

          <button
            id="tab-asi"
            onClick={() => setActiveTab('asi')}
            className={`flex items-center gap-2 px-4 sm:px-5 py-2 rounded-xl text-xs sm:text-sm font-semibold transition-all whitespace-nowrap shrink-0 cursor-pointer ${
              activeTab === 'asi'
                ? 'bg-gradient-to-r from-violet-600 to-fuchsia-600 text-white shadow-lg shadow-violet-600/25'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 hover:bg-slate-200/70 dark:hover:bg-slate-800/40 border border-transparent'
            }`}
          >
            <BrainCircuit className="w-4 h-4 text-violet-500 dark:text-fuchsia-300" />
            <span>ASI</span>
          </button>

          <button
            id="tab-games"
            onClick={() => setActiveTab('games')}
            className={`flex items-center gap-2 px-4 sm:px-5 py-2 rounded-xl text-xs sm:text-sm font-semibold transition-all whitespace-nowrap shrink-0 cursor-pointer ${
              activeTab === 'games'
                ? 'bg-gradient-to-r from-amber-500 to-rose-600 text-white shadow-lg shadow-amber-500/25'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 hover:bg-slate-200/70 dark:hover:bg-slate-800/40 border border-transparent'
            }`}
          >
            <Gamepad2 className="w-4 h-4 text-amber-500 dark:text-amber-300" />
            <span>Games</span>
          </button>

          <button
            id="tab-dev"
            onClick={() => setActiveTab('dev')}
            className={`flex items-center gap-2 px-4 sm:px-5 py-2 rounded-xl text-xs sm:text-sm font-semibold transition-all whitespace-nowrap shrink-0 cursor-pointer ${
              activeTab === 'dev'
                ? 'bg-gradient-to-r from-emerald-600 to-cyan-600 text-white shadow-lg shadow-emerald-600/25'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 hover:bg-slate-200/70 dark:hover:bg-slate-800/40 border border-transparent'
            }`}
          >
            <Terminal className="w-4 h-4 text-emerald-500 dark:text-emerald-300" />
            <span>APK &amp; Web Dev Portal</span>
          </button>

          <button
            id="tab-security"
            onClick={() => setActiveTab('security')}
            className={`flex items-center gap-2 px-4 sm:px-5 py-2 rounded-xl text-xs sm:text-sm font-semibold transition-all whitespace-nowrap shrink-0 cursor-pointer ${
              activeTab === 'security'
                ? 'bg-indigo-600 text-white shadow-lg shadow-indigo-600/30'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 hover:bg-slate-200/70 dark:hover:bg-slate-800/40 border border-transparent'
            }`}
          >
            <Shield className="w-4 h-4 text-emerald-500 dark:text-emerald-400" />
            <span>Security &amp; Auth</span>
          </button>
        </nav>

        {/* Sticky Google Maps Demo Quota Exceeded Warning Banner */}
        {mapsQuotaExceeded && (
          <div className="sticky top-0 z-50 bg-amber-500 text-slate-950 px-4 py-2 text-xs font-bold flex flex-wrap items-center justify-center gap-2 shadow-md">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>
              You&apos;ve reached the request limit for the free API key. To keep exploring with your own key, check out{' '}
              <a
                href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
                target="_blank"
                rel="noopener noreferrer"
                className="underline font-extrabold"
              >
                this guide on quota limits and using your own Google Cloud API key
              </a>
              .
            </span>
          </div>
        )}

        {/* Main Workspace Canvas (extra bottom padding on phones for fixed bottom navigation bar) */}
        <main className="flex-1 p-2 sm:p-4 lg:p-8 pb-[calc(5.2rem+env(safe-area-inset-bottom))] md:pb-8 max-w-7xl w-full mx-auto space-y-4 sm:space-y-6">
          {/* ======================= TAB 1: NEXUS OMNI LAB ======================= */}
          {activeTab === 'ailab' && (
            <div id="view-ailab" className="space-y-6">
              <AILab
                firebaseUser={firebaseUser}
                authReady={authReady}
                isCloudConnected={effectiveCloudConnected}
                syncTriggerCount={syncTriggerCount}
                onSyncComplete={handleSyncComplete}
                onOpenSecurity={() => setActiveTab('security')}
                ageProfile={ageProfile}
                isTimeLocked={isYouthTimeLocked}
                remainingSeconds={remainingSeconds}
                inBedtimeLock={inBedtimeLock}
                onOpenParentalControls={() => setShowParentalModal(true)}
                themeMode={themeMode}
                onChangeThemeMode={setThemeMode}
                jarvisHudOpen={jarvisHudOpen}
                onToggleJarvisHud={() => setJarvisHudOpen(prev => !prev)}
                onOpenBots={() => setActiveTab('bots')}
                onOpenMusic={() => setActiveTab('music')}
              />
            </div>
          )}

          {/* ======================= TAB 2: NEXUS LIVE VOICE ======================= */}
          {activeTab === 'live' && (
            <div id="view-live" className="space-y-6">
              <Suspense fallback={<TabLoadingFallback />}>
                <NexusLiveStudio
                  ageProfile={ageProfile}
                  isTimeLocked={isYouthTimeLocked}
                  onOpenParentalControls={() => setShowParentalModal(true)}
                  userId={firebaseUser?.uid || null}
                />
              </Suspense>
            </div>
          )}

          {/* ======================= TAB 3: VIDEO, IMAGE & LONG STORY STUDIO ======================= */}
          {activeTab === 'studio' && (
            <div id="view-studio" className="space-y-6">
              <Suspense fallback={<TabLoadingFallback />}>
                <MediaStoryStudio
                  ageProfile={ageProfile}
                  isTimeLocked={isYouthTimeLocked}
                  onOpenParentalControls={() => setShowParentalModal(true)}
                />
              </Suspense>
            </div>
          )}

          {/* ======================= TAB 3m: SUNO MUSIC STUDIO ======================= */}
          {activeTab === 'music' && (
            <div id="view-music" className="space-y-6">
              <Suspense fallback={<TabLoadingFallback />}>
                <SunoMusicTab />
              </Suspense>
            </div>
          )}

          {/* ======================= TAB 3n: NEXUS CUSTOM BOTS ======================= */}
          {activeTab === 'bots' && (
            <div id="view-bots" className="space-y-6">
              <Suspense fallback={<TabLoadingFallback />}>
                <NexusBotsTab onStartBotChat={() => setActiveTab('ailab')} />
              </Suspense>
            </div>
          )}

          {/* ======================= TAB 3a: NEXUS BUILD STUDIO ======================= */}
          {activeTab === 'build' && (
            <div id="view-build" className="space-y-6">
              <Suspense fallback={<TabLoadingFallback />}>
                <BuildStudioTab
                  onOpenTestScreen={() => {
                    try {
                      sessionStorage.setItem('nexus_dev_initial_tab', 'test');
                    } catch {
                      // ignore
                    }
                    setActiveTab('dev');
                  }}
                />
              </Suspense>
            </div>
          )}

          {/* ======================= TAB 3b: MAPS, DEEP RESEARCH & SMART SEARCH HUB ======================= */}
          {activeTab === 'explore' && (
            <div id="view-explore" className="space-y-6">
              <Suspense fallback={<TabLoadingFallback />}>
                <NexusIntelligenceHub />
              </Suspense>
            </div>
          )}

          {/* ======================= TAB 3c: ASI INTEREST-LOCKED CHAT ======================= */}
          {activeTab === 'asi' && (
            <div id="view-asi" className="space-y-6">
              <Suspense fallback={<TabLoadingFallback />}>
                <AsiInterestChat
                  userId={firebaseUser?.uid || null}
                  isTimeLocked={isYouthTimeLocked}
                  onOpenParentalControls={() => setShowParentalModal(true)}
                  safeMode={Boolean(ageProfile?.ageGroup === 'under18' && ageProfile?.safeModeEnabled)}
                />
              </Suspense>
            </div>
          )}

          {/* ======================= TAB 3d: NEXUS GAMES ARCADE ======================= */}
          {activeTab === 'games' && (
            <div id="view-games" className="space-y-6">
              <Suspense fallback={<TabLoadingFallback />}>
                <NexusGamesArcade onOpenHandControl={() => setJarvisHudOpen(true)} />
              </Suspense>
            </div>
          )}

          {/* ======================= TAB 4: APK / WEB DEVELOPER PORTAL & USB ADB ======================= */}
          {activeTab === 'dev' && (
            <div id="view-dev" className="space-y-6">
              <Suspense fallback={<TabLoadingFallback />}>
                <DevPortalStudio />
              </Suspense>
            </div>
          )}

          {/* ======================= TAB 5: EMAIL VERIFICATION, SECURITY & AUTH ======================= */}
          {activeTab === 'security' && (
            <div id="view-security" className="space-y-6">
              <Suspense fallback={<TabLoadingFallback />}>
                <SecurityAuth
                  user={user}
                  setUser={setUser}
                  isCloudConnected={effectiveCloudConnected}
                  onTriggerSync={triggerManualSync}
                  ageProfile={ageProfile}
                  onSaveAgeProfile={handleUpdateAgeProfile}
                />
              </Suspense>
            </div>
          )}
        </main>

        {/* Mobile Slide-Up "More" Menu Sheet (clean access to all secondary tabs & settings on phones) */}
        {mobileMoreOpen && (
          <div className="md:hidden fixed inset-0 z-50 flex flex-col justify-end">
            <div
              className="absolute inset-0 bg-slate-950/65 backdrop-blur-xs"
              onClick={() => setMobileMoreOpen(false)}
            />
            <div className="relative bg-white dark:bg-[#0d1425] border-t border-slate-200 dark:border-slate-700 rounded-t-3xl p-4 pb-[calc(1.25rem+env(safe-area-inset-bottom))] shadow-2xl space-y-4 max-h-[82dvh] overflow-y-auto">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-base font-extrabold text-slate-900 dark:text-white">All NeXuS Tools</h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">Tap any tool or setting</p>
                </div>
                <button
                  type="button"
                  onClick={() => setMobileMoreOpen(false)}
                  aria-label="Close menu"
                  className="min-w-[44px] min-h-[44px] rounded-xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-700 dark:text-slate-200 cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                {[
                  { id: 'music' as const, label: 'Music Studio', icon: <Music className="w-5 h-5 text-violet-400" />, active: activeTab === 'music' },
                  { id: 'bots' as const, label: 'My Bots', icon: <Bot className="w-5 h-5 text-amber-400" />, active: activeTab === 'bots' },
                  { id: 'build' as const, label: 'Build Studio', icon: <Hammer className="w-5 h-5 text-cyan-400" />, active: activeTab === 'build' },
                  { id: 'asi' as const, label: 'ASI Interest Chat', icon: <BrainCircuit className="w-5 h-5 text-fuchsia-400" />, active: activeTab === 'asi' },
                  { id: 'explore' as const, label: 'Maps & Research', icon: <Compass className="w-5 h-5 text-teal-400" />, active: activeTab === 'explore' },
                  { id: 'dev' as const, label: 'APK & Dev Portal', icon: <Terminal className="w-5 h-5 text-emerald-400" />, active: activeTab === 'dev' },
                  { id: 'security' as const, label: 'Security & Auth', icon: <Shield className="w-5 h-5 text-indigo-400" />, active: activeTab === 'security' },
                ].map(item => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setActiveTab(item.id);
                      setMobileMoreOpen(false);
                    }}
                    className={`min-h-[60px] p-3 rounded-2xl border flex items-center gap-2.5 text-left font-bold text-xs cursor-pointer active:scale-95 transition-transform ${
                      item.active
                        ? 'bg-indigo-600 text-white border-indigo-400'
                        : 'bg-slate-100 dark:bg-slate-900 text-slate-900 dark:text-slate-100 border-slate-200 dark:border-slate-800'
                    }`}
                  >
                    {item.icon}
                    <span>{item.label}</span>
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-2 gap-2.5 pt-2 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => {
                    setMobileMoreOpen(false);
                    setJarvisHudOpen(true);
                  }}
                  className="min-h-[48px] px-3 rounded-xl bg-cyan-500/15 border border-cyan-500/35 text-cyan-700 dark:text-cyan-200 text-xs font-bold flex items-center gap-2 cursor-pointer"
                >
                  <Hand className="w-4 h-4" />
                  <span>NeXuLa Hand</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMobileMoreOpen(false);
                    window.dispatchEvent(new CustomEvent('nexus-open-helper'));
                  }}
                  className="min-h-[48px] px-3 rounded-xl bg-indigo-500/15 border border-indigo-500/35 text-indigo-700 dark:text-indigo-200 text-xs font-bold flex items-center gap-2 cursor-pointer"
                >
                  <Bot className="w-4 h-4" />
                  <span>Voice Helper</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setThemeMode(m => (m === 'dark' ? 'light' : 'dark'));
                  }}
                  className="min-h-[48px] px-3 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 text-xs font-bold flex items-center gap-2 cursor-pointer"
                >
                  {themeMode === 'dark' ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4 text-indigo-500" />}
                  <span>{themeMode === 'dark' ? 'Light Mode' : 'Dark Mode'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    triggerManualSync();
                    setMobileMoreOpen(false);
                  }}
                  className="min-h-[48px] px-3 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 text-xs font-bold flex items-center gap-2 cursor-pointer"
                >
                  <RefreshCw className={`w-4 h-4 ${isSyncing ? 'animate-spin text-indigo-400' : ''}`} />
                  <span>{isSyncing ? 'Syncing...' : 'Sync Cloud'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMobileMoreOpen(false);
                    setShowApiModal(true);
                  }}
                  className="min-h-[48px] px-3 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 text-xs font-bold flex items-center gap-2 cursor-pointer"
                >
                  <Code2 className="w-4 h-4 text-cyan-500" />
                  <span>Get API Key</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMobileMoreOpen(false);
                    setShowDebugPanel(true);
                  }}
                  className="min-h-[48px] px-3 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 text-xs font-bold flex items-center gap-2 cursor-pointer"
                >
                  <Bug className="w-4 h-4 text-cyan-500" />
                  <span>Diagnostics</span>
                </button>
              </div>
              {/* Adaptive Mineral Theme Selector */}
              <div className="space-y-1.5 pt-2 border-t border-slate-200 dark:border-slate-800">
                <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Mineral Theme
                </p>
                <div className="grid grid-cols-2 gap-2">
                  {MINERAL_THEMES.map(t => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => handleSelectMineralTheme(t.id)}
                      className={`min-h-[42px] px-2.5 rounded-xl border text-xs font-bold flex items-center gap-2 cursor-pointer ${
                        mineralTheme === t.id
                          ? 'border-amber-400 bg-amber-500/10 text-slate-900 dark:text-white'
                          : 'border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-900 text-slate-700 dark:text-slate-300'
                      }`}
                    >
                      <span className={`w-3.5 h-3.5 rounded-full bg-gradient-to-tr ${t.swatchClass} shrink-0 border border-white/40`} />
                      <span className="truncate">{t.name}</span>
                    </button>
                  ))}
                </div>
              </div>

              <button
                type="button"
                onClick={() => {
                  setMobileMoreOpen(false);
                  setConfirmWipeStep(false);
                  setShowPrivacyVaultModal(true);
                }}
                className="w-full min-h-[44px] px-3 rounded-xl border border-emerald-500/35 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 text-xs font-bold flex items-center justify-center gap-2 cursor-pointer"
              >
                <ShieldCheck className="w-4 h-4" />
                <span>{localOnlyPrivacy ? 'Local-Only Privacy Vault (ON)' : 'Protected by NeXuS Shield'}</span>
              </button>

              <button
                type="button"
                onClick={toggleCloudConnection}
                className={`w-full min-h-[44px] px-3 rounded-xl border text-xs font-bold flex items-center justify-center gap-2 cursor-pointer ${
                  effectiveCloudConnected
                    ? 'bg-emerald-500/10 border-emerald-500/35 text-emerald-700 dark:text-emerald-300'
                    : 'bg-amber-500/10 border-amber-500/35 text-amber-700 dark:text-amber-300'
                }`}
              >
                {effectiveCloudConnected ? <Cloud className="w-4 h-4" /> : <CloudOff className="w-4 h-4" />}
                <span>{effectiveCloudConnected ? 'Cloud Sync Active (Tap for Offline)' : localOnlyPrivacy ? 'Local-Only Mode Active' : 'Offline Cache (Tap to Connect Cloud)'}</span>
              </button>
              {ageProfile && (
                <button
                  type="button"
                  onClick={() => {
                    setMobileMoreOpen(false);
                    setShowParentalModal(true);
                  }}
                  className="w-full min-h-[44px] px-3 rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-200 text-xs font-bold flex items-center justify-center gap-2 cursor-pointer"
                >
                  {ageProfile.ageGroup === 'under18' ? <Clock className="w-4 h-4 text-amber-400" /> : <ShieldCheck className="w-4 h-4 text-emerald-400" />}
                  <span>
                    {ageProfile.ageGroup === 'under18'
                      ? `Age Guard · ${inBedtimeLock ? 'Curfew' : formatCountdown(remainingSeconds)}`
                      : 'Age Mode: 18+ Unlimited'}
                  </span>
                </button>
              )}
            </div>
          </div>
        )}

        {/* Native Thumb-Friendly Mobile Bottom Navigation Bar */}
        <nav
          id="mobile-bottom-nav"
          aria-label="Mobile Navigation"
          className="md:hidden fixed bottom-0 inset-x-0 z-40 bg-white/95 dark:bg-[#0b101e]/95 backdrop-blur-lg border-t border-slate-200 dark:border-slate-800 px-1.5 pt-1.5 pb-[calc(0.35rem+env(safe-area-inset-bottom))] grid grid-cols-5 gap-1 shadow-[0_-8px_28px_rgba(0,0,0,0.28)]"
        >
          {[
            { id: 'ailab' as const, label: 'Chat', icon: <Sparkles className="w-5 h-5" /> },
            { id: 'live' as const, label: 'Live', icon: <AudioLines className="w-5 h-5" /> },
            { id: 'studio' as const, label: 'Studio', icon: <Clapperboard className="w-5 h-5" /> },
            { id: 'games' as const, label: 'Games', icon: <Gamepad2 className="w-5 h-5" /> },
          ].map(item => {
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setMobileMoreOpen(false);
                  setActiveTab(item.id);
                }}
                className={`min-h-[50px] rounded-xl flex flex-col items-center justify-center gap-0.5 text-[11px] font-bold transition-colors cursor-pointer active:scale-95 ${
                  isActive
                    ? 'bg-indigo-600/15 dark:bg-indigo-500/20 text-indigo-600 dark:text-cyan-300'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                {item.icon}
                <span>{item.label}</span>
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => setMobileMoreOpen(prev => !prev)}
            className={`min-h-[50px] rounded-xl flex flex-col items-center justify-center gap-0.5 text-[11px] font-bold transition-colors cursor-pointer active:scale-95 ${
              mobileMoreOpen || ['music', 'bots', 'build', 'asi', 'explore', 'dev', 'security'].includes(activeTab)
                ? 'bg-indigo-600/15 dark:bg-indigo-500/20 text-indigo-600 dark:text-cyan-300'
                : 'text-slate-500 dark:text-slate-400'
            }`}
          >
            <MoreHorizontal className="w-5 h-5" />
            <span>More</span>
          </button>
        </nav>

        {/* Global Floating Bixby-Style NeXuS System Helper (1-4 Wake Voices & All Permissions) */}
        <NexusHelperOverlay
          activeTab={activeTab}
          themeMode={themeMode}
          isCloudConnected={isCloudConnected}
          userId={firebaseUser?.uid || null}
          onNavigateTab={(tab: WorkspaceTabId, studioSubTab?: StudioSubTabId) => {
            if (tab === 'studio' && studioSubTab) {
              (window as any).__nexusPendingStudioSubTab = studioSubTab;
              window.dispatchEvent(new CustomEvent('nexus-studio-subtab', { detail: studioSubTab }));
            }
            setActiveTab(tab);
          }}
          onSetThemeMode={mode => setThemeMode(mode)}
          onToggleCloud={connect => {
            setIsCloudConnected(connect);
            if (connect) triggerManualSync();
          }}
          onTriggerSync={triggerManualSync}
          onOpenModal={modal => {
            if (modal === 'api') setShowApiModal(true);
            else if (modal === 'debug') setShowDebugPanel(true);
            else if (modal === 'parental' && ageProfile) setShowParentalModal(true);
          }}
        />

        {/* Global App-Wide NeXuLa Fullscreen HD Hand Control Camera */}
        {jarvisHudOpen && (
          <Suspense fallback={null}>
            <JarvisHandHud
              isOpen={jarvisHudOpen}
              onClose={() => setJarvisHudOpen(false)}
              activeTab={activeTab}
              themeMode={themeMode}
              movedCount={jarvisMovedCount}
              onNavigateTab={(tab: WorkspaceTabId, studioSubTab?: StudioSubTabId) => {
                if (tab === 'studio' && studioSubTab) {
                  (window as any).__nexusPendingStudioSubTab = studioSubTab;
                  window.dispatchEvent(new CustomEvent('nexus-studio-subtab', { detail: studioSubTab }));
                }
                setActiveTab(tab);
              }}
              onOpenHelper={() => window.dispatchEvent(new CustomEvent('nexus-open-helper'))}
              onToggleTheme={() => setThemeMode(m => (m === 'dark' ? 'light' : 'dark'))}
              onResetChats={() => window.dispatchEvent(new CustomEvent('nexus-jarvis-reset-chats'))}
            />
          </Suspense>
        )}

        {/* Global Ctrl+K Command Palette */}
        {showCommandPalette && (
          <Suspense fallback={null}>
            <NexusCommandPalette
              isOpen={showCommandPalette}
              onClose={() => setShowCommandPalette(false)}
              themeMode={themeMode}
              mineralTheme={mineralTheme}
              onSelectMineralTheme={handleSelectMineralTheme}
              onNavigateTab={tab => setActiveTab(tab)}
              onToggleTheme={() => setThemeMode(m => (m === 'dark' ? 'light' : 'dark'))}
              onToggleJarvis={() => setJarvisHudOpen(prev => !prev)}
              onOpenMemory={() => setShowMemoryPanel(true)}
              onOpenGallery={() => setShowGalleryDrawer(true)}
              onOpenMineralFace={() => setShowMineralFaceHud(prev => !prev)}
              onOpenApi={() => setShowApiModal(true)}
              onOpenDebug={() => setShowDebugPanel(true)}
              onReplayIntro={() => setShowBootIntro(true)}
              onClearChat={() => {
                setActiveTab('ailab');
                window.dispatchEvent(new CustomEvent('nexus-clear-active-chat'));
              }}
              onToggleVoice={() => {
                setActiveTab('ailab');
                window.dispatchEvent(new CustomEvent('nexus-toggle-voice-modal'));
              }}
              onExportNotes={() => {
                setActiveTab('ailab');
                window.dispatchEvent(new CustomEvent('nexus-export-active-chat'));
              }}
              onStartImageGen={() => {
                setActiveTab('ailab');
                window.dispatchEvent(new CustomEvent('nexus-open-image-mode'));
              }}
              onOpenPrivacyVault={() => {
                setConfirmWipeStep(false);
                setShowPrivacyVaultModal(true);
              }}
              onRunPrompt={prompt => {
                setActiveTab('ailab');
                (window as any).__nexusPendingChatPrompt = prompt;
                window.dispatchEvent(new CustomEvent('nexus-run-prompt', { detail: prompt }));
              }}
              onSetThinkingLevel={level => {
                setActiveTab('ailab');
                (window as any).__nexusPendingThinkingLevel = level;
                window.dispatchEvent(new CustomEvent('nexus-set-thinking-level', { detail: level }));
              }}
            />
          </Suspense>
        )}

        {/* Transparent NeXuS Shield & Local-Only Privacy Vault Modal */}
        {showPrivacyVaultModal && (
          <div
            className="fixed inset-0 z-[72] bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-4"
            onClick={() => setShowPrivacyVaultModal(false)}
          >
            <div
              role="dialog"
              aria-modal="true"
              aria-label="NeXuS Shield and Local-Only Privacy Vault"
              onClick={e => e.stopPropagation()}
              className="w-full max-w-md rounded-2xl bg-white dark:bg-[#0b1121] border border-emerald-500/35 shadow-2xl p-5 space-y-4"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-emerald-500/15 border border-emerald-400/35 flex items-center justify-center">
                    <ShieldCheck className="w-5 h-5 text-emerald-500" />
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                      Protected by NeXuS Shield
                    </h3>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Turnstile-ready proxy protection &amp; rate guard active
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setShowPrivacyVaultModal(false)}
                  aria-label="Close Privacy Vault"
                  className="p-1.5 rounded-lg text-slate-400 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Adaptive Mineral Themes Quick Switcher */}
              <div className="space-y-2 pt-2 border-t border-slate-200 dark:border-slate-800">
                <div className="text-xs font-bold text-slate-800 dark:text-slate-200">
                  Adaptive Mineral Theme
                </div>
                <div className="grid grid-cols-2 gap-2">
                  {MINERAL_THEMES.map(t => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => handleSelectMineralTheme(t.id)}
                      className={`px-3 py-2 rounded-xl border text-xs font-bold flex items-center gap-2 cursor-pointer transition-colors ${
                        mineralTheme === t.id
                          ? 'border-amber-400 bg-amber-500/10 text-slate-900 dark:text-white'
                          : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-slate-700 dark:text-slate-300'
                      }`}
                    >
                      <span className={`w-3.5 h-3.5 rounded-full bg-gradient-to-tr ${t.swatchClass} shrink-0 border border-white/40`} />
                      <span className="truncate">{t.name}</span>
                    </button>
                  ))}
                </div>
              </div>

              {/* Local-Only Privacy Vault Toggle */}
              <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-900/80 border border-slate-200 dark:border-slate-800 space-y-2">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <div className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                      <Lock className="w-3.5 h-3.5 text-emerald-500" />
                      Local-Only Privacy Vault
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Keep all chats, memories, and preferences strictly in this browser&apos;s localStorage.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleToggleLocalOnlyPrivacy(!localOnlyPrivacy)}
                    className={`px-3 py-1.5 rounded-lg text-[11px] font-bold border cursor-pointer shrink-0 transition-colors ${
                      localOnlyPrivacy
                        ? 'bg-emerald-600 border-emerald-400 text-white'
                        : 'bg-slate-200 dark:bg-slate-800 border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    {localOnlyPrivacy ? 'ON' : 'OFF'}
                  </button>
                </div>
              </div>

              {/* Inline 2-step Wipe Everything Confirmation */}
              <div className="pt-2 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
                {!confirmWipeStep ? (
                  <>
                    <span className="text-[11px] text-slate-500 dark:text-slate-400">
                      Clear all local NeXuS storage?
                    </span>
                    <button
                      type="button"
                      onClick={() => setConfirmWipeStep(true)}
                      className="px-3 py-1.5 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/40 text-rose-600 dark:text-rose-300 text-xs font-bold cursor-pointer"
                    >
                      Wipe Everything
                    </button>
                  </>
                ) : (
                  <div className="w-full flex items-center justify-between gap-2 p-2.5 rounded-xl bg-rose-500/15 border border-rose-500/40">
                    <span className="text-[11px] font-bold text-rose-700 dark:text-rose-200">
                      Erase all local chats &amp; prefs?
                    </span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setConfirmWipeStep(false)}
                        className="px-2.5 py-1 rounded-lg bg-slate-200 dark:bg-slate-800 text-[11px] font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        onClick={handleWipeLocalData}
                        className="px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-500 text-[11px] font-bold text-white cursor-pointer"
                      >
                        Confirm Wipe
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Encrypted Smart Memory Vault Drawer (AES-GCM 256-bit) */}
        {showMemoryPanel && (
          <Suspense fallback={null}>
            <SmartMemoryPanel
              isOpen={showMemoryPanel}
              onClose={() => setShowMemoryPanel(false)}
              uid={uid}
            />
          </Suspense>
        )}

        {/* FLUX.1 Style Presets & History Gallery Drawer */}
        {showGalleryDrawer && (
          <Suspense fallback={null}>
            <FluxGalleryDrawer
              isOpen={showGalleryDrawer}
              onClose={() => setShowGalleryDrawer(false)}
              onSendPresetPrompt={enhancedPrompt => {
                setActiveTab('ailab');
                (window as any).__nexusPendingFluxPrompt = enhancedPrompt;
                window.dispatchEvent(new CustomEvent('nexus-flux-preset-prompt', { detail: enhancedPrompt }));
              }}
            />
          </Suspense>
        )}

        {/* Sculpted Marble, Lapis Lazuli & Gold Mineral Face Emotion & Live Waveform HUD */}
        {showMineralFaceHud && (
          <Suspense fallback={null}>
            <MineralFaceHud
              isOpen={showMineralFaceHud}
              onClose={() => setShowMineralFaceHud(false)}
            />
          </Suspense>
        )}
      </div>
    </ErrorBoundary>
  );
}
