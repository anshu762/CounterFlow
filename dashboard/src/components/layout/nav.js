import {
  ClipboardList,
  History as HistoryIcon,
  KeyRound,
  LayoutDashboard,
  Receipt,
  Settings,
  Star,
  TrendingUp,
  UtensilsCrossed,
  Users,
} from 'lucide-react';

// `soon: true` shows a "coming soon" page until the real page is built.
// `roles` limits the item to those roles (omit = owner and staff).
export const NAV_ITEMS = [
  { to: '/', label: 'Overview', icon: LayoutDashboard, end: true },
  { to: '/orders', label: 'Live orders', icon: ClipboardList },
  { to: '/history', label: 'Order history', icon: HistoryIcon },
  { to: '/walkin', label: 'Walk-in bills', icon: Receipt },
  { to: '/menu', label: 'Menu', icon: UtensilsCrossed },
  { to: '/feedback', label: 'Feedback', icon: Star },
  {
    to: '/analytics',
    label: 'Analytics',
    icon: TrendingUp,
    soon: true,
    phase: 'Phase 5',
    blurb: 'Sales, busy hours and best sellers across app and walk-in orders.',
  },
  { to: '/settings', label: 'Settings', icon: Settings },
  {
    to: '/staff',
    label: 'Staff',
    icon: Users,
    roles: ['owner'],
  },
  { to: '/account', label: 'Account', icon: KeyRound },
];