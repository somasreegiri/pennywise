import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Award, BookOpen, CheckCircle2 } from 'lucide-react';
import { apiRequest } from '../services/api';
import {
  EASE_PREMIUM,
  fadeInUpVariants,
  SPRING_BOUNCY,
  SPRING_SNAPPY,
  staggerContainerVariants,
} from '../utils/motionPresets';

interface LearningTopic {
  slug: string;
  category: string;
  title: string;
  shortTitle: string;
  summary: string;
  keyPoints: string[];
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
}

const TOPICS: LearningTopic[] = [
  {
    slug: 'personal-finance-basics',
    category: 'Foundations',
    shortTitle: 'Basics',
    title: 'Personal Finance Basics for College Students',
    summary:
      'Managing an allowance starts with separating fixed survival costs (hostel, mess, transport) from flexible lifestyle choices and paying your future self first.',
    keyPoints: [
      'Track every UPI scan for 30 days before trying to build a strict budget—awareness beats guesswork.',
      'Separate fixed recurring commitments from variable weekend spending.',
      'Even ₹300–₹500 saved monthly builds the habit before your first full-time salary.',
    ],
    question: 'What is the most reliable first step when starting to manage a college allowance?',
    options: [
      'Immediately open a high-fee credit card',
      'Record actual spending across fixed and variable categories for a full month',
      'Keep all cash under a mattress with no tracking',
    ],
    correctIndex: 1,
    explanation:
      'Real spending data reveals leaks (like late-night food orders) so your budget fits reality.',
  },
  {
    slug: 'savings-accounts-amb',
    category: 'Indian Banking',
    shortTitle: 'AMB & BSBDA',
    title: 'Savings Accounts, AMB Penalties & Zero-Balance BSBDA',
    summary:
      'Not all savings accounts are free to hold at low balances. Understanding Average Monthly Balance (AMB) prevents silent penalty deductions.',
    keyPoints: [
      'AMB is the average of your daily closing balances across the month—dropping below it triggers non-maintenance charges at many private banks.',
      'SBI Regular Savings currently carries ₹0 AMB penalty, while RBI BSBDA accounts offer ₹0 balance with a 4-withdrawal monthly cap.',
      'Always check debit card annual maintenance charges (typically ₹150–₹500 + GST) before choosing a fancy card tier.',
    ],
    question: 'Why should students check Average Monthly Balance (AMB) before opening an account?',
    options: [
      'AMB determines your college exam GPA',
      'Falling below AMB can trigger recurring non-maintenance penalty fees',
      'AMB guarantees 15% annual interest',
    ],
    correctIndex: 1,
    explanation:
      'Non-maintenance charges can quickly wipe out modest student savings interest.',
  },
  {
    slug: 'fd-vs-rd',
    category: 'Deposits & Growth',
    shortTitle: 'FD vs RD',
    title: 'Fixed Deposit (FD) vs Recurring Deposit (RD)',
    summary:
      'Both FDs and RDs are predictable bank deposits, but they fit different student cash-flow patterns.',
    keyPoints: [
      'Fixed Deposit (FD): Lock a lump sum (e.g., scholarship or internship bonus) for a chosen tenure.',
      'Recurring Deposit (RD): Deposit a fixed smaller amount every month (starting ₹100–₹1,000) toward a laptop or emergency fund.',
      'Check premature withdrawal penalties (often 0.5%–1%) before locking money you might need next month.',
    ],
    question:
      'Which deposit suits a student saving ₹1,000 every month from their monthly allowance?',
    options: [
      'Recurring Deposit (RD)',
      'A 10-year locked corporate bond',
      'Cash advance on a credit card',
    ],
    correctIndex: 0,
    explanation: 'An RD is designed specifically for regular monthly savings contributions.',
  },
  {
    slug: 'compound-interest-inflation',
    category: 'Deposits & Growth',
    shortTitle: 'Compounding',
    title: 'Compound Interest & Why Inflation Matters',
    summary:
      'Compounding earns interest on previously earned interest, while inflation quietly reduces what ₹1,000 can buy each year.',
    keyPoints: [
      'Indian bank FDs and RDs typically compound quarterly, accelerating growth over multi-year tenures.',
      'If inflation averages 5% and idle cash earns 0%, purchasing power shrinks every year.',
      'Starting small early in college gives compounding more time to work once your income grows.',
    ],
    question:
      'In quarterly compounding, interest is calculated and added to principal how many times per year?',
    options: ['Once', 'Four times', 'Twelve times'],
    correctIndex: 1,
    explanation: 'Quarterly compounding occurs 4 times a year (every 3 months).',
  },
  {
    slug: 'upi-fraud-safety',
    category: 'Digital Safety',
    shortTitle: 'UPI Safety',
    title: 'UPI Safety & Spotting Banking Fraud',
    summary:
      'UPI makes campus life effortless, but social-engineering scams target students through fake refund links and collect requests.',
    keyPoints: [
      'Golden Rule: You NEVER need to enter your UPI PIN to RECEIVE money—only to SEND money.',
      'Never share OTPs, ATM PINs, CVV numbers, or install remote-access apps for "KYC updates".',
      'Immediately call 1930 (National Cyber Crime Helpline) and block your card/UPI in your banking app if defrauded.',
    ],
    question:
      'Someone claiming to send you a scholarship refund asks you to enter your UPI PIN on a collect request. What should you do?',
    options: [
      'Enter the PIN quickly before it expires',
      'Decline immediately — receiving money never requires a UPI PIN',
      'Share your debit card CVV instead',
    ],
    correctIndex: 1,
    explanation:
      'Entering your UPI PIN always authorizes an outgoing payment, never an incoming refund.',
  },
  {
    slug: 'education-loans-credit',
    category: 'Loans & Credit',
    shortTitle: 'Edu Loans',
    title: 'Education Loans, Moratorium & Credit Scores',
    summary:
      'Borrowing for higher studies requires understanding moratorium periods, simple vs compound interest during study, and credit history.',
    keyPoints: [
      'Moratorium typically covers course duration plus 6–12 months before EMIs start, but simple interest usually accrues during college.',
      'Paying accrued simple interest during college can significantly reduce your post-graduation loan burden.',
      'Paying every loan EMI or credit bill on time builds a healthy credit score (CIBIL/Experian) for future milestones.',
    ],
    question:
      'Does interest usually stop accruing completely during a standard education loan moratorium?',
    options: [
      'Yes, the loan is always 0% interest during study',
      'No — simple interest generally accrues unless covered by a specific government interest subsidy scheme',
      'Interest only applies after age 40',
    ],
    correctIndex: 1,
    explanation:
      'Unless eligible for central subsidy schemes (like CSIS), simple interest accrues during moratorium.',
  },
  {
    slug: 'emergency-funds-govt-schemes',
    category: 'Planning & Resilience',
    shortTitle: 'Emergency & PPF',
    title: 'Emergency Funds & Government Savings Schemes (PPF)',
    summary:
      'Before chasing high-risk returns, build a liquid safety cushion and understand long-term sovereign-backed Indian schemes.',
    keyPoints: [
      'Aim for an initial student emergency buffer of ₹5,000–₹15,000 (or 3 months of essential hostel/travel expenses) in an easily accessible account.',
      'Public Provident Fund (PPF) offers government-backed long-term compounding (15-year lock-in, ₹500/year minimum) for future wealth.',
      'Never park emergency cash in illiquid lock-in schemes where you cannot access it for a sudden medical or travel need.',
    ],
    question: 'Where should a student keep their short-term emergency fund?',
    options: [
      'In a liquid, low-risk savings account or sweep deposit accessible immediately',
      'In a 15-year locked scheme with no early exit',
      'In high-volatility speculative derivatives',
    ],
    correctIndex: 0,
    explanation: 'Emergency funds prioritize instant safety and liquidity over maximum yield.',
  },
];

interface ProgressRow {
  topic_slug: string;
  completed: number;
  quiz_score: number;
  quiz_total: number;
}

export default function LearningCentrePage() {
  const [progress, setProgress] = useState<Record<string, ProgressRow>>({});
  const [selectedSlug, setSelectedSlug] = useState<string>(TOPICS[0].slug);
  const [selectedAnswer, setSelectedAnswer] = useState<number | null>(null);
  const [submitted, setSubmitted] = useState(false);

  const loadProgress = async () => {
    try {
      const data = await apiRequest<{ progress: ProgressRow[] }>('/api/finance/learning/progress');
      const map: Record<string, ProgressRow> = {};
      for (const p of data.progress) {
        map[p.topic_slug] = p;
      }
      setProgress(map);
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    loadProgress();
  }, []);

  const topic = TOPICS.find((t) => t.slug === selectedSlug) || TOPICS[0];
  const completedCount = TOPICS.filter((t) => progress[t.slug]?.completed).length;

  const handleSelectTopic = (slug: string) => {
    setSelectedSlug(slug);
    setSelectedAnswer(null);
    setSubmitted(false);
  };

  const handleSubmitQuiz = async () => {
    if (selectedAnswer === null) return;
    setSubmitted(true);
    const isCorrect = selectedAnswer === topic.correctIndex;
    await apiRequest('/api/finance/learning/progress', {
      method: 'POST',
      body: JSON.stringify({
        topicSlug: topic.slug,
        completed: true,
        quizScore: isCorrect ? 1 : 0,
        quizTotal: 1,
      }),
    });
    await loadProgress();
  };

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
          <h2 className="font-display text-xl sm:text-2xl font-extrabold text-[#0D211B]">
            Financial Learning Centre
          </h2>
          <p className="text-xs sm:text-sm text-[#4E665D]">
            Practical Indian personal finance lessons and short checks built for students.
          </p>
        </div>

        <div className="bg-[#0D211B] text-white rounded-3xl px-4 py-3 flex items-center gap-3 shrink-0">
          <Award className="w-5 h-5 text-[#C8F94E] shrink-0" />
          <div className="text-xs flex-1 min-w-[150px]">
            <div className="flex items-center justify-between gap-2 mb-1">
              <span className="font-bold">Mastery Progress</span>
              <span className="font-mono text-[#C8F94E]">
                {completedCount}/{TOPICS.length}
              </span>
            </div>
            <div className="h-1.5 bg-white/15 rounded-full overflow-hidden">
              <motion.div
                initial={{ scaleX: 0 }}
                animate={{ scaleX: completedCount / TOPICS.length }}
                transition={{ duration: 0.6, ease: EASE_PREMIUM }}
                style={{ transformOrigin: '0% 50%' }}
                className="h-full w-full bg-[#C8F94E] rounded-full"
              />
            </div>
          </div>
        </div>
      </motion.div>

      {/* Mobile Horizontal Swipeable Topic Rail */}
      <motion.div
        variants={fadeInUpVariants}
        className="lg:hidden flex items-center gap-2 overflow-x-auto no-scrollbar -mx-3.5 px-3.5 py-0.5"
      >
        {TOPICS.map((t) => {
          const done = Boolean(progress[t.slug]?.completed);
          const active = t.slug === topic.slug;
          return (
            <motion.button
              key={t.slug}
              whileTap={{ scale: 0.94 }}
              onClick={() => handleSelectTopic(t.slug)}
              className={`min-h-[42px] inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold rounded-2xl border whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                active
                  ? 'bg-[#0D211B] text-[#C8F94E] border-[#0D211B]'
                  : 'bg-white text-[#0D211B] border-[#DCE5DF]'
              }`}
            >
              <span>{t.shortTitle}</span>
              {done && (
                <CheckCircle2
                  className={`w-3.5 h-3.5 ${active ? 'text-[#C8F94E]' : 'text-[#008A50]'}`}
                />
              )}
            </motion.button>
          );
        })}
      </motion.div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 sm:gap-6">
        {/* Desktop Topic Selector */}
        <motion.div
          variants={fadeInUpVariants}
          className="hidden lg:block lg:col-span-4 bg-white border border-[#DCE5DF] rounded-3xl divide-y divide-[#EEF3F0] overflow-hidden h-fit"
        >
          {TOPICS.map((t) => {
            const done = Boolean(progress[t.slug]?.completed);
            const active = t.slug === topic.slug;
            return (
              <motion.button
                key={t.slug}
                whileTap={{ scale: 0.985 }}
                onClick={() => handleSelectTopic(t.slug)}
                className={`w-full text-left p-4 transition-colors cursor-pointer flex items-start justify-between gap-3 ${
                  active ? 'bg-[#0D211B] text-white' : 'hover:bg-[#F4F7F5] text-[#0D211B]'
                }`}
              >
                <div>
                  <p className={`text-[11px] font-bold ${active ? 'text-[#C8F94E]' : 'text-[#4E665D]'}`}>
                    {t.category}
                  </p>
                  <p className="text-sm font-bold mt-0.5 leading-snug">{t.title}</p>
                </div>
                {done && (
                  <CheckCircle2
                    className={`w-4 h-4 shrink-0 mt-1 ${
                      active ? 'text-[#C8F94E]' : 'text-[#008A50]'
                    }`}
                  />
                )}
              </motion.button>
            );
          })}
        </motion.div>

        {/* Animated Lesson & Quiz Content */}
        <div className="lg:col-span-8">
          <AnimatePresence mode="wait">
            <motion.div
              key={topic.slug}
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.25, ease: EASE_PREMIUM }}
              className="bg-white border border-[#DCE5DF] rounded-3xl p-5 sm:p-8 space-y-6"
            >
              <div>
                <p className="text-xs font-bold text-[#008A50] mb-1 flex items-center gap-1.5">
                  <BookOpen className="w-3.5 h-3.5" /> {topic.category}
                </p>
                <h3 className="font-display text-xl sm:text-2xl font-extrabold text-[#0D211B]">
                  {topic.title}
                </h3>
                <p className="text-sm text-[#4E665D] mt-2 leading-relaxed">{topic.summary}</p>
              </div>

              <div className="space-y-3 pt-4 border-t border-[#EEF3F0]">
                <h4 className="font-display text-sm font-bold text-[#0D211B]">Key Takeaways</h4>
                <ul className="space-y-2.5 text-sm text-[#0D211B]/85 list-disc pl-5 leading-relaxed">
                  {topic.keyPoints.map((kp, i) => (
                    <li key={i}>{kp}</li>
                  ))}
                </ul>
              </div>

              <div className="pt-5 border-t border-[#DCE5DF] space-y-4">
                <h4 className="font-display text-sm font-bold text-[#0D211B]">
                  Quick Knowledge Check
                </h4>
                <p className="text-sm text-[#0D211B] font-semibold">{topic.question}</p>

                <div className="space-y-2.5">
                  {topic.options.map((opt, idx) => {
                    const picked = selectedAnswer === idx;
                    const isCorrect = idx === topic.correctIndex;
                    let style = 'border-[#DCE5DF] hover:border-[#0D211B] bg-[#F4F7F5] text-[#0D211B]';
                    if (submitted) {
                      if (isCorrect) style = 'border-[#008A50] bg-[#EEF9F3] text-[#0D211B] font-semibold';
                      else if (picked) style = 'border-red-400 bg-red-50 text-red-900';
                    } else if (picked) {
                      style = 'border-[#0D211B] bg-[#C8F94E]/45 text-[#0D211B] font-semibold';
                    }

                    return (
                      <motion.button
                        key={opt}
                        type="button"
                        whileTap={{ scale: 0.98 }}
                        transition={SPRING_SNAPPY}
                        onClick={() => !submitted && setSelectedAnswer(idx)}
                        className={`w-full min-h-[48px] text-left px-4 py-3 text-sm rounded-2xl border transition-colors cursor-pointer ${style}`}
                      >
                        {opt}
                      </motion.button>
                    );
                  })}
                </div>

                {!submitted ? (
                  <motion.button
                    whileTap={{ scale: 0.96 }}
                    transition={SPRING_SNAPPY}
                    onClick={handleSubmitQuiz}
                    disabled={selectedAnswer === null}
                    className="w-full sm:w-auto min-h-[46px] px-6 py-2.5 text-xs font-bold text-[#C8F94E] bg-[#0D211B] hover:bg-[#17352B] disabled:opacity-50 rounded-2xl cursor-pointer"
                  >
                    Check Answer & Save Progress
                  </motion.button>
                ) : (
                  <motion.div
                    initial={{ opacity: 0, scale: 0.95 }}
                    animate={{ opacity: 1, scale: 1 }}
                    transition={SPRING_BOUNCY}
                    className="p-4 bg-[#EEF9F3] border border-[#BDE7D0] rounded-2xl text-xs text-[#0D211B] space-y-1"
                  >
                    <p className="font-bold">
                      {selectedAnswer === topic.correctIndex
                        ? 'Correct! Progress saved.'
                        : 'Good try — review the explanation below. Progress saved.'}
                    </p>
                    <p className="text-[#4E665D] leading-relaxed">{topic.explanation}</p>
                  </motion.div>
                )}
              </div>
            </motion.div>
          </AnimatePresence>
        </div>
      </div>
    </motion.div>
  );
}
