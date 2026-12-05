import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { ArrowRight, ArrowUpRight, ShieldCheck } from 'lucide-react';
import { formatInr } from '../utils/format';
import { AnimatedRupee } from './AnimatedNumber';
import PennyBot, { PennyMood } from './PennyBot';
import {
  EASE_PREMIUM,
  fadeInUpVariants,
  SPRING_BOUNCY,
  SPRING_SNAPPY,
  staggerContainerVariants,
  VIEWPORT_ONCE,
} from '../utils/motionPresets';

interface LandingPageProps {
  onOpenAuth: (mode: 'login' | 'register') => void;
  isAuthenticated: boolean;
  onEnterWorkspace: () => void;
}

const ART_CARD_MONEY = '/src/assets/images/mint_card_money_1795948659097.jpg';
const ART_CARD_BANKING = '/src/assets/images/mint_card_banking_1795948660212.jpg';
const ART_CARD_AI = '/src/assets/images/mint_card_ai_1795948663332.jpg';

// Example answers for the hero demo (clearly labelled as examples in the UI)
const DEMO: Array<{ chip: string; q: string; a: string; mood: PennyMood }> = [
  {
    chip: 'Where did my money go?',
    q: 'Where did my money go this month?',
    a: 'Food took the biggest bite: ₹2,400 of your ₹3,300 spending (73%). A small Food budget could help!',
    mood: 'curious',
  },
  {
    chip: 'Best bank for a hostel student?',
    q: 'Which bank is good for a hostel student?',
    a: 'Start with zero-balance student accounts. I compare SBI, HDFC, ICICI, PNB and Axis side by side, with official links.',
    mood: 'happy',
  },
  {
    chip: '₹2,000/month for 3 years?',
    q: 'What if I save ₹2,000 a month for 3 years?',
    a: 'At an assumed 8% a year that grows to about ₹81,612, of which ₹72,000 is your own money.',
    mood: 'celebrate',
  },
];

const FEATURES = [
  {
    id: 'money',
    title: 'Track every rupee',
    text: 'Log spending in two seconds. Set budgets and savings goals that stick.',
    image: ART_CARD_MONEY,
    alt: 'Stacked emerald blocks and lime coins rising along a curve',
  },
  {
    id: 'banks',
    title: 'Compare Indian banks',
    text: 'SBI, HDFC, ICICI, PNB and Axis student accounts, cards and loans in one place.',
    image: ART_CARD_BANKING,
    alt: 'Five banking pillars with emerald arches and a lime sun',
  },
  {
    id: 'ai',
    title: 'Ask Penny anything',
    text: 'Plain-English answers based on your real spending, goals and verified bank data.',
    image: ART_CARD_AI,
    alt: 'Emerald prism and lime rings on deep pine',
  },
] as const;

const HORIZON_OPTIONS = [
  { years: 1, label: '1 Yr', rate: 0.065 },
  { years: 3, label: '3 Yr', rate: 0.085 },
  { years: 5, label: '5 Yr', rate: 0.105 },
] as const;

const SAVE_PRESETS = [1500, 5000, 10000] as const;

function useTypewriter(text: string, enabled: boolean) {
  const [shown, setShown] = useState(text);
  useEffect(() => {
    if (!enabled) {
      setShown(text);
      return;
    }
    setShown('');
    let i = 0;
    const id = window.setInterval(() => {
      i += 2;
      setShown(text.slice(0, i));
      if (i >= text.length) window.clearInterval(id);
    }, 22);
    return () => window.clearInterval(id);
  }, [text, enabled]);
  return shown;
}

export default function LandingPage({ onOpenAuth, isAuthenticated, onEnterWorkspace }: LandingPageProps) {
  const prefersReducedMotion = useReducedMotion();

  const [demoIdx, setDemoIdx] = useState<number | null>(null);
  const [demoThinking, setDemoThinking] = useState(false);
  const thinkTimer = useRef<number | null>(null);

  const [monthlySave, setMonthlySave] = useState(3500);
  const [horizonYears, setHorizonYears] = useState<1 | 3 | 5>(3);

  useEffect(() => () => {
    if (thinkTimer.current) window.clearTimeout(thinkTimer.current);
  }, []);

  const askDemo = (idx: number) => {
    if (thinkTimer.current) window.clearTimeout(thinkTimer.current);
    setDemoIdx(null);
    setDemoThinking(true);
    thinkTimer.current = window.setTimeout(
      () => {
        setDemoThinking(false);
        setDemoIdx(idx);
      },
      prefersReducedMotion ? 0 : 750
    );
  };

  const demo = demoIdx !== null ? DEMO[demoIdx] : null;
  const typed = useTypewriter(demo?.a ?? '', !prefersReducedMotion && demo !== null);
  const heroMood: PennyMood = demoThinking ? 'thinking' : demo ? demo.mood : 'wave';

  const selectedHorizon = HORIZON_OPTIONS.find((h) => h.years === horizonYears) || HORIZON_OPTIONS[1];
  const months = selectedHorizon.years * 12;
  const monthlyRate = selectedHorizon.rate / 12;
  const projectedTotal = Math.round(
    monthlySave * ((Math.pow(1 + monthlyRate, months) - 1) / monthlyRate) * (1 + monthlyRate)
  );
  const projectedGain = Math.max(0, projectedTotal - monthlySave * months);

  const barBoost =
    (monthlySave / 25000) * 16 + (selectedHorizon.years === 5 ? 12 : selectedHorizon.years === 3 ? 6 : 0);
  const dynamicBars = [24, 36, 49, 64, 79, 96].map((base, idx) =>
    Math.min(100, Math.round(base + (idx / 5) * barBoost * 0.45))
  );

  const handlePrimaryCta = () => {
    if (isAuthenticated) onEnterWorkspace();
    else onOpenAuth('register');
  };

  return (
    <div className="min-h-screen bg-[#F4F7F5] text-[#0D211B] selection:bg-[#C8F94E] selection:text-[#0D211B] overflow-x-clip">
      {/* Header */}
      <header className="fixed top-0 inset-x-0 z-40 bg-[#F4F7F5]/90 backdrop-blur-md border-b border-[#DCE5DF]">
        <div className="max-w-[1180px] mx-auto px-4 sm:px-6 h-14 sm:h-16 flex items-center justify-between gap-4">
          <a href="#top" className="flex items-center gap-2 font-display text-xl font-extrabold tracking-tight">
            <span className="w-9 h-9 rounded-xl bg-white border border-[#DCE5DF] flex items-center justify-center overflow-hidden">
              <PennyBot size={30} mood="happy" still />
            </span>
            PennyWise
          </a>
          <nav className="hidden md:flex items-center gap-8 text-sm font-semibold text-[#4E665D]">
            <a href="#features" className="hover:text-[#0D211B] transition-colors">What you get</a>
            <a href="#simulator" className="hover:text-[#0D211B] transition-colors">Try the simulator</a>
          </nav>
          <div className="flex items-center gap-2">
            {!isAuthenticated && (
              <button
                onClick={() => onOpenAuth('login')}
                className="hidden sm:inline-flex min-h-[40px] items-center px-4 text-sm font-bold text-[#0D211B] hover:bg-[#E9F0EC] rounded-xl transition-colors cursor-pointer"
              >
                Sign in
              </button>
            )}
            <motion.button
              whileTap={{ scale: 0.94 }}
              whileHover={{ scale: 1.03, y: -1 }}
              transition={SPRING_SNAPPY}
              onClick={handlePrimaryCta}
              className="min-h-[40px] px-4 text-sm font-bold text-[#C8F94E] bg-[#0D211B] hover:bg-[#17352B] rounded-xl transition-colors whitespace-nowrap cursor-pointer"
            >
              {isAuthenticated ? 'Open app' : 'Get started'}
            </motion.button>
          </div>
        </div>
      </header>

      {/* Hero */}
      <section id="top" className="relative pt-24 pb-14 sm:pt-32 sm:pb-24 bg-fintech-grid overflow-hidden">
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
          <motion.div
            animate={prefersReducedMotion ? undefined : { x: [0, 20, 0], y: [0, -16, 0], scale: [1, 1.08, 1] }}
            transition={{ duration: 8, repeat: Infinity, ease: 'easeInOut' }}
            className="absolute -top-16 -right-16 w-64 h-64 sm:w-96 sm:h-96 rounded-full bg-[#C8F94E]/35 blur-[80px]"
          />
          <motion.div
            animate={prefersReducedMotion ? undefined : { x: [0, -16, 0], y: [0, 14, 0], scale: [1, 1.06, 1] }}
            transition={{ duration: 9.5, repeat: Infinity, ease: 'easeInOut' }}
            className="absolute bottom-0 -left-16 w-60 h-60 sm:w-80 sm:h-80 rounded-full bg-[#00C875]/18 blur-[80px]"
          />
        </div>

        <div className="relative z-10 max-w-[1180px] mx-auto px-4 sm:px-6 grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
          <motion.div
            variants={staggerContainerVariants}
            initial="hidden"
            animate="visible"
            className="lg:col-span-6 space-y-5 sm:space-y-6"
          >
            <motion.p variants={fadeInUpVariants} className="text-xs sm:text-sm font-bold text-[#008A50]">
              Free for students in India
            </motion.p>

            <motion.h1
              variants={fadeInUpVariants}
              className="font-display font-extrabold tracking-tight leading-[1.03]"
              style={{ fontSize: 'clamp(2.5rem, 8.8vw, 4.5rem)', textWrap: 'balance' }}
            >
              Your rupee,{' '}
              <motion.span
                initial={prefersReducedMotion ? false : { scale: 0.9, rotate: -1.5 }}
                animate={{ scale: 1, rotate: 0 }}
                transition={{ ...SPRING_BOUNCY, delay: 0.25 }}
                className="inline-block bg-[#C8F94E] px-2.5 sm:px-3.5 py-0.5 rounded-2xl"
              >
                finally clear.
              </motion.span>
            </motion.h1>

            <motion.p variants={fadeInUpVariants} className="text-base sm:text-lg text-[#4E665D] max-w-md leading-relaxed font-medium">
              Meet Penny, your money buddy. Track spending, compare banks and get simple answers, all in one place.
            </motion.p>

            <motion.div variants={fadeInUpVariants} className="grid grid-cols-1 sm:flex items-center gap-3 pt-1">
              <motion.button
                whileHover={{ y: -2, scale: 1.015 }}
                whileTap={{ scale: 0.95 }}
                transition={SPRING_SNAPPY}
                onClick={handlePrimaryCta}
                className="min-h-[54px] inline-flex items-center justify-center gap-2.5 px-7 text-sm font-bold text-[#0D211B] bg-[#C8F94E] hover:bg-[#B8EE3A] rounded-2xl cursor-pointer border border-[#0D211B]/15 transition-colors"
              >
                {isAuthenticated ? 'Open your workspace' : 'Start free'}
                <span className="w-6 h-6 rounded-full bg-[#0D211B] text-[#C8F94E] flex items-center justify-center">
                  <ArrowRight className="w-3.5 h-3.5" />
                </span>
              </motion.button>
              {!isAuthenticated && (
                <motion.button
                  whileTap={{ scale: 0.95 }}
                  transition={SPRING_SNAPPY}
                  onClick={() => onOpenAuth('login')}
                  className="min-h-[52px] inline-flex items-center justify-center px-6 text-sm font-bold bg-white hover:bg-[#E9F0EC] border border-[#CFDCD4] rounded-2xl transition-colors cursor-pointer"
                >
                  I have an account
                </motion.button>
              )}
            </motion.div>

            <motion.p variants={fadeInUpVariants} className="flex items-center gap-1.5 text-xs font-medium text-[#4E665D]">
              <ShieldCheck className="w-4 h-4 text-[#008A50] shrink-0" />
              We never ask for bank PINs, OTPs or net-banking passwords.
            </motion.p>
          </motion.div>

          {/* Penny + live "ask" demo */}
          <motion.div
            initial={{ opacity: 0, scale: 0.94, y: 24 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            transition={{ ...SPRING_BOUNCY, delay: 0.14 }}
            className="lg:col-span-6"
          >
            <div className="rounded-[2rem] bg-white border border-[#DCE5DF] shadow-sm p-4 sm:p-6">
              <div className="flex items-end gap-2 sm:gap-4 min-h-[250px] sm:min-h-[290px]">
                <div className="shrink-0 -mb-1">
                  <PennyBot size={170} mood={heroMood} follow className="sm:hidden" />
                  <PennyBot size={220} mood={heroMood} follow className="hidden sm:block" />
                </div>

                <div className="flex-1 min-w-0 pb-4 sm:pb-8">
                  <div aria-live="polite" className="relative bg-[#F4F7F5] border border-[#DCE5DF] rounded-2xl rounded-bl-sm px-4 py-3.5 min-h-[104px]">
                    <AnimatePresence mode="wait">
                      {demoThinking ? (
                        <motion.div
                          key="think"
                          initial={{ opacity: 0 }}
                          animate={{ opacity: 1 }}
                          exit={{ opacity: 0 }}
                          className="flex items-center gap-1.5 h-16"
                        >
                          {[0, 1, 2].map((d) => (
                            <motion.span
                              key={d}
                              className="w-2 h-2 rounded-full bg-[#008A50]"
                              animate={{ y: [0, -5, 0] }}
                              transition={{ duration: 0.6, repeat: Infinity, delay: d * 0.13 }}
                            />
                          ))}
                        </motion.div>
                      ) : demo ? (
                        <motion.div key={`a-${demoIdx}`} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }}>
                          <p className="text-[11px] font-semibold text-[#4E665D] mb-1">You: {demo.q}</p>
                          <p className="text-sm font-semibold text-[#0D211B] leading-relaxed">{typed}</p>
                          <p className="text-[10px] text-[#4E665D] mt-1.5">Example answer · yours uses your real data</p>
                        </motion.div>
                      ) : (
                        <motion.p
                          key="hello"
                          initial={{ opacity: 0 }}
                          animate={{ opacity: 1 }}
                          className="text-sm font-semibold text-[#0D211B] leading-relaxed"
                        >
                          Hi, I’m Penny! 👋 Tap a question and I’ll show you what I can do.
                        </motion.p>
                      )}
                    </AnimatePresence>
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap gap-2 pt-4 border-t border-[#EEF3F0]">
                {DEMO.map((d, i) => (
                  <motion.button
                    key={d.chip}
                    type="button"
                    whileTap={{ scale: 0.95 }}
                    whileHover={{ y: -1 }}
                    onClick={() => askDemo(i)}
                    className={`min-h-[40px] px-4 text-xs font-bold rounded-full border transition-colors cursor-pointer ${
                      demoIdx === i
                        ? 'bg-[#0D211B] text-[#C8F94E] border-[#0D211B]'
                        : 'bg-white text-[#0D211B] border-[#CFDCD4] hover:border-[#0D211B]'
                    }`}
                  >
                    {d.chip}
                  </motion.button>
                ))}
              </div>
            </div>
          </motion.div>
        </div>
      </section>

      {/* Features */}
      <section id="features" className="py-14 sm:py-24 bg-white border-y border-[#DCE5DF]">
        <div className="max-w-[1180px] mx-auto px-4 sm:px-6">
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={VIEWPORT_ONCE}
            transition={{ duration: 0.45, ease: EASE_PREMIUM }}
            className="mb-8 sm:mb-12 max-w-xl"
          >
            <p className="text-xs font-bold text-[#008A50] mb-1.5">Everything in one place</p>
            <h2 className="font-display text-3xl sm:text-4xl font-extrabold tracking-tight leading-[1.08]" style={{ textWrap: 'balance' }}>
              Three things. Zero confusion.
            </h2>
          </motion.div>

          <motion.div
            variants={staggerContainerVariants}
            initial="hidden"
            whileInView="visible"
            viewport={VIEWPORT_ONCE}
            className="grid grid-cols-1 md:grid-cols-3 gap-5"
          >
            {FEATURES.map((f, i) => (
              <motion.button
                key={f.id}
                type="button"
                variants={fadeInUpVariants}
                whileHover={{ y: -6 }}
                whileTap={{ scale: 0.98 }}
                transition={SPRING_SNAPPY}
                onClick={handlePrimaryCta}
                className={`group text-left rounded-3xl overflow-hidden border flex flex-col cursor-pointer hover:shadow-lg transition-shadow ${
                  f.id === 'ai' ? 'bg-[#0D211B] text-white border-[#0D211B]' : 'bg-[#F4F7F5] border-[#DCE5DF]'
                }`}
              >
                <div className="aspect-[16/10] overflow-hidden">
                  <img
                    src={f.image}
                    alt={f.alt}
                    loading="lazy"
                    className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
                  />
                </div>
                <div className="p-5 sm:p-6 flex items-end justify-between gap-3">
                  <div>
                    <p className={`font-mono text-xs font-semibold mb-1 ${f.id === 'ai' ? 'text-[#C8F94E]' : 'text-[#008A50]'}`}>
                      0{i + 1}
                    </p>
                    <h3 className="font-display text-xl font-extrabold leading-tight mb-1.5">{f.title}</h3>
                    <p className={`text-sm leading-relaxed ${f.id === 'ai' ? 'text-[#C5D6CF]' : 'text-[#4E665D]'}`}>{f.text}</p>
                  </div>
                  <span
                    className={`shrink-0 w-10 h-10 rounded-full flex items-center justify-center transition-colors ${
                      f.id === 'ai'
                        ? 'bg-white/10 text-[#C8F94E] group-hover:bg-[#C8F94E] group-hover:text-[#0D211B]'
                        : 'bg-white border border-[#DCE5DF] group-hover:bg-[#0D211B] group-hover:text-[#C8F94E]'
                    }`}
                  >
                    <ArrowUpRight className="w-4 h-4" />
                  </span>
                </div>
              </motion.button>
            ))}
          </motion.div>
        </div>
      </section>

      {/* Simulator */}
      <section id="simulator" className="py-14 sm:py-24">
        <div className="max-w-[1180px] mx-auto px-4 sm:px-6 grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
          <motion.div
            initial={{ opacity: 0, y: 22, scale: 0.97 }}
            whileInView={{ opacity: 1, y: 0, scale: 1 }}
            viewport={VIEWPORT_ONCE}
            transition={SPRING_BOUNCY}
            className="lg:col-span-7 rounded-3xl bg-[#0D211B] text-white p-5 sm:p-8 shadow-lg"
          >
            <div className="flex items-center justify-between gap-3 mb-5">
              <div>
                <p className="text-xs font-bold text-[#C8F94E]">Try it: what could you save?</p>
                <p className="text-xs text-[#9BB5AA]">Slide or tap a preset</p>
              </div>
              <div className="inline-flex p-1 bg-white/10 rounded-xl">
                {HORIZON_OPTIONS.map((opt) => (
                  <button
                    key={opt.years}
                    type="button"
                    onClick={() => setHorizonYears(opt.years)}
                    className={`relative z-10 min-h-[40px] px-3 text-xs font-bold rounded-lg transition-colors cursor-pointer ${
                      horizonYears === opt.years ? 'text-[#0D211B]' : 'text-[#C5D6CF] hover:text-white'
                    }`}
                  >
                    {horizonYears === opt.years && (
                      <motion.span
                        layoutId="mintHorizonBg"
                        transition={SPRING_SNAPPY}
                        className="absolute inset-0 bg-[#C8F94E] rounded-lg -z-10"
                      />
                    )}
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap items-baseline justify-between gap-2 mb-4">
              <p className="font-mono tabular-nums text-4xl sm:text-5xl font-semibold tracking-tight">
                <AnimatedRupee value={projectedTotal} />
              </p>
              <span className="font-mono tabular-nums text-sm font-semibold text-[#C8F94E]">
                <AnimatedRupee value={projectedGain} showSign /> growth
              </span>
            </div>

            <div className="grid grid-cols-6 gap-2 sm:gap-3 items-end h-20 sm:h-24 mb-6" aria-hidden="true">
              {dynamicBars.map((pct, idx) => (
                <div key={idx} className="h-full flex items-end">
                  <motion.div
                    animate={{ scaleY: pct / 100 }}
                    transition={{ ...SPRING_BOUNCY, delay: idx * 0.03 }}
                    style={{ height: '100%', transformOrigin: 'bottom' }}
                    className={`w-full rounded-t-xl ${
                      idx === 5 ? 'bg-[#C8F94E]' : 'bg-gradient-to-t from-[#008A50] to-[#00D67D]'
                    }`}
                  />
                </div>
              ))}
            </div>

            <div className="space-y-3.5 pt-4 border-t border-white/12">
              <div className="flex items-center justify-between text-sm">
                <label htmlFor="landing-slider" className="text-[#C5D6CF] font-medium">
                  Monthly saving
                </label>
                <span className="font-mono tabular-nums font-semibold text-[#C8F94E]">{formatInr(monthlySave)} / mo</span>
              </div>
              <input
                id="landing-slider"
                type="range"
                min={500}
                max={25000}
                step={500}
                value={monthlySave}
                onChange={(e) => setMonthlySave(Number(e.target.value))}
                className="w-full mint-slider"
              />
              <div className="grid grid-cols-3 gap-2">
                {SAVE_PRESETS.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setMonthlySave(preset)}
                    className={`min-h-[46px] text-sm font-mono tabular-nums font-semibold rounded-xl border transition-colors cursor-pointer ${
                      monthlySave === preset
                        ? 'border-[#C8F94E] bg-[#C8F94E]/15 text-[#C8F94E]'
                        : 'border-white/15 bg-white/5 text-[#C5D6CF] hover:border-white/30 hover:text-white'
                    }`}
                  >
                    {formatInr(preset)}
                  </button>
                ))}
              </div>
            </div>
          </motion.div>

          <motion.div
            variants={staggerContainerVariants}
            initial="hidden"
            whileInView="visible"
            viewport={VIEWPORT_ONCE}
            className="lg:col-span-5 space-y-5"
          >
            <motion.div variants={fadeInUpVariants}>
              <p className="text-xs font-bold text-[#008A50] mb-2">Small habits add up</p>
              <h2 className="font-display text-3xl sm:text-4xl font-extrabold tracking-tight leading-[1.08] mb-3" style={{ textWrap: 'balance' }}>
                Pocket money today, real savings tomorrow.
              </h2>
              <p className="text-base text-[#4E665D] leading-relaxed">
                Turn allowance, scholarships and your first stipend into goals, with simple SIP, RD and emergency-fund calculators inside the app.
              </p>
            </motion.div>
            <motion.button
              variants={fadeInUpVariants}
              whileHover={{ x: 3 }}
              onClick={handlePrimaryCta}
              className="min-h-[46px] inline-flex items-center gap-2 text-sm font-bold hover:text-[#008A50] transition-colors cursor-pointer"
            >
              Open the full simulator <ArrowRight className="w-4 h-4" />
            </motion.button>
          </motion.div>
        </div>
      </section>

      {/* Closing CTA */}
      <section className="pb-14 sm:pb-24 px-4 sm:px-6">
        <motion.div
          initial={{ opacity: 0, y: 20, scale: 0.97 }}
          whileInView={{ opacity: 1, y: 0, scale: 1 }}
          viewport={VIEWPORT_ONCE}
          transition={SPRING_BOUNCY}
          className="max-w-[1180px] mx-auto rounded-3xl bg-[#C8F94E] border border-[#0D211B]/10 px-6 pt-8 pb-10 sm:px-12 sm:py-14 text-center sm:text-left grid sm:grid-cols-[auto_1fr] items-center gap-6 sm:gap-10"
        >
          <div className="mx-auto sm:mx-0 rounded-3xl bg-white/70 p-3">
            <PennyBot size={140} mood="celebrate" />
          </div>
          <div>
            <h2 className="font-display text-3xl sm:text-5xl font-extrabold tracking-tight leading-[1.06] mb-3" style={{ textWrap: 'balance' }}>
              Ready to take charge of every rupee?
            </h2>
            <p className="text-sm sm:text-base text-[#0D211B]/80 max-w-lg mb-6 font-medium mx-auto sm:mx-0">
              It takes under 30 seconds to start, and Penny will be waiting.
            </p>
            <motion.button
              whileHover={{ y: -2, scale: 1.02 }}
              whileTap={{ scale: 0.95 }}
              transition={SPRING_SNAPPY}
              onClick={handlePrimaryCta}
              className="min-h-[54px] inline-flex items-center justify-center gap-2.5 px-8 text-sm font-bold text-[#C8F94E] bg-[#0D211B] hover:bg-[#17352B] rounded-2xl transition-colors cursor-pointer"
            >
              {isAuthenticated ? 'Go to your workspace' : 'Create free account'}
              <ArrowRight className="w-4 h-4" />
            </motion.button>
          </div>
        </motion.div>
      </section>

      <footer className="border-t border-[#DCE5DF] py-8 px-4 sm:px-6">
        <div className="max-w-[1180px] mx-auto flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-[#4E665D]">
          <span className="font-display text-base font-extrabold text-[#0D211B]">PennyWise</span>
          <p className="text-center">Educational tool, not financial advice. We never ask for PINs, OTPs or passwords.</p>
          <span>© {new Date().getFullYear()} PennyWise</span>
        </div>
      </footer>
    </div>
  );
}
