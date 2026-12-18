import React, { useState, useEffect, useCallback } from 'react';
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
  BrainCircuit
} from 'lucide-react';
import { INITIAL_USER } from './mockData';
import { UserAccount } from './types';
import { onIdTokenChanged, User as FirebaseUser } from 'firebase/auth';
import { doc, getDoc, setDoc, serverTimestamp } from 'firebase/firestore';
import { auth, db, OperationType, handleFirestoreError } from './firebase';
import AILab from './AILab';
import { BootIntro } from './components/BootIntro';
import { DebugPanel } from './components/DebugPanel';
import { SecurityAuth } from './components/SecurityAuth';
import { ErrorBoundary } from './components/ErrorBoundary';
import { NexusApiModal } from './components/NexusApiModal';
import { NexusLiveStudio } from './components/NexusLiveStudio';
import { MediaStoryStudio } from './components/MediaStoryStudio';
import { DevPortalStudio } from './components/DevPortalStudio';
import { NexusIntelligenceHub } from './components/NexusIntelligenceHub';
import { PWAInstallButton } from './components/PWAInstallButton';
import { NexusHelperOverlay, StudioSubTabId, WorkspaceTabId } from './components/NexusHelperOverlay';
import { JarvisHandHud } from './components/JarvisHandHud';
import { AsiInterestChat } from './components/AsiInterestChat';
import { useOnlineStatus } from './hooks/useOnlineStatus';
import {
  AgeProfile,
  FirstTimeAgeGateModal,
  ParentalControlModal,
  getTodayIso,
  getRemainingSeconds,
  isInBedtimeWindow,
  formatCountdown
} from './components/AgeGateParentalModal';

import nexusLogo from './assets/images/nexus_logo_1787223537274.jpg';

export default function App() {
  // Navigation: NeXuS Omni Lab, NeXuS Live Voice, Video & Story Studio, Maps/Research/Search, ASI Interest Chat, APK/Web Dev Portal, Security & Auth
  const [activeTab, setActiveTab] = useState<'ailab' | 'live' | 'studio' | 'explore' | 'asi' | 'dev' | 'security'>('ailab');
  const [themeMode, setThemeMode] = useState<'dark' | 'light'>(() => {
    try {
      return localStorage.getItem('nexus_theme_mode') === 'light' ? 'light' : 'dark';
    } catch {
      return 'dark';
    }
  });
  const isOnline = useOnlineStatus();
  const [showBootIntro, setShowBootIntro] = useState<boolean>(true);
  const [showDebugPanel, setShowDebugPanel] = useState<boolean>(false);
  const [showApiModal, setShowApiModal] = useState<boolean>(false);
  const [showParentalModal, setShowParentalModal] = useState<boolean>(false);
  const [jarvisHudOpen, setJarvisHudOpen] = useState<boolean>(false);
  const [jarvisMovedCount, setJarvisMovedCount] = useState<number>(0);
  const [mapsQuotaExceeded, setMapsQuotaExceeded] = useState<boolean>(false);

  useEffect(() => {
    const onMovedCount = (ev: Event) => {
      const count = Number((ev as CustomEvent<number>).detail ?? 0);
      setJarvisMovedCount(Number.isFinite(count) ? count : 0);
    };
    const onQuotaExceeded = () => setMapsQuotaExceeded(true);
    window.addEventListener('nexus-jarvis-moved-count', onMovedCount);
    window.addEventListener('gmp-quota-exceeded', onQuotaExceeded);
    return () => {
      window.removeEventListener('nexus-jarvis-moved-count', onMovedCount);
      window.removeEventListener('gmp-quota-exceeded', onQuotaExceeded);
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

      if (firebaseUser && firebaseUser.emailVerified && isCloudConnected && uid) {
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
  }, [authReady, firebaseUser, uid, isCloudConnected, ageStorageKey]);

  const persistAgeProfileToCloud = useCallback(
    async (profile: AgeProfile) => {
      localStorage.setItem(ageStorageKey, JSON.stringify(profile));
      if (!firebaseUser || !firebaseUser.emailVerified || !isCloudConnected || !uid) return;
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
    [ageStorageKey, firebaseUser, isCloudConnected, uid]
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
        {/* 1. The Entering App (5-Message Boot Sequence Overlay) */}
        {showBootIntro && (
          <BootIntro onComplete={() => setShowBootIntro(false)} />
        )}

        {/* Live System Diagnostics & Debugger Panel */}
        <DebugPanel isOpen={showDebugPanel} onClose={() => setShowDebugPanel(false)} />

        {/* NeXuS Developer API Modal ("Get API from NeXuS") */}
        <NexusApiModal
          isOpen={showApiModal}
          onClose={() => setShowApiModal(false)}
          firebaseUser={firebaseUser}
        />

        {/* First-Time Age Confirmation Gate */}
        <FirstTimeAgeGateModal
          isOpen={showFirstTimeAgeGate}
          onComplete={handleUpdateAgeProfile}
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

        {/* Top Global Navigation Bar: Cloud Active Sync & User Profile */}
        <header id="nexus-header" className="sticky top-0 z-40 bg-white/90 dark:bg-[#0d1322]/90 backdrop-blur-md border-b border-slate-200 dark:border-slate-800/80 px-2.5 sm:px-4 lg:px-8 py-2.5 sm:py-3.5 flex items-center justify-between gap-2 shadow-xl">
          <div className="flex items-center gap-2 sm:gap-3.5 min-w-0">
            <button
              onClick={() => setShowBootIntro(true)}
              title="Click to replay Entering App Boot Sequence"
              className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl overflow-hidden flex items-center justify-center shadow-lg shadow-indigo-500/25 border border-indigo-400/30 bg-[#0d1322] hover:border-cyan-400 transition-all cursor-pointer group shrink-0"
            >
              <img src={nexusLogo} alt="NeXuS Logo" className="w-full h-full object-cover group-hover:scale-105 transition-transform" />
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
          <div className="flex items-center gap-1.5 sm:gap-2.5 overflow-x-auto no-scrollbar max-w-full">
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
                className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs font-semibold transition-all cursor-pointer ${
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

            {/* Light / Black Theme Switch */}
            <button
              type="button"
              onClick={() => setThemeMode(m => (m === 'dark' ? 'light' : 'dark'))}
              title={themeMode === 'dark' ? 'Switch to Light Mode' : 'Switch to Black Dark Mode'}
              className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800/70 hover:bg-slate-200 dark:hover:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold transition-all cursor-pointer shrink-0"
            >
              {themeMode === 'dark' ? <Sun className="w-3.5 h-3.5 text-amber-400" /> : <Moon className="w-3.5 h-3.5 text-indigo-600" />}
              <span className="hidden xl:inline">{themeMode === 'dark' ? 'Light' : 'Black'}</span>
            </button>

            {/* Global NeXuLa Hand Gesture Control Toggle */}
            <button
              type="button"
              onClick={() => setJarvisHudOpen(prev => !prev)}
              title="Toggle NeXuLa Hand Gesture Control (Move chats & control all NeXuS features by hand)"
              className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs font-bold transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                jarvisHudOpen
                  ? 'bg-gradient-to-r from-cyan-600 to-indigo-600 border-cyan-400 text-white shadow-md shadow-cyan-500/25'
                  : 'bg-slate-100 dark:bg-slate-800/70 hover:bg-slate-200 dark:hover:bg-slate-800 border-slate-300 dark:border-slate-700 text-cyan-700 dark:text-cyan-300'
              }`}
            >
              <Hand className={`w-3.5 h-3.5 ${jarvisHudOpen ? 'text-cyan-200' : 'text-cyan-600 dark:text-cyan-400'}`} />
              <span className="hidden md:inline">NeXuLa Hand</span>
            </button>

            {/* Get NeXuS API Button */}
            <button
              id="get-nexus-api-btn"
              onClick={() => setShowApiModal(true)}
              title="Get a NeXuS API Key to connect external websites or apps"
              className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-cyan-500/15 dark:bg-cyan-600/20 hover:bg-cyan-500/25 dark:hover:bg-cyan-600/30 border border-cyan-500/40 text-cyan-700 dark:text-cyan-200 text-xs font-bold transition-all cursor-pointer whitespace-nowrap shrink-0"
            >
              <Code2 className="w-3.5 h-3.5 text-cyan-600 dark:text-cyan-400" />
              <span className="hidden sm:inline">Get API</span>
            </button>

            <button
              onClick={() => setShowDebugPanel(true)}
              title="Open NeXuS Live Debugger & System Diagnostics"
              className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800/70 hover:bg-slate-200 dark:hover:bg-slate-800 border border-slate-300 dark:border-slate-700 text-cyan-700 dark:text-cyan-300 text-xs font-semibold transition-all cursor-pointer whitespace-nowrap shrink-0"
            >
              <Bug className="w-3.5 h-3.5 text-cyan-600 dark:text-cyan-400" />
              <span className="hidden xl:inline">Debug</span>
            </button>

            {/* Cloud Active Sync Toggle */}
            <button
              id="toggle-cloud-sync-btn"
              onClick={toggleCloudConnection}
              title={isCloudConnected ? 'Cloud Sync Online (Click to toggle offline mode)' : 'Offline Mode Active (Click to connect to cloud)'}
              className={`flex items-center gap-2 px-3 py-1.5 rounded-lg border text-xs font-semibold transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                isCloudConnected
                  ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-500/20'
                  : 'bg-amber-500/10 border-amber-500/30 text-amber-700 dark:text-amber-400 hover:bg-amber-500/20'
              }`}
            >
              {isCloudConnected ? <Cloud className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" /> : <CloudOff className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />}
              <span className="hidden md:inline">{isCloudConnected ? 'Cloud Active' : 'Offline Cache'}</span>
            </button>

            {/* Manual Force Sync Button */}
            <button
              id="trigger-sync-btn"
              onClick={triggerManualSync}
              disabled={isSyncing}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800/80 hover:bg-slate-200 dark:hover:bg-slate-700/80 border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-300 transition-all disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin text-indigo-500 dark:text-indigo-400' : 'text-slate-500 dark:text-slate-400'}`} />
              <span className="hidden sm:inline">{isSyncing ? 'Syncing...' : 'Sync'}</span>
            </button>

            {/* 3. Security & Auth Profile Button */}
            <button
              id="user-profile-btn"
              onClick={() => setActiveTab('security')}
              className={`flex items-center gap-2.5 pl-2 pr-3 py-1 rounded-xl border transition-all text-left shrink-0 cursor-pointer ${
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

        {/* Main Tab Navigation: Chat, NeXuS Live, Video & Story Studio, APK/Web Dev Portal, Security & Auth */}
        <nav id="nexus-tab-nav" className="bg-slate-100/90 dark:bg-[#0b101e] border-b border-slate-200 dark:border-slate-800/80 px-2.5 sm:px-4 lg:px-8 flex gap-1.5 sm:gap-2 overflow-x-auto no-scrollbar py-2">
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
            <span>Video, Voice &amp; Music Studio</span>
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

        {/* Main Workspace Canvas */}
        <main className="flex-1 p-2 sm:p-4 lg:p-8 max-w-7xl w-full mx-auto space-y-4 sm:space-y-6">
          {/* ======================= TAB 1: NEXUS OMNI LAB ======================= */}
          {activeTab === 'ailab' && (
            <div id="view-ailab" className="space-y-6">
              <AILab
                firebaseUser={firebaseUser}
                authReady={authReady}
                isCloudConnected={isCloudConnected}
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
              />
            </div>
          )}

          {/* ======================= TAB 2: NEXUS LIVE VOICE ======================= */}
          {activeTab === 'live' && (
            <div id="view-live" className="space-y-6">
              <NexusLiveStudio
                ageProfile={ageProfile}
                isTimeLocked={isYouthTimeLocked}
                onOpenParentalControls={() => setShowParentalModal(true)}
                userId={firebaseUser?.uid || null}
              />
            </div>
          )}

          {/* ======================= TAB 3: VIDEO, IMAGE & LONG STORY STUDIO ======================= */}
          {activeTab === 'studio' && (
            <div id="view-studio" className="space-y-6">
              <MediaStoryStudio
                ageProfile={ageProfile}
                isTimeLocked={isYouthTimeLocked}
                onOpenParentalControls={() => setShowParentalModal(true)}
              />
            </div>
          )}

          {/* ======================= TAB 3b: MAPS, DEEP RESEARCH & SMART SEARCH HUB ======================= */}
          {activeTab === 'explore' && (
            <div id="view-explore" className="space-y-6">
              <NexusIntelligenceHub />
            </div>
          )}

          {/* ======================= TAB 3c: ASI INTEREST-LOCKED CHAT ======================= */}
          {activeTab === 'asi' && (
            <div id="view-asi" className="space-y-6">
              <AsiInterestChat
                userId={firebaseUser?.uid || null}
                isTimeLocked={isYouthTimeLocked}
                onOpenParentalControls={() => setShowParentalModal(true)}
                safeMode={Boolean(ageProfile?.ageGroup === 'under18' && ageProfile?.safeModeEnabled)}
              />
            </div>
          )}

          {/* ======================= TAB 4: APK / WEB DEVELOPER PORTAL & USB ADB ======================= */}
          {activeTab === 'dev' && (
            <div id="view-dev" className="space-y-6">
              <DevPortalStudio />
            </div>
          )}

          {/* ======================= TAB 5: EMAIL VERIFICATION, SECURITY & AUTH ======================= */}
          {activeTab === 'security' && (
            <div id="view-security" className="space-y-6">
              <SecurityAuth
                user={user}
                setUser={setUser}
                isCloudConnected={isCloudConnected}
                onTriggerSync={triggerManualSync}
                ageProfile={ageProfile}
                onSaveAgeProfile={handleUpdateAgeProfile}
              />
            </div>
          )}
        </main>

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

        {/* Global App-Wide NeXuLa Hand Control HUD */}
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
      </div>
    </ErrorBoundary>
  );
}
