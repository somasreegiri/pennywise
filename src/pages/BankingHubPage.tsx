import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Clock,
  ExternalLink,
  GitCompare,
  History,
  Search,
  Sparkles,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { apiRequest } from '../services/api';
import type { BankRecord, BankingProduct } from '../types';
import { BANKING_CATEGORIES } from '../utils/format';
import {
  SPRING_BOUNCY,
  SPRING_SNAPPY,
  fadeInUpVariants,
  fastStaggerContainerVariants,
  routeTransitionVariants,
  staggerContainerVariants,
} from '../utils/motionPresets';

interface BankingHubPageProps {
  onAskPennyWithProducts: (products: BankingProduct[], suggestedPrompt?: string) => void;
}

interface ProductRevision {
  id: string;
  version: number;
  change_summary: string;
  changed_by: string;
  approved_by: string | null;
  created_at: string;
}

const MISSING_COPY = 'Information unavailable — check the official bank source.';

export default function BankingHubPage({ onAskPennyWithProducts }: BankingHubPageProps) {
  const [banks, setBanks] = useState<BankRecord[]>([]);
  const [products, setProducts] = useState<BankingProduct[]>([]);
  const [selectedBank, setSelectedBank] = useState<BankRecord | null>(null);
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [sectorFilter, setSectorFilter] = useState<'All' | 'Public Sector' | 'Private Sector'>('All');
  const [zeroBalanceOnly, setZeroBalanceOnly] = useState(false);
  const [search, setSearch] = useState('');

  // Product detail & revision drawer
  const [activeProduct, setActiveProduct] = useState<BankingProduct | null>(null);
  const [revisions, setRevisions] = useState<ProductRevision[]>([]);

  // Comparison engine
  const [compareIds, setCompareIds] = useState<string[]>([]);
  const [compareOpen, setCompareOpen] = useState(false);
  const [compareResult, setCompareResult] = useState<{
    products: BankingProduct[];
    comparableWarning: string | null;
    tradeOffs: string[];
  } | null>(null);
  const [loading, setLoading] = useState(true);

  const loadBanksAndProducts = async () => {
    setLoading(true);
    try {
      const bankQs = new URLSearchParams();
      if (sectorFilter !== 'All') bankQs.set('classification', sectorFilter);
      if (search.trim()) bankQs.set('search', search.trim());

      const prodQs = new URLSearchParams();
      if (selectedBank) prodQs.set('bankId', selectedBank.id);
      if (selectedCategory !== 'All') prodQs.set('category', selectedCategory);
      if (zeroBalanceOnly) prodQs.set('zeroBalance', 'true');

      const [bankRes, prodRes] = await Promise.all([
        apiRequest<{ banks: BankRecord[] }>(`/api/banks?${bankQs.toString()}`),
        apiRequest<{ products: BankingProduct[] }>(`/api/banks/products?${prodQs.toString()}`),
      ]);
      setBanks(bankRes.banks);
      setProducts(prodRes.products);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadBanksAndProducts();
  }, [selectedBank, selectedCategory, sectorFilter, zeroBalanceOnly]);

  const openProductDetail = async (prod: BankingProduct) => {
    setActiveProduct(prod);
    window.scrollTo({ top: 0, behavior: 'smooth' });
    try {
      const data = await apiRequest<{ product: BankingProduct; revisions: ProductRevision[] }>(
        `/api/banks/products/${prod.id}`
      );
      setActiveProduct(data.product);
      setRevisions(data.revisions);
    } catch {
      setRevisions([]);
    }
  };

  const toggleCompare = (id: string) => {
    setCompareIds((prev) =>
      prev.includes(id)
        ? prev.filter((x) => x !== id)
        : prev.length < 3
          ? [...prev, id]
          : prev
    );
  };

  const runComparison = async () => {
    if (compareIds.length < 2) return;
    const data = await apiRequest<{
      products: BankingProduct[];
      comparableWarning: string | null;
      tradeOffs: string[];
    }>(`/api/banks/compare?ids=${encodeURIComponent(compareIds.join(','))}`);
    setCompareResult(data);
    setCompareOpen(true);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const statusMeta = (status: BankingProduct['verification_status']) => {
    if (status === 'Recently verified') {
      return { color: 'text-[#008A50]', icon: CheckCircle2 };
    }
    if (status === 'Review due') {
      return { color: 'text-amber-700', icon: Clock };
    }
    return { color: 'text-red-700', icon: AlertCircle };
  };

  const activeViewKey =
    compareOpen && compareResult
      ? 'compare'
      : activeProduct
        ? `detail-${activeProduct.id}`
        : 'explorer';

  return (
    <AnimatePresence mode="wait">
      {compareOpen && compareResult ? (
        <motion.div
          key={activeViewKey}
          variants={routeTransitionVariants}
          initial="initial"
          animate="animate"
          exit="exit"
          className="space-y-5 sm:space-y-6"
        >
          {(() => {
            const compared = compareResult.products;
            const rows: Array<{ label: string; getValue: (p: BankingProduct) => string }> = [
              { label: 'Bank & Sector', getValue: (p) => `${p.bank_name} (${p.bank_classification})` },
              { label: 'Service Category', getValue: (p) => p.category },
              { label: 'Variant', getValue: (p) => p.variant },
              {
                label: 'Zero-Balance Option',
                getValue: (p) =>
                  p.zero_balance_available ? 'Yes — ₹0 option available' : 'No — AMB / deposit applies',
              },
              {
                label: 'Minimum Balance / Deposit',
                getValue: (p) => p.minimum_balance_or_deposit || MISSING_COPY,
              },
              { label: 'Interest Rate Guidance', getValue: (p) => p.interest_rate || MISSING_COPY },
              { label: 'Fees & Charges', getValue: (p) => p.fees_and_charges || MISSING_COPY },
              {
                label: 'Debit Card Conditions',
                getValue: (p) => p.debit_card_conditions || MISSING_COPY,
              },
              { label: 'Eligibility', getValue: (p) => p.eligibility || MISSING_COPY },
              {
                label: 'Student Benefits',
                getValue: (p) => p.student_benefits_summary || MISSING_COPY,
              },
              {
                label: 'Verification Status',
                getValue: (p) => `${p.verification_status} (Verified ${p.last_verified_date})`,
              },
            ];

            return (
              <>
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <motion.button
                    whileTap={{ scale: 0.96 }}
                    onClick={() => setCompareOpen(false)}
                    className="min-h-[44px] inline-flex items-center gap-1.5 text-sm font-semibold text-[#0D211B] hover:text-[#008A50] cursor-pointer self-start"
                  >
                    <ArrowLeft className="w-4 h-4" /> Back to Banking Hub
                  </motion.button>

                  <motion.button
                    whileHover={{ scale: 1.01 }}
                    whileTap={{ scale: 0.97 }}
                    onClick={() =>
                      onAskPennyWithProducts(
                        compared,
                        `Compare ${compared.map((p) => p.name).join(' vs ')} for a college student in India. Highlight minimum balance risk, charges, and trade-offs.`
                      )
                    }
                    className="min-h-[44px] inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#008A50] hover:bg-[#00A862] rounded-xl cursor-pointer whitespace-nowrap"
                  >
                    <Sparkles className="w-3.5 h-3.5" /> Ask Penny AI to Explain Comparison
                  </motion.button>
                </div>

                <div>
                  <h2 className="font-display text-2xl font-bold text-[#0D211B]">
                    Banking Product Comparison Engine
                  </h2>
                  <p className="text-sm text-[#4E665D] mt-0.5">
                    Transparent side-by-side comparison without arbitrary ranking scores. Always confirm latest rates on official bank portals.
                  </p>
                </div>

                {compareResult.comparableWarning && (
                  <div className="p-4 bg-amber-50 border border-amber-200 rounded-2xl text-xs text-amber-900">
                    {compareResult.comparableWarning}
                  </div>
                )}

                {/* Mobile Stacked Comparison Cards */}
                <div className="md:hidden space-y-4">
                  {rows.map((r) => (
                    <div
                      key={r.label}
                      className="bg-white border border-[#DCE5DF] rounded-2xl p-4 space-y-2.5"
                    >
                      <p className="text-xs font-bold uppercase tracking-wider text-[#008A50]">
                        {r.label}
                      </p>
                      <div className="divide-y divide-[#EEF3F0]">
                        {compared.map((p) => (
                          <div key={p.id} className="py-2 first:pt-0 last:pb-0">
                            <p className="text-xs font-bold text-[#0D211B]">
                              {p.bank_short_code} · {p.name}
                            </p>
                            <p className="text-xs text-[#4E665D] mt-0.5 leading-relaxed">
                              {r.getValue(p)}
                            </p>
                          </div>
                        ))}
                      </div>
                    </div>
                  ))}
                  <div className="bg-white border border-[#DCE5DF] rounded-2xl p-4 space-y-2">
                    <p className="text-xs font-bold uppercase tracking-wider text-[#008A50]">
                      Official Sources
                    </p>
                    <div className="flex flex-wrap gap-2">
                      {compared.map((p) => (
                        <a
                          key={p.id}
                          href={p.official_source_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="min-h-[40px] inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-[#008A50] bg-[#EEF9F3] rounded-xl"
                        >
                          Verify on {p.bank_short_code} <ExternalLink className="w-3 h-3" />
                        </a>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Desktop Side-by-Side Comparison Table */}
                <div className="hidden md:block bg-white border border-[#DCE5DF] rounded-3xl overflow-x-auto">
                  <table className="w-full text-left border-collapse min-w-[680px]">
                    <thead>
                      <tr className="border-b border-[#DCE5DF] bg-[#F4F7F5]">
                        <th className="py-4 px-5 text-xs font-semibold text-[#4E665D] w-52">Criteria</th>
                        {compared.map((p) => (
                          <th key={p.id} className="py-4 px-5 text-sm font-bold text-[#0D211B]">
                            <p className="text-xs font-medium text-[#008A50]">{p.bank_short_code}</p>
                            <p>{p.name}</p>
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#EEF3F0] text-xs">
                      {rows.map((r) => (
                        <tr key={r.label}>
                          <td className="py-3.5 px-5 font-semibold text-[#0D211B] align-top">
                            {r.label}
                          </td>
                          {compared.map((p) => (
                            <td
                              key={p.id}
                              className="py-3.5 px-5 text-[#4E665D] leading-relaxed align-top"
                            >
                              {r.getValue(p)}
                            </td>
                          ))}
                        </tr>
                      ))}
                      <tr>
                        <td className="py-3.5 px-5 font-semibold text-[#0D211B]">Official Source</td>
                        {compared.map((p) => (
                          <td key={p.id} className="py-3.5 px-5">
                            <a
                              href={p.official_source_url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 text-[#008A50] font-semibold hover:underline"
                            >
                              Verify on {p.bank_short_code} site <ExternalLink className="w-3 h-3" />
                            </a>
                          </td>
                        ))}
                      </tr>
                    </tbody>
                  </table>
                </div>

                {/* Trade-Off Analysis */}
                <div className="bg-white border border-[#DCE5DF] rounded-3xl p-5 sm:p-6 space-y-2.5">
                  <h3 className="font-display text-base font-bold text-[#0D211B]">
                    Key Trade-Offs to Weigh
                  </h3>
                  <ul className="space-y-2 text-sm text-[#4E665D] list-disc pl-5">
                    {compareResult.tradeOffs.map((t, idx) => (
                      <li key={idx}>{t}</li>
                    ))}
                  </ul>
                </div>
              </>
            );
          })()}
        </motion.div>
      ) : activeProduct ? (
        <motion.div
          key={activeViewKey}
          variants={routeTransitionVariants}
          initial="initial"
          animate="animate"
          exit="exit"
          className="space-y-5 sm:space-y-6"
        >
          {(() => {
            const meta = statusMeta(activeProduct.verification_status);
            const StatusIcon = meta.icon;
            return (
              <>
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <motion.button
                    whileTap={{ scale: 0.96 }}
                    onClick={() => setActiveProduct(null)}
                    className="min-h-[44px] inline-flex items-center gap-1.5 text-sm font-semibold text-[#0D211B] hover:text-[#008A50] cursor-pointer self-start"
                  >
                    <ArrowLeft className="w-4 h-4" /> Back to Banking Explorer
                  </motion.button>

                  <div className="flex flex-wrap items-center gap-2.5">
                    <a
                      href={activeProduct.official_source_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="min-h-[44px] flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold text-[#0D211B] bg-white border border-[#CFDCD4] hover:border-[#0D211B] rounded-xl whitespace-nowrap"
                    >
                      Official Bank Source <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                    <motion.button
                      whileTap={{ scale: 0.96 }}
                      onClick={() =>
                        onAskPennyWithProducts(
                          [activeProduct],
                          `I selected ${activeProduct.name} (${activeProduct.bank_name}). Explain what I should consider as a college student in India.`
                        )
                      }
                      className="min-h-[44px] flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#008A50] hover:bg-[#00A862] rounded-xl cursor-pointer whitespace-nowrap"
                    >
                      <Sparkles className="w-3.5 h-3.5" /> Ask Penny AI
                    </motion.button>
                  </div>
                </div>

                <div className="bg-white border border-[#DCE5DF] rounded-3xl p-5 sm:p-8 space-y-6 shadow-xs">
                  <div className="pb-5 border-b border-[#DCE5DF]">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-[#4E665D] mb-2">
                      <span className="font-semibold text-[#0D211B]">{activeProduct.bank_name}</span>
                      <span>·</span>
                      <span>{activeProduct.category}</span>
                      <span>·</span>
                      <span>{activeProduct.variant}</span>
                      <span>·</span>
                      <span className={`inline-flex items-center gap-1 font-semibold ${meta.color}`}>
                        <StatusIcon className="w-3.5 h-3.5" /> {activeProduct.verification_status}
                      </span>
                    </div>
                    <h2 className="font-display text-2xl font-bold text-[#0D211B]">
                      {activeProduct.name}
                    </h2>
                    <p className="text-sm text-[#4E665D] mt-2 leading-relaxed">
                      {activeProduct.description}
                    </p>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-5 sm:gap-6 text-sm">
                    {[
                      { label: 'Minimum Balance / Deposit', value: activeProduct.minimum_balance_or_deposit },
                      { label: 'Interest Rate Guidance', value: activeProduct.interest_rate },
                      { label: 'Eligibility', value: activeProduct.eligibility },
                      { label: 'Fees & Charges', value: activeProduct.fees_and_charges },
                      { label: 'Debit Card Conditions', value: activeProduct.debit_card_conditions },
                      { label: 'Applicable Conditions & Restrictions', value: activeProduct.applicable_conditions },
                      { label: 'Student Benefits Summary', value: activeProduct.student_benefits_summary },
                      {
                        label: 'Verification & Review Dates',
                        value: `Last verified: ${activeProduct.last_verified_date} · Next scheduled review: ${activeProduct.next_review_date} · Version v${activeProduct.version}`,
                      },
                    ].map((field) => (
                      <div key={field.label} className="space-y-1">
                        <p className="text-xs font-semibold text-[#4E665D]">{field.label}</p>
                        <p className="text-sm text-[#0D211B] leading-relaxed">
                          {field.value || MISSING_COPY}
                        </p>
                      </div>
                    ))}
                  </div>

                  <div className="pt-5 border-t border-[#DCE5DF] flex flex-wrap items-center justify-between gap-4 text-xs text-[#4E665D]">
                    <span>
                      Source document: {activeProduct.source_document_label || 'Official Bank Portal'}
                    </span>
                    <span>
                      Rates and bank tariffs change periodically. Always confirm terms on the official bank page before applying.
                    </span>
                  </div>
                </div>

                {/* Revision History */}
                <div className="bg-white border border-[#DCE5DF] rounded-3xl p-5 sm:p-6">
                  <div className="flex items-center gap-2 mb-4">
                    <History className="w-4 h-4 text-[#008A50]" />
                    <h3 className="font-display text-base font-semibold text-[#0D211B]">
                      Verification Revision History
                    </h3>
                  </div>
                  {revisions.length === 0 ? (
                    <p className="text-xs text-[#4E665D]">No revision records available.</p>
                  ) : (
                    <div className="divide-y divide-[#EEF3F0] text-xs">
                      {revisions.map((rev) => (
                        <div key={rev.id} className="py-2.5 flex items-center justify-between gap-4">
                          <div>
                            <span className="font-mono font-semibold text-[#0D211B]">
                              v{rev.version}
                            </span>
                            <span className="mx-2 text-[#DCE5DF]">·</span>
                            <span className="text-[#0D211B]">{rev.change_summary}</span>
                          </div>
                          <span className="font-mono text-[#4E665D] shrink-0">
                            {rev.created_at.slice(0, 10)}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </>
            );
          })()}
        </motion.div>
      ) : (
        <motion.div
          key={activeViewKey}
          variants={staggerContainerVariants}
          initial="hidden"
          animate="visible"
          className="space-y-5 sm:space-y-6 pb-16 lg:pb-0"
        >
          <motion.div
            variants={fadeInUpVariants}
            className="flex flex-col lg:flex-row lg:items-end justify-between gap-4"
          >
            <div>
              <h2 className="font-display text-2xl font-bold text-[#0D211B]">
                Indian Banking Intelligence Hub
              </h2>
              <p className="text-sm text-[#4E665D] mt-0.5">
                Explore source-backed student banking products across SBI, HDFC, ICICI, PNB, and Axis Bank. Compare options or send any product straight to Penny AI.
              </p>
            </div>
          </motion.div>

          {/* Bank Selector Controls & Swipeable Mobile Rail */}
          <motion.div variants={fadeInUpVariants} className="space-y-3.5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="relative inline-flex p-1 bg-[#E9F0EC] rounded-2xl self-start">
                {(['All', 'Public Sector', 'Private Sector'] as const).map((sec) => {
                  const active = sectorFilter === sec;
                  return (
                    <button
                      key={sec}
                      onClick={() => setSectorFilter(sec)}
                      className={`relative z-10 min-h-[36px] px-3 py-1 text-xs font-semibold rounded-xl transition-colors cursor-pointer whitespace-nowrap ${
                        active ? 'text-[#0D211B]' : 'text-[#4E665D] hover:text-[#0D211B]'
                      }`}
                    >
                      {active && (
                        <motion.span
                          layoutId="bankSectorPill"
                          transition={SPRING_SNAPPY}
                          className="absolute inset-0 bg-white rounded-xl shadow-xs -z-10"
                        />
                      )}
                      {sec}
                    </button>
                  );
                })}
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  loadBanksAndProducts();
                }}
                className="flex items-center gap-2 w-full sm:w-auto"
              >
                <div className="relative flex-1 sm:w-56">
                  <Search className="w-4 h-4 text-[#4E665D] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Search Indian banks..."
                    className="w-full min-h-[44px] pl-9 pr-3 py-2 text-base sm:text-xs bg-white border border-[#CFDCD4] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#008A50]/25 focus:border-[#008A50]"
                  />
                </div>
                <motion.button
                  whileTap={{ scale: 0.96 }}
                  type="submit"
                  className="min-h-[44px] px-4 py-2 text-xs font-semibold bg-white border border-[#CFDCD4] rounded-xl hover:bg-[#E9F0EC] cursor-pointer whitespace-nowrap"
                >
                  Search
                </motion.button>
              </form>
            </div>

            {/* Horizontal swipeable bank cards on mobile, 5-column grid on desktop */}
            <div className="flex overflow-x-auto no-scrollbar snap-x snap-mandatory gap-3 pb-1 -mx-1 px-1 lg:mx-0 lg:px-0 lg:grid lg:grid-cols-5 lg:overflow-visible">
              {banks.map((b) => {
                const active = selectedBank?.id === b.id;
                return (
                  <motion.button
                    key={b.id}
                    whileHover={{ y: -2 }}
                    whileTap={{ scale: 0.97 }}
                    transition={SPRING_SNAPPY}
                    onClick={() => setSelectedBank(active ? null : b)}
                    className={`min-w-[200px] sm:min-w-[210px] lg:min-w-0 snap-start text-left p-4 rounded-2xl border transition-colors cursor-pointer shrink-0 ${
                      active
                        ? 'bg-[#0D211B] text-white border-[#0D211B] shadow-md'
                        : 'bg-white text-[#0D211B] border-[#DCE5DF] hover:border-[#008A50]'
                    }`}
                  >
                    <div className="flex items-center justify-between mb-2">
                      <span
                        className={`font-display text-sm font-bold ${
                          active ? 'text-[#C8F94E]' : 'text-[#008A50]'
                        }`}
                      >
                        {b.short_code}
                      </span>
                      <span className={`text-[11px] ${active ? 'text-[#9CC7B4]' : 'text-[#4E665D]'}`}>
                        {b.classification === 'Public Sector' ? 'Public' : 'Private'}
                      </span>
                    </div>
                    <p className="font-display text-sm font-semibold leading-snug">{b.name}</p>
                    <p className={`text-xs mt-1.5 ${active ? 'text-[#9CC7B4]' : 'text-[#4E665D]'}`}>
                      {b.product_count || 0} products · {b.verification_status}
                    </p>
                  </motion.button>
                );
              })}
            </div>
          </motion.div>

          {/* Service Category Explorer Filter (Horizontal Swipeable Rail on Mobile) */}
          <motion.div
            variants={fadeInUpVariants}
            className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-3 border-t border-[#DCE5DF]"
          >
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1 -mx-1 px-1 sm:flex-wrap sm:overflow-visible">
              {BANKING_CATEGORIES.map((cat) => {
                const active = selectedCategory === cat;
                return (
                  <motion.button
                    key={cat}
                    whileTap={{ scale: 0.95 }}
                    onClick={() => setSelectedCategory(cat)}
                    className={`relative min-h-[38px] px-3.5 py-1.5 text-xs font-semibold rounded-xl border transition-colors cursor-pointer shrink-0 whitespace-nowrap ${
                      active
                        ? 'text-white border-transparent'
                        : 'bg-white text-[#0D211B] border-[#DCE5DF] hover:border-[#008A50]'
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId="bankCatPill"
                        transition={SPRING_SNAPPY}
                        className="absolute inset-0 bg-[#008A50] rounded-xl -z-10"
                      />
                    )}
                    <span className="relative z-10">{cat}</span>
                  </motion.button>
                );
              })}
            </div>

            <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#0D211B] cursor-pointer shrink-0 min-h-[40px]">
              <input
                type="checkbox"
                checked={zeroBalanceOnly}
                onChange={(e) => setZeroBalanceOnly(e.target.checked)}
                className="w-4 h-4 accent-[#008A50]"
              />
              Zero-balance options only
            </label>
          </motion.div>

          {/* Product Cards Grid */}
          {loading ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {[1, 2, 3, 4].map((i) => (
                <div key={i} className="h-56 rounded-3xl bg-white border border-[#DCE5DF] animate-pulse" />
              ))}
            </div>
          ) : products.length === 0 ? (
            <div className="bg-white border border-[#DCE5DF] rounded-3xl p-10 text-center">
              <p className="text-sm font-semibold text-[#0D211B]">
                No banking products match these filters.
              </p>
              <motion.button
                whileTap={{ scale: 0.95 }}
                onClick={() => {
                  setSelectedBank(null);
                  setSelectedCategory('All');
                  setZeroBalanceOnly(false);
                }}
                className="mt-3 min-h-[40px] px-4 py-2 text-xs font-semibold text-[#008A50] bg-[#EEF9F3] rounded-xl cursor-pointer"
              >
                Reset all filters
              </motion.button>
            </div>
          ) : (
            <motion.div
              variants={fastStaggerContainerVariants}
              initial="hidden"
              animate="visible"
              className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-5"
            >
              {products.map((prod) => {
                const meta = statusMeta(prod.verification_status);
                const StatusIcon = meta.icon;
                const inCompare = compareIds.includes(prod.id);
                return (
                  <motion.div
                    key={prod.id}
                    variants={fadeInUpVariants}
                    whileHover={{ y: -3 }}
                    transition={SPRING_SNAPPY}
                    className={`bg-white border rounded-3xl p-5 sm:p-6 flex flex-col justify-between gap-4 shadow-xs transition-colors ${
                      inCompare ? 'border-[#0D211B] ring-1 ring-[#0D211B]/10' : 'border-[#DCE5DF]'
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2 text-xs text-[#4E665D] mb-1.5">
                        <span>
                          <strong className="text-[#0D211B]">{prod.bank_short_code}</strong> · {prod.category}
                        </span>
                        <span className={`inline-flex items-center gap-1 font-medium ${meta.color}`}>
                          <StatusIcon className="w-3.5 h-3.5" />
                          {prod.verification_status}
                        </span>
                      </div>

                      <h3 className="font-display text-base font-bold text-[#0D211B] mb-1.5">
                        {prod.name}
                      </h3>
                      <p className="text-xs text-[#4E665D] leading-relaxed mb-4">
                        {prod.description}
                      </p>

                      <div className="space-y-1.5 text-xs border-t border-[#EEF3F0] pt-3">
                        <p className="text-[#0D211B]">
                          <span className="font-semibold text-[#4E665D]">Min Balance / Deposit: </span>
                          {prod.minimum_balance_or_deposit || MISSING_COPY}
                        </p>
                        <p className="text-[#0D211B]">
                          <span className="font-semibold text-[#4E665D]">Student Note: </span>
                          {prod.student_benefits_summary || MISSING_COPY}
                        </p>
                        <p className="text-[11px] text-[#4E665D] font-mono">
                          Verified {prod.last_verified_date} · Next review {prod.next_review_date}
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-[#EEF3F0]">
                      <div className="flex items-center gap-2">
                        <motion.button
                          whileTap={{ scale: 0.95 }}
                          onClick={() => openProductDetail(prod)}
                          className="min-h-[40px] px-3.5 py-1.5 text-xs font-semibold text-[#0D211B] bg-[#E9F0EC] hover:bg-[#DCE5DF] rounded-xl cursor-pointer whitespace-nowrap"
                        >
                          Full Details
                        </motion.button>
                        <motion.button
                          whileTap={{ scale: 0.95 }}
                          transition={SPRING_BOUNCY}
                          onClick={() => toggleCompare(prod.id)}
                          className={`min-h-[40px] px-3.5 py-1.5 text-xs font-semibold rounded-xl border transition-colors cursor-pointer whitespace-nowrap ${
                            inCompare
                              ? 'bg-[#0D211B] text-[#C8F94E] border-[#0D211B]'
                              : 'bg-white text-[#0D211B] border-[#DCE5DF] hover:border-[#0D211B]'
                          }`}
                        >
                          {inCompare ? 'Selected ✓' : '+ Compare'}
                        </motion.button>
                      </div>

                      <motion.button
                        whileTap={{ scale: 0.95 }}
                        onClick={() =>
                          onAskPennyWithProducts(
                            [prod],
                            `I selected ${prod.name} from ${prod.bank_name}. Explain what I should check before opening or using it as a college student.`
                          )
                        }
                        className="min-h-[40px] inline-flex items-center gap-1 px-2 text-xs font-semibold text-[#008A50] hover:underline cursor-pointer whitespace-nowrap"
                      >
                        <Sparkles className="w-3.5 h-3.5" /> Ask Penny AI
                      </motion.button>
                    </div>
                  </motion.div>
                );
              })}
            </motion.div>
          )}

          {/* Floating Sticky Compare Tray (Bouncy Spring Slide-Up) */}
          <AnimatePresence>
            {compareIds.length > 0 && (
              <motion.div
                initial={{ opacity: 0, y: 28, scale: 0.95 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 28, scale: 0.95 }}
                transition={SPRING_BOUNCY}
                className="fixed bottom-20 lg:bottom-6 left-4 right-4 lg:left-auto lg:right-8 z-30 max-w-md lg:ml-auto bg-[#0D211B] text-white rounded-2xl px-4 py-3 shadow-xl border border-[#1E3B31] flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <p className="text-xs font-bold text-[#C8F94E] font-mono tabular-nums">
                    {compareIds.length}/3 Selected
                  </p>
                  <p className="text-[11px] text-[#9CC7B4] truncate">
                    {compareIds.length < 2
                      ? 'Pick 1 more product to compare'
                      : 'Ready for side-by-side comparison'}
                  </p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <motion.button
                    whileTap={{ scale: 0.95 }}
                    onClick={runComparison}
                    disabled={compareIds.length < 2}
                    className="min-h-[40px] inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-[#0D211B] bg-[#C8F94E] hover:bg-[#B8EB3E] disabled:opacity-40 rounded-xl cursor-pointer whitespace-nowrap"
                  >
                    <GitCompare className="w-3.5 h-3.5" />
                    Compare
                  </motion.button>
                  <button
                    onClick={() => setCompareIds([])}
                    aria-label="Clear comparison selection"
                    className="min-w-[36px] min-h-[36px] inline-flex items-center justify-center text-[#9CC7B4] hover:text-white rounded-xl hover:bg-white/10 cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
