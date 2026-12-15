import React from 'react';
import { User } from '@supabase/supabase-js';
import {
  Check,
  Cloud,
  CloudOff,
  Loader2,
  LogOut,
  RefreshCw,
  X,
} from 'lucide-react';
import { isSupabaseConfigured, supabase } from '../lib/supabaseClient';

export type SyncStatus = 'idle' | 'syncing' | 'synced' | 'error';

interface AccountModalProps {
  open: boolean;
  user: User | null;
  displayName: string;
  syncStatus: SyncStatus;
  syncError: string | null;
  totalSessionsCount: number;
  onClose: () => void;
  onSyncNow: () => Promise<void>;
  onUpdateDisplayName: (nextName: string) => Promise<void>;
  onSignOut: () => Promise<void>;
}

export const AccountModal: React.FC<AccountModalProps> = ({
  open,
  user,
  displayName,
  syncStatus,
  syncError,
  totalSessionsCount,
  onClose,
  onSyncNow,
  onUpdateDisplayName,
  onSignOut,
}) => {
  const [authTab, setAuthTab] = React.useState<'signin' | 'signup'>('signin');
  const [email, setEmail] = React.useState('');
  const [password, setPassword] = React.useState('');
  const [nameInput, setNameInput] = React.useState('');
  const [profileName, setProfileName] = React.useState(displayName);
  const [submitting, setSubmitting] = React.useState(false);
  const [savingName, setSavingName] = React.useState(false);
  const [savedNameBadge, setSavedNameBadge] = React.useState(false);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);
  const [infoMsg, setInfoMsg] = React.useState<string | null>(null);

  React.useEffect(() => {
    setProfileName(displayName);
  }, [displayName]);

  React.useEffect(() => {
    if (!open) return;
    setErrorMsg(null);
    setInfoMsg(null);
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const handleSubmitAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supabase) return;

    const cleanEmail = email.trim();
    if (!cleanEmail || !password) {
      setErrorMsg('Enter both email and password.');
      return;
    }

    setSubmitting(true);
    setErrorMsg(null);
    setInfoMsg(null);

    try {
      if (authTab === 'signin') {
        const { error } = await supabase.auth.signInWithPassword({
          email: cleanEmail,
          password,
        });
        if (error) {
          setErrorMsg(error.message);
        } else {
          setPassword('');
          onClose();
        }
      } else {
        if (password.length < 6) {
          setErrorMsg('Password must be at least 6 characters.');
          return;
        }
        const { data, error } = await supabase.auth.signUp({
          email: cleanEmail,
          password,
          options: nameInput.trim()
            ? { data: { display_name: nameInput.trim() } }
            : undefined,
        });
        if (error) {
          setErrorMsg(error.message);
        } else if (data.session) {
          setPassword('');
          onClose();
        } else {
          setInfoMsg('Account created — check your email to confirm, then sign in.');
          setAuthTab('signin');
          setPassword('');
        }
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSaveName = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingName(true);
    setErrorMsg(null);
    try {
      await onUpdateDisplayName(profileName.trim());
      setSavedNameBadge(true);
      window.setTimeout(() => setSavedNameBadge(false), 1800);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not save name.');
    } finally {
      setSavingName(false);
    }
  };

  const inputClass =
    'w-full px-3.5 py-2.5 text-sm rounded-xl bg-zinc-900/[0.045] dark:bg-white/[0.06] text-zinc-900 dark:text-white placeholder:text-zinc-400 dark:placeholder:text-zinc-500 focus:outline-none focus:ring-2 focus:ring-zinc-400/50';

  return (
    <div
      className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-2xl bg-[#F8F7F4] dark:bg-[#16181B] border border-zinc-900/10 dark:border-white/10 shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-6 py-4 border-b border-zinc-900/[0.07] dark:border-white/[0.07] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            {isSupabaseConfigured ? (
              <Cloud className="w-4 h-4 text-zinc-500 dark:text-zinc-400" />
            ) : (
              <CloudOff className="w-4 h-4 text-zinc-400 dark:text-zinc-500" />
            )}
            <h2 className="text-sm font-semibold text-zinc-900 dark:text-white">
              {user ? 'Account' : 'Cloud Sync'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="w-8 h-8 inline-flex items-center justify-center rounded-full text-zinc-500 hover:text-zinc-900 dark:hover:text-white hover:bg-zinc-900/[0.05] dark:hover:bg-white/[0.06] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 space-y-5">
          {!isSupabaseConfigured ? (
            <div className="space-y-3">
              <p className="text-sm text-zinc-700 dark:text-zinc-300">
                Cloud sync is not connected yet. All training runs locally on this device.
              </p>
              <p className="text-xs text-zinc-500 dark:text-zinc-400 leading-relaxed">
                Add <code className="font-mono">VITE_SUPABASE_URL</code> and{' '}
                <code className="font-mono">VITE_SUPABASE_PUBLISHABLE_KEY</code> to{' '}
                <code className="font-mono">.env.local</code>, then run{' '}
                <code className="font-mono">supabase/schema.sql</code> once in Supabase SQL Editor.
              </p>
            </div>
          ) : user ? (
            <div className="space-y-5">
              {/* Signed-In Status */}
              <div className="flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-sm font-semibold text-zinc-900 dark:text-white truncate">
                    {displayName || user.email}
                  </div>
                  <div className="text-xs text-zinc-500 dark:text-zinc-400 truncate">
                    {user.email}
                  </div>
                </div>
                <span className="inline-flex items-center gap-1.5 text-xs text-zinc-500 dark:text-zinc-400 shrink-0 tabular-nums">
                  {syncStatus === 'syncing' ? (
                    <>
                      <Loader2 className="w-3 h-3 animate-spin" />
                      Syncing…
                    </>
                  ) : syncStatus === 'error' ? (
                    <span className="text-rose-600 dark:text-rose-400">Sync error</span>
                  ) : (
                    <>
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                      {totalSessionsCount} saved
                    </>
                  )}
                </span>
              </div>

              {/* Editable Display Name */}
              <form onSubmit={(e) => void handleSaveName(e)} className="space-y-2">
                <label className="block text-xs text-zinc-500 dark:text-zinc-400">
                  Name
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={profileName}
                    onChange={(e) => setProfileName(e.target.value)}
                    placeholder="Your name"
                    maxLength={60}
                    className={inputClass}
                  />
                  <button
                    type="submit"
                    disabled={savingName}
                    className="px-4 py-2.5 text-xs font-semibold rounded-full bg-zinc-900 dark:bg-[#EDEDEA] text-white dark:text-[#111214] hover:opacity-90 disabled:opacity-40 cursor-pointer shrink-0 inline-flex items-center gap-1"
                  >
                    {savedNameBadge ? <Check className="w-3.5 h-3.5" /> : null}
                    {savedNameBadge ? 'Saved' : 'Save'}
                  </button>
                </div>
              </form>

              {(syncError || errorMsg) && (
                <p className="text-xs text-rose-600 dark:text-rose-400">
                  {errorMsg ?? syncError}
                </p>
              )}

              {/* Actions */}
              <div className="pt-3 border-t border-zinc-900/[0.07] dark:border-white/[0.07] flex items-center justify-between gap-3">
                <button
                  type="button"
                  disabled={syncStatus === 'syncing'}
                  onClick={() => void onSyncNow()}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-full bg-zinc-900/[0.05] dark:bg-white/[0.06] text-zinc-800 dark:text-zinc-200 hover:bg-zinc-900/[0.09] dark:hover:bg-white/[0.1] disabled:opacity-40 cursor-pointer"
                >
                  <RefreshCw
                    className={`w-3.5 h-3.5 ${syncStatus === 'syncing' ? 'animate-spin' : ''}`}
                  />
                  Sync Now
                </button>

                <button
                  type="button"
                  onClick={() => void onSignOut()}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-full text-zinc-500 dark:text-zinc-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-500/10 transition-colors cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  Sign Out
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-5">
              {/* Sign In / Create Account Tabs */}
              <div className="flex items-center gap-6 border-b border-zinc-900/[0.07] dark:border-white/[0.07]">
                <button
                  type="button"
                  onClick={() => {
                    setAuthTab('signin');
                    setErrorMsg(null);
                    setInfoMsg(null);
                  }}
                  className={`pb-2.5 -mb-px text-sm font-medium border-b-2 transition-colors cursor-pointer ${
                    authTab === 'signin'
                      ? 'border-zinc-900 dark:border-[#EDEDEA] text-zinc-900 dark:text-white font-semibold'
                      : 'border-transparent text-zinc-500 dark:text-zinc-400'
                  }`}
                >
                  Sign In
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAuthTab('signup');
                    setErrorMsg(null);
                    setInfoMsg(null);
                  }}
                  className={`pb-2.5 -mb-px text-sm font-medium border-b-2 transition-colors cursor-pointer ${
                    authTab === 'signup'
                      ? 'border-zinc-900 dark:border-[#EDEDEA] text-zinc-900 dark:text-white font-semibold'
                      : 'border-transparent text-zinc-500 dark:text-zinc-400'
                  }`}
                >
                  Create Account
                </button>
              </div>

              <form onSubmit={(e) => void handleSubmitAuth(e)} className="space-y-3.5">
                {authTab === 'signup' && (
                  <div className="space-y-1">
                    <label className="block text-xs text-zinc-500 dark:text-zinc-400">
                      Name (optional)
                    </label>
                    <input
                      type="text"
                      value={nameInput}
                      onChange={(e) => setNameInput(e.target.value)}
                      placeholder="Your name"
                      autoComplete="name"
                      maxLength={60}
                      className={inputClass}
                    />
                  </div>
                )}

                <div className="space-y-1">
                  <label className="block text-xs text-zinc-500 dark:text-zinc-400">
                    Email
                  </label>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    autoComplete="email"
                    className={inputClass}
                  />
                </div>

                <div className="space-y-1">
                  <label className="block text-xs text-zinc-500 dark:text-zinc-400">
                    Password
                  </label>
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="At least 6 characters"
                    autoComplete={
                      authTab === 'signin' ? 'current-password' : 'new-password'
                    }
                    className={inputClass}
                  />
                </div>

                {errorMsg && (
                  <p className="text-xs text-rose-600 dark:text-rose-400">{errorMsg}</p>
                )}
                {infoMsg && (
                  <p className="text-xs text-emerald-600 dark:text-emerald-400">
                    {infoMsg}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full py-2.5 text-sm font-semibold rounded-full bg-zinc-900 dark:bg-[#EDEDEA] text-white dark:text-[#111214] hover:opacity-90 disabled:opacity-45 transition-opacity cursor-pointer inline-flex items-center justify-center gap-2"
                >
                  {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
                  {authTab === 'signin' ? 'Sign In' : 'Create Account'}
                </button>
              </form>

              <p className="text-center text-xs text-zinc-500 dark:text-zinc-400">
                Optional — training works offline without an account. Signing in merges and syncs your local progress.
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
