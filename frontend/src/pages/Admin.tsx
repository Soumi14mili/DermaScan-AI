import { useEffect, useMemo, useState, type FormEvent } from 'react'
import {
  Area,
  AreaChart,
  Bar as RBar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import {
  Activity,
  CheckCircle2,
  Cpu,
  ExternalLink,
  Layers,
  Lock,
  Pencil,
  Plus,
  Search,
  ShieldAlert,
  Trash2,
  Users,
  X,
} from 'lucide-react'
import {
  Badge,
  Button,
  CATEGORY_LABEL,
  Card,
  CountUp,
  Empty,
  Eyebrow,
  PageHeader,
  ProductVisual,
  Tabs,
  Toggle,
  cx,
  fmtDate,
} from '@/components/ui'
import { useAuth } from '@/context/AuthContext'
import { CONCERN_KEYS, CONCERNS, SKIN_TYPES } from '@/data/concerns'
import type { ConcernKey, ModelStatus, Product, ProductCategory, SkinType } from '@/lib/types'
import { api, extractApiError } from '@/services/api'

interface AdminKpis {
  totalUsers: number
  activeUsers: number
  suspendedUsers: number
  totalScans: number
  recentScans30d: number
  avgQualityScore: number
  qualityFailRate: number
  avgOverallBalance: number
  retainedImageOptIns: number
  liveProducts: number
  totalProducts: number
  verifiedProducts: number
}

interface AdminDashboardPayload {
  kpis: AdminKpis
  weeklyVolume: Array<{ date: string; day: string; scans: number }>
  concernAverages: Array<{ key: string; label: string; avg: number }>
  categoryCounts: Array<{ category: ProductCategory; total: number; active: number }>
  modelStatus: ModelStatus
  privacyNotice: string
}

interface AdminUserRow {
  id: string
  name: string
  email: string
  role: 'user' | 'admin'
  status: 'active' | 'suspended'
  skinType: SkinType
  scanCount: number
  createdAt: string
}

interface ProductFormState {
  id?: string
  name: string
  brand: string
  category: ProductCategory
  price: string
  size: string
  texture: string
  sourceUrl: string
  description: string
  usageInstructions: string
  ingredientsText: string
  incompatibilitiesText: string
  targets: ConcernKey[]
  skinTypes: SkinType[]
  fragranceFree: boolean
  vegan: boolean
  active: boolean
}

const EMPTY_FORM: ProductFormState = {
  name: '',
  brand: '',
  category: 'serum',
  price: '18.00',
  size: '30 ml',
  texture: 'Lightweight serum',
  sourceUrl: 'https://',
  description: '',
  usageInstructions: 'Apply 2-3 drops to clean skin before moisturizer.',
  ingredientsText: 'niacinamide, glycerin',
  incompatibilitiesText: '',
  targets: ['pores', 'pigmentation'],
  skinTypes: ['normal', 'combination'],
  fragranceFree: true,
  vegan: false,
  active: true,
}

const ALL_CATEGORIES = Object.keys(CATEGORY_LABEL) as ProductCategory[]
const ALL_SKIN_TYPES = Object.keys(SKIN_TYPES) as SkinType[]

export default function Admin() {
  const { user: currentAdmin } = useAuth()
  const [dashboard, setDashboard] = useState<AdminDashboardPayload | null>(null)
  const [users, setUsers] = useState<AdminUserRow[]>([])
  const [products, setProducts] = useState<Product[]>([])
  const [tab, setTab] = useState<'users' | 'catalogue' | 'model'>('users')
  const [query, setQuery] = useState('')
  const [categoryFilter, setCategoryFilter] = useState<ProductCategory | 'all'>('all')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  const [formOpen, setFormOpen] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [form, setForm] = useState<ProductFormState>(EMPTY_FORM)
  const [savingProduct, setSavingProduct] = useState(false)

  const fetchAll = async () => {
    setLoading(true)
    setError('')
    try {
      const [dashRes, usersRes, prodRes] = await Promise.all([
        api.get<AdminDashboardPayload>('/admin/dashboard'),
        api.get<{ users: AdminUserRow[] }>('/admin/users'),
        api.get<{ products: Product[] }>('/admin/products'),
      ])
      setDashboard(dashRes.data)
      setUsers(usersRes.data.users ?? [])
      setProducts(prodRes.data.products ?? [])
    } catch (err) {
      setError(extractApiError(err, 'Unable to load admin console data.'))
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void fetchAll()
  }, [])

  const filteredUsers = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return users
    return users.filter((u) => `${u.name} ${u.email} ${u.role} ${u.skinType}`.toLowerCase().includes(q))
  }, [users, query])

  const filteredProducts = useMemo(() => {
    const q = query.trim().toLowerCase()
    return products.filter((p) => {
      if (categoryFilter !== 'all' && p.category !== categoryFilter) return false
      if (!q) return true
      return `${p.name} ${p.brand} ${p.category} ${p.ingredients.join(' ')}`.toLowerCase().includes(q)
    })
  }, [products, query, categoryFilter])

  const toggleUserStatus = async (row: AdminUserRow) => {
    setError('')
    setNotice('')
    const nextStatus = row.status === 'active' ? 'suspended' : 'active'
    try {
      const res = await api.put<{ user: AdminUserRow }>(`/admin/users/${row.id}`, { status: nextStatus })
      setUsers((prev) => prev.map((u) => (u.id === row.id ? res.data.user : u)))
      setNotice(`Account ${row.email} set to ${nextStatus}.`)
      const dashRes = await api.get<AdminDashboardPayload>('/admin/dashboard')
      setDashboard(dashRes.data)
    } catch (err) {
      setError(extractApiError(err, 'Unable to update user status.'))
    }
  }

  const toggleProductActive = async (prod: Product) => {
    setError('')
    setNotice('')
    try {
      const res = await api.put<{ product: Product }>(`/admin/products/${prod.id}`, { active: !prod.active })
      setProducts((prev) => prev.map((p) => (p.id === prod.id ? res.data.product : p)))
      const dashRes = await api.get<AdminDashboardPayload>('/admin/dashboard')
      setDashboard(dashRes.data)
    } catch (err) {
      setError(extractApiError(err, 'Unable to update product status.'))
    }
  }

  const openNewProduct = () => {
    setEditingId(null)
    setForm(EMPTY_FORM)
    setFormOpen(true)
    setTab('catalogue')
  }

  const openEditProduct = (prod: Product) => {
    setEditingId(prod.id)
    setForm({
      id: prod.id,
      name: prod.name,
      brand: prod.brand,
      category: prod.category,
      price: String(prod.price),
      size: prod.size,
      texture: prod.texture,
      sourceUrl: prod.sourceUrl,
      description: prod.description,
      usageInstructions: prod.usageInstructions,
      ingredientsText: prod.ingredients.join(', '),
      incompatibilitiesText: prod.incompatibilities.join(', '),
      targets: prod.targets,
      skinTypes: prod.skinTypes,
      fragranceFree: prod.fragranceFree,
      vegan: prod.vegan,
      active: prod.active,
    })
    setFormOpen(true)
    setTab('catalogue')
  }

  const toggleFormArray = <T extends string>(list: T[], val: T): T[] =>
    list.includes(val) ? list.filter((x) => x !== val) : [...list, val]

  const saveProduct = async (e: FormEvent) => {
    e.preventDefault()
    setSavingProduct(true)
    setError('')
    setNotice('')

    const parseCsv = (raw: string) =>
      raw
        .split(',')
        .map((s) => s.trim().toLowerCase())
        .filter(Boolean)

    const payload = {
      name: form.name.trim(),
      brand: form.brand.trim(),
      category: form.category,
      price: parseFloat(form.price),
      size: form.size.trim() || '50 ml',
      texture: form.texture.trim() || 'Lotion',
      sourceUrl: form.sourceUrl.trim(),
      description: form.description.trim(),
      usageInstructions: form.usageInstructions.trim(),
      ingredients: parseCsv(form.ingredientsText),
      incompatibilities: parseCsv(form.incompatibilitiesText),
      targets: form.targets,
      skinTypes: form.skinTypes.length ? form.skinTypes : ['normal'],
      fragranceFree: form.fragranceFree,
      vegan: form.vegan,
      active: form.active,
      verified: true,
    }

    try {
      if (editingId) {
        await api.put<{ product: Product }>(`/admin/products/${editingId}`, payload)
        setNotice(`Updated verified product "${payload.name}".`)
      } else {
        await api.post<{ product: Product }>('/admin/products', payload)
        setNotice(`Added verified product "${payload.name}".`)
      }
      setFormOpen(false)
      setEditingId(null)
      await fetchAll()
    } catch (err) {
      setError(extractApiError(err, 'Unable to save verified product. Check price and source URL.'))
    } finally {
      setSavingProduct(false)
    }
  }

  const deleteProduct = async (prod: Product) => {
    if (!window.confirm(`Remove "${prod.name}" from the verified catalogue?`)) return
    setError('')
    setNotice('')
    try {
      await api.delete(`/admin/products/${prod.id}`)
      setNotice(`Removed "${prod.name}".`)
      await fetchAll()
    } catch (err) {
      setError(extractApiError(err, 'Unable to delete product.'))
    }
  }

  if (loading && !dashboard) {
    return (
      <div className="space-y-6">
        <PageHeader eyebrow="Admin dashboard" title={<>Platform <span className="italic">console</span></>} />
        <Card className="p-10 text-center text-sm text-muted">Loading aggregate telemetry…</Card>
      </div>
    )
  }

  if (!dashboard) {
    return (
      <div className="space-y-6">
        <PageHeader eyebrow="Admin dashboard" title={<>Platform <span className="italic">console</span></>} />
        <Empty
          title="Console unavailable"
          description={error || 'Verify you are signed in with an administrator account.'}
          action={<Button onClick={() => void fetchAll()}>Retry</Button>}
        />
      </div>
    )
  }

  const { kpis, weeklyVolume, concernAverages, categoryCounts, modelStatus, privacyNotice } = dashboard

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Admin dashboard"
        title={
          <>
            Platform <span className="italic">console</span>
          </>
        }
        description="Monitor aggregate scan telemetry, curate verified skincare listings, and inspect ML model readiness."
        actions={
          <Badge tone="sage">
            <Lock className="size-3" /> Aggregate-only telemetry
          </Badge>
        }
      />

      {error && (
        <div className="rounded-xl border border-clay/30 bg-clay-soft/60 px-4 py-3 text-sm text-clay">{error}</div>
      )}
      {notice && (
        <div className="rounded-xl border border-sage/30 bg-sage-soft/60 px-4 py-3 text-sm text-sage">{notice}</div>
      )}

      {/* Privacy reminder */}
      <div className="flex items-start gap-2.5 rounded-xl border border-line bg-paper px-4 py-3 text-[13px] text-ink-2">
        <Lock className="mt-0.5 size-4 shrink-0 text-sage" />
        <span>{privacyNotice}</span>
      </div>

      {/* KPI strip */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card className="p-5">
          <div className="flex items-center justify-between text-muted">
            <Eyebrow>Registered users</Eyebrow>
            <Users className="size-4" />
          </div>
          <div className="mt-2 font-serif text-4xl leading-none">
            <CountUp value={kpis.totalUsers} />
          </div>
          <div className="mt-1 text-xs text-muted">
            {kpis.activeUsers} active · {kpis.suspendedUsers} suspended
          </div>
        </Card>

        <Card delay={0.05} className="p-5">
          <div className="flex items-center justify-between text-muted">
            <Eyebrow>Total scans</Eyebrow>
            <Activity className="size-4" />
          </div>
          <div className="mt-2 font-serif text-4xl leading-none">
            <CountUp value={kpis.totalScans} />
          </div>
          <div className="mt-1 text-xs text-muted">
            {kpis.recentScans30d} in last 30d · {kpis.retainedImageOptIns} image opt-ins
          </div>
        </Card>

        <Card delay={0.1} className="p-5">
          <div className="flex items-center justify-between text-muted">
            <Eyebrow>Avg. visual quality</Eyebrow>
            <Cpu className="size-4" />
          </div>
          <div className="mt-2 font-serif text-4xl leading-none">
            <CountUp value={kpis.avgQualityScore} decimals={1} />
          </div>
          <div className="mt-1 text-xs text-muted">
            {kpis.totalScans ? `${kpis.qualityFailRate}% quality gate rejection` : 'No scans recorded yet'}
          </div>
        </Card>

        <Card delay={0.15} className="p-5">
          <div className="flex items-center justify-between text-muted">
            <Eyebrow>Verified catalogue</Eyebrow>
            <Layers className="size-4" />
          </div>
          <div className="mt-2 font-serif text-4xl leading-none">
            <CountUp value={kpis.liveProducts} />
          </div>
          <div className="mt-1 text-xs text-muted">
            of {kpis.totalProducts} products live · {categoryCounts.length} categories
          </div>
        </Card>
      </div>

      {/* Telemetry charts */}
      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="p-6">
          <Eyebrow>Weekly scan volume (7d)</Eyebrow>
          <h2 className="mt-1 font-serif text-xl">Daily intake activity</h2>
          <div className="mt-4 h-[230px]">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={weeklyVolume}>
                <defs>
                  <linearGradient id="adminSageGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#2e5a4c" stopOpacity={0.32} />
                    <stop offset="100%" stopColor="#2e5a4c" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid stroke="#e2d9cb" strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="day" stroke="#6c655c" fontSize={11} tickLine={false} axisLine={false} />
                <YAxis allowDecimals={false} stroke="#6c655c" fontSize={11} tickLine={false} axisLine={false} />
                <Tooltip contentStyle={{ background: '#fbf9f5', border: '1px solid #e2d9cb', borderRadius: 12, fontSize: 12 }} />
                <Area type="monotone" dataKey="scans" name="Scans" stroke="#2e5a4c" strokeWidth={2} fill="url(#adminSageGrad)" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card delay={0.08} className="p-6">
          <Eyebrow>Aggregate model telemetry</Eyebrow>
          <h2 className="mt-1 font-serif text-xl">Mean concern intensity</h2>
          <div className="mt-4 h-[230px]">
            {kpis.totalScans === 0 ? (
              <div className="grid h-full place-items-center text-center text-sm text-muted">
                No completed scans stored yet. Averages appear once trained inference analyses run.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={concernAverages} layout="vertical" margin={{ left: 24 }}>
                  <CartesianGrid stroke="#e2d9cb" strokeDasharray="3 3" horizontal={false} />
                  <XAxis type="number" domain={[0, 100]} stroke="#6c655c" fontSize={11} tickLine={false} axisLine={false} />
                  <YAxis dataKey="label" type="category" width={140} stroke="#6c655c" fontSize={11} tickLine={false} axisLine={false} />
                  <Tooltip contentStyle={{ background: '#fbf9f5', border: '1px solid #e2d9cb', borderRadius: 12, fontSize: 12 }} />
                  <RBar dataKey="avg" name="Avg intensity" fill="#d9572b" radius={[0, 6, 6, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </Card>
      </div>

      {/* Tabs + Search */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Tabs
          value={tab}
          onChange={setTab}
          items={[
            { value: 'users', label: `Users (${users.length})` },
            { value: 'catalogue', label: `Catalogue (${products.length})` },
            { value: 'model', label: 'Model health' },
          ]}
        />
        {tab !== 'model' && (
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={tab === 'users' ? 'Search user or email…' : 'Search product, brand, or active…'}
                className="h-9 rounded-full border border-line bg-paper pl-9 pr-4 text-sm focus:border-ink focus:outline-none"
              />
            </div>
            {tab === 'catalogue' && (
              <Button size="sm" onClick={openNewProduct} icon={<Plus className="size-3.5" />}>
                Add verified product
              </Button>
            )}
          </div>
        )}
      </div>

      {/* Users tab */}
      {tab === 'users' && (
        <Card className="divide-y divide-line overflow-hidden p-0">
          {filteredUsers.length === 0 ? (
            <div className="p-8 text-center text-sm text-muted">No matching user accounts.</div>
          ) : (
            filteredUsers.map((u) => {
              const isSelf = currentAdmin?.id === u.id
              return (
                <div key={u.id} className="flex flex-wrap items-center justify-between gap-4 px-5 py-4 text-sm">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-medium">{u.name}</span>
                      <Badge tone={u.role === 'admin' ? 'ink' : 'neutral'}>{u.role}</Badge>
                      <Badge tone={u.status === 'active' ? 'sage' : 'clay'}>{u.status}</Badge>
                      {isSelf && <span className="font-mono text-[11px] text-muted">(current session)</span>}
                    </div>
                    <div className="text-xs text-muted">{u.email}</div>
                  </div>
                  <div className="flex flex-wrap items-center gap-6">
                    <div className="hidden text-xs capitalize text-muted sm:block">{u.skinType} skin</div>
                    <div className="font-mono text-xs">{u.scanCount} scans</div>
                    <div className="hidden font-mono text-xs text-muted md:block">
                      {u.createdAt ? fmtDate(u.createdAt) : '—'}
                    </div>
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={isSelf}
                      onClick={() => void toggleUserStatus(u)}
                    >
                      {u.status === 'active' ? 'Suspend' : 'Activate'}
                    </Button>
                  </div>
                </div>
              )
            })
          )}
        </Card>
      )}

      {/* Catalogue & Category Management tab */}
      {tab === 'catalogue' && (
        <div className="space-y-4">
          {/* Category pills */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setCategoryFilter('all')}
              className={cx(
                'rounded-full border px-3 py-1 text-xs font-medium transition-colors',
                categoryFilter === 'all' ? 'border-ink bg-ink text-bone' : 'border-line bg-paper text-ink-2 hover:border-ink/40',
              )}
            >
              All ({products.length})
            </button>
            {categoryCounts.map((c) => (
              <button
                key={c.category}
                type="button"
                onClick={() => setCategoryFilter(c.category)}
                className={cx(
                  'rounded-full border px-3 py-1 text-xs font-medium transition-colors',
                  categoryFilter === c.category
                    ? 'border-ink bg-ink text-bone'
                    : 'border-line bg-paper text-ink-2 hover:border-ink/40',
                )}
              >
                {CATEGORY_LABEL[c.category] ?? c.category} ({c.active}/{c.total})
              </button>
            ))}
          </div>

          {/* Add / Edit Verified Product Drawer Card */}
          {formOpen && (
            <Card className="border-ink/30 p-6">
              <div className="mb-4 flex items-center justify-between">
                <div>
                  <Eyebrow>{editingId ? 'Edit verified listing' : 'New verified product'}</Eyebrow>
                  <h3 className="font-serif text-2xl">
                    {editingId ? form.name : 'Add curated skincare product'}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setFormOpen(false)}
                  className="rounded-full p-1.5 text-muted hover:bg-bone-2 hover:text-ink"
                  aria-label="Close form"
                >
                  <X className="size-4" />
                </button>
              </div>

              <form onSubmit={saveProduct} className="space-y-4">
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                  <label className="text-xs font-medium">
                    Product name
                    <input
                      required
                      value={form.name}
                      onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                      placeholder="e.g. Foaming Facial Cleanser"
                      className="mt-1 h-9 w-full rounded-xl border border-line bg-bone px-3 text-sm focus:border-ink focus:outline-none"
                    />
                  </label>
                  <label className="text-xs font-medium">
                    Verified brand
                    <input
                      required
                      value={form.brand}
                      onChange={(e) => setForm((f) => ({ ...f, brand: e.target.value }))}
                      placeholder="e.g. CeraVe"
                      className="mt-1 h-9 w-full rounded-xl border border-line bg-bone px-3 text-sm focus:border-ink focus:outline-none"
                    />
                  </label>
                  <label className="text-xs font-medium">
                    Category
                    <select
                      value={form.category}
                      onChange={(e) => setForm((f) => ({ ...f, category: e.target.value as ProductCategory }))}
                      className="mt-1 h-9 w-full rounded-xl border border-line bg-bone px-3 text-sm focus:border-ink focus:outline-none"
                    >
                      {ALL_CATEGORIES.map((cat) => (
                        <option key={cat} value={cat}>
                          {CATEGORY_LABEL[cat]}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="text-xs font-medium">
                    Price (USD)
                    <input
                      required
                      type="number"
                      step="0.01"
                      min="1"
                      value={form.price}
                      onChange={(e) => setForm((f) => ({ ...f, price: e.target.value }))}
                      className="mt-1 h-9 w-full rounded-xl border border-line bg-bone px-3 text-sm focus:border-ink focus:outline-none"
                    />
                  </label>
                </div>

                <div className="grid gap-4 sm:grid-cols-3">
                  <label className="text-xs font-medium">
                    Size
                    <input
                      value={form.size}
                      onChange={(e) => setForm((f) => ({ ...f, size: e.target.value }))}
                      placeholder="236 ml"
                      className="mt-1 h-9 w-full rounded-xl border border-line bg-bone px-3 text-sm focus:border-ink focus:outline-none"
                    />
                  </label>
                  <label className="text-xs font-medium">
                    Texture
                    <input
                      value={form.texture}
                      onChange={(e) => setForm((f) => ({ ...f, texture: e.target.value }))}
                      placeholder="Gel-cream"
                      className="mt-1 h-9 w-full rounded-xl border border-line bg-bone px-3 text-sm focus:border-ink focus:outline-none"
                    />
                  </label>
                  <label className="text-xs font-medium">
                    Verified official source URL
                    <input
                      required
                      type="url"
                      value={form.sourceUrl}
                      onChange={(e) => setForm((f) => ({ ...f, sourceUrl: e.target.value }))}
                      placeholder="https://www.brand.com/product"
                      className="mt-1 h-9 w-full rounded-xl border border-line bg-bone px-3 text-sm focus:border-ink focus:outline-none"
                    />
                  </label>
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <label className="text-xs font-medium">
                    Key active ingredients (comma-separated)
                    <input
                      value={form.ingredientsText}
                      onChange={(e) => setForm((f) => ({ ...f, ingredientsText: e.target.value }))}
                      placeholder="niacinamide, ceramides, hyaluronic"
                      className="mt-1 h-9 w-full rounded-xl border border-line bg-bone px-3 text-sm focus:border-ink focus:outline-none"
                    />
                  </label>
                  <label className="text-xs font-medium">
                    Layering incompatibilities (comma-separated)
                    <input
                      value={form.incompatibilitiesText}
                      onChange={(e) => setForm((f) => ({ ...f, incompatibilitiesText: e.target.value }))}
                      placeholder="retinol, glycolic"
                      className="mt-1 h-9 w-full rounded-xl border border-line bg-bone px-3 text-sm focus:border-ink focus:outline-none"
                    />
                  </label>
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <div className="mb-1.5 text-xs font-medium">Target concerns</div>
                    <div className="flex flex-wrap gap-1.5">
                      {CONCERN_KEYS.map((c) => (
                        <button
                          key={c}
                          type="button"
                          onClick={() => setForm((f) => ({ ...f, targets: toggleFormArray(f.targets, c) }))}
                          className={cx(
                            'rounded-full border px-2.5 py-1 text-xs',
                            form.targets.includes(c)
                              ? 'border-ink bg-ink text-bone'
                              : 'border-line bg-bone text-ink-2',
                          )}
                        >
                          {CONCERNS[c].short}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div>
                    <div className="mb-1.5 text-xs font-medium">Suitable skin types</div>
                    <div className="flex flex-wrap gap-1.5">
                      {ALL_SKIN_TYPES.map((st) => (
                        <button
                          key={st}
                          type="button"
                          onClick={() => setForm((f) => ({ ...f, skinTypes: toggleFormArray(f.skinTypes, st) }))}
                          className={cx(
                            'rounded-full border px-2.5 py-1 text-xs capitalize',
                            form.skinTypes.includes(st)
                              ? 'border-sage bg-sage text-white'
                              : 'border-line bg-bone text-ink-2',
                          )}
                        >
                          {st}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <label className="text-xs font-medium">
                    Description
                    <textarea
                      rows={2}
                      value={form.description}
                      onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
                      className="mt-1 w-full rounded-xl border border-line bg-bone p-2.5 text-sm focus:border-ink focus:outline-none"
                    />
                  </label>
                  <label className="text-xs font-medium">
                    Usage instructions
                    <textarea
                      rows={2}
                      value={form.usageInstructions}
                      onChange={(e) => setForm((f) => ({ ...f, usageInstructions: e.target.value }))}
                      className="mt-1 w-full rounded-xl border border-line bg-bone p-2.5 text-sm focus:border-ink focus:outline-none"
                    />
                  </label>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-4 border-t border-line pt-4">
                  <div className="flex flex-wrap items-center gap-5 text-xs">
                    <label className="flex items-center gap-2">
                      <Toggle checked={form.fragranceFree} onChange={(v) => setForm((f) => ({ ...f, fragranceFree: v }))} label="Fragrance-free" />
                      <span>Fragrance-free</span>
                    </label>
                    <label className="flex items-center gap-2">
                      <Toggle checked={form.vegan} onChange={(v) => setForm((f) => ({ ...f, vegan: v }))} label="Vegan" />
                      <span>Vegan</span>
                    </label>
                    <label className="flex items-center gap-2">
                      <Toggle checked={form.active} onChange={(v) => setForm((f) => ({ ...f, active: v }))} label="Active listing" />
                      <span>Active in recommendations</span>
                    </label>
                  </div>
                  <div className="flex gap-2">
                    <Button type="button" variant="outline" onClick={() => setFormOpen(false)}>
                      Cancel
                    </Button>
                    <Button type="submit" disabled={savingProduct}>
                      {savingProduct ? 'Saving…' : editingId ? 'Save changes' : 'Create listing'}
                    </Button>
                  </div>
                </div>
              </form>
            </Card>
          )}

          {/* Product rows */}
          <Card className="divide-y divide-line overflow-hidden p-0">
            {filteredProducts.length === 0 ? (
              <div className="p-8 text-center text-sm text-muted">No products match your filter.</div>
            ) : (
              filteredProducts.map((p) => (
                <div key={p.id} className="flex flex-wrap items-center justify-between gap-4 px-5 py-3.5 text-sm">
                  <div className="flex items-center gap-3">
                    <ProductVisual product={p} className="h-12 w-10 shrink-0 rounded-lg" />
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-medium">{p.name}</span>
                        <Badge tone="neutral">{CATEGORY_LABEL[p.category] ?? p.category}</Badge>
                        {p.verified && <Badge tone="sage">Verified source</Badge>}
                      </div>
                      <div className="flex flex-wrap items-center gap-2 text-xs text-muted">
                        <span>{p.brand}</span>
                        <span>·</span>
                        <span>{p.size}</span>
                        <span>·</span>
                        <a
                          href={p.sourceUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 underline hover:text-ink"
                        >
                          Source <ExternalLink className="size-3" />
                        </a>
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-4">
                    <div className="font-mono text-sm">${p.price.toFixed(2)}</div>
                    <Badge tone={p.active ? 'sage' : 'neutral'}>{p.active ? 'Live' : 'Paused'}</Badge>
                    <Toggle checked={p.active} onChange={() => void toggleProductActive(p)} label={`Toggle ${p.name}`} />
                    <button
                      type="button"
                      onClick={() => openEditProduct(p)}
                      className="rounded-lg p-1.5 text-ink-2 hover:bg-bone-2 hover:text-ink"
                      title="Edit product"
                    >
                      <Pencil className="size-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => void deleteProduct(p)}
                      className="rounded-lg p-1.5 text-clay/80 hover:bg-clay-soft hover:text-clay"
                      title="Delete product"
                    >
                      <Trash2 className="size-4" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </Card>
        </div>
      )}

      {/* Model Health tab */}
      {tab === 'model' && (
        <div className="space-y-4">
          <Card className="p-6">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <Eyebrow>Computer vision inference status</Eyebrow>
                <h2 className="mt-1 font-serif text-2xl">PyTorch Skin Classifier & Spot Detector</h2>
                <p className="mt-1 max-w-2xl text-sm text-ink-2">{modelStatus.message}</p>
              </div>
              <Badge tone={modelStatus.configured && modelStatus.trained ? 'sage' : 'amber'}>
                {modelStatus.configured && modelStatus.trained ? (
                  <>
                    <CheckCircle2 className="size-3.5" /> Trained checkpoint loaded
                  </>
                ) : (
                  <>
                    <ShieldAlert className="size-3.5" /> Not configured / Untrained
                  </>
                )}
              </Badge>
            </div>
          </Card>

          <div className="grid gap-4 md:grid-cols-3">
            {[
              {
                label: 'Classifier checkpoint',
                value: modelStatus.configured ? modelStatus.model_version : 'Not configured',
                note: `Backbone: ${modelStatus.backbone}`,
              },
              {
                label: 'YOLO spot detector',
                value: modelStatus.yolo_spot_detector_configured ? 'Loaded' : 'Disabled / Optional',
                note: 'Optional lesion localization module',
              },
              {
                label: 'Quality gate health',
                value: kpis.totalScans ? `${(100 - kpis.qualityFailRate).toFixed(1)}% pass` : 'N/A',
                note: `Mean quality score: ${kpis.avgQualityScore}/100`,
              },
            ].map((m) => (
              <Card key={m.label} className="p-5">
                <Eyebrow>{m.label}</Eyebrow>
                <div className="mt-2 font-serif text-2xl">{m.value}</div>
                <div className="mt-1 text-xs text-muted">{m.note}</div>
              </Card>
            ))}
          </div>

          <Card className="p-6">
            <Eyebrow>Supported visual classes</Eyebrow>
            <div className="mt-3 flex flex-wrap gap-2">
              {modelStatus.supported_concerns.map((c) => (
                <Badge key={c} tone="neutral">
                  {CONCERNS[c]?.label ?? c}
                </Badge>
              ))}
            </div>

            {modelStatus.evaluation_metrics ? (
              <div className="mt-6">
                <Eyebrow>Reported validation metrics from checkpoint</Eyebrow>
                <pre className="mt-2 overflow-x-auto rounded-xl border border-line bg-bone p-4 font-mono text-xs text-ink-2">
                  {JSON.stringify(modelStatus.evaluation_metrics, null, 2)}
                </pre>
              </div>
            ) : (
              <div className="mt-6 rounded-xl border border-dashed border-line bg-bone/60 p-4 text-xs text-ink-2">
                No trained checkpoint evaluation metrics are available yet. Train a labeled facial concern model via{' '}
                <code>ml/training/train.py</code> and export <code>MODEL_CHECKPOINT_PATH</code> (see{' '}
                <code>ml/README.md</code>) before enabling automated predictions. DermaScan AI never fabricates confidence
                scores without a trained checkpoint.
              </div>
            )}
          </Card>
        </div>
      )}
    </div>
  )
}
