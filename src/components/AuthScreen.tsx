import React, { useState } from 'react';
import { AlertCircle, ArrowRight, Lock, Shield, User as UserIcon } from 'lucide-react';
import {
  formatAuthError,
  RESERVED_ADMIN_USERNAME,
  setupTraditionalAdminAccount,
  signInWithUsernamePassword,
  signUpWithUsernamePassword,
} from '../firebase/authService';
import { FIREBASE_PROJECT_ID } from '../firebase/config';
import { PWAInstallButton } from './PWAInstallButton';

type AuthMode = 'login' | 'signup' | 'admin_setup';

export const AuthScreen: React.FC = () => {
  const [mode, setMode] = useState<AuthMode>('login');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [needsEmailPasswordSetup, setNeedsEmailPasswordSetup] = useState(false);

  const switchMode = (next: AuthMode) => {
    setMode(next);
    setErrorMsg('');
    setNeedsEmailPasswordSetup(false);
    if (next === 'admin_setup') {
      setUsername(RESERVED_ADMIN_USERNAME);
    } else if (username === RESERVED_ADMIN_USERNAME && next === 'signup') {
      setUsername('');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setNeedsEmailPasswordSetup(false);

    if ((mode === 'signup' || mode === 'admin_setup') && password !== confirmPassword) {
      setErrorMsg('Passwords do not match.');
      return;
    }

    setLoading(true);
    try {
      if (mode === 'admin_setup') {
        await setupTraditionalAdminAccount(password);
      } else if (mode === 'signup') {
        await signUpWithUsernamePassword(username, password);
      } else {
        await signInWithUsernamePassword(username, password);
      }
    } catch (err) {
      const formatted = formatAuthError(err);
      setErrorMsg(formatted.message);
      setNeedsEmailPasswordSetup(formatted.needsEmailPasswordSetup);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#060B18] text-slate-100 relative overflow-hidden flex flex-col">
      {/* Subtle System Backdrop */}
      <div className="absolute inset-0 pointer-events-none">
        <img
          src="/src/assets/images/arise_system_backdrop_1798169120829.jpg"
          alt=""
          aria-hidden="true"
          referrerPolicy="no-referrer"
          className="w-full h-full object-cover opacity-28"
        />
        <div className="absolute inset-0 bg-gradient-to-b from-[#060B18]/75 via-[#060B18]/88 to-[#060B18]" />
      </div>

      {/* Top Bar */}
      <header className="relative z-10 max-w-6xl w-full mx-auto px-6 py-5 flex items-center justify-between gap-4">
        <span className="font-display text-2xl font-bold tracking-wider text-sky-300 system-glow-text whitespace-nowrap">
          Arise
        </span>
        <PWAInstallButton compact />
      </header>

      {/* Main Split Content */}
      <main className="relative z-10 flex-1 max-w-6xl w-full mx-auto px-6 py-8 lg:py-14 grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
        {/* Left Hero Column */}
        <div className="lg:col-span-6 space-y-6">
          <div className="flex items-center gap-4">
            <img
              src="/src/assets/images/hunter_avatar_emblem_1798169120552.jpg"
              alt="Arise Hunter Crest"
              referrerPolicy="no-referrer"
              className="w-16 h-16 rounded-xl border border-sky-400/35 object-cover shadow-[0_0_24px_rgba(56,189,248,0.25)]"
            />
            <div>
              <p className="text-xs font-medium text-sky-300 tracking-wide">
                Personal Training System
              </p>
              <h1 className="font-display text-4xl sm:text-5xl font-bold tracking-tight text-white">
                Awaken Your Daily Quest
              </h1>
            </div>
          </div>

          <p className="text-base text-slate-300 leading-relaxed max-w-xl">
            Build real-world strength and endurance through a personalized 30-day training system.
            Track bodyweight workouts, walking, running, and weight exercises while earning XP,
            unlocking gear, and hunting rare 1% Special Quests.
          </p>

          <div className="grid grid-cols-3 gap-4 pt-2 max-w-lg border-t border-sky-400/20">
            <div className="pt-4">
              <p className="font-mono text-2xl font-bold tabular-nums text-sky-300">30 Days</p>
              <p className="text-xs text-slate-400 mt-0.5">Monthly adaptive plans</p>
            </div>
            <div className="pt-4">
              <p className="font-mono text-2xl font-bold tabular-nums text-sky-300">18+</p>
              <p className="text-xs text-slate-400 mt-0.5">Guided exercises</p>
            </div>
            <div className="pt-4">
              <p className="font-mono text-2xl font-bold tabular-nums text-sky-300">1%</p>
              <p className="text-xs text-slate-400 mt-0.5">Sudden quest chance</p>
            </div>
          </div>
        </div>

        {/* Right Auth Window */}
        <div className="lg:col-span-6 w-full max-w-md lg:ml-auto">
          <div className="system-window system-corner rounded-2xl p-6 sm:p-8 space-y-6">
            <div className="space-y-1">
              <h2 className="font-display text-2xl font-bold text-white">
                {mode === 'login' && 'Hunter Sign In'}
                {mode === 'signup' && 'Create Hunter Account'}
                {mode === 'admin_setup' && 'Register Admin Account'}
              </h2>
              <p className="text-sm text-slate-400">
                {mode === 'admin_setup'
                  ? 'Set a password for the reserved "admin" username once to claim and lock Admin Console access in Firestore.'
                  : 'Username and password only — your progress syncs securely to Firestore.'}
              </p>
            </div>

            {/* Mode Switch */}
            <div className="grid grid-cols-3 gap-1 p-1 rounded-lg bg-slate-900/90 border border-slate-800">
              <button
                type="button"
                onClick={() => switchMode('login')}
                className={`min-h-[40px] rounded-md text-xs sm:text-sm font-medium transition-colors whitespace-nowrap ${
                  mode === 'login'
                    ? 'bg-sky-500 text-slate-950 font-semibold'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={() => switchMode('signup')}
                className={`min-h-[40px] rounded-md text-xs sm:text-sm font-medium transition-colors whitespace-nowrap ${
                  mode === 'signup'
                    ? 'bg-sky-500 text-slate-950 font-semibold'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                Create Account
              </button>
              <button
                type="button"
                onClick={() => switchMode('admin_setup')}
                className={`min-h-[40px] rounded-md text-xs sm:text-sm font-medium transition-colors whitespace-nowrap ${
                  mode === 'admin_setup'
                    ? 'bg-sky-500 text-slate-950 font-semibold'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                Admin Setup
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label htmlFor="arise-username" className="block text-xs font-medium text-slate-300 mb-1.5">
                  Username
                </label>
                <div className="relative">
                  {mode === 'admin_setup' ? (
                    <Shield className="w-4 h-4 text-sky-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  ) : (
                    <UserIcon className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  )}
                  <input
                    id="arise-username"
                    type="text"
                    required
                    minLength={3}
                    maxLength={24}
                    readOnly={mode === 'admin_setup'}
                    autoComplete="username"
                    value={mode === 'admin_setup' ? RESERVED_ADMIN_USERNAME : username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="e.g. shadow_monarch or admin"
                    className={`w-full min-h-[44px] pl-10 pr-4 rounded-lg border text-sm focus:outline-none ${
                      mode === 'admin_setup'
                        ? 'bg-slate-900/90 border-sky-400/40 text-sky-200 font-mono cursor-not-allowed'
                        : 'bg-slate-950/90 border-slate-700 focus:border-sky-400 text-white placeholder:text-slate-500'
                    }`}
                  />
                </div>
              </div>

              <div>
                <label htmlFor="arise-password" className="block text-xs font-medium text-slate-300 mb-1.5">
                  {mode === 'admin_setup' ? 'Choose Admin Password' : 'Password'}
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    id="arise-password"
                    type="password"
                    required
                    minLength={6}
                    autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Minimum 6 characters"
                    className="w-full min-h-[44px] pl-10 pr-4 rounded-lg bg-slate-950/90 border border-slate-700 focus:border-sky-400 focus:outline-none text-sm text-white placeholder:text-slate-500"
                  />
                </div>
              </div>

              {(mode === 'signup' || mode === 'admin_setup') && (
                <div>
                  <label
                    htmlFor="arise-confirm-password"
                    className="block text-xs font-medium text-slate-300 mb-1.5"
                  >
                    Confirm Password
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      id="arise-confirm-password"
                      type="password"
                      required
                      minLength={6}
                      autoComplete="new-password"
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Re-enter your password"
                      className="w-full min-h-[44px] pl-10 pr-4 rounded-lg bg-slate-950/90 border border-slate-700 focus:border-sky-400 focus:outline-none text-sm text-white placeholder:text-slate-500"
                    />
                  </div>
                </div>
              )}

              {errorMsg && (
                <div className="rounded-lg border border-rose-400/40 bg-rose-950/60 p-3.5 text-xs text-rose-200 space-y-2">
                  <div className="flex items-start gap-2">
                    <AlertCircle className="w-4 h-4 text-rose-300 shrink-0 mt-0.5" />
                    <span>{errorMsg}</span>
                  </div>
                  {needsEmailPasswordSetup && (
                    <a
                      href={`https://console.firebase.google.com/project/${FIREBASE_PROJECT_ID}/authentication/providers`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-block text-sky-300 hover:text-sky-200 underline font-medium"
                    >
                      Open Firebase Auth Sign-in Providers Console
                    </a>
                  )}
                </div>
              )}

              <button
                type="submit"
                disabled={loading}
                className="w-full min-h-[46px] inline-flex items-center justify-center gap-2 rounded-lg bg-sky-500 hover:bg-sky-400 disabled:opacity-50 text-slate-950 font-semibold text-sm transition-colors"
              >
                {loading
                  ? 'Connecting...'
                  : mode === 'admin_setup'
                    ? 'Claim Admin Account'
                    : mode === 'signup'
                      ? 'Create Account'
                      : 'Sign In'}
                {!loading && <ArrowRight className="w-4 h-4" />}
              </button>
            </form>

            {mode === 'admin_setup' && (
              <p className="text-xs text-slate-400 leading-relaxed border-t border-slate-800 pt-4">
                After claiming once, sign in anytime using the <strong className="text-slate-200">Sign In</strong> tab with username <span className="font-mono text-sky-300">admin</span> and your password.
              </p>
            )}
          </div>
        </div>
      </main>
    </div>
  );
};
