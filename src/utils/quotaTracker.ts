export interface DailyQuotaState {
  date: string;
  imagesUsed: number;
  dailyImageSoftCap: number;
  requestsToday: number;
}

const QUOTA_KEY = 'nexus_daily_quota_v1';
export const DEFAULT_DAILY_IMAGE_CAP = 25;

function todayKey(): string {
  return new Date().toISOString().slice(0, 10);
}

export function loadDailyQuota(): DailyQuotaState {
  const today = todayKey();
  try {
    const raw = localStorage.getItem(QUOTA_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && parsed.date === today) {
        return {
          date: today,
          imagesUsed: Math.max(0, Number(parsed.imagesUsed || 0)),
          dailyImageSoftCap: Math.max(5, Number(parsed.dailyImageSoftCap || DEFAULT_DAILY_IMAGE_CAP)),
          requestsToday: Math.max(0, Number(parsed.requestsToday || 0)),
        };
      }
    }
  } catch {
    // ignore storage errors
  }
  return {
    date: today,
    imagesUsed: 0,
    dailyImageSoftCap: DEFAULT_DAILY_IMAGE_CAP,
    requestsToday: 0,
  };
}

function saveDailyQuota(state: DailyQuotaState) {
  try {
    localStorage.setItem(QUOTA_KEY, JSON.stringify(state));
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('nexus-quota-updated', { detail: state }));
    }
  } catch {
    // ignore
  }
}

export function incrementImageUsage(): DailyQuotaState {
  const curr = loadDailyQuota();
  const next = {
    ...curr,
    imagesUsed: curr.imagesUsed + 1,
    requestsToday: curr.requestsToday + 1,
  };
  saveDailyQuota(next);
  return next;
}

export function incrementTextUsage(): DailyQuotaState {
  const curr = loadDailyQuota();
  const next = {
    ...curr,
    requestsToday: curr.requestsToday + 1,
  };
  saveDailyQuota(next);
  return next;
}

export function isImageQuotaReached(): boolean {
  const curr = loadDailyQuota();
  return curr.imagesUsed >= curr.dailyImageSoftCap;
}
