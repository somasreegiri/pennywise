import React, { useState } from 'react';
import { motion } from 'motion/react';
import { Eye, EyeOff, KeyRound, ShieldCheck, X } from 'lucide-react';
import { apiRequest } from '../services/api';
import { useAuth } from '../contexts/AuthContext';
import type { UserProfile } from '../types';

interface AuthModalProps {
  initialMode: 'login' | 'register';
  onClose: () => void;
  onSuccess: () => void;
}

export default function AuthModal({ initialMode, onClose, onSuccess }: AuthModalProps) {
  const { setAuthenticatedSession } = useAuth();
  const [mode, setMode] = useState<'login' | 'register' | 'reset'>(initialMode);
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  // MFA challenge state
  const [mfaStep, setMfaStep] = useState(false);
  const [totpCode, setTotpCode] = useState('');
  const [recoveryCode, setRecoveryCode] = useState('');
  const [useRecovery, setUseRecovery] = useState(false);

  // Password reset state
  const [resetRequested, setResetRequested] = useState(false);
  const [resetMethod, setResetMethod] = useState<'token' | 'recovery'>('token');
  const [emailDeliveryConfigured, setEmailDeliveryConfigured] = useState(true);
  const [resetToken, setResetToken] = useState('');
  const [resetRecoveryCode, setResetRecoveryCode] = useState('');
  const [devResetHint, setDevResetHint] = useState<string | null>(null);
  const [newPassword, setNewPassword] = useState('');
  const [showNewPassword, setShowNewPassword] = useState(false);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const switchMode = (nextMode: 'login' | 'register' | 'reset') => {
    setMode(nextMode);
    setMfaStep(false);
    setResetRequested(false);
    setDevResetHint(null);
    setError(null);
    setNotice(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setLoading(true);

    try {
      if (mode === 'register') {
        const res = await apiRequest<{ token: string; user: UserProfile }>('/api/auth/register', {
          method: 'POST',
          body: JSON.stringify({ fullName, email, password }),
        });
        setAuthenticatedSession(res.token, res.user);
        onSuccess();
      } else if (mode === 'login') {
        const res = await apiRequest<{
          token?: string;
          user?: UserProfile;
          mfaRequired?: boolean;
          message?: string;
        }>('/api/auth/login', {
          method: 'POST',
          body: JSON.stringify({
            email,
            password,
            ...(mfaStep && !useRecovery ? { totpCode } : {}),
            ...(mfaStep && useRecovery ? { recoveryCode } : {}),
          }),
        });

        if (res.mfaRequired) {
          setMfaStep(true);
          setNotice(res.message || 'Enter your 6-digit authenticator code.');
          return;
        }
        if (res.token && res.user) {
          setAuthenticatedSession(res.token, res.user);
          onSuccess();
        }
      } else if (mode === 'reset') {
        if (!resetRequested) {
          const res = await apiRequest<{
            message: string;
            emailDeliveryConfigured?: boolean;
            devResetToken?: string;
            devModeNotice?: string;
          }>('/api/auth/password-reset/request', {
            method: 'POST',
            body: JSON.stringify({ email }),
          });
          setResetRequested(true);
          const hasEmailDelivery = res.emailDeliveryConfigured !== false;
          setEmailDeliveryConfigured(hasEmailDelivery);
          setNotice(res.message);
          if (res.devResetToken) {
            setResetMethod('token');
            setResetToken(res.devResetToken);
            setDevResetHint(res.devModeNotice || 'Development preview reset token pre-filled.');
          } else if (!hasEmailDelivery) {
            setResetMethod('recovery');
            setDevResetHint(null);
          } else {
            setResetMethod('token');
            setDevResetHint(null);
          }
        } else {
          const payload =
            resetMethod === 'recovery'
              ? { email, recoveryCode: resetRecoveryCode, newPassword }
              : { token: resetToken, newPassword };
          const res = await apiRequest<{ message: string }>('/api/auth/password-reset/confirm', {
            method: 'POST',
            body: JSON.stringify(payload),
          });
          setMode('login');
          setResetRequested(false);
          setResetToken('');
          setResetRecoveryCode('');
          setNewPassword('');
          setDevResetHint(null);
          setPassword('');
          setNotice(res.message);
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.18 }}
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#0D211B]/55 backdrop-blur-xs p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-title"
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.98, y: 24 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.98, y: 24 }}
        transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
        className="w-full max-w-md bg-white border border-[#DCE5DF] rounded-t-3xl sm:rounded-3xl shadow-2xl overflow-hidden max-h-[92dvh] flex flex-col pb-safe"
      >
        <div
          className="sm:hidden w-10 h-1.5 bg-[#CFDCD4] rounded-full mx-auto mt-3"
          aria-hidden="true"
        />
        <div className="px-5 sm:px-6 py-4 sm:py-5 border-b border-[#DCE5DF] flex items-center justify-between shrink-0">
          <div>
            <p className="text-xs font-bold text-[#008A50]">PennyWise Account</p>
            <h2 id="auth-modal-title" className="font-display text-xl font-extrabold text-[#0D211B]">
              {mode === 'register'
                ? 'Create Student Account'
                : mode === 'reset'
                  ? 'Reset Account Password'
                  : mfaStep
                    ? 'Two-Factor Verification'
                    : 'Welcome back'}
            </h2>
          </div>
          <button
            onClick={onClose}
            aria-label="Close authentication modal"
            className="min-w-[44px] min-h-[44px] flex items-center justify-center -mr-2 text-[#4E665D] hover:text-[#0D211B] hover:bg-[#E9F0EC] rounded-xl transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 sm:p-6 space-y-4 overflow-y-auto">
          {(mode === 'login' || mode === 'register') && !mfaStep && (
            <div
              className="grid grid-cols-2 p-1 bg-[#E9F0EC] rounded-2xl"
              role="tablist"
              aria-label="Account access mode"
            >
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'login'}
                onClick={() => switchMode('login')}
                className={`min-h-[42px] py-2 text-xs font-bold rounded-xl transition-colors cursor-pointer ${
                  mode === 'login'
                    ? 'bg-[#0D211B] text-[#C8F94E] shadow-xs'
                    : 'text-[#4E665D] hover:text-[#0D211B]'
                }`}
              >
                Sign In
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'register'}
                onClick={() => switchMode('register')}
                className={`min-h-[42px] py-2 text-xs font-bold rounded-xl transition-colors cursor-pointer ${
                  mode === 'register'
                    ? 'bg-[#0D211B] text-[#C8F94E] shadow-xs'
                    : 'text-[#4E665D] hover:text-[#0D211B]'
                }`}
              >
                Create Account
              </button>
            </div>
          )}

          {error && (
            <div className="p-3.5 text-sm text-red-700 bg-red-50 border border-red-200 rounded-2xl space-y-2">
              <p>{error}</p>
              {mode === 'login' && !mfaStep && (
                <button
                  type="button"
                  onClick={() => switchMode('register')}
                  className="text-xs font-bold text-[#008A50] hover:underline cursor-pointer block"
                >
                  New on this site? Create an account with this email →
                </button>
              )}
            </div>
          )}
          {notice && (
            <div className="p-3.5 text-sm text-[#0D211B] bg-[#EEF9F3] border border-[#BDE7D0] rounded-2xl">
              {notice}
            </div>
          )}

          {mode === 'register' && (
            <div>
              <label className="block text-xs font-bold text-[#0D211B] mb-1.5">Full Name</label>
              <input
                type="text"
                required
                minLength={2}
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="e.g., Aarav Sharma"
                className="w-full px-3.5 py-3 sm:py-2.5 text-base sm:text-sm bg-[#F4F7F5] border border-[#CFDCD4] rounded-xl focus:outline-none focus:bg-white focus:ring-2 focus:ring-[#00A862]/25 focus:border-[#00A862]"
              />
            </div>
          )}

          {!mfaStep && (
            <div>
              <label className="block text-xs font-bold text-[#0D211B] mb-1.5">Email Address</label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@college.edu.in"
                className="w-full px-3.5 py-3 sm:py-2.5 text-base sm:text-sm bg-[#F4F7F5] border border-[#CFDCD4] rounded-xl focus:outline-none focus:bg-white focus:ring-2 focus:ring-[#00A862]/25 focus:border-[#00A862]"
              />
            </div>
          )}

          {(mode === 'login' || mode === 'register') && !mfaStep && (
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="text-xs font-bold text-[#0D211B]">Password</label>
                {mode === 'login' && (
                  <button
                    type="button"
                    onClick={() => switchMode('reset')}
                    className="py-1 text-xs font-bold text-[#008A50] hover:underline cursor-pointer"
                  >
                    Forgot password?
                  </button>
                )}
              </div>
              <div className="relative">
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  minLength={mode === 'register' ? 8 : 1}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={
                    mode === 'register' ? 'At least 8 chars, letters & numbers' : 'Enter your password'
                  }
                  className="w-full px-3.5 py-3 sm:py-2.5 pr-11 text-base sm:text-sm bg-[#F4F7F5] border border-[#CFDCD4] rounded-xl focus:outline-none focus:bg-white focus:ring-2 focus:ring-[#00A862]/25 focus:border-[#00A862]"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((s) => !s)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-1 top-1/2 -translate-y-1/2 min-w-[40px] min-h-[40px] flex items-center justify-center text-[#4E665D] hover:text-[#0D211B] cursor-pointer"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
              {mode === 'register' && (
                <p className="mt-1.5 text-[11px] text-[#4E665D]">
                  Use at least 8 characters with at least 1 letter and 1 number.
                </p>
              )}
            </div>
          )}

          {mode === 'login' && mfaStep && (
            <div className="space-y-3">
              <div className="flex items-center gap-2 text-xs text-[#4E665D]">
                <KeyRound className="w-4 h-4 text-[#008A50]" />
                <span>
                  {useRecovery
                    ? 'Enter one of your single-use recovery codes (e.g., A1B2-C3D4).'
                    : 'Open your authenticator app and enter the 6-digit code.'}
                </span>
              </div>
              {!useRecovery ? (
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  required
                  value={totpCode}
                  onChange={(e) => setTotpCode(e.target.value.replace(/\D/g, ''))}
                  placeholder="000000"
                  className="w-full px-4 py-3 text-center font-mono text-xl tracking-[0.35em] bg-[#F4F7F5] border border-[#CFDCD4] rounded-xl focus:outline-none focus:bg-white focus:ring-2 focus:ring-[#00A862]/25 focus:border-[#00A862]"
                />
              ) : (
                <input
                  type="text"
                  required
                  value={recoveryCode}
                  onChange={(e) => setRecoveryCode(e.target.value)}
                  placeholder="XXXX-XXXX"
                  className="w-full px-4 py-2.5 font-mono text-base sm:text-sm uppercase bg-[#F4F7F5] border border-[#CFDCD4] rounded-xl focus:outline-none focus:bg-white focus:ring-2 focus:ring-[#00A862]/25 focus:border-[#00A862]"
                />
              )}
              <button
                type="button"
                onClick={() => setUseRecovery((u) => !u)}
                className="text-xs font-bold text-[#008A50] hover:underline cursor-pointer"
              >
                {useRecovery ? 'Use 6-digit authenticator code instead' : 'Use a backup recovery code'}
              </button>
            </div>
          )}

          {mode === 'reset' && resetRequested && (
            <div className="space-y-3">
              {devResetHint && (
                <p className="text-xs text-amber-900 bg-amber-50 border border-amber-200 p-3 rounded-xl">
                  {devResetHint}
                </p>
              )}

              {!emailDeliveryConfigured && !devResetHint && (
                <div className="p-3 text-xs text-amber-900 bg-amber-50 border border-amber-200 rounded-xl space-y-2">
                  <p>
                    Haven&apos;t registered on this live link yet, or don&apos;t have a 2FA backup
                    recovery code?
                  </p>
                  <button
                    type="button"
                    onClick={() => switchMode('register')}
                    className="inline-flex items-center font-bold text-[#008A50] hover:underline cursor-pointer"
                  >
                    Create a new account with this email →
                  </button>
                </div>
              )}

              {resetMethod === 'recovery' ? (
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="block text-xs font-bold text-[#0D211B]">
                      MFA Backup Recovery Code
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        setResetMethod('token');
                        setError(null);
                      }}
                      className="text-[11px] font-bold text-[#008A50] hover:underline cursor-pointer"
                    >
                      Use reset token instead
                    </button>
                  </div>
                  <input
                    type="text"
                    required
                    value={resetRecoveryCode}
                    onChange={(e) => setResetRecoveryCode(e.target.value)}
                    placeholder="e.g., A1B2-C3D4"
                    className="w-full px-3.5 py-3 sm:py-2.5 font-mono text-base sm:text-sm uppercase bg-[#F4F7F5] border border-[#CFDCD4] rounded-xl focus:outline-none focus:bg-white focus:ring-2 focus:ring-[#00A862]/25 focus:border-[#00A862]"
                  />
                </div>
              ) : (
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="block text-xs font-bold text-[#0D211B]">
                      Single-Use Reset Token
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        setResetMethod('recovery');
                        setError(null);
                      }}
                      className="text-[11px] font-bold text-[#008A50] hover:underline cursor-pointer"
                    >
                      Use 2FA recovery code
                    </button>
                  </div>
                  <input
                    type="text"
                    required
                    value={resetToken}
                    onChange={(e) => setResetToken(e.target.value)}
                    placeholder="Paste your single-use reset token"
                    className="w-full px-3.5 py-3 sm:py-2.5 font-mono text-base sm:text-xs bg-[#F4F7F5] border border-[#CFDCD4] rounded-xl focus:outline-none focus:bg-white focus:ring-2 focus:ring-[#00A862]/25 focus:border-[#00A862]"
                  />
                </div>
              )}

              <div>
                <label className="block text-xs font-bold text-[#0D211B] mb-1">New Password</label>
                <div className="relative">
                  <input
                    type={showNewPassword ? 'text' : 'password'}
                    required
                    minLength={8}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="At least 8 chars, letters & numbers"
                    className="w-full px-3.5 py-3 sm:py-2.5 pr-11 text-base sm:text-sm bg-[#F4F7F5] border border-[#CFDCD4] rounded-xl focus:outline-none focus:bg-white focus:ring-2 focus:ring-[#00A862]/25 focus:border-[#00A862]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowNewPassword((s) => !s)}
                    aria-label={showNewPassword ? 'Hide new password' : 'Show new password'}
                    className="absolute right-1 top-1/2 -translate-y-1/2 min-w-[40px] min-h-[40px] flex items-center justify-center text-[#4E665D] hover:text-[#0D211B] cursor-pointer"
                  >
                    {showNewPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
                <p className="mt-1.5 text-[11px] text-[#4E665D]">
                  Minimum 8 characters with at least 1 letter and 1 number.
                </p>
              </div>
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full min-h-[48px] py-3 px-4 text-sm font-bold text-[#C8F94E] bg-[#0D211B] hover:bg-[#17352B] disabled:opacity-60 rounded-2xl transition-colors cursor-pointer"
          >
            {loading
              ? 'Verifying...'
              : mode === 'register'
                ? 'Create Secure Account'
                : mode === 'reset'
                  ? resetRequested
                    ? 'Confirm Password Reset'
                    : 'Continue to Reset'
                  : mfaStep
                    ? 'Verify & Sign In'
                    : 'Sign In'}
          </button>

          <div className="pt-3 border-t border-[#EEF3F0] flex flex-wrap items-center justify-between gap-2 text-xs text-[#4E665D]">
            <span className="inline-flex items-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5 text-[#008A50] shrink-0" />
              Never asks for bank PINs or OTPs
            </span>
            {mode === 'login' ? (
              <button
                type="button"
                onClick={() => switchMode('register')}
                className="py-1 font-bold text-[#008A50] hover:underline cursor-pointer"
              >
                Create account
              </button>
            ) : (
              <button
                type="button"
                onClick={() => switchMode('login')}
                className="py-1 font-bold text-[#008A50] hover:underline cursor-pointer"
              >
                Back to sign in
              </button>
            )}
          </div>
        </form>
      </motion.div>
    </motion.div>
  );
}
