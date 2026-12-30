const WEEKLY_INTERVAL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days (every week)
const LAST_WEEKLY_CHECK_KEY = 'nexus_weekly_last_update_check';
const NEXT_WEEKLY_CHECK_KEY = 'nexus_weekly_next_update_at';
const KNOWN_BUILD_ID_KEY = 'nexus_weekly_known_build_id';
const RELOAD_COOLDOWN_KEY = 'nexus_auto_update_last_reload_ts';
const RELOAD_COOLDOWN_MS = 20_000;
const HEARTBEAT_CHECK_MS = 30 * 60 * 1000; // wake check every 30 min to see if 7-day cycle elapsed

let initialBuildId: string | null = null;
let reloadScheduled = false;

export interface WeeklyUpdateStatus {
  lastCheckedAt: number | null;
  nextScheduledAt: number;
  intervalDays: number;
  buildId: string | null;
}

function readNum(key: string): number | null {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    const n = Number(raw);
    return Number.isFinite(n) && n > 0 ? n : null;
  } catch {
    return null;
  }
}

function writeStr(key: string, val: string): void {
  try {
    localStorage.setItem(key, val);
  } catch {
    // ignore storage restrictions
  }
}

export function getWeeklyUpdateStatus(): WeeklyUpdateStatus {
  const lastCheckedAt = readNum(LAST_WEEKLY_CHECK_KEY);
  const storedNext = readNum(NEXT_WEEKLY_CHECK_KEY);
  const now = Date.now();
  const nextScheduledAt =
    storedNext && storedNext > now - WEEKLY_INTERVAL_MS
      ? storedNext
      : (lastCheckedAt ?? now) + WEEKLY_INTERVAL_MS;

  let buildId: string | null = initialBuildId;
  try {
    buildId = buildId || localStorage.getItem(KNOWN_BUILD_ID_KEY);
  } catch {
    // ignore
  }

  return {
    lastCheckedAt,
    nextScheduledAt,
    intervalDays: 7,
    buildId,
  };
}

function isWeeklyUpdateDue(): boolean {
  const lastCheckedAt = readNum(LAST_WEEKLY_CHECK_KEY);
  if (!lastCheckedAt) return true;
  return Date.now() - lastCheckedAt >= WEEKLY_INTERVAL_MS;
}

function markWeeklyCheckDone(buildId?: string): void {
  const now = Date.now();
  writeStr(LAST_WEEKLY_CHECK_KEY, String(now));
  writeStr(NEXT_WEEKLY_CHECK_KEY, String(now + WEEKLY_INTERVAL_MS));
  if (buildId) {
    writeStr(KNOWN_BUILD_ID_KEY, buildId);
  }
  window.dispatchEvent(
    new CustomEvent('nexus-update-status', { detail: getWeeklyUpdateStatus() })
  );
}

function canAutoReload(): boolean {
  try {
    const last = Number(sessionStorage.getItem(RELOAD_COOLDOWN_KEY) || 0);
    return Date.now() - last > RELOAD_COOLDOWN_MS;
  } catch {
    return true;
  }
}

function triggerCleanReload(): void {
  if (reloadScheduled || !canAutoReload()) return;
  reloadScheduled = true;
  try {
    sessionStorage.setItem(RELOAD_COOLDOWN_KEY, String(Date.now()));
  } catch {
    // ignore storage errors
  }

  window.dispatchEvent(new CustomEvent('nexus-updating'));

  const finishReload = () => {
    window.setTimeout(() => {
      window.location.reload();
    }, 350);
  };

  if ('caches' in window) {
    caches
      .keys()
      .then(keys => Promise.all(keys.map(k => caches.delete(k))))
      .catch(() => {})
      .finally(finishReload);
  } else {
    finishReload();
  }
}

async function checkServerVersion(
  swReg: ServiceWorkerRegistration | null,
  force = false
): Promise<{ updated: boolean; buildId: string | null }> {
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return { updated: false, buildId: initialBuildId };
  }
  if (!force && !isWeeklyUpdateDue()) {
    return { updated: false, buildId: initialBuildId };
  }

  try {
    const res = await fetch('/api/app-version', {
      cache: 'no-store',
      headers: { 'Cache-Control': 'no-cache' },
    });
    if (!res.ok) return { updated: false, buildId: initialBuildId };
    const data = await res.json();
    const serverBuildId = typeof data?.buildId === 'string' ? data.buildId : '';
    if (!serverBuildId) return { updated: false, buildId: initialBuildId };

    let storedBuildId: string | null = null;
    try {
      storedBuildId = localStorage.getItem(KNOWN_BUILD_ID_KEY);
    } catch {
      storedBuildId = null;
    }

    if (!initialBuildId) {
      initialBuildId = storedBuildId || serverBuildId;
    }

    const hasNewBuild = Boolean(
      (storedBuildId && storedBuildId !== serverBuildId) ||
        (initialBuildId && initialBuildId !== serverBuildId)
    );

    markWeeklyCheckDone(serverBuildId);

    if (hasNewBuild) {
      initialBuildId = serverBuildId;
      if (swReg) {
        await swReg.update().catch(() => {});
        if (swReg.waiting) {
          swReg.waiting.postMessage({ type: 'SKIP_WAITING' });
        }
      }
      triggerCleanReload();
      return { updated: true, buildId: serverBuildId };
    }

    return { updated: false, buildId: serverBuildId };
  } catch {
    return { updated: false, buildId: initialBuildId };
  }
}

let activeSwReg: ServiceWorkerRegistration | null = null;

export async function forceCheckNexusUpdate(): Promise<{
  updated: boolean;
  buildId: string | null;
  status: WeeklyUpdateStatus;
}> {
  if (activeSwReg) {
    await activeSwReg.update().catch(() => {});
  }
  const result = await checkServerVersion(activeSwReg, true);
  return { ...result, status: getWeeklyUpdateStatus() };
}

export function initNexusAutoUpdate(): void {
  if (typeof window === 'undefined') return;

  const checkIfDue = () => {
    if (document.visibilityState === 'hidden') return;
    if (!isWeeklyUpdateDue()) return;
    if (activeSwReg) {
      void activeSwReg.update().catch(() => {});
    }
    void checkServerVersion(activeSwReg, false);
  };

  if ('serviceWorker' in navigator) {
    const hadControllerAtBoot = Boolean(navigator.serviceWorker.controller);

    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (hadControllerAtBoot) {
        triggerCleanReload();
      }
    });

    window.addEventListener('load', () => {
      navigator.serviceWorker
        .register('/sw.js', { scope: '/', updateViaCache: 'none' })
        .then(reg => {
          activeSwReg = reg;
          if (reg.waiting && isWeeklyUpdateDue()) {
            reg.waiting.postMessage({ type: 'SKIP_WAITING' });
          }

          reg.addEventListener('updatefound', () => {
            const nextWorker = reg.installing;
            if (!nextWorker) return;
            nextWorker.addEventListener('statechange', () => {
              if (nextWorker.state === 'installed' && navigator.serviceWorker.controller) {
                if (isWeeklyUpdateDue()) {
                  nextWorker.postMessage({ type: 'SKIP_WAITING' });
                }
              }
            });
          });

          void checkServerVersion(reg, false);
        })
        .catch(() => {
          void checkServerVersion(null, false);
        });
    });
  } else {
    window.addEventListener('load', () => {
      void checkServerVersion(null, false);
    });
  }

  // Re-check periodically whether the 7-day weekly window has arrived
  window.setInterval(checkIfDue, HEARTBEAT_CHECK_MS);
  window.addEventListener('focus', checkIfDue);
  window.addEventListener('online', checkIfDue);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') checkIfDue();
  });

  // Ensure initial next-update timestamp is initialized for display
  if (!readNum(NEXT_WEEKLY_CHECK_KEY)) {
    const base = readNum(LAST_WEEKLY_CHECK_KEY) ?? Date.now();
    writeStr(NEXT_WEEKLY_CHECK_KEY, String(base + WEEKLY_INTERVAL_MS));
  }
}
