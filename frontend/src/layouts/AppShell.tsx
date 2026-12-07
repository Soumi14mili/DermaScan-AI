import { AnimatePresence, motion } from 'motion/react'
import { useState, type ReactNode } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import {
  LayoutGrid,
  ScanFace,
  FileText,
  History,
  TrendingUp,
  Sparkles,
  Sun,
  Columns3,
  FlaskConical,
  UserRound,
  Shield,
  LogOut,
  Menu,
  X,
  Plus,
  ShoppingBag,
} from 'lucide-react'
import { Logo, cx } from '@/components/ui'
import { useAuth } from '@/context/AuthContext'

const NAV = [
  {
    group: 'Overview',
    items: [
      { to: '/dashboard', label: 'Dashboard', icon: LayoutGrid },
      { to: '/scan', label: 'New scan', icon: ScanFace },
    ],
  },
  {
    group: 'Analysis',
    items: [
      { to: '/analysis', label: 'Skin report', icon: FileText },
      { to: '/history', label: 'Scan history', icon: History },
      { to: '/progress', label: 'Progress', icon: TrendingUp },
    ],
  },
  {
    group: 'Care',
    items: [
      { to: '/recommendations', label: 'Recommendations', icon: Sparkles },
      { to: '/products', label: 'Catalogue', icon: ShoppingBag },
      { to: '/routine', label: 'My routine', icon: Sun },
      { to: '/compare', label: 'Compare', icon: Columns3 },
      { to: '/ingredients', label: 'Ingredients', icon: FlaskConical },
    ],
  },
  {
    group: 'Account',
    items: [{ to: '/profile', label: 'Profile', icon: UserRound }],
  },
]

function NavList({ onNav }: { onNav?: () => void }) {
  const { pathname } = useLocation()
  const navigate = useNavigate()
  const { user } = useAuth()
  const groups =
    user?.role === 'admin'
      ? [...NAV, { group: 'Admin', items: [{ to: '/admin', label: 'Admin console', icon: Shield }] }]
      : NAV

  return (
    <nav className="space-y-6">
      {groups.map((g) => (
        <div key={g.group}>
          <div className="mb-1.5 px-3 font-mono text-[10px] uppercase tracking-[0.16em] text-muted/80">{g.group}</div>
          {g.items.map((it) => {
            const active = it.to === '/dashboard' ? pathname === '/dashboard' : pathname.startsWith(it.to)
            return (
              <button
                key={it.to}
                type="button"
                onClick={() => {
                  navigate(it.to)
                  onNav?.()
                }}
                className={cx('relative flex w-full items-center gap-3 rounded-xl px-3 py-2 text-[14px] transition-colors', active ? 'text-ink' : 'text-ink-2/80 hover:text-ink')}
              >
                {active && <motion.span layoutId="nav-active" className="absolute inset-0 rounded-xl border border-line bg-paper shadow-sm" transition={{ type: 'spring', bounce: 0.18, duration: 0.5 }} />}
                <it.icon className={cx('relative size-[17px]', active && 'text-clay')} strokeWidth={1.7} />
                <span className="relative">{it.label}</span>
              </button>
            )
          })}
        </div>
      ))}
    </nav>
  )
}

function UserChip() {
  const { user, logout } = useAuth()
  const navigate = useNavigate()
  if (!user) return null
  return (
    <div className="flex items-center gap-3 rounded-2xl border border-line bg-paper p-2.5">
      <div className="grid size-9 place-items-center rounded-full bg-sage text-sm font-medium text-bone">
        {user.name
          .split(' ')
          .map((n) => n[0])
          .slice(0, 2)
          .join('')}
      </div>
      <div className="min-w-0 flex-1">
        <div className="truncate text-sm font-medium">{user.name}</div>
        <div className="truncate text-xs text-muted">{user.email}</div>
      </div>
      <button
        type="button"
        onClick={async () => {
          await logout()
          navigate('/')
        }}
        className="grid size-8 place-items-center rounded-full text-muted hover:bg-bone-2 hover:text-ink"
        aria-label="Log out"
      >
        <LogOut className="size-4" />
      </button>
    </div>
  )
}

export default function AppShell({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false)
  const { pathname } = useLocation()
  const navigate = useNavigate()

  return (
    <div className="min-h-screen bg-bone">
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col border-r border-line/70 bg-bone px-3 py-5 lg:flex">
        <button type="button" onClick={() => navigate('/')} className="mb-6 px-3 text-left">
          <Logo />
        </button>
        <button type="button" onClick={() => navigate('/scan')} className="mx-1 mb-6 flex items-center justify-between rounded-xl bg-ink px-4 py-3 text-sm font-medium text-bone transition hover:bg-ink-2">
          Start a new scan <Plus className="size-4" />
        </button>
        <div className="scrollbar-thin flex-1 overflow-y-auto">
          <NavList />
        </div>
        <UserChip />
      </aside>

      <header className="sticky top-0 z-30 flex items-center justify-between border-b border-line/70 bg-bone/85 px-4 py-3 backdrop-blur lg:hidden">
        <button type="button" onClick={() => navigate('/')}>
          <Logo />
        </button>
        <button type="button" onClick={() => setOpen(true)} className="grid size-10 place-items-center rounded-full border border-line" aria-label="Open menu">
          <Menu className="size-5" />
        </button>
      </header>

      <AnimatePresence>
        {open && (
          <>
            <motion.div className="fixed inset-0 z-40 bg-ink/40 lg:hidden" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setOpen(false)} />
            <motion.aside
              className="fixed inset-y-0 left-0 z-50 flex w-72 flex-col bg-bone px-3 py-5 lg:hidden"
              initial={{ x: '-100%' }}
              animate={{ x: 0 }}
              exit={{ x: '-100%' }}
              transition={{ type: 'spring', bounce: 0, duration: 0.4 }}
            >
              <div className="mb-6 flex items-center justify-between px-3">
                <Logo />
                <button type="button" onClick={() => setOpen(false)} aria-label="Close menu">
                  <X className="size-5" />
                </button>
              </div>
              <div className="flex-1 overflow-y-auto">
                <NavList onNav={() => setOpen(false)} />
              </div>
              <UserChip />
            </motion.aside>
          </>
        )}
      </AnimatePresence>

      <main className="lg:pl-64">
        <AnimatePresence mode="wait">
          <motion.div
            key={pathname}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
            className="mx-auto max-w-[1240px] px-4 py-8 md:px-8 md:py-10"
          >
            {children}
          </motion.div>
        </AnimatePresence>
      </main>
    </div>
  )
}
