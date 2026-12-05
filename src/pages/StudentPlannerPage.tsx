import React, { useEffect, useState } from 'react';
import { Calendar, Plus, Trash2 } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { AnimatedRupee } from '../components/AnimatedNumber';
import { apiRequest } from '../services/api';
import { formatInrFromPaise } from '../utils/format';
import {
  SPRING_BOUNCY,
  SPRING_SNAPPY,
  fadeInUpVariants,
  staggerContainerVariants,
} from '../utils/motionPresets';

interface PlannerItem {
  id: string;
  title: string;
  planPeriod: 'monthly' | 'semester';
  expenseKind: 'income' | 'fixed' | 'variable';
  category: string;
  expectedPaise: number;
  actualMonthCategoryPaise: number;
  dueDay: number | null;
  dueDate: string | null;
  isRecurring: boolean;
  reminderEnabled: boolean;
}

const STUDENT_TEMPLATES = [
  {
    title: 'Hostel / PG Rent',
    planPeriod: 'monthly',
    expenseKind: 'fixed',
    category: 'Accommodation',
    expectedInr: 5500,
    isRecurring: true,
  },
  {
    title: 'Mess & Canteen Food',
    planPeriod: 'monthly',
    expenseKind: 'fixed',
    category: 'Food',
    expectedInr: 3500,
    isRecurring: true,
  },
  {
    title: 'Semester College Fees',
    planPeriod: 'semester',
    expenseKind: 'fixed',
    category: 'Education',
    expectedInr: 35000,
    isRecurring: false,
  },
  {
    title: 'Books & Lab Stationery',
    planPeriod: 'semester',
    expenseKind: 'variable',
    category: 'Education',
    expectedInr: 2500,
    isRecurring: false,
  },
  {
    title: 'Mobile & Wi-Fi Recharge',
    planPeriod: 'monthly',
    expenseKind: 'fixed',
    category: 'Mobile and Internet',
    expectedInr: 499,
    isRecurring: true,
  },
  {
    title: 'Emergency Buffer Reserve',
    planPeriod: 'monthly',
    expenseKind: 'variable',
    category: 'Other',
    expectedInr: 1000,
    isRecurring: true,
  },
] as const;

export default function StudentPlannerPage() {
  const [items, setItems] = useState<PlannerItem[]>([]);
  const [activePeriod, setActivePeriod] = useState<'monthly' | 'semester'>('monthly');
  const [loading, setLoading] = useState(true);

  const [title, setTitle] = useState('');
  const [expenseKind, setExpenseKind] = useState<'income' | 'fixed' | 'variable'>('fixed');
  const [category, setCategory] = useState('Accommodation');
  const [expectedInr, setExpectedInr] = useState('');
  const [dueDay, setDueDay] = useState('');
  const [isRecurring, setIsRecurring] = useState(true);

  const load = async () => {
    setLoading(true);
    try {
      const data = await apiRequest<{ items: PlannerItem[] }>('/api/finance/planner');
      setItems(data.items);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    const num = Number(expectedInr);
    if (!Number.isFinite(num) || num < 0) return;

    await apiRequest('/api/finance/planner', {
      method: 'POST',
      body: JSON.stringify({
        title,
        planPeriod: activePeriod,
        expenseKind,
        category,
        expectedInr: num,
        dueDay: dueDay ? Number(dueDay) : null,
        isRecurring,
        reminderEnabled: true,
      }),
    });
    setTitle('');
    setExpectedInr('');
    setDueDay('');
    await load();
  };

  const handleApplyTemplate = async (tpl: (typeof STUDENT_TEMPLATES)[number]) => {
    await apiRequest('/api/finance/planner', {
      method: 'POST',
      body: JSON.stringify({
        title: tpl.title,
        planPeriod: tpl.planPeriod,
        expenseKind: tpl.expenseKind,
        category: tpl.category,
        expectedInr: tpl.expectedInr,
        dueDay: tpl.planPeriod === 'monthly' ? 5 : null,
        isRecurring: tpl.isRecurring,
        reminderEnabled: true,
      }),
    });
    setActivePeriod(tpl.planPeriod);
    await load();
  };

  const handleDelete = async (id: string) => {
    await apiRequest(`/api/finance/planner/${id}`, { method: 'DELETE' });
    await load();
  };

  const scoped = items.filter((i) => i.planPeriod === activePeriod);
  const plannedIncome = scoped
    .filter((i) => i.expenseKind === 'income')
    .reduce((s, i) => s + i.expectedPaise, 0);
  const plannedFixed = scoped
    .filter((i) => i.expenseKind === 'fixed')
    .reduce((s, i) => s + i.expectedPaise, 0);
  const plannedVariable = scoped
    .filter((i) => i.expenseKind === 'variable')
    .reduce((s, i) => s + i.expectedPaise, 0);

  return (
    <motion.div
      variants={staggerContainerVariants}
      initial="hidden"
      animate="visible"
      className="space-y-5 sm:space-y-6"
    >
      <motion.div
        variants={fadeInUpVariants}
        className="flex flex-col sm:flex-row sm:items-center justify-between gap-4"
      >
        <div>
          <h2 className="font-display text-2xl font-bold text-[#0D211B]">
            Student Financial Planner
          </h2>
          <p className="text-sm text-[#4E665D] mt-0.5">
            Separate fixed hostel/tuition commitments from variable spending across monthly and semester cycles.
          </p>
        </div>

        <div className="relative inline-grid grid-cols-2 p-1 bg-[#E9F0EC] rounded-2xl self-start w-full sm:w-auto sm:min-w-[230px]">
          {(['monthly', 'semester'] as const).map((p) => {
            const active = activePeriod === p;
            return (
              <button
                key={p}
                onClick={() => setActivePeriod(p)}
                className={`relative z-10 min-h-[40px] px-4 py-1.5 text-xs font-semibold rounded-xl capitalize transition-colors cursor-pointer whitespace-nowrap ${
                  active ? 'text-[#0D211B]' : 'text-[#4E665D] hover:text-[#0D211B]'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="plannerPeriodPill"
                    transition={SPRING_SNAPPY}
                    className="absolute inset-0 bg-white rounded-xl shadow-xs -z-10"
                  />
                )}
                {p} Plan
              </button>
            );
          })}
        </div>
      </motion.div>

      {/* Summary Cards with Rolling Numbers */}
      <motion.div variants={fadeInUpVariants} className="grid grid-cols-1 sm:grid-cols-3 gap-3.5 sm:gap-4">
        <motion.div
          whileHover={{ y: -2 }}
          transition={SPRING_SNAPPY}
          className="bg-white border border-[#DCE5DF] rounded-3xl p-5 shadow-xs"
        >
          <p className="text-xs text-[#4E665D] capitalize">Expected {activePeriod} Income</p>
          <p className="font-mono tabular-nums text-2xl font-bold text-[#008A50] mt-1">
            <AnimatedRupee value={plannedIncome} fromPaise />
          </p>
        </motion.div>
        <motion.div
          whileHover={{ y: -2 }}
          transition={SPRING_SNAPPY}
          className="bg-white border border-[#DCE5DF] rounded-3xl p-5 shadow-xs"
        >
          <p className="text-xs text-[#4E665D]">Fixed Commitments (Rent, Mess, Fees)</p>
          <p className="font-mono tabular-nums text-2xl font-bold text-[#0D211B] mt-1">
            <AnimatedRupee value={plannedFixed} fromPaise />
          </p>
        </motion.div>
        <motion.div
          whileHover={{ y: -2 }}
          transition={SPRING_SNAPPY}
          className="bg-white border border-[#DCE5DF] rounded-3xl p-5 shadow-xs"
        >
          <p className="text-xs text-[#4E665D]">Variable & Emergency Plan</p>
          <p className="font-mono tabular-nums text-2xl font-bold text-[#00A862] mt-1">
            <AnimatedRupee value={plannedVariable} fromPaise />
          </p>
        </motion.div>
      </motion.div>

      {/* Quick Student Templates (Swipeable Rail on Mobile) */}
      <motion.div
        variants={fadeInUpVariants}
        className="bg-white border border-[#DCE5DF] rounded-3xl p-4 sm:p-5 shadow-xs"
      >
        <p className="text-xs font-semibold text-[#0D211B] mb-3">
          1-Tap Common College Expenses
        </p>
        <div className="flex overflow-x-auto no-scrollbar sm:flex-wrap gap-2 pb-1 -mx-1 px-1 sm:mx-0 sm:px-0">
          {STUDENT_TEMPLATES.map((tpl) => (
            <motion.button
              key={tpl.title}
              type="button"
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.94 }}
              transition={SPRING_BOUNCY}
              onClick={() => handleApplyTemplate(tpl)}
              className="min-h-[40px] px-3.5 py-2 text-xs font-medium text-[#0D211B] bg-[#F4F7F5] hover:bg-[#EEF9F3] hover:text-[#008A50] border border-[#DCE5DF] hover:border-[#008A50]/40 rounded-xl transition-colors cursor-pointer shrink-0 whitespace-nowrap"
            >
              + {tpl.title} (₹{tpl.expectedInr.toLocaleString('en-IN')} · {tpl.planPeriod})
            </motion.button>
          ))}
        </div>
      </motion.div>

      {/* Add Custom Planner Item */}
      <motion.form
        variants={fadeInUpVariants}
        onSubmit={handleAdd}
        className="bg-white border border-[#DCE5DF] rounded-3xl p-4 sm:p-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3.5 sm:gap-4 items-end shadow-xs"
      >
        <div className="lg:col-span-2">
          <label className="block text-xs font-semibold text-[#0D211B] mb-1.5">Item Name</label>
          <input
            type="text"
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g., PG Rent, Bus Pass, Exam Fee"
            className="w-full min-h-[44px] px-3.5 py-2.5 text-base sm:text-sm border border-[#CFDCD4] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#008A50]/25 focus:border-[#008A50]"
          />
        </div>
        <div>
          <label className="block text-xs font-semibold text-[#0D211B] mb-1.5">Type</label>
          <select
            value={expenseKind}
            onChange={(e) => setExpenseKind(e.target.value as typeof expenseKind)}
            className="w-full min-h-[44px] px-3.5 py-2.5 text-base sm:text-sm bg-white border border-[#CFDCD4] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#008A50]/25 focus:border-[#008A50]"
          >
            <option value="fixed">Fixed Expense</option>
            <option value="variable">Variable Expense</option>
            <option value="income">Expected Income</option>
          </select>
        </div>
        <div>
          <label className="block text-xs font-semibold text-[#0D211B] mb-1.5">Category</label>
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className="w-full min-h-[44px] px-3.5 py-2.5 text-base sm:text-sm bg-white border border-[#CFDCD4] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#008A50]/25 focus:border-[#008A50]"
          >
            {[
              'Accommodation',
              'Food',
              'Education',
              'Transportation',
              'Mobile and Internet',
              'Personal Care',
              'Healthcare',
              'Monthly Allowance',
              'Scholarship',
              'Other',
            ].map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-xs font-semibold text-[#0D211B] mb-1.5">Expected (₹)</label>
          <input
            type="number"
            inputMode="decimal"
            required
            min="0"
            value={expectedInr}
            onChange={(e) => setExpectedInr(e.target.value)}
            placeholder="3500"
            className="w-full min-h-[44px] px-3.5 py-2.5 text-base sm:text-sm font-mono border border-[#CFDCD4] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#008A50]/25 focus:border-[#008A50]"
          />
        </div>
        <div>
          <label className="block text-xs font-semibold text-[#0D211B] mb-1.5">Due Day (1–31)</label>
          <input
            type="number"
            inputMode="numeric"
            min="1"
            max="31"
            value={dueDay}
            onChange={(e) => setDueDay(e.target.value)}
            placeholder="5"
            className="w-full min-h-[44px] px-3.5 py-2.5 text-base sm:text-sm font-mono border border-[#CFDCD4] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#008A50]/25 focus:border-[#008A50]"
          />
        </div>
        <div className="sm:col-span-2 lg:col-span-6 flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
          <label className="inline-flex items-center gap-2.5 text-xs font-medium text-[#4E665D] cursor-pointer min-h-[40px]">
            <input
              type="checkbox"
              checked={isRecurring}
              onChange={(e) => setIsRecurring(e.target.checked)}
              className="w-4 h-4 accent-[#008A50]"
            />
            Recurring expense (uncheck for one-time semester purchase)
          </label>
          <motion.button
            whileHover={{ scale: 1.01 }}
            whileTap={{ scale: 0.97 }}
            type="submit"
            className="min-h-[44px] w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-5 py-2.5 text-xs font-semibold text-white bg-[#0D211B] hover:bg-[#17352B] rounded-xl cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-4 h-4" /> Add to {activePeriod} Plan
          </motion.button>
        </div>
      </motion.form>

      {/* Planned Items List / Table */}
      <motion.div
        variants={fadeInUpVariants}
        className="bg-white border border-[#DCE5DF] rounded-3xl overflow-hidden shadow-xs"
      >
        {loading ? (
          <div className="p-6 space-y-3">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-14 rounded-2xl bg-[#EEF3F0] animate-pulse" />
            ))}
          </div>
        ) : scoped.length === 0 ? (
          <div className="p-10 text-center">
            <p className="text-sm font-semibold text-[#0D211B] mb-1">
              No {activePeriod} planner items yet
            </p>
            <p className="text-xs text-[#4E665D]">
              Tap a quick-add campus template above or add your custom rent, mess, and fee plan.
            </p>
          </div>
        ) : (
          <>
            {/* Mobile Planner Card List */}
            <div className="md:hidden divide-y divide-[#EEF3F0]">
              <AnimatePresence initial={false}>
                {scoped.map((item) => (
                  <motion.div
                    key={item.id}
                    layout
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, x: -24 }}
                    transition={SPRING_SNAPPY}
                    className="p-4 flex items-start justify-between gap-3"
                  >
                    <div className="min-w-0 space-y-1">
                      <p className="font-semibold text-sm text-[#0D211B]">{item.title}</p>
                      <p className="text-xs text-[#4E665D] capitalize">
                        {item.category} · {item.expenseKind} · {item.isRecurring ? 'Recurring' : 'One-time'}
                      </p>
                      <p className="text-xs text-[#4E665D] inline-flex items-center gap-1">
                        {item.dueDay ? (
                          <>
                            <Calendar className="w-3.5 h-3.5 text-[#008A50]" /> Day {item.dueDay}
                          </>
                        ) : (
                          'Flexible schedule'
                        )}
                      </p>
                    </div>
                    <div className="text-right shrink-0 flex flex-col items-end gap-1.5">
                      <p className="font-mono tabular-nums text-sm font-bold text-[#0D211B]">
                        {formatInrFromPaise(item.expectedPaise)}
                      </p>
                      {item.expenseKind !== 'income' && (
                        <p className="font-mono tabular-nums text-[11px] text-[#4E665D]">
                          Actual: {formatInrFromPaise(item.actualMonthCategoryPaise)}
                        </p>
                      )}
                      <motion.button
                        whileTap={{ scale: 0.92 }}
                        onClick={() => handleDelete(item.id)}
                        aria-label={`Remove ${item.title}`}
                        className="min-w-[40px] min-h-[40px] inline-flex items-center justify-center text-[#4E665D] hover:text-red-600 bg-[#E9F0EC] rounded-xl cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </motion.button>
                    </div>
                  </motion.div>
                ))}
              </AnimatePresence>
            </div>

            {/* Desktop Planner Table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#DCE5DF] text-xs text-[#4E665D]">
                    <th className="py-3 px-5 font-medium">Item</th>
                    <th className="py-3 px-4 font-medium">Classification</th>
                    <th className="py-3 px-4 font-medium">Schedule</th>
                    <th className="py-3 px-4 font-medium text-right">Planned</th>
                    <th className="py-3 px-4 font-medium text-right">Category Actual (This Mo)</th>
                    <th className="py-3 px-5 font-medium text-right">Remove</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EEF3F0] text-sm">
                  {scoped.map((item) => (
                    <tr key={item.id} className="hover:bg-[#F4F7F5]/70 transition-colors">
                      <td className="py-3.5 px-5">
                        <p className="font-medium text-[#0D211B]">{item.title}</p>
                        <p className="text-xs text-[#4E665D]">{item.category}</p>
                      </td>
                      <td className="py-3.5 px-4 text-xs text-[#4E665D] capitalize">
                        {item.expenseKind} · {item.isRecurring ? 'Recurring' : 'One-time'}
                      </td>
                      <td className="py-3.5 px-4 text-xs text-[#4E665D]">
                        {item.dueDay ? (
                          <span className="inline-flex items-center gap-1">
                            <Calendar className="w-3.5 h-3.5 text-[#008A50]" /> Day {item.dueDay}
                          </span>
                        ) : (
                          'Flexible'
                        )}
                      </td>
                      <td className="py-3.5 px-4 font-mono tabular-nums text-right font-semibold text-[#0D211B]">
                        {formatInrFromPaise(item.expectedPaise)}
                      </td>
                      <td className="py-3.5 px-4 font-mono tabular-nums text-right text-[#4E665D]">
                        {item.expenseKind === 'income'
                          ? '—'
                          : formatInrFromPaise(item.actualMonthCategoryPaise)}
                      </td>
                      <td className="py-3.5 px-5 text-right">
                        <button
                          onClick={() => handleDelete(item.id)}
                          className="p-1.5 text-[#4E665D] hover:text-red-600 rounded-lg hover:bg-red-50 cursor-pointer transition-colors"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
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
