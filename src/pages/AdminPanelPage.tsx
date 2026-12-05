import React, { useEffect, useState } from 'react';
import { CheckCircle2, Plus, Shield } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { apiRequest } from '../services/api';
import type { BankRecord, BankingProduct } from '../types';
import {
  SPRING_SNAPPY,
  fadeInUpVariants,
  routeTransitionVariants,
  staggerContainerVariants,
} from '../utils/motionPresets';

interface AdminOverview {
  metrics: {
    banksCount: number;
    productsCount: number;
    reviewDueCount: number;
    usersCount: number;
  };
  banks: BankRecord[];
  products: BankingProduct[];
  users: Array<{
    id: string;
    email: string;
    full_name: string;
    role: string;
    mfa_enabled: number;
    created_at: string;
  }>;
  auditLogs: Array<{
    id: string;
    action: string;
    target_type: string;
    target_id: string | null;
    details_json: string;
    created_at: string;
    admin_email: string;
  }>;
}

export default function AdminPanelPage() {
  const [data, setData] = useState<AdminOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [section, setSection] = useState<'products' | 'banks' | 'users' | 'audit'>('products');

  // Create Bank Form
  const [bankSlug, setBankSlug] = useState('');
  const [bankName, setBankName] = useState('');
  const [bankCode, setBankCode] = useState('');
  const [bankClass, setBankClass] = useState<'Public Sector' | 'Private Sector'>('Public Sector');
  const [bankDesc, setBankDesc] = useState('');
  const [bankUrl, setBankUrl] = useState('https://');

  // Create Product Form
  const [prodBankId, setProdBankId] = useState('');
  const [prodName, setProdName] = useState('');
  const [prodCategory, setProdCategory] = useState('Savings Accounts');
  const [prodVariant, setProdVariant] = useState('');
  const [prodDesc, setProdDesc] = useState('');
  const [prodMinBal, setProdMinBal] = useState('');
  const [prodZeroBal, setProdZeroBal] = useState(false);
  const [prodSourceUrl, setProdSourceUrl] = useState('https://');
  const [prodChangeSummary, setProdChangeSummary] = useState('Initial verified publication');

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiRequest<AdminOverview>('/api/admin/overview');
      setData(res);
      if (!prodBankId && res.banks.length > 0) {
        setProdBankId(res.banks[0].id);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load administration console.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const handleVerifyProduct = async (
    productId: string,
    status: 'Recently verified' | 'Review due' | 'Outdated'
  ) => {
    setError(null);
    setNotice(null);
    try {
      await apiRequest(`/api/admin/products/${productId}/verify`, {
        method: 'POST',
        body: JSON.stringify({
          verificationStatus: status,
          note: `Marked "${status}" via Banking Admin Panel`,
        }),
      });
      setNotice(`Product verification status updated to "${status}" with version revision logged.`);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Verification update failed.');
    }
  };

  const handleCreateBank = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    try {
      await apiRequest('/api/admin/banks', {
        method: 'POST',
        body: JSON.stringify({
          slug: bankSlug,
          name: bankName,
          shortCode: bankCode,
          classification: bankClass,
          description: bankDesc,
          officialWebsite: bankUrl,
        }),
      });
      setBankSlug('');
      setBankName('');
      setBankCode('');
      setBankDesc('');
      setBankUrl('https://');
      setNotice('New bank added to Banking Hub.');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not add bank.');
    }
  };

  const handleCreateProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    try {
      await apiRequest('/api/admin/products', {
        method: 'POST',
        body: JSON.stringify({
          bankId: prodBankId,
          name: prodName,
          category: prodCategory,
          variant: prodVariant,
          description: prodDesc,
          minimumBalanceOrDeposit: prodMinBal,
          zeroBalanceAvailable: prodZeroBal,
          officialSourceUrl: prodSourceUrl,
          verificationStatus: 'Recently verified',
          isPublished: true,
          changeSummary: prodChangeSummary,
        }),
      });
      setProdName('');
      setProdVariant('');
      setProdDesc('');
      setProdMinBal('');
      setProdSourceUrl('https://');
      setNotice('Banking product published with initial version v1 revision.');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create banking product.');
    }
  };

  if (loading && !data) {
    return (
      <div className="space-y-4">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-24 rounded-3xl bg-white border border-[#DCE5DF] animate-pulse" />
          ))}
        </div>
        <div className="h-64 rounded-3xl bg-white border border-[#DCE5DF] animate-pulse" />
      </div>
    );
  }

  if (error && !data) {
    return (
      <div className="p-6 bg-white border border-red-200 rounded-3xl text-sm text-red-700">
        {error}
      </div>
    );
  }

  if (!data) return null;

  return (
    <motion.div
      variants={staggerContainerVariants}
      initial="hidden"
      animate="visible"
      className="space-y-5 sm:space-y-6"
    >
      <motion.div
        variants={fadeInUpVariants}
        className="flex flex-wrap items-center justify-between gap-4"
      >
        <div>
          <p className="text-xs font-semibold text-[#008A50] flex items-center gap-1.5 mb-1">
            <Shield className="w-3.5 h-3.5" /> Privileged Administration Console
          </p>
          <h2 className="font-display text-2xl font-bold text-[#0D211B]">
            Banking Intelligence Verification & Governance
          </h2>
          <p className="text-sm text-[#4E665D] mt-0.5">
            Every banking modification creates an immutable revision record and audit log. Private user financial data is never exposed here.
          </p>
        </div>
      </motion.div>

      <AnimatePresence>
        {notice && (
          <motion.div
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            className="p-3.5 text-xs font-semibold text-[#008A50] bg-[#EEF9F3] border border-[#BDE7D0] rounded-2xl"
          >
            {notice}
          </motion.div>
        )}
        {error && (
          <motion.div
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            className="p-3.5 text-xs font-semibold text-red-700 bg-red-50 border border-red-200 rounded-2xl"
          >
            {error}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Metrics */}
      <motion.div variants={fadeInUpVariants} className="grid grid-cols-2 lg:grid-cols-4 gap-3.5 sm:gap-4">
        <div className="bg-white border border-[#DCE5DF] rounded-3xl p-4 sm:p-5 shadow-xs">
          <p className="text-xs text-[#4E665D]">Supported Banks</p>
          <p className="font-mono tabular-nums text-2xl font-bold text-[#0D211B] mt-1">
            {data.metrics.banksCount}
          </p>
        </div>
        <div className="bg-white border border-[#DCE5DF] rounded-3xl p-4 sm:p-5 shadow-xs">
          <p className="text-xs text-[#4E665D]">Published Products</p>
          <p className="font-mono tabular-nums text-2xl font-bold text-[#008A50] mt-1">
            {data.metrics.productsCount}
          </p>
        </div>
        <div className="bg-white border border-[#DCE5DF] rounded-3xl p-4 sm:p-5 shadow-xs">
          <p className="text-xs text-[#4E665D]">Review Due / Outdated</p>
          <p className="font-mono tabular-nums text-2xl font-bold text-amber-700 mt-1">
            {data.metrics.reviewDueCount}
          </p>
        </div>
        <div className="bg-white border border-[#DCE5DF] rounded-3xl p-4 sm:p-5 shadow-xs">
          <p className="text-xs text-[#4E665D]">Registered Accounts</p>
          <p className="font-mono tabular-nums text-2xl font-bold text-[#0D211B] mt-1">
            {data.metrics.usersCount}
          </p>
        </div>
      </motion.div>

      {/* Section Tabs (Horizontal Swipeable Rail on Mobile) */}
      <motion.div
        variants={fadeInUpVariants}
        className="flex overflow-x-auto no-scrollbar p-1 bg-[#E9F0EC] rounded-2xl gap-1 max-w-full"
      >
        {(
          [
            { id: 'products', label: 'Banking Products' },
            { id: 'banks', label: 'Manage Banks' },
            { id: 'users', label: 'User Directory' },
            { id: 'audit', label: 'Audit Logs' },
          ] as const
        ).map((t) => {
          const active = section === t.id;
          return (
            <button
              key={t.id}
              onClick={() => setSection(t.id)}
              className={`relative z-10 min-h-[40px] px-4 py-1.5 text-xs font-semibold rounded-xl transition-colors cursor-pointer shrink-0 whitespace-nowrap ${
                active ? 'text-[#0D211B]' : 'text-[#4E665D] hover:text-[#0D211B]'
              }`}
            >
              {active && (
                <motion.span
                  layoutId="adminTabPill"
                  transition={SPRING_SNAPPY}
                  className="absolute inset-0 bg-white rounded-xl shadow-xs -z-10"
                />
              )}
              {t.label}
            </button>
          );
        })}
      </motion.div>

      <AnimatePresence mode="wait">
        {section === 'products' && (
          <motion.div
            key="products"
            variants={routeTransitionVariants}
            initial="initial"
            animate="animate"
            exit="exit"
            className="space-y-5 sm:space-y-6"
          >
            <form
              onSubmit={handleCreateProduct}
              className="bg-white border border-[#DCE5DF] rounded-3xl p-5 sm:p-6 space-y-4 shadow-xs"
            >
              <h3 className="font-display text-base font-bold text-[#0D211B]">
                Publish New Verified Banking Product
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5 sm:gap-4">
                <select
                  value={prodBankId}
                  onChange={(e) => setProdBankId(e.target.value)}
                  className="min-h-[44px] px-3.5 py-2 text-base sm:text-xs bg-white border border-[#CFDCD4] rounded-xl"
                >
                  {data.banks.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  required
                  value={prodName}
                  onChange={(e) => setProdName(e.target.value)}
                  placeholder="Product Name"
                  className="min-h-[44px] px-3.5 py-2 text-base sm:text-xs border border-[#CFDCD4] rounded-xl"
                />
                <select
                  value={prodCategory}
                  onChange={(e) => setProdCategory(e.target.value)}
                  className="min-h-[44px] px-3.5 py-2 text-base sm:text-xs bg-white border border-[#CFDCD4] rounded-xl"
                >
                  {[
                    'Savings Accounts',
                    'Debit & Credit Cards',
                    'Loans & Education Loans',
                    'Deposits & Savings Schemes',
                    'Digital Banking',
                    'Student Benefits',
                  ].map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  required
                  value={prodVariant}
                  onChange={(e) => setProdVariant(e.target.value)}
                  placeholder="Product Variant (e.g., Youth Account)"
                  className="min-h-[44px] px-3.5 py-2 text-base sm:text-xs border border-[#CFDCD4] rounded-xl"
                />
                <input
                  type="text"
                  value={prodMinBal}
                  onChange={(e) => setProdMinBal(e.target.value)}
                  placeholder="Minimum Balance / Deposit"
                  className="min-h-[44px] px-3.5 py-2 text-base sm:text-xs border border-[#CFDCD4] rounded-xl"
                />
                <input
                  type="url"
                  required
                  value={prodSourceUrl}
                  onChange={(e) => setProdSourceUrl(e.target.value)}
                  placeholder="Official Bank Source URL (https://...)"
                  className="min-h-[44px] px-3.5 py-2 text-base sm:text-xs border border-[#CFDCD4] rounded-xl"
                />
                <input
                  type="text"
                  required
                  value={prodDesc}
                  onChange={(e) => setProdDesc(e.target.value)}
                  placeholder="Plain-language student description"
                  className="sm:col-span-2 min-h-[44px] px-3.5 py-2 text-base sm:text-xs border border-[#CFDCD4] rounded-xl"
                />
                <input
                  type="text"
                  required
                  value={prodChangeSummary}
                  onChange={(e) => setProdChangeSummary(e.target.value)}
                  placeholder="Revision change summary"
                  className="min-h-[44px] px-3.5 py-2 text-base sm:text-xs border border-[#CFDCD4] rounded-xl"
                />
              </div>
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <label className="inline-flex items-center gap-2.5 text-xs font-medium text-[#0D211B] min-h-[40px]">
                  <input
                    type="checkbox"
                    checked={prodZeroBal}
                    onChange={(e) => setProdZeroBal(e.target.checked)}
                    className="w-4 h-4 accent-[#008A50]"
                  />
                  Zero-balance option available
                </label>
                <motion.button
                  whileTap={{ scale: 0.97 }}
                  type="submit"
                  className="min-h-[44px] w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-5 py-2 text-xs font-semibold text-white bg-[#008A50] hover:bg-[#00A862] rounded-xl cursor-pointer whitespace-nowrap"
                >
                  <Plus className="w-3.5 h-3.5" /> Publish Product
                </motion.button>
              </div>
            </form>

            <div className="bg-white border border-[#DCE5DF] rounded-3xl overflow-hidden shadow-xs">
              {/* Mobile Product Review Cards */}
              <div className="md:hidden divide-y divide-[#EEF3F0]">
                {data.products.map((p) => (
                  <div key={p.id} className="p-4 space-y-3">
                    <div>
                      <p className="text-sm font-bold text-[#0D211B]">
                        {p.bank_short_code} · {p.name}
                      </p>
                      <p className="text-xs text-[#4E665D]">
                        {p.category} ·{' '}
                        <span
                          className={`font-semibold ${
                            p.verification_status === 'Recently verified'
                              ? 'text-[#008A50]'
                              : 'text-amber-700'
                          }`}
                        >
                          {p.verification_status}
                        </span>{' '}
                        · v{p.version}
                      </p>
                      <p className="text-[11px] font-mono text-[#4E665D] mt-0.5">
                        {p.last_verified_date} → {p.next_review_date}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <motion.button
                        whileTap={{ scale: 0.95 }}
                        onClick={() => handleVerifyProduct(p.id, 'Recently verified')}
                        className="min-h-[40px] flex-1 inline-flex items-center justify-center gap-1 px-3 py-1.5 text-xs font-semibold text-[#008A50] bg-[#EEF9F3] rounded-xl cursor-pointer"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" /> Verify Now
                      </motion.button>
                      <motion.button
                        whileTap={{ scale: 0.95 }}
                        onClick={() => handleVerifyProduct(p.id, 'Review due')}
                        className="min-h-[40px] flex-1 px-3 py-1.5 text-xs font-semibold text-amber-800 bg-amber-50 rounded-xl cursor-pointer"
                      >
                        Flag Review
                      </motion.button>
                    </div>
                  </div>
                ))}
              </div>

              {/* Desktop Product Review Table */}
              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-[#DCE5DF] text-[#4E665D]">
                      <th className="py-3 px-4">Product</th>
                      <th className="py-3 px-4">Status & Version</th>
                      <th className="py-3 px-4">Verified / Next Review</th>
                      <th className="py-3 px-4 text-right">Lifecycle Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EEF3F0]">
                    {data.products.map((p) => (
                      <tr key={p.id}>
                        <td className="py-3 px-4">
                          <p className="font-semibold text-[#0D211B]">
                            {p.bank_short_code} · {p.name}
                          </p>
                          <p className="text-[#4E665D]">{p.category}</p>
                        </td>
                        <td className="py-3 px-4">
                          <span
                            className={`font-semibold ${
                              p.verification_status === 'Recently verified'
                                ? 'text-[#008A50]'
                                : 'text-amber-700'
                            }`}
                          >
                            {p.verification_status}
                          </span>{' '}
                          · <span className="font-mono text-[#4E665D]">v{p.version}</span>
                        </td>
                        <td className="py-3 px-4 font-mono text-[#4E665D]">
                          {p.last_verified_date} / {p.next_review_date}
                        </td>
                        <td className="py-3 px-4 text-right space-x-2 whitespace-nowrap">
                          <button
                            onClick={() => handleVerifyProduct(p.id, 'Recently verified')}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-[#008A50] bg-[#EEF9F3] hover:bg-[#DDF4E8] rounded-lg cursor-pointer"
                          >
                            <CheckCircle2 className="w-3 h-3" /> Verify Now
                          </button>
                          <button
                            onClick={() => handleVerifyProduct(p.id, 'Review due')}
                            className="px-2.5 py-1.5 text-xs font-medium text-amber-800 bg-amber-50 hover:bg-amber-100 rounded-lg cursor-pointer"
                          >
                            Flag Review
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </motion.div>
        )}

        {section === 'banks' && (
          <motion.div
            key="banks"
            variants={routeTransitionVariants}
            initial="initial"
            animate="animate"
            exit="exit"
            className="space-y-5 sm:space-y-6"
          >
            <form
              onSubmit={handleCreateBank}
              className="bg-white border border-[#DCE5DF] rounded-3xl p-5 sm:p-6 grid grid-cols-1 sm:grid-cols-3 gap-3.5 sm:gap-4 shadow-xs"
            >
              <h3 className="sm:col-span-3 font-display text-base font-bold text-[#0D211B]">
                Add Extensible Indian Bank (e.g., Bank of Baroda, Canara Bank)
              </h3>
              <input
                type="text"
                required
                value={bankName}
                onChange={(e) => setBankName(e.target.value)}
                placeholder="Full Bank Name"
                className="min-h-[44px] px-3.5 py-2 text-base sm:text-xs border border-[#CFDCD4] rounded-xl"
              />
              <input
                type="text"
                required
                value={bankCode}
                onChange={(e) => setBankCode(e.target.value)}
                placeholder="Short Code (e.g., BOB)"
                className="min-h-[44px] px-3.5 py-2 text-base sm:text-xs border border-[#CFDCD4] rounded-xl"
              />
              <input
                type="text"
                required
                value={bankSlug}
                onChange={(e) => setBankSlug(e.target.value)}
                placeholder="Slug (e.g., bank-of-baroda)"
                className="min-h-[44px] px-3.5 py-2 text-base sm:text-xs border border-[#CFDCD4] rounded-xl"
              />
              <select
                value={bankClass}
                onChange={(e) => setBankClass(e.target.value as typeof bankClass)}
                className="min-h-[44px] px-3.5 py-2 text-base sm:text-xs bg-white border border-[#CFDCD4] rounded-xl"
              >
                <option value="Public Sector">Public Sector</option>
                <option value="Private Sector">Private Sector</option>
              </select>
              <input
                type="url"
                required
                value={bankUrl}
                onChange={(e) => setBankUrl(e.target.value)}
                placeholder="https://officialbank.in"
                className="sm:col-span-2 min-h-[44px] px-3.5 py-2 text-base sm:text-xs border border-[#CFDCD4] rounded-xl"
              />
              <input
                type="text"
                required
                value={bankDesc}
                onChange={(e) => setBankDesc(e.target.value)}
                placeholder="Brief factual overview"
                className="sm:col-span-2 min-h-[44px] px-3.5 py-2 text-base sm:text-xs border border-[#CFDCD4] rounded-xl"
              />
              <motion.button
                whileTap={{ scale: 0.97 }}
                type="submit"
                className="min-h-[44px] px-4 py-2 text-xs font-semibold text-white bg-[#0D211B] rounded-xl cursor-pointer"
              >
                Add Bank
              </motion.button>
            </form>

            <div className="bg-white border border-[#DCE5DF] rounded-3xl divide-y divide-[#EEF3F0] shadow-xs">
              {data.banks.map((b) => (
                <div
                  key={b.id}
                  className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-1 text-xs"
                >
                  <div>
                    <p className="font-semibold text-[#0D211B]">
                      {b.name} ({b.short_code})
                    </p>
                    <p className="text-[#4E665D] break-all">
                      {b.classification} · {b.official_website}
                    </p>
                  </div>
                  <span className="font-mono text-[#008A50] font-semibold shrink-0">
                    {b.verification_status}
                  </span>
                </div>
              ))}
            </div>
          </motion.div>
        )}

        {section === 'users' && (
          <motion.div
            key="users"
            variants={routeTransitionVariants}
            initial="initial"
            animate="animate"
            exit="exit"
            className="bg-white border border-[#DCE5DF] rounded-3xl overflow-hidden shadow-xs"
          >
            {/* Mobile User Directory Cards */}
            <div className="md:hidden divide-y divide-[#EEF3F0]">
              {data.users.map((u) => (
                <div key={u.id} className="p-4 space-y-1 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <p className="font-bold text-[#0D211B]">{u.full_name}</p>
                    <span className="font-mono text-[#008A50] font-semibold">{u.role}</span>
                  </div>
                  <p className="text-[#4E665D]">{u.email}</p>
                  <p className="font-mono text-[11px] text-[#4E665D]">
                    MFA: {u.mfa_enabled ? 'Enabled' : 'Disabled'} · Joined {u.created_at.slice(0, 10)}
                  </p>
                </div>
              ))}
            </div>

            {/* Desktop User Directory Table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-[#DCE5DF] text-[#4E665D]">
                    <th className="py-3 px-4">User</th>
                    <th className="py-3 px-4">Role</th>
                    <th className="py-3 px-4">MFA Status</th>
                    <th className="py-3 px-4">Created</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EEF3F0]">
                  {data.users.map((u) => (
                    <tr key={u.id}>
                      <td className="py-3 px-4">
                        <p className="font-semibold text-[#0D211B]">{u.full_name}</p>
                        <p className="text-[#4E665D]">{u.email}</p>
                      </td>
                      <td className="py-3 px-4 font-mono">{u.role}</td>
                      <td className="py-3 px-4">{u.mfa_enabled ? 'Enabled' : 'Disabled'}</td>
                      <td className="py-3 px-4 font-mono text-[#4E665D]">
                        {u.created_at.slice(0, 10)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </motion.div>
        )}

        {section === 'audit' && (
          <motion.div
            key="audit"
            variants={routeTransitionVariants}
            initial="initial"
            animate="animate"
            exit="exit"
            className="bg-white border border-[#DCE5DF] rounded-3xl divide-y divide-[#EEF3F0] text-xs shadow-xs"
          >
            {data.auditLogs.length === 0 ? (
              <p className="p-6 text-[#4E665D]">No privileged audit entries recorded yet.</p>
            ) : (
              data.auditLogs.map((log) => (
                <div key={log.id} className="p-4 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="font-mono font-semibold text-[#0D211B]">{log.action}</span>
                    <span className="mx-2 text-[#DCE5DF]">·</span>
                    <span className="text-[#4E665D]">
                      {log.target_type} ({log.admin_email})
                    </span>
                  </div>
                  <span className="font-mono text-[#4E665D]">{log.created_at.slice(0, 19)}</span>
                </div>
              ))
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}
