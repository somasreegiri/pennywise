import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Bell,
  BookOpen,
  Building2,
  ChevronDown,
  LayoutDashboard,
  LogOut,
  Shield,
  UserRound,
  Wallet,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { apiRequest } from '../services/api';
import { EASE_PREMIUM, routeTransitionVariants } from '../utils/motionPresets';
import PennyBot from './PennyBot';
import PennyWidget from './PennyWidget';
import type { NotificationItem, WorkspaceTab } from '../types';

interface SidebarLayoutProps {
  activeTab: WorkspaceTab;
  onSelectTab: (tab: WorkspaceTab) => void;
  onViewLanding: () => void;
  children: React.ReactNode;
}

type IconType = React.ComponentType<{ className?: string }>;

interface NavGroup {
  id: string;
  label: string;
  icon: IconType | 'penny';
  /** The first tab is where the group opens. Groups with 2+ tabs get a sub-tab bar. */
  tabs: Array<{ id: WorkspaceTab; label: string }>;
}

/**
 * Six simple destinations instead of eleven pages.
 * Every original page is still here — related ones are now sub-tabs of one group.
 */
const GROUPS: NavGroup[] = [
  { id: 'home', label: 'Home', icon: LayoutDashboard, tabs: [{ id: 'dashboard', label: 'Overview' }] },
  {
    id: 'money',
    label: 'Money',
    icon: Wallet,
    tabs: [
      { id: 'money', label: 'Transactions' },
      { id: 'budgets', label: 'Budgets' },
      { id: 'goals', label: 'Goals' },
      { id: 'planner', label: 'Planner' },
    ],
  },
  { id: 'banks', label: 'Banks', icon: Building2, tabs: [{ id: 'banking', label: 'Compare banks' }] },
  {
    id: 'learn',
    label: 'Learn',
    icon: BookOpen,
    tabs: [
      { id: 'learning', label: 'Lessons' },
      { id: 'simulator', label: 'Simulator' },
    ],
  },
  { id: 'penny', label: 'Penny AI', icon: 'penny', tabs: [{ id: 'penny-ai', label: 'Chat' }] },
  {
    id: 'me',
    label: 'Me',
    icon: UserRound,
    tabs: [
      { id: 'profile', label: 'Profile & Security' },
      { id: 'reports', label: 'Reports' },
    ],
  },
];

const DOCK_GROUPS = ['home', 'money', 'banks', 'learn', 'penny'];

function groupOf(tab: WorkspaceTab): NavGroup | undefined {
  return GROUPS.find((g) => g.tabs.some((t) => t.id === tab));
}

function GroupIcon({ group, active, size = 'md' }: { group: NavGroup; active: boolean; size?: 'sm' | 'md' }) {
  if (group.icon === 'penny') {
    const box = size === 'sm' ? 'w-[22px] h-[22px]' : 'w-6 h-6';
    return (
      <span className={`${box} rounded-full bg-white flex items-center justify-center overflow-hidden shrink-0`}>
        <PennyBot size={size === 'sm' ? 18 : 20} mood="happy" still />
      </span>
    );
  }
  const Icon = group.icon;
  return <Icon className={`${size === 'sm' ? 'w-[18px] h-[18px]' : 'w-4 h-4'} shrink-0 ${active ? '' : ''}`} />;
}

export default function SidebarLayout({ activeTab, onSelectTab, onViewLanding, children }: SidebarLayoutProps) {
  const { user, logout } = useAuth();
  const [notifOpen, setNotifOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const menuRef = useRef<HTMLDivElement | null>(null);

  const isAdmin = user?.role === 'super_admin' || user?.role === 'banking_reviewer';
  const activeGroup = groupOf(activeTab);

  const loadNotifications = async () => {
    try {
      const data = await apiRequest<{ notifications: NotificationItem[] }>('/api/finance/notifications');
      setNotifications(data.notifications);
    } catch {
      // silent
    }
  };

  useEffect(() => {
    loadNotifications();
    setNotifOpen(false);
    setMenuOpen(false);
  }, [activeTab]);

  useEffect(() => {
    if (!menuOpen) return;
    const onDown = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) setMenuOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, [menuOpen]);

  const unreadCount = notifications.filter((n) => !n.isRead).length;

  const handleMarkAllRead = async () => {
    await apiRequest('/api/finance/notifications/mark-read', { method: 'POST' });
    setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
  };

  const pageTitle =
    activeTab === 'admin' ? 'Banking Administration' : activeGroup ? activeGroup.label : 'Home';

  const initials = (user?.fullName || '?')
    .split(' ')
    .map((w) => w[0])
    .slice(0, 2)
    .join('')
    .toUpperCase();

  const selectGroup = (g: NavGroup) => {
    // Stay on the current sub-tab if we're already inside the group
    if (activeGroup?.id === g.id) return;
    onSelectTab(g.tabs[0].id);
  };

  return (
    <div className="min-h-screen flex bg-[#F4F7F5] text-[#0D211B] overflow-x-clip">
      {/* Desktop sidebar */}
      <aside className="hidden lg:flex flex-col w-60 shrink-0 bg-white border-r border-[#DCE5DF] sticky top-0 h-screen no-print">
        <div className="h-16 px-5 flex items-center border-b border-[#DCE5DF] shrink-0">
          <button
            onClick={onViewLanding}
            className="flex items-center gap-2 font-display text-xl font-extrabold tracking-tight text-[#0D211B] hover:text-[#008A50] transition-colors cursor-pointer"
          >
            <span className="w-8 h-8 rounded-xl bg-[#F4F7F5] border border-[#DCE5DF] flex items-center justify-center overflow-hidden">
              <PennyBot size={26} mood="happy" still />
            </span>
            PennyWise
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto py-4 px-3 space-y-1" aria-label="Primary">
          {GROUPS.map((g) => {
            const active = activeGroup?.id === g.id;
            return (
              <button
                key={g.id}
                onClick={() => selectGroup(g)}
                aria-current={active ? 'page' : undefined}
                className={`w-full flex items-center gap-3 px-3.5 py-3 rounded-xl text-sm font-semibold transition-colors cursor-pointer ${
                  active ? 'bg-[#0D211B] text-white' : 'text-[#4E665D] hover:bg-[#E9F0EC] hover:text-[#0D211B]'
                }`}
              >
                <span className={active ? 'text-[#C8F94E]' : ''}>
                  <GroupIcon group={g} active={active} />
                </span>
                <span className="truncate">{g.label}</span>
              </button>
            );
          })}

          {isAdmin && (
            <div className="pt-4 mt-4 border-t border-[#DCE5DF]">
              <button
                onClick={() => onSelectTab('admin')}
                className={`w-full flex items-center gap-3 px-3.5 py-3 rounded-xl text-sm font-semibold transition-colors cursor-pointer ${
                  activeTab === 'admin' ? 'bg-[#C8F94E] text-[#0D211B]' : 'text-[#008A50] hover:bg-[#E9F0EC]'
                }`}
              >
                <Shield className="w-4 h-4 shrink-0" />
                <span className="truncate">Banking Admin</span>
              </button>
            </div>
          )}
        </nav>

        <div className="p-4 border-t border-[#DCE5DF] shrink-0 bg-[#F4F7F5]/70">
          <div className="mb-3 px-1">
            <p className="text-sm font-bold text-[#0D211B] truncate">{user?.fullName}</p>
            <p className="text-xs text-[#4E665D] truncate">{user?.email}</p>
          </div>
          <button
            onClick={logout}
            className="w-full flex items-center justify-center gap-2 px-3 py-2 text-xs font-bold text-[#0D211B] bg-white hover:bg-[#E9F0EC] border border-[#DCE5DF] rounded-xl transition-colors cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            Sign Out
          </button>
        </div>
      </aside>

      {/* Main */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="sticky top-0 z-30 h-14 lg:h-16 bg-[#F4F7F5]/90 backdrop-blur-md border-b border-[#DCE5DF] px-3.5 sm:px-6 lg:px-8 flex items-center justify-between gap-3 no-print">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              onClick={onViewLanding}
              aria-label="PennyWise home"
              className="lg:hidden w-9 h-9 rounded-xl bg-white border border-[#DCE5DF] flex items-center justify-center overflow-hidden shrink-0 cursor-pointer"
            >
              <PennyBot size={28} mood="happy" still />
            </button>
            <h1 className="font-display text-lg font-extrabold text-[#0D211B] truncate">{pageTitle}</h1>
          </div>

          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            {/* Notifications */}
            <div className="relative">
              <button
                onClick={() => {
                  setNotifOpen((o) => !o);
                  setMenuOpen(false);
                }}
                aria-label="Notifications"
                className="relative min-w-[44px] min-h-[44px] sm:min-w-0 sm:min-h-0 flex items-center justify-center sm:p-2.5 text-[#0D211B] bg-white border border-[#DCE5DF] hover:border-[#0D211B] rounded-xl transition-colors cursor-pointer"
              >
                <Bell className="w-4 h-4" />
                {unreadCount > 0 && (
                  <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 bg-[#00A862] text-white text-[10px] font-mono font-bold rounded-full flex items-center justify-center">
                    {unreadCount}
                  </span>
                )}
              </button>

              <AnimatePresence>
                {notifOpen && (
                  <>
                    <motion.button
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      exit={{ opacity: 0 }}
                      aria-label="Dismiss notifications"
                      onClick={() => setNotifOpen(false)}
                      className="fixed inset-0 z-30 sm:hidden bg-[#0D211B]/25"
                    />
                    <motion.div
                      initial={{ opacity: 0, y: 8, scale: 0.97 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: 6, scale: 0.97 }}
                      transition={{ duration: 0.18, ease: EASE_PREMIUM }}
                      className="fixed inset-x-3 top-16 sm:absolute sm:inset-x-auto sm:right-0 sm:top-auto sm:mt-2 sm:w-80 bg-white border border-[#DCE5DF] rounded-2xl shadow-xl overflow-hidden z-40"
                    >
                      <div className="px-4 py-3 border-b border-[#DCE5DF] flex items-center justify-between">
                        <span className="text-xs font-bold text-[#0D211B]">Notifications</span>
                        {unreadCount > 0 && (
                          <button
                            onClick={handleMarkAllRead}
                            className="text-xs font-bold text-[#008A50] hover:underline cursor-pointer py-1"
                          >
                            Mark all read
                          </button>
                        )}
                      </div>
                      <div className="max-h-72 overflow-y-auto divide-y divide-[#EEF3F0]">
                        {notifications.length === 0 ? (
                          <p className="p-4 text-xs text-[#4E665D]">You’re all caught up.</p>
                        ) : (
                          notifications.map((n) => (
                            <div key={n.id} className={`p-3.5 text-xs ${n.isRead ? 'bg-white' : 'bg-[#F4FBF7]'}`}>
                              <p className="font-bold text-[#0D211B] mb-0.5">{n.title}</p>
                              <p className="text-[#4E665D] leading-relaxed">{n.message}</p>
                            </div>
                          ))
                        )}
                      </div>
                    </motion.div>
                  </>
                )}
              </AnimatePresence>
            </div>

            {/* Account menu */}
            <div className="relative" ref={menuRef}>
              <button
                onClick={() => {
                  setMenuOpen((o) => !o);
                  setNotifOpen(false);
                }}
                aria-label="Account menu"
                aria-expanded={menuOpen}
                className="min-h-[44px] sm:min-h-0 flex items-center gap-1.5 pl-1.5 pr-2 sm:py-1.5 bg-white border border-[#DCE5DF] hover:border-[#0D211B] rounded-xl transition-colors cursor-pointer"
              >
                <span className="w-7 h-7 rounded-lg bg-[#0D211B] text-[#C8F94E] text-[11px] font-extrabold flex items-center justify-center">
                  {initials}
                </span>
                <ChevronDown className="w-3.5 h-3.5 text-[#4E665D]" />
              </button>
              <AnimatePresence>
                {menuOpen && (
                  <motion.div
                    initial={{ opacity: 0, y: 6, scale: 0.97 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: 4, scale: 0.97 }}
                    transition={{ duration: 0.15 }}
                    className="absolute right-0 mt-2 w-56 bg-white border border-[#DCE5DF] rounded-2xl shadow-xl overflow-hidden z-40"
                  >
                    <div className="px-4 py-3 border-b border-[#EEF3F0]">
                      <p className="text-sm font-bold truncate">{user?.fullName}</p>
                      <p className="text-xs text-[#4E665D] truncate">{user?.email}</p>
                    </div>
                    <div className="p-1.5">
                      <button
                        onClick={() => onSelectTab('profile')}
                        className="w-full text-left px-3 py-2.5 text-sm font-semibold hover:bg-[#F4F7F5] rounded-xl cursor-pointer"
                      >
                        Profile & Security
                      </button>
                      <button
                        onClick={() => onSelectTab('reports')}
                        className="w-full text-left px-3 py-2.5 text-sm font-semibold hover:bg-[#F4F7F5] rounded-xl cursor-pointer"
                      >
                        Reports
                      </button>
                      {isAdmin && (
                        <button
                          onClick={() => onSelectTab('admin')}
                          className="w-full text-left px-3 py-2.5 text-sm font-semibold text-[#008A50] hover:bg-[#F4F7F5] rounded-xl cursor-pointer"
                        >
                          Banking Admin
                        </button>
                      )}
                      <button
                        onClick={logout}
                        className="w-full text-left px-3 py-2.5 text-sm font-semibold text-[#0D211B] hover:bg-[#F4F7F5] rounded-xl cursor-pointer"
                      >
                        Sign out
                      </button>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </div>
        </header>

        <main className="flex-1 px-3.5 py-4 pb-40 sm:p-6 sm:pb-40 lg:p-8 lg:pb-24 max-w-[1320px] w-full mx-auto">
          {/* Sub-tabs: only for groups with more than one page */}
          {activeGroup && activeGroup.tabs.length > 1 && (
            <div
              role="tablist"
              aria-label={`${activeGroup.label} sections`}
              className="mb-5 flex gap-1 p-1 bg-[#E9F0EC] rounded-2xl w-full sm:w-fit overflow-x-auto no-scrollbar no-print"
            >
              {activeGroup.tabs.map((t) => {
                const active = activeTab === t.id;
                return (
                  <button
                    key={t.id}
                    role="tab"
                    aria-selected={active}
                    onClick={() => onSelectTab(t.id)}
                    className={`relative flex-1 sm:flex-none min-h-[40px] px-4 text-sm font-bold rounded-xl whitespace-nowrap transition-colors cursor-pointer ${
                      active ? 'text-[#C8F94E]' : 'text-[#4E665D] hover:text-[#0D211B]'
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId="subTabPill"
                        transition={{ type: 'spring', stiffness: 420, damping: 30 }}
                        className="absolute inset-0 bg-[#0D211B] rounded-xl -z-0"
                      />
                    )}
                    <span className="relative z-10">{t.label}</span>
                  </button>
                );
              })}
            </div>
          )}

          <AnimatePresence mode="wait">
            <motion.div
              key={activeTab}
              variants={routeTransitionVariants}
              initial="initial"
              animate="animate"
              exit="exit"
            >
              {children}
            </motion.div>
          </AnimatePresence>
        </main>
      </div>

      {/* Floating Penny assistant */}
      <PennyWidget activeTab={activeTab} onOpenFullChat={() => onSelectTab('penny-ai')} />

      {/* Mobile dock — five big, obvious buttons */}
      <nav
        aria-label="Quick navigation"
        className="lg:hidden fixed bottom-2.5 inset-x-3 z-30 pb-safe no-print pointer-events-none"
      >
        <div className="pointer-events-auto max-w-md mx-auto bg-[#0D211B]/95 backdrop-blur-md border border-white/12 rounded-2xl shadow-xl shadow-[#0D211B]/25 px-1.5">
          <div className="grid grid-cols-5 h-[58px] items-center">
            {DOCK_GROUPS.map((gid) => {
              const g = GROUPS.find((x) => x.id === gid)!;
              const active = activeGroup?.id === g.id;
              return (
                <motion.button
                  key={g.id}
                  whileTap={{ scale: 0.9 }}
                  onClick={() => selectGroup(g)}
                  aria-current={active ? 'page' : undefined}
                  className={`relative h-12 flex flex-col items-center justify-center gap-0.5 rounded-xl transition-colors cursor-pointer ${
                    active ? 'text-[#0D211B]' : 'text-[#9BB5AA] hover:text-white'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="dockPill"
                      transition={{ type: 'spring', stiffness: 420, damping: 28 }}
                      className="absolute inset-0 bg-[#C8F94E] rounded-xl -z-10"
                    />
                  )}
                  <GroupIcon group={g} active={active} size="sm" />
                  <span className="text-[10px] font-bold tracking-tight leading-none">
                    {g.id === 'penny' ? 'Penny' : g.label}
                  </span>
                </motion.button>
              );
            })}
          </div>
        </div>
      </nav>
    </div>
  );
}
