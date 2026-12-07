import { AnimatePresence, motion } from 'motion/react'
import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { AlertTriangle, Baby, Clock, Droplet, MessageSquare, Search, Send, X } from 'lucide-react'
import { Badge, Button, Card, Eyebrow, PageHeader, ProductVisual, cx } from '@/components/ui'
import { INGREDIENTS } from '@/data/ingredients'
import { CONCERNS, CONCERN_KEYS, SKIN_TYPES } from '@/data/concerns'
import { api } from '@/services/api'
import type { ConcernKey, IngredientInfo, Product } from '@/lib/types'

function Detail({ ing, products, onClose }: { ing: IngredientInfo; products: Product[]; onClose: () => void }) {
  const matching = products.filter((p) => p.ingredients.includes(ing.id))
  return (
    <>
      <motion.div className="fixed inset-0 z-40 bg-ink/30 backdrop-blur-[2px]" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose} />
      <motion.aside
        initial={{ x: '100%' }}
        animate={{ x: 0 }}
        exit={{ x: '100%' }}
        transition={{ type: 'spring', bounce: 0, duration: 0.45 }}
        className="scrollbar-thin fixed inset-y-0 right-0 z-50 w-full max-w-md overflow-y-auto bg-paper p-7 shadow-2xl"
      >
        <button type="button" onClick={onClose} className="absolute right-5 top-5 grid size-9 place-items-center rounded-full border border-line hover:bg-bone-2" aria-label="Close">
          <X className="size-4" />
        </button>
        <Eyebrow>{ing.type}</Eyebrow>
        <h2 className="mt-2 font-serif text-5xl leading-none">{ing.name}</h2>
        {ing.aka && <p className="mt-1 text-muted">also known as {ing.aka}</p>}
        <p className="mt-5 leading-relaxed text-ink-2">{ing.description}</p>
        <div className="mt-6 grid grid-cols-2 gap-2">
          {[
            { i: Clock, l: 'Best time', v: ing.bestTime },
            { i: Droplet, l: 'Comedogenic', v: `${ing.comedogenic} / 5` },
            { i: AlertTriangle, l: 'Irritation', v: ing.irritation },
            { i: Baby, l: 'Pregnancy', v: ing.pregnancySafe ? 'Generally safe' : 'Avoid / consult' },
          ].map((x) => (
            <div key={x.l} className="rounded-xl border border-line p-3">
              <div className="flex items-center gap-1.5 text-xs text-muted">
                <x.i className="size-3.5" />
                {x.l}
              </div>
              <div className="mt-1 font-medium capitalize">{x.v}</div>
            </div>
          ))}
        </div>
        <h3 className="mt-6 text-sm font-medium">Benefits</h3>
        <ul className="mt-2 space-y-1.5 text-sm">
          {ing.benefits.map((b) => (
            <li key={b} className="flex gap-2">
              <span className="mt-2 size-1 rounded-full bg-sage" />
              {b}
            </li>
          ))}
        </ul>
        <h3 className="mt-6 text-sm font-medium">Good for</h3>
        <div className="mt-2 flex flex-wrap gap-1.5">
          {ing.goodFor.map((s) => (
            <Badge key={s} tone="sage">
              {SKIN_TYPES[s].label}
            </Badge>
          ))}
        </div>
        {ing.caution && (
          <div className="mt-6 rounded-xl bg-amber-soft/70 p-3 text-sm">
            <span className="font-medium">Caution: </span>
            {ing.caution}
          </div>
        )}
        {ing.avoidWith && ing.avoidWith.length > 0 && (
          <div className="mt-3 rounded-xl bg-clay-soft/70 p-3 text-sm">
            <span className="font-medium">Don't layer with: </span>
            {ing.avoidWith.map((a) => INGREDIENTS.find((x) => x.id === a)?.name ?? a).join(', ')}
          </div>
        )}
        <h3 className="mt-6 text-sm font-medium">
          Found in {matching.length} verified product{matching.length === 1 ? '' : 's'}
        </h3>
        <div className="mt-3 space-y-2">
          {matching.map((p) => (
            <div key={p.id} className="flex items-center gap-3 rounded-xl border border-line p-2">
              <ProductVisual product={p} className="size-14" />
              <div className="flex-1">
                <div className="text-sm font-medium">{p.name}</div>
                <div className="text-xs text-muted">
                  {p.brand} · ${p.price.toFixed(2)}
                </div>
              </div>
            </div>
          ))}
        </div>
      </motion.aside>
    </>
  )
}

export default function Ingredients() {
  const [products, setProducts] = useState<Product[]>([])
  const [q, setQ] = useState('')
  const [concern, setConcern] = useState<ConcernKey | 'all'>('all')
  const [open, setOpen] = useState<IngredientInfo | null>(null)
  const [question, setQuestion] = useState('')
  const [reply, setReply] = useState<{ answer: string; mode: string; llmConfigured: boolean } | null>(null)
  const [asking, setAsking] = useState(false)

  useEffect(() => {
    api.get<{ products: Product[] }>('/products').then((res) => setProducts(res.data.products ?? [])).catch(() => {})
  }, [])

  const list = useMemo(
    () =>
      INGREDIENTS.filter(
        (i) =>
          (concern === 'all' || i.targets.includes(concern)) &&
          `${i.name} ${i.aka ?? ''} ${i.type}`.toLowerCase().includes(q.toLowerCase()),
      ),
    [q, concern],
  )

  const askAssistant = async (e: FormEvent) => {
    e.preventDefault()
    if (!question.trim()) return
    setAsking(true)
    try {
      const { data } = await api.post('/assistant/ask', { question: question.trim() })
      setReply(data)
    } finally {
      setAsking(false)
    }
  }

  return (
    <>
      <PageHeader
        eyebrow="Ingredient information"
        title={
          <>
            The <span className="italic">actives</span> library
          </>
        }
        description="What each ingredient does, who it suits, layering cautions, and an educational Q&A assistant."
      />

      <Card className="mb-6">
        <div className="flex items-center gap-2">
          <MessageSquare className="size-4 text-clay" />
          <Eyebrow>Educational skincare assistant (non-diagnostic)</Eyebrow>
        </div>
        <form onSubmit={askAssistant} className="mt-3 flex flex-col gap-2 sm:flex-row">
          <input
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder="Ask about niacinamide, retinol layering, or sunscreen order…"
            className="h-10 flex-1 rounded-full border border-line bg-bone/50 px-4 text-sm outline-none focus:border-ink"
          />
          <Button type="submit" size="md" disabled={asking} icon={<Send className="size-3.5" />}>
            {asking ? 'Answering…' : 'Ask'}
          </Button>
        </form>
        {reply && (
          <div className="mt-3 rounded-xl border border-line bg-bone/50 p-3.5 text-sm text-ink-2">
            <p>{reply.answer}</p>
            <div className="mt-2 font-mono text-[10px] uppercase tracking-wider text-muted">
              Mode: {reply.llmConfigured ? 'Configured LLM Educator' : 'Local Ingredient Knowledge Base (external LLM API key not configured)'} · Not medical advice
            </div>
          </div>
        )}
      </Card>

      <div className="mb-6 flex flex-col gap-3 md:flex-row md:items-center">
        <div className="relative md:w-72">
          <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search ingredients"
            className="h-10 w-full rounded-full border border-line bg-paper pl-9 pr-3 text-sm outline-none focus:border-ink"
          />
        </div>
        <div className="scrollbar-thin flex gap-1.5 overflow-x-auto pb-1">
          {(['all', ...CONCERN_KEYS] as const).map((c) => (
            <button
              type="button"
              key={c}
              onClick={() => setConcern(c)}
              className={cx('shrink-0 rounded-full border px-3 py-1.5 text-[13px] transition', concern === c ? 'border-ink bg-ink text-bone' : 'border-line bg-paper hover:border-ink/30')}
            >
              {c === 'all' ? 'All' : CONCERNS[c].short}
            </button>
          ))}
        </div>
      </div>

      <motion.div layout className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <AnimatePresence mode="popLayout">
          {list.map((i, idx) => (
            <motion.button
              type="button"
              layout
              key={i.id}
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95 }}
              transition={{ delay: Math.min(idx, 9) * 0.03 }}
              onClick={() => setOpen(i)}
              className="group rounded-2xl border border-line bg-paper p-5 text-left transition hover:-translate-y-0.5 hover:border-ink/30 hover:shadow-[0_18px_40px_-24px_rgba(21,19,15,0.35)]"
            >
              <div className="flex items-start justify-between">
                <Eyebrow>{i.type}</Eyebrow>
                <Badge tone={i.irritation === 'low' ? 'sage' : i.irritation === 'medium' ? 'amber' : 'clay'}>{i.irritation} irritation</Badge>
              </div>
              <h3 className="mt-3 font-serif text-3xl leading-none transition-colors group-hover:text-clay">{i.name}</h3>
              {i.aka && <div className="mt-1 text-xs text-muted">{i.aka}</div>}
              <div className="mt-4 flex flex-wrap gap-1">
                {i.targets.map((t) => (
                  <span key={t} className="rounded-full bg-bone-2 px-2 py-0.5 text-[11px]">
                    {CONCERNS[t].short}
                  </span>
                ))}
              </div>
              <div className="mt-4 flex items-center justify-between border-t border-line/70 pt-3 text-xs text-muted">
                <span>{i.bestTime}</span>
                <span>Comedogenic {i.comedogenic}/5</span>
              </div>
            </motion.button>
          ))}
        </AnimatePresence>
      </motion.div>

      <AnimatePresence>{open && <Detail ing={open} products={products} onClose={() => setOpen(null)} />}</AnimatePresence>
    </>
  )
}
