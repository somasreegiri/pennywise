import React, { useEffect, useState } from 'react';
import { KeyRound, Laptop, Lock, Shield, ShieldAlert, Trash2 } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { apiRequest, setMemoryToken } from '../services/api';
import { useAuth } from '../contexts/AuthContext';
import type { UserProfile, WorkspaceTab } from '../types';
import {
  SPRING_SNAPPY,
  fadeInUpVariants,
  staggerContainerVariants,
} from '../utils/motionPresets';

interface ProfileSecurityPageProps {
  onNavigate: (tab: WorkspaceTab) => void;
}

interface SessionItem {
  id: string;
  user_agent: string;
  ip_address: string;
  expires_at: string;
  last_active_at: string;
  created_at: string;
  isCurrent: boolean;
}

interface SecurityEventItem {
  id: string;
  event_type: string;
  ip_address: string;
  created_at: string;
}

export default function ProfileSecurityPage({ onNavigate }: ProfileSecurityPageProps) {
  const { user, refreshUser, logout } = useAuth();
  const [fullName, setFullName] = useState(user?.fullName || '');
  const [userType, setUserType] = useState(user?.preferences?.userType || 'student');
  const [livingSituation, setLivingSituation] = useState(
    user?.preferences?.livingSituation || 'hostel'
  );
  const [monthlyIncomeRange, setMonthlyIncomeRange] = useState(
    user?.preferences?.monthlyIncomeRange || '5000-15000'
  );
  const [notifyBudgetAlerts, setNotifyBudgetAlerts] = useState(
    user?.preferences?.notifyBudgetAlerts ?? true
  );
  const [notifySavingsMilestones, setNotifySavingsMilestones] = useState(
    user?.preferences?.notifySavingsMilestones ?? true
  );

  // Password change
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');

  // TOTP MFA setup
  const [mfaSecret, setMfaSecret] = useState<string | null>(null);
  const [mfaUri, setMfaUri] = useState<string | null>(null);
  const [mfaCode, setMfaCode] = useState('');
  const [recoveryCodes, setRecoveryCodes] = useState<string[] | null>(null);
  const [disableMfaPwd, setDisableMfaPwd] = useState('');

  // Sessions & events
  const [sessions, setSessions] = useState<SessionItem[]>([]);
  const [events, setEvents] = useState<SecurityEventItem[]>([]);

  // Admin claim
  const [adminPwd, setAdminPwd] = useState('');
  const [adminSecret, setAdminSecret] = useState('');

  // Delete account
  const [deletePwd, setDeletePwd] = useState('');

  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadSessions = async () => {
    try {
      const data = await apiRequest<{
        sessions: SessionItem[];
        securityEvents: SecurityEventItem[];
      }>('/api/auth/sessions');
      setSessions(data.sessions);
      setEvents(data.securityEvents);
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    loadSessions();
  }, []);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setMessage(null);
    setError(null);
    try {
      await apiRequest('/api/auth/preferences', {
        method: 'PUT',
        body: JSON.stringify({
          fullName,
          userType,
          livingSituation,
          monthlyIncomeRange,
          notifyBudgetAlerts,
          notifySavingsMilestones,
        }),
      });
      await refreshUser();
      setMessage('Profile and notification preferences updated.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save preferences.');
    }
  };

  const handlePasswordChange = async (e: React.FormEvent) => {
    e.preventDefault();
    setMessage(null);
    setError(null);
    try {
      const res = await apiRequest<{ token: string }>('/api/auth/password-change', {
        method: 'POST',
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      if (res.token) setMemoryToken(res.token);
      setCurrentPassword('');
      setNewPassword('');
      setMessage('Password updated and active session rotated. Other devices signed out.');
      await loadSessions();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Password update failed.');
    }
  };

  const handleStartMfaSetup = async () => {
    setError(null);
    setMessage(null);
    const data = await apiRequest<{ secret: string; otpauthUrl: string }>('/api/auth/mfa/setup', {
      method: 'POST',
    });
    setMfaSecret(data.secret);
    setMfaUri(data.otpauthUrl);
  };

  const handleEnableMfa = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      const res = await apiRequest<{ recoveryCodes: string[] }>('/api/auth/mfa/verify-enable', {
        method: 'POST',
        body: JSON.stringify({ code: mfaCode }),
      });
      setRecoveryCodes(res.recoveryCodes);
      setMfaSecret(null);
      setMfaUri(null);
      setMfaCode('');
      await refreshUser();
      await loadSessions();
      setMessage('Two-factor authentication enabled! Save your recovery codes below.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Invalid TOTP code.');
    }
  };

  const handleDisableMfa = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      await apiRequest('/api/auth/mfa/disable', {
        method: 'POST',
        body: JSON.stringify({ password: disableMfaPwd }),
      });
      setDisableMfaPwd('');
      setRecoveryCodes(null);
      await refreshUser();
      setMessage('Two-factor authentication disabled.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not disable MFA.');
    }
  };

  const handleRevokeSession = async (id: string) => {
    await apiRequest(`/api/auth/sessions/${id}`, { method: 'DELETE' });
    await loadSessions();
  };

  const handleRevokeOthers = async () => {
    await apiRequest('/api/auth/sessions/revoke-others', { method: 'POST' });
    setMessage('All other active sessions revoked.');
    await loadSessions();
  };

  const handleAdminBootstrap = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setMessage(null);
    try {
      const res = await apiRequest<{ token: string; user: UserProfile }>(
        '/api/auth/admin-bootstrap',
        {
          method: 'POST',
          body: JSON.stringify({
            password: adminPwd,
            ...(adminSecret ? { secret: adminSecret } : {}),
          }),
        }
      );
      if (res.token) setMemoryToken(res.token);
      setAdminPwd('');
      setAdminSecret('');
      await refreshUser();
      setMessage('Super Administrator role granted and session rotated.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Admin elevation failed.');
    }
  };

  const handleDeleteAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      await apiRequest('/api/auth/account', {
        method: 'DELETE',
        body: JSON.stringify({ password: deletePwd }),
      });
      await logout();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Account deletion failed.');
    }
  };

  const isAdmin = user?.role === 'super_admin' || user?.role === 'banking_reviewer';

  return (
    <motion.div
      variants={staggerContainerVariants}
      initial="hidden"
      animate="visible"
      className="space-y-5 sm:space-y-6 max-w-4xl"
    >
      <motion.div variants={fadeInUpVariants}>
        <h2 className="font-display text-2xl font-bold text-[#0D211B]">
          Profile, Privacy & Security
        </h2>
        <p className="text-sm text-[#4E665D] mt-0.5">
          Manage your student profile, TOTP two-factor authentication, active device sessions, and security logs.
        </p>
      </motion.div>

      <AnimatePresence>
        {message && (
          <motion.div
            initial={{ opacity: 0, y: -8, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -6 }}
            transition={SPRING_SNAPPY}
            className="p-3.5 text-xs font-semibold text-[#008A50] bg-[#EEF9F3] border border-[#BDE7D0] rounded-2xl"
          >
            {message}
          </motion.div>
        )}
        {error && (
          <motion.div
            initial={{ opacity: 0, y: -8, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -6 }}
            transition={SPRING_SNAPPY}
            className="p-3.5 text-xs font-semibold text-red-700 bg-red-50 border border-red-200 rounded-2xl"
          >
            {error}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Profile & Preferences */}
      <motion.form
        variants={fadeInUpVariants}
        onSubmit={handleSaveProfile}
        className="bg-white border border-[#DCE5DF] rounded-3xl p-5 sm:p-6 space-y-4 shadow-xs"
      >
        <h3 className="font-display text-base font-bold text-[#0D211B]">
          Personalization & Notifications
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold text-[#0D211B] mb-1.5">Full Name</label>
            <input
              type="text"
              required
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className="w-full min-h-[44px] px-3.5 py-2.5 text-base sm:text-sm border border-[#CFDCD4] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#008A50]/25 focus:border-[#008A50]"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#0D211B] mb-1.5">
              Account Email
            </label>
            <input
              type="email"
              disabled
              value={user?.email || ''}
              className="w-full min-h-[44px] px-3.5 py-2.5 text-base sm:text-sm bg-[#F4F7F5] text-[#4E665D] border border-[#DCE5DF] rounded-xl"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#0D211B] mb-1.5">Role Stage</label>
            <select
              value={userType}
              onChange={(e) => setUserType(e.target.value as typeof userType)}
              className="w-full min-h-[44px] px-3.5 py-2.5 text-base sm:text-sm bg-white border border-[#CFDCD4] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#008A50]/25 focus:border-[#008A50]"
            >
              <option value="student">College Student</option>
              <option value="recent_graduate">Recent Graduate</option>
              <option value="working_professional">Working Professional</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#0D211B] mb-1.5">
              Living Arrangement
            </label>
            <select
              value={livingSituation}
              onChange={(e) => setLivingSituation(e.target.value as typeof livingSituation)}
              className="w-full min-h-[44px] px-3.5 py-2.5 text-base sm:text-sm bg-white border border-[#CFDCD4] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#008A50]/25 focus:border-[#008A50]"
            >
              <option value="hostel">Hostel</option>
              <option value="pg">Paying Guest (PG)</option>
              <option value="home">At Home</option>
              <option value="rented_flat">Rented Flat</option>
            </select>
          </div>
        </div>

        <div className="flex flex-wrap gap-4 sm:gap-6 pt-1 text-xs font-medium text-[#0D211B]">
          <label className="inline-flex items-center gap-2.5 cursor-pointer min-h-[40px]">
            <input
              type="checkbox"
              checked={notifyBudgetAlerts}
              onChange={(e) => setNotifyBudgetAlerts(e.target.checked)}
              className="w-4 h-4 accent-[#008A50]"
            />
            Budget threshold notifications
          </label>
          <label className="inline-flex items-center gap-2.5 cursor-pointer min-h-[40px]">
            <input
              type="checkbox"
              checked={notifySavingsMilestones}
              onChange={(e) => setNotifySavingsMilestones(e.target.checked)}
              className="w-4 h-4 accent-[#008A50]"
            />
            Savings milestone notifications
          </label>
        </div>

        <div className="flex justify-end">
          <motion.button
            whileTap={{ scale: 0.97 }}
            type="submit"
            className="min-h-[44px] w-full sm:w-auto px-5 py-2.5 text-xs font-semibold text-white bg-[#0D211B] hover:bg-[#17352B] rounded-xl cursor-pointer whitespace-nowrap"
          >
            Save Preferences
          </motion.button>
        </div>
      </motion.form>

      {/* Two-Factor Authentication (TOTP) */}
      <motion.div
        variants={fadeInUpVariants}
        className="bg-white border border-[#DCE5DF] rounded-3xl p-5 sm:p-6 space-y-4 shadow-xs"
      >
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
          <div>
            <h3 className="font-display text-base font-bold text-[#0D211B] flex items-center gap-2">
              <KeyRound className="w-4 h-4 text-[#008A50]" />
              Two-Factor Authentication (TOTP MFA)
            </h3>
            <p className="text-xs text-[#4E665D] mt-0.5">
              Status:{' '}
              <strong className={user?.mfaEnabled ? 'text-[#008A50]' : 'text-amber-700'}>
                {user?.mfaEnabled ? 'Enabled (Authenticator App Active)' : 'Not enabled'}
              </strong>
            </p>
          </div>
          {!user?.mfaEnabled && !mfaSecret && (
            <motion.button
              whileTap={{ scale: 0.96 }}
              onClick={handleStartMfaSetup}
              className="min-h-[44px] w-full sm:w-auto px-4 py-2 text-xs font-semibold text-white bg-[#008A50] hover:bg-[#00A862] rounded-xl cursor-pointer whitespace-nowrap"
            >
              Set Up Authenticator MFA
            </motion.button>
          )}
        </div>

        <AnimatePresence>
          {mfaSecret && (
            <motion.form
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              transition={SPRING_SNAPPY}
              onSubmit={handleEnableMfa}
              className="p-4 bg-[#F4F7F5] border border-[#DCE5DF] rounded-2xl space-y-3 overflow-hidden"
            >
              <p className="text-xs text-[#0D211B]">
                1. Add this Base32 key manually to Google Authenticator, Authy, or 1Password:
              </p>
              <p className="font-mono text-sm font-bold text-[#0D211B] bg-white px-3.5 py-2.5 border border-[#DCE5DF] rounded-xl select-all break-all">
                {mfaSecret}
              </p>
              {mfaUri && (
                <p className="font-mono text-[11px] text-[#4E665D] break-all">URI: {mfaUri}</p>
              )}
              <div className="flex flex-col sm:flex-row sm:items-center gap-3 pt-1">
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  required
                  value={mfaCode}
                  onChange={(e) => setMfaCode(e.target.value.replace(/\D/g, ''))}
                  placeholder="Enter 6-digit code"
                  className="min-h-[44px] px-3.5 py-2 text-base sm:text-sm font-mono bg-white border border-[#CFDCD4] rounded-xl w-full sm:w-48"
                />
                <motion.button
                  whileTap={{ scale: 0.96 }}
                  type="submit"
                  className="min-h-[44px] px-4 py-2 text-xs font-semibold text-white bg-[#0D211B] rounded-xl cursor-pointer whitespace-nowrap"
                >
                  Verify & Enable MFA
                </motion.button>
              </div>
            </motion.form>
          )}

          {recoveryCodes && (
            <motion.div
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              className="p-4 bg-amber-50 border border-amber-200 rounded-2xl space-y-2.5"
            >
              <p className="text-xs font-bold text-amber-900">
                Save these 6 single-use recovery codes now (stored only as hashes on the server):
              </p>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 font-mono text-xs text-[#0D211B]">
                {recoveryCodes.map((c) => (
                  <div
                    key={c}
                    className="bg-white border border-amber-200 px-2.5 py-2 rounded-xl text-center font-semibold"
                  >
                    {c}
                  </div>
                ))}
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {user?.mfaEnabled && (
          <form
            onSubmit={handleDisableMfa}
            className="flex flex-col sm:flex-row sm:items-center gap-3 pt-3 border-t border-[#EEF3F0]"
          >
            <input
              type="password"
              required
              value={disableMfaPwd}
              onChange={(e) => setDisableMfaPwd(e.target.value)}
              placeholder="Confirm password to disable MFA"
              className="min-h-[44px] px-3.5 py-2 text-base sm:text-xs border border-[#CFDCD4] rounded-xl w-full sm:w-64"
            />
            <motion.button
              whileTap={{ scale: 0.96 }}
              type="submit"
              className="min-h-[44px] px-4 py-2 text-xs font-semibold text-red-700 bg-red-50 hover:bg-red-100 border border-red-200 rounded-xl cursor-pointer whitespace-nowrap"
            >
              Disable MFA
            </motion.button>
          </form>
        )}
      </motion.div>

      {/* Password Change */}
      <motion.form
        variants={fadeInUpVariants}
        onSubmit={handlePasswordChange}
        className="bg-white border border-[#DCE5DF] rounded-3xl p-5 sm:p-6 space-y-4 shadow-xs"
      >
        <h3 className="font-display text-base font-bold text-[#0D211B] flex items-center gap-2">
          <Lock className="w-4 h-4 text-[#008A50]" />
          Change Password (Requires Reauthentication)
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 sm:gap-4">
          <input
            type="password"
            required
            value={currentPassword}
            onChange={(e) => setCurrentPassword(e.target.value)}
            placeholder="Current password"
            className="min-h-[44px] px-3.5 py-2.5 text-base sm:text-sm border border-[#CFDCD4] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#008A50]/25 focus:border-[#008A50]"
          />
          <input
            type="password"
            required
            minLength={8}
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            placeholder="New password (8+ chars, letters & numbers)"
            className="min-h-[44px] px-3.5 py-2.5 text-base sm:text-sm border border-[#CFDCD4] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#008A50]/25 focus:border-[#008A50]"
          />
        </div>
        <motion.button
          whileTap={{ scale: 0.97 }}
          type="submit"
          className="min-h-[44px] w-full sm:w-auto px-5 py-2.5 text-xs font-semibold text-white bg-[#0D211B] hover:bg-[#17352B] rounded-xl cursor-pointer whitespace-nowrap"
        >
          Update Password & Rotate Sessions
        </motion.button>
      </motion.form>

      {/* Active Sessions & Security Events */}
      <motion.div variants={fadeInUpVariants} className="grid grid-cols-1 lg:grid-cols-2 gap-5 sm:gap-6">
        <div className="bg-white border border-[#DCE5DF] rounded-3xl p-5 sm:p-6 space-y-4 shadow-xs">
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-display text-base font-bold text-[#0D211B] flex items-center gap-2">
              <Laptop className="w-4 h-4 text-[#008A50]" />
              Active Sessions ({sessions.length})
            </h3>
            {sessions.length > 1 && (
              <button
                onClick={handleRevokeOthers}
                className="min-h-[36px] px-2 text-xs font-semibold text-red-700 hover:underline cursor-pointer"
              >
                Revoke others
              </button>
            )}
          </div>
          <div className="divide-y divide-[#EEF3F0] text-xs">
            {sessions.map((s) => (
              <div key={s.id} className="py-3 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-semibold text-[#0D211B] truncate">
                    {s.isCurrent ? 'Current session' : 'Other device'} · {s.ip_address}
                  </p>
                  <p className="text-[#4E665D] truncate">{s.user_agent || 'Browser client'}</p>
                </div>
                {!s.isCurrent && (
                  <button
                    onClick={() => handleRevokeSession(s.id)}
                    className="min-h-[36px] px-2.5 text-red-700 font-semibold hover:underline shrink-0 cursor-pointer"
                  >
                    Revoke
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>

        <div className="bg-white border border-[#DCE5DF] rounded-3xl p-5 sm:p-6 space-y-4 shadow-xs">
          <h3 className="font-display text-base font-bold text-[#0D211B]">
            Recent Security Audit Trail
          </h3>
          <div className="divide-y divide-[#EEF3F0] text-xs max-h-56 overflow-y-auto">
            {events.map((ev) => (
              <div key={ev.id} className="py-2.5 flex items-center justify-between gap-2">
                <span className="font-mono text-[#0D211B]">{ev.event_type}</span>
                <span className="font-mono text-[#4E665D]">{ev.created_at.slice(0, 16)}</span>
              </div>
            ))}
          </div>
        </div>
      </motion.div>

      {/* Banking Administration Access / First-Run Claim */}
      <motion.div
        variants={fadeInUpVariants}
        className="bg-white border border-[#DCE5DF] rounded-3xl p-5 sm:p-6 space-y-4 shadow-xs"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="font-display text-base font-bold text-[#0D211B] flex items-center gap-2">
              <Shield className="w-4 h-4 text-[#008A50]" />
              Banking Administration Access (RBAC)
            </h3>
            <p className="text-xs text-[#4E665D] mt-0.5">
              Current role: <strong className="font-mono text-[#0D211B]">{user?.role}</strong>
            </p>
          </div>
          {isAdmin && (
            <motion.button
              whileTap={{ scale: 0.96 }}
              onClick={() => onNavigate('admin')}
              className="min-h-[44px] w-full sm:w-auto px-4 py-2 text-xs font-semibold text-white bg-[#008A50] hover:bg-[#00A862] rounded-xl cursor-pointer whitespace-nowrap"
            >
              Open Banking Admin Panel
            </motion.button>
          )}
        </div>

        {!isAdmin && (user?.canClaimFirstAdmin || user?.hasEnvAdminSecret) && (
          <form
            onSubmit={handleAdminBootstrap}
            className="p-4 bg-[#F4F7F5] border border-[#DCE5DF] rounded-2xl space-y-3"
          >
            <p className="text-xs text-[#0D211B]">
              {user?.hasEnvAdminSecret
                ? 'Enter your account password and the server ADMIN_BOOTSTRAP_SECRET to claim Super Administrator privileges.'
                : 'First-run setup: no Super Administrator has been claimed yet. Re-enter your account password to claim the one-time Super Admin role for managing the Banking Hub.'}
            </p>
            <div className="flex flex-col sm:flex-row flex-wrap gap-3">
              <input
                type="password"
                required
                value={adminPwd}
                onChange={(e) => setAdminPwd(e.target.value)}
                placeholder="Confirm account password"
                className="min-h-[44px] px-3.5 py-2 text-base sm:text-xs bg-white border border-[#CFDCD4] rounded-xl"
              />
              {user?.hasEnvAdminSecret && (
                <input
                  type="password"
                  required
                  value={adminSecret}
                  onChange={(e) => setAdminSecret(e.target.value)}
                  placeholder="Admin bootstrap secret"
                  className="min-h-[44px] px-3.5 py-2 text-base sm:text-xs bg-white border border-[#CFDCD4] rounded-xl"
                />
              )}
              <motion.button
                whileTap={{ scale: 0.96 }}
                type="submit"
                className="min-h-[44px] px-4 py-2 text-xs font-semibold text-white bg-[#0D211B] rounded-xl cursor-pointer whitespace-nowrap"
              >
                Claim Super Admin Role
              </motion.button>
            </div>
          </form>
        )}
      </motion.div>

      {/* Danger Zone: Account Deletion */}
      <motion.form
        variants={fadeInUpVariants}
        onSubmit={handleDeleteAccount}
        className="bg-white border border-red-200 rounded-3xl p-5 sm:p-6 space-y-3 shadow-xs"
      >
        <h3 className="font-display text-base font-bold text-red-800 flex items-center gap-2">
          <ShieldAlert className="w-4 h-4" />
          Permanently Delete Account & Financial Data
        </h3>
        <p className="text-xs text-[#4E665D]">
          Removes your user profile, sessions, transactions, budgets, goals, and Penny AI history permanently.
        </p>
        <div className="flex flex-col sm:flex-row sm:items-center gap-3">
          <input
            type="password"
            required
            value={deletePwd}
            onChange={(e) => setDeletePwd(e.target.value)}
            placeholder="Confirm password to delete account"
            className="min-h-[44px] px-3.5 py-2 text-base sm:text-xs border border-red-300 rounded-xl w-full sm:w-64"
          />
          <motion.button
            whileTap={{ scale: 0.96 }}
            type="submit"
            className="min-h-[44px] inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-red-700 hover:bg-red-800 rounded-xl cursor-pointer whitespace-nowrap"
          >
            <Trash2 className="w-3.5 h-3.5" /> Delete My Account
          </motion.button>
        </div>
      </motion.form>
    </motion.div>
  );
}
