import { useState, useEffect, useCallback } from 'react';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform?: string }>;
}

interface RelatedApplication {
  platform?: string;
  url?: string;
  id?: string;
  version?: string;
}

const EVER_INSTALLED_KEY = 'nexus_pwa_ever_installed';
const DELETED_DETECTED_KEY = 'nexus_pwa_deleted_detected';

function readStorageFlag(key: string): boolean {
  try {
    return localStorage.getItem(key) === '1';
  } catch {
    return false;
  }
}

function writeStorageFlag(key: string, value: boolean): void {
  try {
    if (value) localStorage.setItem(key, '1');
    else localStorage.removeItem(key);
  } catch {
    // ignore storage errors
  }
}

function checkIsStandalone(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    (window.navigator as unknown as { standalone?: boolean }).standalone === true
  );
}

export function usePWAInstall() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isStandalone, setIsStandalone] = useState<boolean>(() => checkIsStandalone());
  const [isInstalledOnDevice, setIsInstalledOnDevice] = useState<boolean>(() => {
    if (checkIsStandalone()) return true;
    return readStorageFlag(EVER_INSTALLED_KEY);
  });
  const [wasAppDeleted, setWasAppDeleted] = useState<boolean>(() =>
    readStorageFlag(DELETED_DETECTED_KEY)
  );
  const [isIOS, setIsIOS] = useState(false);
  const [isAndroid, setIsAndroid] = useState(false);

  const checkInstalledRelatedApps = useCallback(async () => {
    if (typeof window === 'undefined') return;
    const standalone = checkIsStandalone();
    setIsStandalone(standalone);

    if (standalone) {
      writeStorageFlag(EVER_INSTALLED_KEY, true);
      writeStorageFlag(DELETED_DETECTED_KEY, false);
      setIsInstalledOnDevice(true);
      setWasAppDeleted(false);
      return;
    }

    const nav = window.navigator as Navigator & {
      getInstalledRelatedApps?: () => Promise<RelatedApplication[]>;
    };

    if (typeof nav.getInstalledRelatedApps === 'function') {
      try {
        const related = await nav.getInstalledRelatedApps();
        const present = Array.isArray(related) && related.length > 0;
        const wasEverInstalled = readStorageFlag(EVER_INSTALLED_KEY);

        if (present) {
          writeStorageFlag(EVER_INSTALLED_KEY, true);
          writeStorageFlag(DELETED_DETECTED_KEY, false);
          setIsInstalledOnDevice(true);
          setWasAppDeleted(false);
        } else {
          // App is NOT in OS/browser installed apps list right now.
          // If it was previously installed, mark it cleanly as deleted so Install button returns.
          setIsInstalledOnDevice(false);
          if (wasEverInstalled) {
            writeStorageFlag(EVER_INSTALLED_KEY, false);
            writeStorageFlag(DELETED_DETECTED_KEY, true);
            setWasAppDeleted(true);
          }
        }
      } catch {
        // If API rejects (e.g. insecure/iframe restriction), keep current prompt/storage fallback
      }
    }
  }, []);

  useEffect(() => {
    const ua = window.navigator.userAgent || '';
    const iosDevice = /iPad|iPhone|iPod/.test(ua) && !(window as unknown as { MSStream?: unknown }).MSStream;
    const androidDevice = /Android/i.test(ua);
    setIsIOS(iosDevice);
    setIsAndroid(androidDevice);

    void checkInstalledRelatedApps();

    const displayMedia = window.matchMedia('(display-mode: standalone)');
    const onDisplayChange = () => {
      void checkInstalledRelatedApps();
    };

    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
      // beforeinstallprompt only fires when the app is NOT currently installed
      setIsInstalledOnDevice(false);
      if (readStorageFlag(EVER_INSTALLED_KEY)) {
        writeStorageFlag(EVER_INSTALLED_KEY, false);
        writeStorageFlag(DELETED_DETECTED_KEY, true);
        setWasAppDeleted(true);
      }
    };

    const onAppInstalled = () => {
      writeStorageFlag(EVER_INSTALLED_KEY, true);
      writeStorageFlag(DELETED_DETECTED_KEY, false);
      setIsInstalledOnDevice(true);
      setWasAppDeleted(false);
      setDeferredPrompt(null);
    };

    const onFocusOrVisible = () => {
      if (document.visibilityState === 'visible') {
        void checkInstalledRelatedApps();
      }
    };

    displayMedia.addEventListener('change', onDisplayChange);
    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    window.addEventListener('appinstalled', onAppInstalled);
    window.addEventListener('focus', onFocusOrVisible);
    window.addEventListener('pageshow', onFocusOrVisible);
    document.addEventListener('visibilitychange', onFocusOrVisible);

    // Periodically re-check related installed apps while browsing on web so deleting the app is detected live
    const pollTimer = window.setInterval(() => {
      if (!checkIsStandalone() && document.visibilityState === 'visible') {
        void checkInstalledRelatedApps();
      }
    }, 4000);

    return () => {
      displayMedia.removeEventListener('change', onDisplayChange);
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
      window.removeEventListener('appinstalled', onAppInstalled);
      window.removeEventListener('focus', onFocusOrVisible);
      window.removeEventListener('pageshow', onFocusOrVisible);
      document.removeEventListener('visibilitychange', onFocusOrVisible);
      window.clearInterval(pollTimer);
    };
  }, [checkInstalledRelatedApps]);

  const installApp = useCallback(async (): Promise<'accepted' | 'dismissed' | 'unavailable'> => {
    if (!deferredPrompt) return 'unavailable';
    try {
      await deferredPrompt.prompt();
      const { outcome } = await deferredPrompt.userChoice;
      if (outcome === 'accepted') {
        writeStorageFlag(EVER_INSTALLED_KEY, true);
        writeStorageFlag(DELETED_DETECTED_KEY, false);
        setIsInstalledOnDevice(true);
        setWasAppDeleted(false);
        setDeferredPrompt(null);
        return 'accepted';
      }
      return 'dismissed';
    } catch {
      return 'unavailable';
    }
  }, [deferredPrompt]);

  const markAppDeletedManually = useCallback(() => {
    writeStorageFlag(EVER_INSTALLED_KEY, false);
    writeStorageFlag(DELETED_DETECTED_KEY, true);
    setIsInstalledOnDevice(false);
    setWasAppDeleted(true);
  }, []);

  return {
    isStandalone,
    isInstalledOnDevice,
    wasAppDeleted,
    hasNativePrompt: Boolean(deferredPrompt),
    isIOS,
    isAndroid,
    installApp,
    markAppDeletedManually,
    recheckInstalledState: checkInstalledRelatedApps,
  };
}
