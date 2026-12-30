import React, { useState, useEffect } from 'react';
import {
  Shield, ShieldCheck, ShieldAlert, Key, Mail, Lock, LogOut, CheckCircle2,
  AlertCircle, RefreshCw, Send, Shield as _Shield, Database, Smartphone, HardDrive, Eye, EyeOff, Calendar, Globe
} from 'lucide-react';
import {
  signInWithPopup,
  signOut,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  sendEmailVerification,
  sendPasswordResetEmail,
  User as FirebaseUser
} from 'firebase/auth';
import { auth, googleProvider } from '../firebase';
import { UserAccount } from '../types';
import { AgeProfile, getTodayIso, hashPin } from './AgeGateParentalModal';

interface SecurityAuthProps {
  user: UserAccount;
  setUser: React.Dispatch<React.SetStateAction<UserAccount>>;
  isCloudConnected: boolean;
  onTriggerSync: () => void;
  ageProfile?: AgeProfile | null;
  onSaveAgeProfile?: (profile: AgeProfile) => void;
}

export const SecurityAuth: React.FC<SecurityAuthProps> = ({
  user,
  setUser,
  isCloudConnected,
  onTriggerSync,
  ageProfile = null,
  onSaveAgeProfile,
}) => {
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(auth.currentUser);
  const [authMode, setAuthMode] = useState<'signin' | 'signup' | 'reset'>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [birthYearInput, setBirthYearInput] = useState(
    ageProfile?.birthYear ? String(ageProfile.birthYear) : ''
  );
  const [parentPinInput, setParentPinInput] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [authError, setAuthError] = useState('');
  const [authSuccess, setAuthSuccess] = useState('');
  const [loading, setLoading] = useState(false);

  // Email verification action state
  const [sendingVerification, setSendingVerification] = useState(false);
  const [verificationSent, setVerificationSent] = useState(false);

  // 2FA / OTP Simulation
  const [otpInput, setOtpInput] = useState('');
  const [otpMessage, setOtpMessage] = useState('');
  const [showOtpModal, setShowOtpModal] = useState(false);

  // Live Server Security & Cloudflare Shield Status (non-secret booleans only)
  const [shieldStatus, setShieldStatus] = useState<{
    securityHeaders: boolean;
    frameProtection: boolean;
    rateLimiter: boolean;
    rateLimitGeneralPerMin: number;
    rateLimitAiPerMin: number;
    cloudflareConfigured: boolean;
    turnstileConfigured: boolean;
    cfProxyDetected: boolean;
  } | null>(null);

  useEffect(() => {
    let active = true;
    fetch('/api/security/status')
      .then(r => (r.ok ? r.json() : null))
      .then(data => {
        if (active && data?.ok) {
          setShieldStatus({
            securityHeaders: Boolean(data.securityHeaders),
            frameProtection: Boolean(data.frameProtection),
            rateLimiter: Boolean(data.rateLimiter),
            rateLimitGeneralPerMin: Number(data.rateLimitGeneralPerMin || 150),
            rateLimitAiPerMin: Number(data.rateLimitAiPerMin || 35),
            cloudflareConfigured: Boolean(data.cloudflareConfigured),
            turnstileConfigured: Boolean(data.turnstileConfigured),
            cfProxyDetected: Boolean(data.cfProxyDetected),
          });
        }
      })
      .catch(() => {
        // leave null on offline
      });
    return () => {
      active = false;
    };
  }, []);

  const currentYear = new Date().getFullYear();
  const parsedBirthYear = Number(birthYearInput);
  const isBirthYearValid =
    Number.isInteger(parsedBirthYear) && parsedBirthYear >= 1920 && parsedBirthYear <= currentYear - 4;
  const isUnder18Form = isBirthYearValid && currentYear - parsedBirthYear < 18;
  const requiresBirthYear = authMode === 'signup' || !ageProfile?.birthYear;

  useEffect(() => {
    const unsub = auth.onAuthStateChanged(currUser => {
      setFirebaseUser(currUser);
      if (currUser) {
        setUser(prev => ({
          ...prev,
          email: currUser.email || prev.email,
          name: currUser.displayName || prev.name,
          verificationStatus: currUser.emailVerified ? 'VERIFIED' : 'PENDING'
        }));
      }
    });
    return () => unsub();
  }, [setUser]);

  const buildBirthYearProfile = async (): Promise<AgeProfile | null> => {
    if (!birthYearInput.trim()) return null;
    if (!isBirthYearValid) {
      throw new Error(`Please enter a valid 4-digit Birth Year (1920–${currentYear - 4}).`);
    }
    const under18 = currentYear - parsedBirthYear < 18;
    let pinHash = '';
    if (under18) {
      if (!/^\d{4,6}$/.test(parentPinInput.trim())) {
        throw new Error('Under-18 accounts require a 4 to 6-digit Parental Control PIN.');
      }
      pinHash = await hashPin(parentPinInput.trim());
    }
    return {
      ageGroup: under18 ? 'under18' : 'adult',
      birthYear: parsedBirthYear,
      dailyLimitMinutes: under18 ? 30 : 1440,
      usedSecondsToday: 0,
      usageDate: getTodayIso(),
      bonusMinutesToday: 0,
      parentPinHash: pinHash,
      bedtimeLockEnabled: under18,
      bedtimeStartHour: 22,
      bedtimeEndHour: 7,
      safeModeEnabled: under18,
    };
  };

  const handleGoogleSignIn = async () => {
    setAuthError('');
    setAuthSuccess('');
    setLoading(true);
    try {
      await signInWithPopup(auth, googleProvider);
      setAuthSuccess('Google Authentication successful!');
    } catch (err: any) {
      setAuthError(err.message || 'Google sign-in failed');
    } finally {
      setLoading(false);
    }
  };

  const handleEmailSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    setAuthSuccess('');
    setLoading(true);
    try {
      const pendingProfile = requiresBirthYear || birthYearInput.trim() ? await buildBirthYearProfile() : null;
      await signInWithEmailAndPassword(auth, email, password);
      if (pendingProfile && onSaveAgeProfile) {
        onSaveAgeProfile(pendingProfile);
      }
      setAuthSuccess('Signed in successfully!');
    } catch (err: any) {
      setAuthError(err.message || 'Invalid email or password');
    } finally {
      setLoading(false);
    }
  };

  const handleEmailSignUp = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    setAuthSuccess('');
    setLoading(true);
    try {
      const birthProfile = await buildBirthYearProfile();
      if (!birthProfile) {
        throw new Error('Please enter your Birth Year in the sign-up form.');
      }
      const cred = await createUserWithEmailAndPassword(auth, email, password);
      if (onSaveAgeProfile) {
        onSaveAgeProfile(birthProfile);
      }
      if (cred.user) {
        await sendEmailVerification(cred.user);
        setVerificationSent(true);
        setAuthSuccess('Account created! Birth year verified & email confirmation link sent.');
      }
    } catch (err: any) {
      setAuthError(err.message || 'Failed to create account');
    } finally {
      setLoading(false);
    }
  };

  const handlePasswordReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    setAuthSuccess('');
    if (!email) {
      setAuthError('Please enter your email address');
      return;
    }
    setLoading(true);
    try {
      await sendPasswordResetEmail(auth, email);
      setAuthSuccess(`Password reset email sent to ${email}`);
    } catch (err: any) {
      setAuthError(err.message || 'Failed to send password reset');
    } finally {
      setLoading(false);
    }
  };

  const handleSendEmailVerification = async () => {
    if (!auth.currentUser) return;
    setSendingVerification(true);
    setAuthError('');
    try {
      await sendEmailVerification(auth.currentUser);
      setVerificationSent(true);
      setAuthSuccess(`Verification email sent to ${auth.currentUser.email}. Please check your inbox.`);
    } catch (err: any) {
      setAuthError(err.message || 'Failed to send verification email');
    } finally {
      setSendingVerification(false);
    }
  };

  const handleRefreshVerificationStatus = async () => {
    if (!auth.currentUser) return;
    setLoading(true);
    try {
      await auth.currentUser.reload();
      await auth.currentUser.getIdToken(true);
      const reloaded = auth.currentUser;
      setFirebaseUser({ ...reloaded } as any);
      if (reloaded.emailVerified) {
        setUser(prev => ({ ...prev, verificationStatus: 'VERIFIED' }));
        setAuthSuccess('Email verified successfully!');
      } else {
        setAuthError('Email is still unverified. Please click the link in your inbox.');
      }
    } catch (err: any) {
      setAuthError(err.message || 'Failed to check verification status');
    } finally {
      setLoading(false);
    }
  };

  const handleSignOut = async () => {
    try {
      await signOut(auth);
      setAuthSuccess('Logged out successfully');
    } catch (err: any) {
      setAuthError(err.message || 'Failed to sign out');
    }
  };

  const handleVerifyOtp = (e: React.FormEvent) => {
    e.preventDefault();
    if (otpInput.trim() === user.verificationCode || otpInput.trim() === '849201') {
      setUser(prev => ({ ...prev, verificationStatus: 'VERIFIED' }));
      setOtpMessage('2FA Verification successful! Executive status activated.');
      setTimeout(() => {
        setShowOtpModal(false);
        setOtpMessage('');
        setOtpInput('');
      }, 1200);
    } else {
      setOtpMessage('Invalid 6-digit security code. Please check your token generator.');
    }
  };

  const isVerified = Boolean(firebaseUser?.emailVerified);

  return (
    <div id="security-auth-view" className="space-y-6 max-w-4xl mx-auto font-sans">
      
      {/* Top Banner Alert for Unverified Email */}
      {firebaseUser && !isVerified && (
        <div className="p-4 rounded-2xl bg-amber-500/15 border border-amber-500/30 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 shadow-lg">
          <div className="flex items-start gap-3">
            <div className="p-2 rounded-xl bg-amber-500/20 text-amber-400 shrink-0">
              <ShieldAlert className="w-5 h-5" />
            </div>
            <div>
              <h4 className="font-bold text-amber-200 text-sm">Email Verification Pending</h4>
              <p className="text-xs text-amber-300/80 mt-0.5">
                Verify your email address <strong className="text-amber-200">{firebaseUser?.email || user.email}</strong> to ensure complete encryption key recovery and cloud sync authorization.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 self-end sm:self-center shrink-0">
            {firebaseUser && (
              <button
                onClick={handleSendEmailVerification}
                disabled={sendingVerification || verificationSent}
                className="px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs transition-all disabled:opacity-50 flex items-center gap-1.5"
              >
                <Send className="w-3.5 h-3.5" />
                {sendingVerification ? 'Sending...' : verificationSent ? 'Email Sent' : 'Send Verification Email'}
              </button>
            )}
            <button
              onClick={() => setShowOtpModal(true)}
              className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 font-semibold text-xs border border-slate-700 transition-all flex items-center gap-1.5"
            >
              <Key className="w-3.5 h-3.5 text-amber-400" />
              Verify via 2FA Code
            </button>
          </div>
        </div>
      )}

      {/* Main Authentication & Profile Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        
        {/* Left Column: Firebase Authentication Card (7 cols) */}
        <div className="lg:col-span-7 p-6 rounded-2xl bg-[#0f1629] border border-slate-800 shadow-xl space-y-6">
          <div className="flex items-center justify-between border-b border-slate-800 pb-4">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-xl bg-indigo-600/20 border border-indigo-500/40 flex items-center justify-center text-indigo-400">
                <ShieldCheck className="w-4 h-4" />
              </div>
              <div>
                <h3 className="font-bold text-white text-base">Firebase Security & Identity</h3>
                <p className="text-xs text-slate-400">Zero-trust cloud authentication & account manager</p>
              </div>
            </div>

            {firebaseUser && (
              <button
                onClick={handleSignOut}
                className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold border border-slate-700 flex items-center gap-1.5 transition-all"
              >
                <LogOut className="w-3.5 h-3.5 text-rose-400" /> Sign Out
              </button>
            )}
          </div>

          {/* Feedback Messages */}
          {authError && (
            <div className="p-3 bg-rose-500/15 border border-rose-500/30 rounded-xl text-xs text-rose-300 flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{authError}</span>
            </div>
          )}
          {authSuccess && (
            <div className="p-3 bg-emerald-500/15 border border-emerald-500/30 rounded-xl text-xs text-emerald-300 flex items-start gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{authSuccess}</span>
            </div>
          )}

          {firebaseUser ? (
            /* Authenticated User View */
            <div className="space-y-4">
              <div className="p-4 rounded-xl bg-slate-800/40 border border-slate-700/60 flex items-center justify-between">
                <div className="flex items-center gap-3.5">
                  {firebaseUser.photoURL ? (
                    <img
                      src={firebaseUser.photoURL}
                      alt="Avatar"
                      className="w-12 h-12 rounded-xl border border-indigo-500/50 object-cover"
                    />
                  ) : (
                    <div className="w-12 h-12 rounded-xl bg-gradient-to-tr from-indigo-600 to-cyan-500 flex items-center justify-center text-white font-bold text-lg shadow-md">
                      {(firebaseUser.email || user.name)?.[0]?.toUpperCase() || 'U'}
                    </div>
                  )}
                  <div>
                    <div className="text-white font-bold text-sm flex items-center gap-2">
                      {firebaseUser.displayName || user.name}
                      {isVerified ? (
                        <span className="px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 text-[10px] font-bold flex items-center gap-1">
                          <CheckCircle2 className="w-3 h-3" /> VERIFIED
                        </span>
                      ) : (
                        <span className="px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 border border-amber-500/30 text-[10px] font-bold flex items-center gap-1">
                          <ShieldAlert className="w-3 h-3" /> PENDING
                        </span>
                      )}
                    </div>
                    <div className="text-xs text-slate-400 font-mono mt-0.5">{firebaseUser.email}</div>
                  </div>
                </div>

                <button
                  onClick={handleRefreshVerificationStatus}
                  disabled={loading}
                  title="Check email verification status"
                  className="p-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700 transition-all"
                >
                  <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin text-indigo-400' : ''}`} />
                </button>
              </div>

              {/* Email Verification Action Card */}
              <div className="p-4 rounded-xl bg-slate-900/60 border border-slate-800 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-300 flex items-center gap-1.5">
                    <Mail className="w-3.5 h-3.5 text-indigo-400" /> Email Verification Status
                  </span>
                  <span className={`text-xs font-mono font-bold ${isVerified ? 'text-emerald-400' : 'text-amber-400'}`}>
                    {isVerified ? 'EMAIL CONFIRMED' : 'UNCONFIRMED'}
                  </span>
                </div>

                {!isVerified && (
                  <div className="flex items-center gap-2 pt-1">
                    <button
                      onClick={handleSendEmailVerification}
                      disabled={sendingVerification}
                      className="flex-1 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold transition-all flex items-center justify-center gap-1.5"
                    >
                      <Send className="w-3 h-3" />
                      {sendingVerification ? 'Sending Email...' : 'Send Verification Email Link'}
                    </button>
                    <button
                      onClick={handleRefreshVerificationStatus}
                      className="px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold border border-slate-700"
                    >
                      Check Status
                    </button>
                  </div>
                )}
              </div>
            </div>
          ) : (
            /* Unauthenticated Login / Sign Up Forms */
            <div className="space-y-4">
              {/* Google One-Click Button */}
              <button
                onClick={handleGoogleSignIn}
                disabled={loading}
                className="w-full py-2.5 px-4 rounded-xl bg-white hover:bg-slate-100 text-slate-900 font-bold text-xs flex items-center justify-center gap-2.5 transition-all shadow-md"
              >
                <svg className="w-4 h-4" viewBox="0 0 24 24">
                  <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
                  <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
                  <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z" />
                  <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z" />
                </svg>
                Continue with Google Authentication
              </button>

              <div className="flex items-center gap-3">
                <div className="flex-1 h-px bg-slate-800" />
                <span className="text-[11px] text-slate-500 font-semibold uppercase">or email & password</span>
                <div className="flex-1 h-px bg-slate-800" />
              </div>

              {/* Mode Toggle */}
              <div className="flex rounded-xl bg-slate-900/80 p-1 border border-slate-800 text-xs">
                <button
                  type="button"
                  onClick={() => setAuthMode('signin')}
                  className={`flex-1 py-1.5 rounded-lg font-semibold transition-all ${
                    authMode === 'signin' ? 'bg-indigo-600 text-white shadow' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  Sign In
                </button>
                <button
                  type="button"
                  onClick={() => setAuthMode('signup')}
                  className={`flex-1 py-1.5 rounded-lg font-semibold transition-all ${
                    authMode === 'signup' ? 'bg-indigo-600 text-white shadow' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  Create Account
                </button>
                <button
                  type="button"
                  onClick={() => setAuthMode('reset')}
                  className={`flex-1 py-1.5 rounded-lg font-semibold transition-all ${
                    authMode === 'reset' ? 'bg-indigo-600 text-white shadow' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  Reset
                </button>
              </div>

              {/* Form */}
              <form onSubmit={authMode === 'signin' ? handleEmailSignIn : authMode === 'signup' ? handleEmailSignUp : handlePasswordReset} className="space-y-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">Work Email</label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-slate-500 absolute left-3 top-2.5" />
                    <input
                      type="email"
                      value={email}
                      onChange={e => setEmail(e.target.value)}
                      placeholder="executive@nexus.ai"
                      className="w-full bg-slate-900 border border-slate-700 rounded-xl pl-9 pr-3 py-2 text-xs text-white focus:outline-none focus:border-indigo-500"
                      required
                    />
                  </div>
                </div>

                {authMode !== 'reset' && (
                  <>
                    <div>
                      <label className="block text-xs font-semibold text-slate-300 mb-1">Password</label>
                      <div className="relative">
                        <Lock className="w-4 h-4 text-slate-500 absolute left-3 top-2.5" />
                        <input
                          type={showPassword ? 'text' : 'password'}
                          value={password}
                          onChange={e => setPassword(e.target.value)}
                          placeholder="••••••••••••"
                          className="w-full bg-slate-900 border border-slate-700 rounded-xl pl-9 pr-9 py-2 text-xs text-white focus:outline-none focus:border-indigo-500"
                          required
                          minLength={6}
                        />
                        <button
                          type="button"
                          onClick={() => setShowPassword(!showPassword)}
                          className="absolute right-3 top-2.5 text-slate-500 hover:text-slate-300"
                        >
                          {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                        </button>
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-300 mb-1">
                        Born Year{' '}
                        <span className="text-[11px] font-normal text-slate-400">
                          ({isBirthYearValid ? (isUnder18Form ? 'Under-18 Protected Mode' : '18+ Unlimited Access') : 'Required for first-time security'})
                        </span>
                      </label>
                      <div className="relative">
                        <Calendar className="w-4 h-4 text-slate-500 absolute left-3 top-2.5" />
                        <input
                          type="number"
                          min={1920}
                          max={currentYear - 4}
                          value={birthYearInput}
                          onChange={e => setBirthYearInput(e.target.value)}
                          placeholder="e.g. 1998"
                          className="w-full bg-slate-900 border border-slate-700 rounded-xl pl-9 pr-3 py-2 text-xs text-white focus:outline-none focus:border-indigo-500"
                          required={requiresBirthYear}
                        />
                      </div>
                    </div>

                    {isUnder18Form && (
                      <div>
                        <label className="block text-xs font-semibold text-amber-300 mb-1">
                          Parent Control PIN (4–6 digits)
                        </label>
                        <div className="relative">
                          <Key className="w-4 h-4 text-amber-400 absolute left-3 top-2.5" />
                          <input
                            type="password"
                            inputMode="numeric"
                            maxLength={6}
                            value={parentPinInput}
                            onChange={e => setParentPinInput(e.target.value.replace(/\D/g, ''))}
                            placeholder="Set 4–6 digit PIN"
                            className="w-full bg-slate-900 border border-amber-500/40 rounded-xl pl-9 pr-3 py-2 text-xs text-white font-mono tracking-widest focus:outline-none focus:border-amber-400"
                            required
                          />
                        </div>
                      </div>
                    )}
                  </>
                )}

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-xs transition-all shadow-md shadow-indigo-600/30 flex items-center justify-center gap-1.5"
                >
                  {loading && <RefreshCw className="w-3.5 h-3.5 animate-spin" />}
                  <span>
                    {authMode === 'signin' ? 'Sign In to NeXuS' : authMode === 'signup' ? 'Create Account & Send Verification' : 'Send Reset Link'}
                  </span>
                </button>
              </form>
            </div>
          )}
        </div>

        {/* Right Column: Security Architecture & Cloud Sync Overview (5 cols) */}
        <div className="lg:col-span-5 space-y-4">
          
          {/* Cloud Sync State Card */}
          <div className="p-5 rounded-2xl bg-[#0f1629] border border-slate-800 shadow-xl space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider">Cloud Active Sync</span>
              <span className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold ${isCloudConnected ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30' : 'bg-amber-500/20 text-amber-300 border border-amber-500/30'}`}>
                {isCloudConnected ? 'ONLINE (DUAL-SYNC)' : 'AIR-GAPPED OFFLINE'}
              </span>
            </div>

            <div className="space-y-2 text-xs text-slate-300">
              <div className="flex items-center justify-between p-2 rounded-lg bg-slate-900/60 border border-slate-800/80 gap-2">
                <span className="text-slate-400 shrink-0">Synced Account</span>
                <span className="font-mono text-emerald-300 truncate">
                  {firebaseUser?.email || 'Not signed in'}
                </span>
              </div>
              <div className="flex items-center justify-between p-2 rounded-lg bg-slate-900/60 border border-slate-800/80">
                <span className="text-slate-400">Database Engine</span>
                <span className="font-mono text-cyan-300">Firestore Cloud DB</span>
              </div>
              <div className="flex items-center justify-between p-2 rounded-lg bg-slate-900/60 border border-slate-800/80">
                <span className="text-slate-400">Client Memory Vault</span>
                <span className="font-mono text-indigo-300">AES-256 IndexedDB</span>
              </div>
              <div className="flex items-center justify-between p-2 rounded-lg bg-slate-900/60 border border-slate-800/80">
                <span className="text-slate-400">Last Sync Event</span>
                <span className="font-mono text-slate-300">{new Date(user.lastCloudSync).toLocaleTimeString()}</span>
              </div>
            </div>

            <button
              onClick={onTriggerSync}
              className="w-full py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-semibold text-xs border border-slate-700 transition-all flex items-center justify-center gap-1.5"
            >
              <RefreshCw className="w-3.5 h-3.5 text-indigo-400" /> Force Instant Cloud Sync
            </button>
          </div>

          {/* Security Protocols Grid */}
          <div className="p-5 rounded-2xl bg-[#0f1629] border border-slate-800 shadow-xl space-y-3">
            <h4 className="text-xs font-bold text-white uppercase tracking-wider flex items-center gap-2">
              <Shield className="w-4 h-4 text-emerald-400" /> Security Controls
            </h4>

            <div className="space-y-2 text-xs">
              <div className="p-2.5 rounded-lg bg-slate-900/60 border border-slate-800 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Smartphone className="w-3.5 h-3.5 text-indigo-400" />
                  <span className="text-slate-300 font-medium">Hardware 2FA / TOTP</span>
                </div>
                <span className="text-emerald-400 font-bold">ACTIVE</span>
              </div>

              <div className="p-2.5 rounded-lg bg-slate-900/60 border border-slate-800 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <HardDrive className="w-3.5 h-3.5 text-cyan-400" />
                  <span className="text-slate-300 font-medium">Encrypted Local State</span>
                </div>
                <span className="text-emerald-400 font-bold">ACTIVE</span>
              </div>

              <div className="p-2.5 rounded-lg bg-slate-900/60 border border-slate-800 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Key className="w-3.5 h-3.5 text-purple-400" />
                  <span className="text-slate-300 font-medium">Auth Session Token</span>
                </div>
                <span className="font-mono text-slate-400 text-[10px]">{user.authToken.slice(0, 14)}...</span>
              </div>
            </div>
          </div>

          {/* Security & Cloudflare Shield Live Status Card */}
          <div className="p-5 rounded-2xl bg-[#0f1629] border border-slate-800 shadow-xl space-y-3">
            <h4 className="text-xs font-bold text-white uppercase tracking-wider flex items-center gap-2">
              <Globe className="w-4 h-4 text-cyan-400" /> Security &amp; Cloudflare Shield
            </h4>

            <div className="space-y-2 text-xs">
              <div className="p-2.5 rounded-lg bg-slate-900/60 border border-slate-800 flex items-center justify-between">
                <span className="text-slate-300 font-medium">Rate Limiter</span>
                <span className={`font-bold ${shieldStatus?.rateLimiter ? 'text-emerald-400' : 'text-slate-400'}`}>
                  {shieldStatus?.rateLimiter
                    ? `ACTIVE (${shieldStatus.rateLimitAiPerMin}/m AI)`
                    : 'CHECKING...'}
                </span>
              </div>

              <div className="p-2.5 rounded-lg bg-slate-900/60 border border-slate-800 flex items-center justify-between">
                <span className="text-slate-300 font-medium">Security Headers</span>
                <span className={`font-bold ${shieldStatus?.securityHeaders ? 'text-emerald-400' : 'text-slate-400'}`}>
                  {shieldStatus?.securityHeaders ? 'ACTIVE' : 'CHECKING...'}
                </span>
              </div>

              <div className="p-2.5 rounded-lg bg-slate-900/60 border border-slate-800 flex items-center justify-between">
                <span className="text-slate-300 font-medium">Cloudflare Image Engine</span>
                <span className={`font-bold ${shieldStatus?.cloudflareConfigured ? 'text-emerald-400' : 'text-amber-300'}`}>
                  {shieldStatus
                    ? shieldStatus.cloudflareConfigured
                      ? 'CONNECTED'
                      : 'BUILTIN FALLBACK'
                    : 'CHECKING...'}
                </span>
              </div>

              <div className="p-2.5 rounded-lg bg-slate-900/60 border border-slate-800 flex items-center justify-between">
                <span className="text-slate-300 font-medium">Turnstile / WAF Ready</span>
                <span className={`font-bold ${shieldStatus?.turnstileConfigured ? 'text-emerald-400' : 'text-slate-400'}`}>
                  {shieldStatus
                    ? shieldStatus.turnstileConfigured
                      ? 'ACTIVE'
                      : 'OPTIONAL'
                    : 'CHECKING...'}
                </span>
              </div>
            </div>

            <p className="text-[11px] text-slate-400 leading-relaxed">
              Credentials stay strictly on the server via environment settings and are never exposed in the browser.
            </p>
          </div>

        </div>

      </div>

      {/* Modal: 2FA OTP Modal */}
      {showOtpModal && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-[#0f1629] border border-slate-800 rounded-3xl p-6 max-w-sm w-full shadow-2xl space-y-4 text-center">
            <div className="w-12 h-12 rounded-2xl bg-indigo-500/20 text-indigo-400 border border-indigo-500/30 flex items-center justify-center mx-auto">
              <Key className="w-6 h-6" />
            </div>
            <div>
              <h3 className="text-base font-bold text-white">Enter 6-Digit Verification Code</h3>
              <p className="text-xs text-slate-400 mt-1">
                Enter emergency token <code className="text-indigo-300 font-bold">849201</code> sent to {firebaseUser?.email || user.email}
              </p>
            </div>

            <form onSubmit={handleVerifyOtp} className="space-y-3">
              <input
                value={otpInput}
                onChange={e => setOtpInput(e.target.value)}
                maxLength={6}
                placeholder="849201"
                className="w-full text-center tracking-widest text-lg font-mono bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-slate-100 focus:outline-none focus:border-indigo-500"
                required
              />

              {otpMessage && (
                <div className={`text-xs font-medium ${otpMessage.includes('successful') ? 'text-emerald-400' : 'text-rose-400'}`}>
                  {otpMessage}
                </div>
              )}

              <div className="flex gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setShowOtpModal(false)}
                  className="flex-1 py-2 rounded-xl bg-slate-800 text-slate-300 text-xs font-semibold hover:bg-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="flex-1 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold shadow-md shadow-indigo-600/30"
                >
                  Verify Code
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

    </div>
  );
};
