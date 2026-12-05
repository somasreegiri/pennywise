import React, { useState } from 'react';
import { AnimatePresence, motion, MotionConfig } from 'motion/react';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import LandingPage from './components/LandingPage';
import AuthModal from './components/AuthModal';
import OnboardingWizard from './components/OnboardingWizard';
import PennyBot from './components/PennyBot';
import SidebarLayout from './components/SidebarLayout';
import DashboardPage from './pages/DashboardPage';
import MoneyManagementPage from './pages/MoneyManagementPage';
import BudgetPlannerPage from './pages/BudgetPlannerPage';
import StudentPlannerPage from './pages/StudentPlannerPage';
import SavingsGoalsPage from './pages/SavingsGoalsPage';
import BankingHubPage from './pages/BankingHubPage';
import SimulatorPage from './pages/SimulatorPage';
import LearningCentrePage from './pages/LearningCentrePage';
import PennyAiPage from './pages/PennyAiPage';
import ReportsPage from './pages/ReportsPage';
import ProfileSecurityPage from './pages/ProfileSecurityPage';
import AdminPanelPage from './pages/AdminPanelPage';
import { routeTransitionVariants } from './utils/motionPresets';
import type { BankingProduct, WorkspaceTab } from './types';

function PennyWiseShell() {
  const { user, loading } = useAuth();
  const [viewMode, setViewMode] = useState<'landing' | 'workspace'>('landing');
  const [authModalMode, setAuthModalMode] = useState<'login' | 'register' | null>(null);
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('dashboard');

  // Seamless Banking Hub -> Penny AI context handoff
  const [aiAttachedProducts, setAiAttachedProducts] = useState<BankingProduct[]>([]);
  const [aiInitialPrompt, setAiInitialPrompt] = useState<string | undefined>(undefined);

  const handleAskPennyWithProducts = (products: BankingProduct[], suggestedPrompt?: string) => {
    setAiAttachedProducts(products);
    setAiInitialPrompt(suggestedPrompt);
    setActiveTab('penny-ai');
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[#F4F7F5] flex items-center justify-center">
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35 }}
          className="text-center space-y-2"
        >
          <div className="flex justify-center">
            <PennyBot size={96} mood="wave" />
          </div>
          <p className="font-display text-2xl font-extrabold text-[#0D211B] tracking-tight">
            PennyWise
          </p>
          <p className="text-xs font-medium text-[#4E665D]">Penny is getting things ready…</p>
        </motion.div>
      </div>
    );
  }

  const routeKey = !user || viewMode === 'landing'
    ? 'landing'
    : !user.onboardingCompleted
      ? 'onboarding'
      : 'workspace';

  const renderActivePage = () => {
    switch (activeTab) {
      case 'dashboard':
        return <DashboardPage onNavigate={setActiveTab} />;
      case 'money':
        return <MoneyManagementPage />;
      case 'budgets':
        return <BudgetPlannerPage />;
      case 'planner':
        return <StudentPlannerPage />;
      case 'goals':
        return <SavingsGoalsPage />;
      case 'banking':
        return <BankingHubPage onAskPennyWithProducts={handleAskPennyWithProducts} />;
      case 'simulator':
        return <SimulatorPage />;
      case 'learning':
        return <LearningCentrePage />;
      case 'penny-ai':
        return (
          <PennyAiPage
            attachedProducts={aiAttachedProducts}
            initialPrompt={aiInitialPrompt}
            onClearAttachedProducts={() => setAiAttachedProducts([])}
            onConsumeInitialPrompt={() => setAiInitialPrompt(undefined)}
          />
        );
      case 'reports':
        return <ReportsPage />;
      case 'profile':
        return <ProfileSecurityPage onNavigate={setActiveTab} />;
      case 'admin':
        return <AdminPanelPage />;
      default:
        return <DashboardPage onNavigate={setActiveTab} />;
    }
  };

  return (
    <>
      <AnimatePresence mode="wait">
        {routeKey === 'landing' && (
          <motion.div
            key="landing"
            variants={routeTransitionVariants}
            initial="initial"
            animate="animate"
            exit="exit"
          >
            <LandingPage
              isAuthenticated={Boolean(user)}
              onOpenAuth={(mode) => setAuthModalMode(mode)}
              onEnterWorkspace={() => setViewMode('workspace')}
            />
          </motion.div>
        )}

        {routeKey === 'onboarding' && (
          <motion.div
            key="onboarding"
            variants={routeTransitionVariants}
            initial="initial"
            animate="animate"
            exit="exit"
          >
            <OnboardingWizard onComplete={() => setActiveTab('dashboard')} />
          </motion.div>
        )}

        {routeKey === 'workspace' && (
          <motion.div
            key="workspace"
            variants={routeTransitionVariants}
            initial="initial"
            animate="animate"
            exit="exit"
          >
            <SidebarLayout
              activeTab={activeTab}
              onSelectTab={setActiveTab}
              onViewLanding={() => setViewMode('landing')}
            >
              {renderActivePage()}
            </SidebarLayout>
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {authModalMode && (
          <AuthModal
            key="auth-modal"
            initialMode={authModalMode}
            onClose={() => setAuthModalMode(null)}
            onSuccess={() => {
              setAuthModalMode(null);
              setViewMode('workspace');
            }}
          />
        )}
      </AnimatePresence>
    </>
  );
}

export default function App() {
  return (
    <MotionConfig reducedMotion="user">
      <AuthProvider>
        <PennyWiseShell />
      </AuthProvider>
    </MotionConfig>
  );
}
