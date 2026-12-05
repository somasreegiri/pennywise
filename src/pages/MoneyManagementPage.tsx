import React, { useEffect, useState } from 'react';
import { Copy, Edit2, Plus, RefreshCw, Search, Trash2, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { AnimatedRupee } from '../components/AnimatedNumber';
import { apiRequest } from '../services/api';
import type { TransactionRecord } from '../types';
import {
  EXPENSE_CATEGORIES,
  formatInrFromPaise,
  getCurrentMonth,
  getTodayIso,
  INCOME_CATEGORIES,
  PAYMENT_METHODS,
} from '../utils/format';
import {
  SPRING_BOUNCY,
  SPRING_SNAPPY,
  fadeInUpVariants,
  fastStaggerContainerVariants,
  staggerContainerVariants,
} from '../utils/motionPresets';

export default function MoneyManagementPage() {
  const [transactions, setTransactions] = useState<TransactionRecord[]>([]);
  const [frequentCategories, setFrequentCategories] = useState<
    Array<{ category: string; type: 'income' | 'expense'; cnt: number }>
  >([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Filters
  const [filterType, setFilterType] = useState<'all' | 'income' | 'expense'>('all');
  const [filterCategory, setFilterCategory] = useState('All');
  const [filterMonth, setFilterMonth] = useState(getCurrentMonth());
  const [search, setSearch] = useState('');

  // Quick-add / Edit form
  const [editingId, setEditingId] = useState<string | null>(null);
  const [type, setType] = useState<'expense' | 'income'>('expense');
  const [amount, setAmount] = useState('');
  const [category, setCategory] = useState<string>('Food');
  const [paymentMethod, setPaymentMethod] = useState<string>('UPI');
  const [date, setDate] = useState(getTodayIso());
  const [note, setNote] = useState('');
  const [isRecurring, setIsRecurring] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const loadTransactions = async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams();
      if (filterType !== 'all') qs.set('type', filterType);
      if (filterCategory !== 'All') qs.set('category', filterCategory);
      if (filterMonth) qs.set('month', filterMonth);
      if (search.trim()) qs.set('search', search.trim());

      const data = await apiRequest<{
        transactions: TransactionRecord[];
        frequentCategories: Array<{ category: string; type: 'income' | 'expense'; cnt: number }>;
      }>(`/api/finance/transactions?${qs.toString()}`);
      setTransactions(data.transactions);
      setFrequentCategories(data.frequentCategories);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to fetch transactions.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadTransactions();
  }, [filterType, filterCategory, filterMonth]);

  const handleTypeSwitch = (nextType: 'expense' | 'income') => {
    setType(nextType);
    setCategory(nextType === 'expense' ? EXPENSE_CATEGORIES[0] : INCOME_CATEGORIES[0]);
  };

  const resetForm = () => {
    setEditingId(null);
    setAmount('');
    setNote('');
    setIsRecurring(false);
    setDate(getTodayIso());
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const numericAmount = Number(amount);
    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
      setError('Enter a valid amount greater than ₹0.');
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      const payload = {
        type,
        amountInr: numericAmount,
        category,
        paymentMethod,
        date,
        note,
        isRecurring,
        recurrenceInterval: isRecurring ? 'monthly' : null,
        ...(editingId
          ? {}
          : { idempotencyKey: `tx-${Date.now()}-${Math.random().toString(36).slice(2, 8)}` }),
      };

      if (editingId) {
        await apiRequest(`/api/finance/transactions/${editingId}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
      } else {
        await apiRequest('/api/finance/transactions', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
      }
      resetForm();
      await loadTransactions();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save transaction.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleStartEdit = (tx: TransactionRecord) => {
    setEditingId(tx.id);
    setType(tx.type);
    setAmount((tx.amountPaise / 100).toString());
    setCategory(tx.category);
    setPaymentMethod(tx.paymentMethod);
    setDate(tx.date);
    setNote(tx.note || '');
    setIsRecurring(tx.isRecurring);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleDuplicate = async (id: string) => {
    await apiRequest(`/api/finance/transactions/${id}/duplicate`, { method: 'POST' });
    await loadTransactions();
  };

  const handleDelete = async (id: string) => {
    await apiRequest(`/api/finance/transactions/${id}`, { method: 'DELETE' });
    setConfirmDeleteId(null);
    await loadTransactions();
  };

  const totalIncomePaise = transactions
    .filter((t) => t.type === 'income')
    .reduce((s, t) => s + t.amountPaise, 0);
  const totalExpensePaise = transactions
    .filter((t) => t.type === 'expense')
    .reduce((s, t) => s + t.amountPaise, 0);

  const categoryOptions = type === 'expense' ? EXPENSE_CATEGORIES : INCOME_CATEGORIES;

  return (
    <motion.div
      variants={staggerContainerVariants}
      initial="hidden"
      animate="visible"
      className="space-y-5 sm:space-y-6"
    >
      {/* Fast Quick-Add Card */}
      <motion.div
        variants={fadeInUpVariants}
        className="bg-white border border-[#DCE5DF] rounded-3xl p-4 sm:p-6 shadow-xs"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-5">
          <div>
            <h2 className="font-display text-lg sm:text-xl font-bold text-[#0D211B]">
              {editingId ? 'Edit Transaction' : 'Quick-Add Transaction'}
            </h2>
            <p className="text-xs text-[#4E665D] mt-0.5">
              Stored in exact integer paise on the server. Log daily UPI, cash, or allowance entries in seconds.
            </p>
          </div>

          <div className="relative inline-grid grid-cols-2 p-1 bg-[#E9F0EC] rounded-2xl w-full sm:w-auto sm:min-w-[200px]">
            {(['expense', 'income'] as const).map((mode) => {
              const active = type === mode;
              return (
                <button
                  key={mode}
                  type="button"
                  onClick={() => handleTypeSwitch(mode)}
                  className={`relative z-10 min-h-[40px] px-4 py-1.5 text-xs font-semibold rounded-xl capitalize transition-colors cursor-pointer whitespace-nowrap ${
                    active ? 'text-white' : 'text-[#4E665D] hover:text-[#0D211B]'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="txTypePill"
                      transition={SPRING_SNAPPY}
                      className={`absolute inset-0 rounded-xl -z-10 ${
                        mode === 'income' ? 'bg-[#008A50]' : 'bg-[#0D211B]'
                      }`}
                    />
                  )}
                  {mode}
                </button>
              );
            })}
          </div>
        </div>

        {frequentCategories.length > 0 && !editingId && (
          <div className="mb-4 flex items-center gap-2 overflow-x-auto no-scrollbar pb-1 -mx-1 px-1 text-xs">
            <span className="text-[#4E665D] font-medium shrink-0">Frequent:</span>
            {frequentCategories.map((fc) => {
              const selected = type === fc.type && category === fc.category;
              return (
                <motion.button
                  key={`${fc.type}-${fc.category}`}
                  type="button"
                  whileTap={{ scale: 0.94 }}
                  transition={SPRING_BOUNCY}
                  onClick={() => {
                    setType(fc.type);
                    setCategory(fc.category);
                  }}
                  className={`min-h-[36px] px-3 py-1.5 rounded-xl font-medium transition-colors cursor-pointer shrink-0 whitespace-nowrap ${
                    selected
                      ? 'bg-[#0D211B] text-[#C8F94E]'
                      : 'bg-[#E9F0EC] hover:bg-[#DCE5DF] text-[#0D211B]'
                  }`}
                >
                  {fc.category}
                </motion.button>
              );
            })}
          </div>
        )}

        <AnimatePresence>
          {error && (
            <motion.div
              initial={{ opacity: 0, y: -6, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -6, scale: 0.98 }}
              transition={SPRING_SNAPPY}
              className="mb-4 p-3.5 text-xs font-medium text-red-700 bg-red-50 border border-red-200 rounded-2xl"
            >
              {error}
            </motion.div>
          )}
        </AnimatePresence>

        <form onSubmit={handleSubmit} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3.5 sm:gap-4">
          <div>
            <label className="block text-xs font-semibold text-[#0D211B] mb-1.5">Amount (₹)</label>
            <input
              type="number"
              inputMode="decimal"
              step="0.01"
              min="0.01"
              required
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="e.g., 125.50"
              className="w-full min-h-[44px] px-3.5 py-2.5 text-base sm:text-sm font-mono tabular-nums border border-[#CFDCD4] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#008A50]/25 focus:border-[#008A50]"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#0D211B] mb-1.5">Category</label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="w-full min-h-[44px] px-3.5 py-2.5 text-base sm:text-sm bg-white border border-[#CFDCD4] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#008A50]/25 focus:border-[#008A50]"
            >
              {categoryOptions.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#0D211B] mb-1.5">Payment Mode</label>
            <select
              value={paymentMethod}
              onChange={(e) => setPaymentMethod(e.target.value)}
              className="w-full min-h-[44px] px-3.5 py-2.5 text-base sm:text-sm bg-white border border-[#CFDCD4] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#008A50]/25 focus:border-[#008A50]"
            >
              {PAYMENT_METHODS.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#0D211B] mb-1.5">Date</label>
            <input
              type="date"
              required
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="w-full min-h-[44px] px-3.5 py-2.5 text-base sm:text-sm font-mono border border-[#CFDCD4] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#008A50]/25 focus:border-[#008A50]"
            />
          </div>

          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-[#0D211B] mb-1.5">
              Note (optional)
            </label>
            <input
              type="text"
              maxLength={240}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Canteen lunch, hostel mess, monthly allowance..."
              className="w-full min-h-[44px] px-3.5 py-2.5 text-base sm:text-sm border border-[#CFDCD4] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#008A50]/25 focus:border-[#008A50]"
            />
          </div>

          <div className="sm:col-span-2 lg:col-span-6 flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
            <label className="inline-flex items-center gap-2.5 text-xs font-medium text-[#4E665D] cursor-pointer min-h-[40px]">
              <input
                type="checkbox"
                checked={isRecurring}
                onChange={(e) => setIsRecurring(e.target.checked)}
                className="w-4 h-4 rounded border-[#CFDCD4] accent-[#008A50]"
              />
              Mark as recurring monthly transaction
            </label>

            <div className="flex items-center gap-2.5 w-full sm:w-auto">
              {editingId && (
                <motion.button
                  type="button"
                  whileTap={{ scale: 0.96 }}
                  onClick={resetForm}
                  className="min-h-[44px] flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold text-[#4E665D] bg-[#E9F0EC] hover:bg-[#DCE5DF] rounded-xl cursor-pointer whitespace-nowrap"
                >
                  <X className="w-3.5 h-3.5" /> Cancel
                </motion.button>
              )}
              <motion.button
                type="submit"
                disabled={submitting}
                whileHover={{ scale: 1.01 }}
                whileTap={{ scale: 0.97 }}
                transition={SPRING_SNAPPY}
                className="min-h-[44px] flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-5 py-2.5 text-sm sm:text-xs font-semibold text-white bg-[#008A50] hover:bg-[#00A862] disabled:opacity-60 rounded-xl transition-colors cursor-pointer whitespace-nowrap"
              >
                <Plus className="w-4 h-4" />
                {submitting
                  ? 'Saving...'
                  : editingId
                    ? 'Update Entry'
                    : `Add ${type === 'income' ? 'Income' : 'Expense'}`}
              </motion.button>
            </div>
          </div>
        </form>
      </motion.div>

      {/* Filters & Ledger */}
      <motion.div
        variants={fadeInUpVariants}
        className="bg-white border border-[#DCE5DF] rounded-3xl overflow-hidden shadow-xs"
      >
        <div className="p-4 sm:p-5 border-b border-[#DCE5DF] flex flex-col lg:flex-row lg:items-center justify-between gap-3.5">
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative inline-flex p-1 bg-[#E9F0EC] rounded-xl">
              {(['all', 'expense', 'income'] as const).map((t) => {
                const active = filterType === t;
                return (
                  <button
                    key={t}
                    onClick={() => setFilterType(t)}
                    className={`relative z-10 min-h-[36px] px-3.5 py-1 text-xs font-semibold rounded-lg capitalize transition-colors cursor-pointer whitespace-nowrap ${
                      active ? 'text-[#0D211B]' : 'text-[#4E665D] hover:text-[#0D211B]'
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId="txFilterPill"
                        transition={SPRING_SNAPPY}
                        className="absolute inset-0 bg-white rounded-lg shadow-xs -z-10"
                      />
                    )}
                    {t}
                  </button>
                );
              })}
            </div>

            <input
              type="month"
              value={filterMonth}
              onChange={(e) => setFilterMonth(e.target.value)}
              className="min-h-[44px] px-3 py-2 text-base sm:text-xs font-mono border border-[#CFDCD4] rounded-xl bg-white"
            />

            <select
              value={filterCategory}
              onChange={(e) => setFilterCategory(e.target.value)}
              className="min-h-[44px] px-3 py-2 text-base sm:text-xs bg-white border border-[#CFDCD4] rounded-xl"
            >
              <option value="All">All Categories</option>
              {[...new Set([...EXPENSE_CATEGORIES, ...INCOME_CATEGORIES])].map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              loadTransactions();
            }}
            className="flex items-center gap-2"
          >
            <div className="relative flex-1 sm:w-56">
              <Search className="w-4 h-4 text-[#4E665D] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search notes or mode..."
                className="w-full min-h-[44px] pl-9 pr-3 py-2 text-base sm:text-xs border border-[#CFDCD4] rounded-xl"
              />
            </div>
            <motion.button
              type="submit"
              whileTap={{ scale: 0.96 }}
              className="min-h-[44px] px-4 py-2 text-xs font-semibold text-[#0D211B] bg-[#E9F0EC] hover:bg-[#DCE5DF] rounded-xl cursor-pointer whitespace-nowrap"
            >
              Filter
            </motion.button>
          </form>
        </div>

        {/* Summary Strip with Animated Live Totals */}
        <div className="px-4 sm:px-5 py-3.5 bg-[#F4F7F5] border-b border-[#DCE5DF] flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs">
          <span className="text-[#4E665D]">
            Showing <strong className="font-mono text-[#0D211B]">{transactions.length}</strong> entries
          </span>
          <div className="grid grid-cols-3 sm:flex sm:flex-wrap items-center gap-2 sm:gap-5 font-mono tabular-nums">
            <span className="text-[#008A50] font-semibold">
              In: +<AnimatedRupee value={totalIncomePaise} fromPaise />
            </span>
            <span className="text-[#0D211B] font-semibold">
              Out: -<AnimatedRupee value={totalExpensePaise} fromPaise />
            </span>
            <span className="text-[#0D211B] font-bold">
              Net: <AnimatedRupee value={totalIncomePaise - totalExpensePaise} fromPaise showSign />
            </span>
          </div>
        </div>

        {loading ? (
          <div className="p-8 space-y-3">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-14 rounded-2xl bg-[#EEF3F0] animate-pulse" />
            ))}
          </div>
        ) : transactions.length === 0 ? (
          <div className="p-10 text-center">
            <p className="text-sm font-semibold text-[#0D211B] mb-1">No transactions match this filter</p>
            <p className="text-xs text-[#4E665D]">
              Use the Quick-Add form above to log your allowance, scholarship, or daily expenses.
            </p>
          </div>
        ) : (
          <>
            {/* Mobile Touch Card List */}
            <motion.div
              variants={fastStaggerContainerVariants}
              initial="hidden"
              animate="visible"
              className="md:hidden divide-y divide-[#EEF3F0]"
            >
              <AnimatePresence initial={false}>
                {transactions.map((tx) => (
                  <motion.div
                    key={tx.id}
                    layout
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, x: -24 }}
                    transition={SPRING_SNAPPY}
                    className="p-4 space-y-3 active:bg-[#F4F7F5]/60 transition-colors"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="font-semibold text-sm text-[#0D211B] truncate">
                          {tx.category}
                          {tx.isRecurring && (
                            <span className="ml-2 text-[11px] font-medium text-[#008A50] inline-flex items-center gap-0.5">
                              <RefreshCw className="w-3 h-3" /> Recurring
                            </span>
                          )}
                        </p>
                        <p className="text-xs text-[#4E665D] mt-0.5 font-mono tabular-nums">
                          {tx.date} · {tx.paymentMethod}
                        </p>
                        {tx.note && (
                          <p className="text-xs text-[#4E665D] mt-1 break-words">{tx.note}</p>
                        )}
                      </div>
                      <p
                        className={`font-mono tabular-nums text-base font-bold whitespace-nowrap shrink-0 ${
                          tx.type === 'income' ? 'text-[#008A50]' : 'text-[#0D211B]'
                        }`}
                      >
                        {tx.type === 'income' ? '+' : '-'}
                        {formatInrFromPaise(tx.amountPaise)}
                      </p>
                    </div>

                    <div className="flex items-center justify-end gap-2 pt-0.5">
                      {confirmDeleteId === tx.id ? (
                        <motion.div
                          initial={{ opacity: 0, scale: 0.94 }}
                          animate={{ opacity: 1, scale: 1 }}
                          className="flex items-center gap-2 text-xs"
                        >
                          <button
                            onClick={() => handleDelete(tx.id)}
                            className="min-h-[44px] px-3.5 text-red-700 bg-red-50 border border-red-200 font-semibold rounded-xl cursor-pointer"
                          >
                            Confirm delete
                          </button>
                          <button
                            onClick={() => setConfirmDeleteId(null)}
                            className="min-h-[44px] px-3.5 text-[#4E665D] bg-[#E9F0EC] rounded-xl cursor-pointer"
                          >
                            Cancel
                          </button>
                        </motion.div>
                      ) : (
                        <>
                          <motion.button
                            whileTap={{ scale: 0.94 }}
                            onClick={() => handleStartEdit(tx)}
                            aria-label="Edit transaction"
                            className="min-w-[44px] min-h-[44px] inline-flex items-center justify-center gap-1.5 px-3 text-xs font-medium text-[#0D211B] bg-[#E9F0EC] hover:bg-[#DCE5DF] rounded-xl cursor-pointer"
                          >
                            <Edit2 className="w-3.5 h-3.5" /> Edit
                          </motion.button>
                          <motion.button
                            whileTap={{ scale: 0.94 }}
                            onClick={() => handleDuplicate(tx.id)}
                            aria-label="Duplicate transaction"
                            className="min-w-[44px] min-h-[44px] inline-flex items-center justify-center gap-1.5 px-3 text-xs font-semibold text-[#008A50] bg-[#EEF9F3] hover:bg-[#DDF4E8] rounded-xl cursor-pointer"
                          >
                            <Copy className="w-3.5 h-3.5" /> Repeat
                          </motion.button>
                          <motion.button
                            whileTap={{ scale: 0.94 }}
                            onClick={() => setConfirmDeleteId(tx.id)}
                            aria-label="Delete transaction"
                            className="min-w-[44px] min-h-[44px] inline-flex items-center justify-center text-[#4E665D] hover:text-red-600 bg-[#E9F0EC] rounded-xl cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </motion.button>
                        </>
                      )}
                    </div>
                  </motion.div>
                ))}
              </AnimatePresence>
            </motion.div>

            {/* Desktop Ledger Table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#DCE5DF] text-xs text-[#4E665D]">
                    <th className="py-3 px-5 font-medium">Date</th>
                    <th className="py-3 px-4 font-medium">Category & Note</th>
                    <th className="py-3 px-4 font-medium">Mode</th>
                    <th className="py-3 px-4 font-medium text-right">Amount</th>
                    <th className="py-3 px-5 font-medium text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EEF3F0] text-sm">
                  {transactions.map((tx) => (
                    <tr key={tx.id} className="hover:bg-[#F4F7F5]/80 transition-colors">
                      <td className="py-3 px-5 font-mono tabular-nums text-xs text-[#4E665D] whitespace-nowrap">
                        {tx.date}
                      </td>
                      <td className="py-3 px-4">
                        <p className="font-medium text-[#0D211B]">
                          {tx.category}
                          {tx.isRecurring && (
                            <span className="ml-2 text-[11px] font-normal text-[#008A50] inline-flex items-center gap-0.5">
                              <RefreshCw className="w-3 h-3" /> Recurring
                            </span>
                          )}
                        </p>
                        {tx.note && <p className="text-xs text-[#4E665D] mt-0.5">{tx.note}</p>}
                      </td>
                      <td className="py-3 px-4 text-xs text-[#4E665D] whitespace-nowrap">
                        {tx.paymentMethod}
                      </td>
                      <td
                        className={`py-3 px-4 font-mono tabular-nums font-semibold text-right whitespace-nowrap ${
                          tx.type === 'income' ? 'text-[#008A50]' : 'text-[#0D211B]'
                        }`}
                      >
                        {tx.type === 'income' ? '+' : '-'}
                        {formatInrFromPaise(tx.amountPaise)}
                      </td>
                      <td className="py-3 px-5 text-right whitespace-nowrap">
                        {confirmDeleteId === tx.id ? (
                          <div className="inline-flex items-center gap-2 text-xs">
                            <button
                              onClick={() => handleDelete(tx.id)}
                              className="text-red-700 font-semibold hover:underline cursor-pointer"
                            >
                              Confirm delete
                            </button>
                            <button
                              onClick={() => setConfirmDeleteId(null)}
                              className="text-[#4E665D] hover:underline cursor-pointer"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              onClick={() => handleStartEdit(tx)}
                              title="Edit transaction"
                              className="p-1.5 text-[#4E665D] hover:text-[#0D211B] rounded-lg hover:bg-[#E9F0EC] cursor-pointer transition-colors"
                            >
                              <Edit2 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              onClick={() => handleDuplicate(tx.id)}
                              title="Duplicate to today"
                              className="p-1.5 text-[#4E665D] hover:text-[#008A50] rounded-lg hover:bg-[#EEF9F3] cursor-pointer transition-colors"
                            >
                              <Copy className="w-3.5 h-3.5" />
                            </button>
                            <button
                              onClick={() => setConfirmDeleteId(tx.id)}
                              title="Delete transaction"
                              className="p-1.5 text-[#4E665D] hover:text-red-600 rounded-lg hover:bg-red-50 cursor-pointer transition-colors"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </motion.div>
    </motion.div>
  );
}
