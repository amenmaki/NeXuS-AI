import React, { useState } from 'react';
import {
  ShieldCheck,
  ShieldAlert,
  Clock,
  Lock,
  Unlock,
  Moon,
  Sparkles,
  CheckCircle2,
  AlertCircle,
  UserCheck,
  X
} from 'lucide-react';

import { Calendar } from 'lucide-react';

export interface AgeProfile {
  ageGroup: 'adult' | 'under18';
  birthYear?: number;
  dailyLimitMinutes: number;
  usedSecondsToday: number;
  usageDate: string;
  bonusMinutesToday: number;
  parentPinHash: string;
  bedtimeLockEnabled: boolean;
  bedtimeStartHour: number;
  bedtimeEndHour: number;
  safeModeEnabled: boolean;
}

export function getTodayIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export async function hashPin(pin: string): Promise<string> {
  const clean = pin.trim();
  if (!clean) return '';
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const encoded = new TextEncoder().encode(`nexus_parent_salt_v1:${clean}`);
    const digest = await crypto.subtle.digest('SHA-256', encoded);
    return Array.from(new Uint8Array(digest))
      .map(b => b.toString(16).padStart(2, '0'))
      .join('');
  }
  return `pin_${clean}`;
}

export function isInBedtimeWindow(profile: AgeProfile | null): boolean {
  if (!profile || profile.ageGroup !== 'under18' || !profile.bedtimeLockEnabled) return false;
  const hour = new Date().getHours();
  const start = profile.bedtimeStartHour;
  const end = profile.bedtimeEndHour;
  if (start === end) return false;
  if (start > end) {
    return hour >= start || hour < end;
  }
  return hour >= start && hour < end;
}

export function getRemainingSeconds(profile: AgeProfile | null): number {
  if (!profile || profile.ageGroup === 'adult') return Infinity;
  const today = getTodayIso();
  const used = profile.usageDate === today ? profile.usedSecondsToday : 0;
  const bonus = profile.usageDate === today ? profile.bonusMinutesToday : 0;
  const allowedSeconds = (profile.dailyLimitMinutes + bonus) * 60;
  return Math.max(0, allowedSeconds - used);
}

export function formatCountdown(totalSeconds: number): string {
  if (!Number.isFinite(totalSeconds)) return 'Unlimited';
  const mins = Math.floor(totalSeconds / 60);
  const secs = Math.floor(totalSeconds % 60);
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

interface FirstTimeAgeGateProps {
  isOpen: boolean;
  onComplete: (profile: AgeProfile) => void;
  onClose?: () => void;
}

export const FirstTimeAgeGateModal: React.FC<FirstTimeAgeGateProps> = ({ isOpen, onComplete, onClose }) => {
  const [selectedGroup, setSelectedGroup] = useState<'adult' | 'under18' | null>(null);
  const [birthYear, setBirthYear] = useState('');
  const [dailyLimit, setDailyLimit] = useState(30);
  const [parentPin, setParentPin] = useState('');
  const [bedtimeLock, setBedtimeLock] = useState(true);
  const [safeMode, setSafeMode] = useState(true);
  const [error, setError] = useState('');

  if (!isOpen) return null;

  const currentYear = new Date().getFullYear();

  const handleConfirm = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!selectedGroup) {
      setError('Please select whether you are 18+ or under 18.');
      return;
    }

    const parsedYear = Number(birthYear);
    if (!Number.isInteger(parsedYear) || parsedYear < 1920 || parsedYear > currentYear - 4) {
      setError(`Please enter a valid birth year (e.g. 1995 or ${currentYear - 14}).`);
      return;
    }

    const approxAge = currentYear - parsedYear;
    if (selectedGroup === 'adult' && approxAge < 18) {
      setError('This birth year is under 18. Please choose the Under-18 Protected Mode.');
      return;
    }

    if (selectedGroup === 'under18') {
      if (!/^\d{4,6}$/.test(parentPin.trim())) {
        setError('Parent/Guardian must set a 4 to 6-digit Parental Control PIN.');
        return;
      }
    }

    const pinHash = selectedGroup === 'under18' ? await hashPin(parentPin.trim()) : '';

    onComplete({
      ageGroup: selectedGroup,
      birthYear: parsedYear,
      dailyLimitMinutes: selectedGroup === 'adult' ? 1440 : dailyLimit,
      usedSecondsToday: 0,
      usageDate: getTodayIso(),
      bonusMinutesToday: 0,
      parentPinHash: pinHash,
      bedtimeLockEnabled: selectedGroup === 'under18' ? bedtimeLock : false,
      bedtimeStartHour: 22,
      bedtimeEndHour: 7,
      safeModeEnabled: selectedGroup === 'under18' ? safeMode : false,
    });
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-md flex items-center justify-center p-4">
      <div className="w-full max-w-lg bg-[#0d1426] border border-indigo-500/40 rounded-2xl shadow-2xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-800 bg-[#0a1020] flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-indigo-600/20 border border-indigo-500/40 flex items-center justify-center text-indigo-300 shrink-0">
              <UserCheck className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm sm:text-base font-bold text-white">
                {onClose ? 'Age Verification & Safe Mode' : 'First-Time Age Confirmation'}
              </h3>
              <p className="text-[11px] text-slate-400">
                {onClose
                  ? 'Verify 18+ unlimited access or enable Under-18 parent controls'
                  : 'Required once to set up unlimited access (18+) or Youth Time & Parent Controls'}
              </p>
            </div>
          </div>
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Close age verification"
              className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        <form onSubmit={handleConfirm} className="p-6 space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => {
                setSelectedGroup('adult');
                setError('');
              }}
              className={`p-4 rounded-xl border text-left transition-all cursor-pointer ${
                selectedGroup === 'adult'
                  ? 'bg-emerald-500/15 border-emerald-400/70 text-white shadow-md'
                  : 'bg-slate-900/70 border-slate-800 text-slate-300 hover:border-slate-700'
              }`}
            >
              <div className="flex items-center justify-between mb-1.5">
                <ShieldCheck className={`w-5 h-5 ${selectedGroup === 'adult' ? 'text-emerald-400' : 'text-slate-500'}`} />
                <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300">
                  Unlimited
                </span>
              </div>
              <div className="text-xs font-bold">18 or Older</div>
              <p className="text-[11px] text-slate-400 mt-1">
                Unlimited daily chat time & full NeXuS Omni features.
              </p>
            </button>

            <button
              type="button"
              onClick={() => {
                setSelectedGroup('under18');
                setError('');
              }}
              className={`p-4 rounded-xl border text-left transition-all cursor-pointer ${
                selectedGroup === 'under18'
                  ? 'bg-amber-500/15 border-amber-400/70 text-white shadow-md'
                  : 'bg-slate-900/70 border-slate-800 text-slate-300 hover:border-slate-700'
              }`}
            >
              <div className="flex items-center justify-between mb-1.5">
                <Clock className={`w-5 h-5 ${selectedGroup === 'under18' ? 'text-amber-400' : 'text-slate-500'}`} />
                <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded bg-amber-500/20 text-amber-300">
                  Parent Control
                </span>
              </div>
              <div className="text-xs font-bold">Under 18</div>
              <p className="text-[11px] text-slate-400 mt-1">
                Daily timer, bedtime curfew, safe AI filter & parent PIN lock.
              </p>
            </button>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-300 mb-1">
              Birth Year (Security Check)
            </label>
            <div className="relative">
              <Calendar className="w-4 h-4 text-slate-500 absolute left-3 top-2.5" />
              <input
                type="number"
                min={1920}
                max={currentYear - 4}
                value={birthYear}
                onChange={e => {
                  const val = e.target.value;
                  setBirthYear(val);
                  const yr = Number(val);
                  if (Number.isInteger(yr) && yr >= 1920 && yr <= currentYear - 4) {
                    setSelectedGroup(currentYear - yr >= 18 ? 'adult' : 'under18');
                  }
                }}
                placeholder={selectedGroup === 'under18' ? String(currentYear - 14) : '1998'}
                className="w-full bg-slate-900 border border-slate-700 rounded-xl pl-9 pr-3 py-2 text-xs text-white focus:outline-none focus:border-indigo-500"
                required
              />
            </div>
          </div>

          {selectedGroup === 'under18' && (
            <div className="p-4 rounded-xl bg-slate-900/80 border border-amber-500/30 space-y-3.5">
              <div className="flex items-center gap-2 text-xs font-bold text-amber-300">
                <Lock className="w-4 h-4" />
                <span>Parent / Guardian Setup</span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                    Daily Chat Limit
                  </label>
                  <select
                    value={dailyLimit}
                    onChange={e => setDailyLimit(Number(e.target.value))}
                    className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-xs text-white"
                  >
                    <option value={15}>15 mins / day</option>
                    <option value={30}>30 mins / day</option>
                    <option value={45}>45 mins / day</option>
                    <option value={60}>60 mins / day</option>
                    <option value={90}>90 mins / day</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                    Parent PIN (4–6 digits)
                  </label>
                  <input
                    type="password"
                    inputMode="numeric"
                    maxLength={6}
                    value={parentPin}
                    onChange={e => setParentPin(e.target.value.replace(/\D/g, ''))}
                    placeholder="e.g. 2468"
                    className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-xs text-white font-mono tracking-widest"
                    required
                  />
                </div>
              </div>

              <div className="flex flex-col sm:flex-row gap-2 pt-1">
                <label className="flex-1 flex items-center gap-2 text-[11px] text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={safeMode}
                    onChange={e => setSafeMode(e.target.checked)}
                    className="rounded border-slate-600"
                  />
                  <span>Youth Safe AI Guardrail</span>
                </label>
                <label className="flex-1 flex items-center gap-2 text-[11px] text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={bedtimeLock}
                    onChange={e => setBedtimeLock(e.target.checked)}
                    className="rounded border-slate-600"
                  />
                  <span>Bedtime Curfew (10pm–7am)</span>
                </label>
              </div>
            </div>
          )}

          {error && (
            <div className="p-3 rounded-xl bg-rose-500/15 border border-rose-500/30 text-xs text-rose-300 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <button
            type="submit"
            className="w-full py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-xs sm:text-sm shadow-lg shadow-indigo-600/30 transition-all cursor-pointer"
          >
            Confirm & Continue to NeXuS
          </button>
        </form>
      </div>
    </div>
  );
};

interface ParentalControlModalProps {
  isOpen: boolean;
  onClose: () => void;
  profile: AgeProfile;
  onUpdateProfile: (next: AgeProfile) => void;
}

export const ParentalControlModal: React.FC<ParentalControlModalProps> = ({
  isOpen,
  onClose,
  profile,
  onUpdateProfile,
}) => {
  const needsPin = profile.ageGroup === 'under18' && Boolean(profile.parentPinHash);
  const [pinEntry, setPinEntry] = useState('');
  const [unlocked, setUnlocked] = useState(!needsPin);
  const [pinError, setPinError] = useState('');
  const [newPin, setNewPin] = useState('');
  const [statusMsg, setStatusMsg] = useState('');

  if (!isOpen) return null;

  const remaining = getRemainingSeconds(profile);
  const inBedtime = isInBedtimeWindow(profile);

  const handleVerifyPin = async (e: React.FormEvent) => {
    e.preventDefault();
    setPinError('');
    const hashed = await hashPin(pinEntry);
    if (hashed === profile.parentPinHash) {
      setUnlocked(true);
      setPinEntry('');
    } else {
      setPinError('Incorrect Parent PIN.');
    }
  };

  const handleGrantBonus = (mins: number) => {
    const today = getTodayIso();
    const currentBonus = profile.usageDate === today ? profile.bonusMinutesToday : 0;
    onUpdateProfile({
      ...profile,
      usageDate: today,
      usedSecondsToday: profile.usageDate === today ? profile.usedSecondsToday : 0,
      bonusMinutesToday: Math.min(480, currentBonus + mins),
    });
    setStatusMsg(`Granted +${mins} minutes for today.`);
  };

  const handleSaveNewPin = async () => {
    if (!/^\d{4,6}$/.test(newPin.trim())) {
      setPinError('PIN must be 4–6 digits.');
      return;
    }
    const nextHash = await hashPin(newPin.trim());
    onUpdateProfile({
      ...profile,
      parentPinHash: nextHash,
    });
    setNewPin('');
    setStatusMsg('Parent PIN updated.');
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-[#0d1426] border border-slate-800 rounded-2xl shadow-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-800 bg-[#0a1020] flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center text-amber-300">
              {unlocked ? <Unlock className="w-4 h-4" /> : <Lock className="w-4 h-4" />}
            </div>
            <div>
              <h3 className="text-sm font-bold text-white">Parental Controls & Time Guard</h3>
              <p className="text-[11px] text-slate-400">
                {profile.ageGroup === 'adult'
                  ? '18+ Adult Verified (Unlimited)'
                  : `Under-18 Mode · ${formatCountdown(remaining)} left today`}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          {!unlocked ? (
            <form onSubmit={handleVerifyPin} className="space-y-3">
              <p className="text-xs text-slate-300">
                Enter your Parental Control PIN to unlock settings, grant bonus chat time, or change restrictions.
              </p>
              <input
                type="password"
                inputMode="numeric"
                maxLength={6}
                value={pinEntry}
                onChange={e => setPinEntry(e.target.value.replace(/\D/g, ''))}
                placeholder="Enter 4–6 digit PIN"
                className="w-full bg-slate-900 border border-slate-700 rounded-xl px-4 py-2.5 text-center text-sm tracking-widest font-mono text-white focus:outline-none focus:border-amber-400"
                autoFocus
                required
              />
              {pinError && <div className="text-xs text-rose-400">{pinError}</div>}
              <button
                type="submit"
                className="w-full py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs cursor-pointer"
              >
                Unlock Parent Controls
              </button>
            </form>
          ) : (
            <div className="space-y-4">
              {statusMsg && (
                <div className="p-2.5 rounded-lg bg-emerald-500/15 border border-emerald-500/30 text-xs text-emerald-300 flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>{statusMsg}</span>
                </div>
              )}

              {profile.ageGroup === 'under18' ? (
                <>
                  <div className="p-3.5 rounded-xl bg-slate-900 border border-slate-800 space-y-2.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-slate-400">Remaining Today</span>
                      <span className={`font-mono font-bold ${remaining === 0 ? 'text-rose-400' : 'text-cyan-300'}`}>
                        {formatCountdown(remaining)}
                      </span>
                    </div>
                    {inBedtime && (
                      <div className="text-[11px] text-amber-300 flex items-center gap-1.5">
                        <Moon className="w-3.5 h-3.5" />
                        <span>Bedtime Curfew is active ({profile.bedtimeStartHour}:00–{profile.bedtimeEndHour}:00).</span>
                      </div>
                    )}
                    <div className="flex gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => handleGrantBonus(15)}
                        className="flex-1 py-2 rounded-lg bg-indigo-600/20 hover:bg-indigo-600/30 border border-indigo-500/40 text-indigo-200 text-xs font-bold cursor-pointer"
                      >
                        +15 Min Bonus
                      </button>
                      <button
                        type="button"
                        onClick={() => handleGrantBonus(30)}
                        className="flex-1 py-2 rounded-lg bg-cyan-600/20 hover:bg-cyan-600/30 border border-cyan-500/40 text-cyan-200 text-xs font-bold cursor-pointer"
                      >
                        +30 Min Bonus
                      </button>
                    </div>
                  </div>

                  <div className="space-y-2">
                    <label className="block text-xs font-semibold text-slate-300">Daily Limit</label>
                    <select
                      value={profile.dailyLimitMinutes}
                      onChange={e =>
                        onUpdateProfile({
                          ...profile,
                          dailyLimitMinutes: Number(e.target.value),
                        })
                      }
                      className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white"
                    >
                      <option value={15}>15 minutes / day</option>
                      <option value={30}>30 minutes / day</option>
                      <option value={45}>45 minutes / day</option>
                      <option value={60}>60 minutes / day</option>
                      <option value={90}>90 minutes / day</option>
                      <option value={120}>120 minutes / day</option>
                    </select>
                  </div>

                  <div className="space-y-2">
                    <label className="flex items-center justify-between p-3 rounded-xl bg-slate-900 border border-slate-800 text-xs cursor-pointer">
                      <span className="text-slate-200 flex items-center gap-2">
                        <ShieldAlert className="w-4 h-4 text-emerald-400" />
                        Youth Safe AI Content Guardrail
                      </span>
                      <input
                        type="checkbox"
                        checked={profile.safeModeEnabled}
                        onChange={e =>
                          onUpdateProfile({ ...profile, safeModeEnabled: e.target.checked })
                        }
                      />
                    </label>

                    <label className="flex items-center justify-between p-3 rounded-xl bg-slate-900 border border-slate-800 text-xs cursor-pointer">
                      <span className="text-slate-200 flex items-center gap-2">
                        <Moon className="w-4 h-4 text-amber-400" />
                        Bedtime Curfew (22:00 – 07:00)
                      </span>
                      <input
                        type="checkbox"
                        checked={profile.bedtimeLockEnabled}
                        onChange={e =>
                          onUpdateProfile({ ...profile, bedtimeLockEnabled: e.target.checked })
                        }
                      />
                    </label>
                  </div>

                  <div className="flex gap-2">
                    <input
                      type="password"
                      inputMode="numeric"
                      maxLength={6}
                      value={newPin}
                      onChange={e => setNewPin(e.target.value.replace(/\D/g, ''))}
                      placeholder="New 4–6 digit PIN"
                      className="flex-1 bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white font-mono"
                    />
                    <button
                      type="button"
                      onClick={handleSaveNewPin}
                      className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold border border-slate-700 cursor-pointer"
                    >
                      Update PIN
                    </button>
                  </div>
                </>
              ) : (
                <div className="p-4 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-xs text-emerald-200 space-y-2">
                  <div className="font-bold flex items-center gap-1.5">
                    <Sparkles className="w-4 h-4 text-emerald-400" />
                    18+ Unlimited Access Active
                  </div>
                  <p className="text-slate-300">
                    No daily time limit or bedtime restrictions apply. You can switch to Under-18 Parent Control mode if handing this device to a minor.
                  </p>
                  <button
                    type="button"
                    onClick={async () => {
                      const defaultPin = await hashPin('1234');
                      onUpdateProfile({
                        ...profile,
                        ageGroup: 'under18',
                        dailyLimitMinutes: 30,
                        usedSecondsToday: 0,
                        usageDate: getTodayIso(),
                        bonusMinutesToday: 0,
                        parentPinHash: profile.parentPinHash || defaultPin,
                        safeModeEnabled: true,
                        bedtimeLockEnabled: true,
                      });
                      setStatusMsg('Switched to Under-18 Protected Mode (default PIN: 1234).');
                    }}
                    className="mt-1 px-3 py-1.5 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 border border-amber-500/40 text-amber-200 font-semibold cursor-pointer"
                  >
                    Enable Youth Mode (30m limit)
                  </button>
                </div>
              )}

              {profile.ageGroup === 'under18' && (
                <button
                  type="button"
                  onClick={() => {
                    onUpdateProfile({
                      ...profile,
                      ageGroup: 'adult',
                      dailyLimitMinutes: 1440,
                      safeModeEnabled: false,
                      bedtimeLockEnabled: false,
                    });
                    setStatusMsg('Upgraded account to 18+ Unlimited Access.');
                  }}
                  className="w-full py-2 rounded-xl bg-emerald-600/20 hover:bg-emerald-600/30 border border-emerald-500/40 text-emerald-200 text-xs font-bold cursor-pointer"
                >
                  Parent Override: Switch to 18+ Unlimited
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
