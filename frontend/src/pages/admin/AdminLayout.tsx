import { useState } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router';
import { motion } from 'motion/react';
import { CalendarPlus, Compass, LayoutGrid, ListOrdered, LogOut, PanelLeftClose, PanelLeftOpen, UserRound } from 'lucide-react';
import { toast } from 'sonner';
import { useSession } from '@/features/auth/session';
import { cn } from '@/lib/cn';

const LINKS = [
  { to: '/admin', end: true, label: 'Overview', icon: LayoutGrid },
  { to: '/admin/events', end: true, label: 'Manage events', icon: ListOrdered },
  { to: '/admin/events/new', end: true, label: 'Create event', icon: CalendarPlus },
  { to: '/events', end: false, label: 'Event discovery', icon: Compass },
];

export default function AdminLayout() {
  const { user, logout } = useSession();
  const navigate = useNavigate();
  const [collapsed, setCollapsed] = useState(false);

  return (
    <div className="mx-auto flex max-w-[1500px] gap-6 px-3 pt-6 sm:px-6">
      <motion.aside
        animate={{ width: collapsed ? 76 : 248 }}
        transition={{ type: 'spring', stiffness: 380, damping: 36 }}
        className="sticky top-22 hidden h-[calc(100dvh-7rem)] shrink-0 flex-col overflow-hidden rounded-[22px] bg-surface p-3 ring-1 ring-line md:flex"
        aria-label="Admin"
      >
        <button
          onClick={() => setCollapsed((c) => !c)}
          className="mb-3 flex h-10 items-center gap-3 rounded-xl px-3 text-muted hover:bg-raised hover:text-fg"
          aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          aria-expanded={!collapsed}
        >
          {collapsed ? <PanelLeftOpen className="size-5 shrink-0" /> : <PanelLeftClose className="size-5 shrink-0" />}
          {!collapsed && <span className="text-sm font-semibold">Collapse</span>}
        </button>
        <nav>
          <ul className="grid gap-1">
            {LINKS.map((l) => (
              <li key={l.to}>
                <NavLink
                  to={l.to}
                  end={l.end}
                  title={collapsed ? l.label : undefined}
                  className={({ isActive }) => cn('relative flex h-11 items-center gap-3 rounded-xl px-3 text-[15px] font-semibold transition-colors', isActive ? 'text-fg' : 'text-muted hover:bg-raised hover:text-fg')}
                >
                  {({ isActive }) => (
                    <>
                      {isActive && <motion.span layoutId="admin-nav" className="absolute inset-0 rounded-xl bg-raised ring-1 ring-line" transition={{ type: 'spring', stiffness: 420, damping: 36 }} />}
                      {isActive && <span className="absolute left-0 top-2 bottom-2 w-1 rounded-full bg-brand" aria-hidden />}
                      <l.icon className="relative size-5 shrink-0" aria-hidden />
                      <span className={cn('relative whitespace-nowrap', collapsed && 'sr-only')}>{l.label}</span>
                    </>
                  )}
                </NavLink>
              </li>
            ))}
          </ul>
        </nav>
        <div className="mt-auto grid gap-1 border-t border-line pt-3">
          <div className="flex h-11 items-center gap-3 px-3 text-muted" title={user?.email}>
            <UserRound className="size-5 shrink-0" aria-hidden />
            <span className={cn('truncate text-sm', collapsed && 'sr-only')}>{user?.email}</span>
          </div>
          <button
            onClick={async () => {
              // Leave the guarded route first so RequireAuth doesn't bounce to /login.
              navigate('/', { replace: true });
              await logout();
              toast.success('Logged out');
            }}
            className="flex h-11 items-center gap-3 rounded-xl px-3 text-[15px] font-semibold text-muted hover:bg-raised hover:text-fg"
          >
            <LogOut className="size-5 shrink-0" aria-hidden />
            <span className={cn(collapsed && 'sr-only')}>Log out</span>
          </button>
        </div>
      </motion.aside>

      <div className="min-w-0 flex-1 pb-10">
        {/* Mobile admin nav */}
        <nav aria-label="Admin sections" className="scrollbar-none -mx-3 mb-6 overflow-x-auto px-3 md:hidden">
          <ul className="flex w-max gap-2">
            {LINKS.slice(0, 3).map((l) => (
              <li key={l.to}>
                <NavLink to={l.to} end={l.end} className={({ isActive }) => cn('flex items-center gap-2 rounded-full px-4 py-2 text-sm font-semibold ring-1', isActive ? 'bg-brand text-brand-ink ring-brand' : 'text-muted ring-line')}>
                  <l.icon className="size-4" aria-hidden /> {l.label}
                </NavLink>
              </li>
            ))}
          </ul>
        </nav>
        <Outlet />
      </div>
    </div>
  );
}
