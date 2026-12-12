import { useState } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router';
import { DropdownMenu, Dialog } from 'radix-ui';
import { AnimatePresence, motion } from 'motion/react';
import { LogOut, Menu, Moon, Sun, Ticket, LayoutDashboard, X, Compass, UserRound } from 'lucide-react';
import { toast } from 'sonner';
import { Logo } from '@/components/brand/Logo';
import { Button } from '@/components/ui/button';
import { useSession } from '@/features/auth/session';
import { useTheme } from '@/hooks/useTheme';
import { cn } from '@/lib/cn';

function initials(name: string) {
  return name
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join('');
}

export function useNavItems() {
  const { user, isAdmin } = useSession();
  return [
    { to: '/', label: 'Home', end: true, icon: null },
    { to: '/events', label: 'Explore events', end: false, icon: Compass },
    ...(user ? [{ to: '/bookings', label: 'My bookings', end: false, icon: Ticket }] : []),
    ...(isAdmin ? [{ to: '/admin', label: 'Admin', end: false, icon: LayoutDashboard }] : []),
  ];
}

export function SiteHeader() {
  const { user, logout } = useSession();
  const { theme, toggle } = useTheme();
  const items = useNavItems();
  const navigate = useNavigate();
  const [mobileOpen, setMobileOpen] = useState(false);
  const location = useLocation();

  async function handleLogout() {
    // Leave any guarded route first so RequireAuth doesn't bounce to /login.
    navigate('/', { replace: true });
    await logout();
    toast.success('Logged out');
  }

  return (
    <header className="sticky top-0 z-40 border-b border-line/60 bg-canvas/80 backdrop-blur-xl">
      <div className="mx-auto flex h-16 max-w-[1400px] items-center gap-6 px-5 sm:px-8">
        <Link to="/" className="rounded-lg" aria-label="Eventra home" data-brand-logo data-nav-in>
          <Logo />
        </Link>

        <nav aria-label="Main" className="hidden flex-1 md:block">
          <ul className="flex items-center gap-1">
            {items.map((item, i) => (
              <li key={item.to} data-nav-in style={{ '--i': i + 1 } as React.CSSProperties}>
                <NavLink
                  to={item.to}
                  end={item.end}
                  className={({ isActive }) =>
                    cn('relative block rounded-full px-4 py-2 text-[15px] font-semibold transition-colors', isActive ? 'text-fg' : 'text-muted hover:text-fg')
                  }
                >
                  {({ isActive }) => (
                    <>
                      {isActive && (
                        <motion.span
                          layoutId="nav-pill"
                          className="absolute inset-0 -z-10 rounded-full bg-raised ring-1 ring-line"
                          transition={{ type: 'spring', stiffness: 420, damping: 36 }}
                        />
                      )}
                      {item.label}
                    </>
                  )}
                </NavLink>
              </li>
            ))}
          </ul>
        </nav>

        <div className="ml-auto flex items-center gap-2">
          <Button data-nav-in style={{ '--i': items.length + 1 } as React.CSSProperties} variant="ghost" size="icon" onClick={toggle} aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}>
            <AnimatePresence mode="wait" initial={false}>
              <motion.span key={theme} initial={{ rotate: -90, opacity: 0 }} animate={{ rotate: 0, opacity: 1 }} exit={{ rotate: 90, opacity: 0 }} transition={{ duration: 0.2 }}>
                {theme === 'dark' ? <Sun /> : <Moon />}
              </motion.span>
            </AnimatePresence>
          </Button>

          {user ? (
            <DropdownMenu.Root>
              <DropdownMenu.Trigger asChild>
                <button data-nav-in style={{ '--i': items.length + 2 } as React.CSSProperties} className="hidden items-center gap-2 rounded-full p-1 pr-3 ring-1 ring-line transition-colors hover:bg-raised md:flex">
                  {/* Accessible name starts with the visible first name (WCAG 2.5.3 label in name). */}
                  <span aria-hidden className="grid size-8 place-items-center rounded-full bg-sun font-display text-base font-extrabold text-sun-ink">{initials(user.name)}</span>
                  <span className="max-w-32 truncate text-sm font-semibold">{user.name.split(' ')[0]}</span>
                  <span className="sr-only">, account menu</span>
                </button>
              </DropdownMenu.Trigger>
              <DropdownMenu.Portal>
                <DropdownMenu.Content
                  align="end"
                  sideOffset={10}
                  className="z-50 w-64 origin-top-right rounded-2xl bg-surface p-2 ring-1 ring-line shadow-2xl data-[state=open]:animate-[fade_.15s_ease]"
                >
                  <div className="px-3 py-2">
                    <p className="truncate font-semibold">{user.name}</p>
                    <p className="truncate text-sm text-muted">{user.email}</p>
                    {user.role === 'ADMIN' && <p className="mt-1 text-sm font-semibold text-sun-fg">Administrator</p>}
                  </div>
                  <DropdownMenu.Separator className="my-1 h-px bg-line" />
                  <MenuLink to="/bookings" icon={<Ticket />}>My bookings</MenuLink>
                  <MenuLink to="/account" icon={<UserRound />}>Account & password</MenuLink>
                  {user.role === 'ADMIN' && <MenuLink to="/admin" icon={<LayoutDashboard />}>Admin dashboard</MenuLink>}
                  <DropdownMenu.Item
                    onSelect={handleLogout}
                    className="flex cursor-pointer items-center gap-3 rounded-xl px-3 py-2.5 text-[15px] outline-none data-[highlighted]:bg-raised [&_svg]:size-4"
                  >
                    <LogOut /> Log out
                  </DropdownMenu.Item>
                </DropdownMenu.Content>
              </DropdownMenu.Portal>
            </DropdownMenu.Root>
          ) : (
            <div data-nav-in style={{ '--i': items.length + 2 } as React.CSSProperties} className="hidden items-center gap-2 md:flex">
              <Button asChild variant="ghost" size="sm">
                <Link to="/login" state={{ from: location.pathname }}>Log in</Link>
              </Button>
              <Button asChild size="sm">
                <Link to="/register">Create account</Link>
              </Button>
            </div>
          )}

          <Dialog.Root open={mobileOpen} onOpenChange={setMobileOpen}>
            <Dialog.Trigger asChild>
              <Button data-nav-in style={{ '--i': items.length + 2 } as React.CSSProperties} variant="ghost" size="icon" className="md:hidden" aria-label="Open menu">
                <Menu />
              </Button>
            </Dialog.Trigger>
            <AnimatePresence>
              {mobileOpen && (
                <Dialog.Portal forceMount>
                  <Dialog.Overlay asChild forceMount>
                    <motion.div className="fixed inset-0 z-50 bg-[rgb(35_27_21_/_0.45)] backdrop-blur-sm" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} />
                  </Dialog.Overlay>
                  <Dialog.Content asChild forceMount>
                    <motion.div
                      className="fixed inset-y-0 right-0 z-50 flex w-[min(86vw,360px)] flex-col bg-surface p-6 ring-1 ring-line"
                      initial={{ x: '100%' }}
                      animate={{ x: 0 }}
                      exit={{ x: '100%' }}
                      transition={{ type: 'spring', stiffness: 380, damping: 38 }}
                    >
                      <div className="mb-8 flex items-center justify-between">
                        <Dialog.Title asChild>
                          <span><Logo /></span>
                        </Dialog.Title>
                        <Dialog.Description className="sr-only">Site navigation</Dialog.Description>
                        <Dialog.Close asChild>
                          <Button variant="ghost" size="icon" aria-label="Close menu"><X /></Button>
                        </Dialog.Close>
                      </div>
                      <nav aria-label="Mobile">
                        <ul className="grid gap-1">
                          {items.map((item, i) => (
                            <motion.li key={item.to} initial={{ opacity: 0, x: 24 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.05 * i + 0.1 }}>
                              <NavLink
                                to={item.to}
                                end={item.end}
                                onClick={() => setMobileOpen(false)}
                                className={({ isActive }) => cn('block rounded-2xl px-4 py-3 font-display text-3xl font-extrabold uppercase', isActive ? 'bg-brand text-brand-ink' : 'hover:bg-raised')}
                              >
                                {item.label}
                              </NavLink>
                            </motion.li>
                          ))}
                        </ul>
                      </nav>
                      <div className="mt-auto grid gap-2">
                        {user ? (
                          <>
                            <p className="px-1 text-sm text-muted">Signed in as {user.email}</p>
                            <Button asChild variant="ghost" onClick={() => setMobileOpen(false)}><Link to="/account"><UserRound /> Account & password</Link></Button>
                            <Button variant="secondary" onClick={() => { setMobileOpen(false); void handleLogout(); }}>
                              <LogOut /> Log out
                            </Button>
                          </>
                        ) : (
                          <>
                            <Button asChild variant="secondary" onClick={() => setMobileOpen(false)}><Link to="/login">Log in</Link></Button>
                            <Button asChild onClick={() => setMobileOpen(false)}><Link to="/register">Create account</Link></Button>
                          </>
                        )}
                      </div>
                    </motion.div>
                  </Dialog.Content>
                </Dialog.Portal>
              )}
            </AnimatePresence>
          </Dialog.Root>
        </div>
      </div>
    </header>
  );
}

function MenuLink({ to, icon, children }: { to: string; icon: React.ReactNode; children: React.ReactNode }) {
  return (
    <DropdownMenu.Item asChild>
      <Link to={to} className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-[15px] outline-none data-[highlighted]:bg-raised [&_svg]:size-4">
        {icon}
        {children}
      </Link>
    </DropdownMenu.Item>
  );
}
