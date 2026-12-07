import { motion } from 'motion/react'
import { Bookmark, ExternalLink, Star } from 'lucide-react'
import { Link } from 'react-router-dom'
import type { RecommendationItem } from '@/lib/types'
import { Badge, CATEGORY_LABEL, ProductVisual, cx } from './ui'

export default function ProductCard({
  rec,
  index = 0,
  isSaved = false,
  onToggleSave,
  onCompare,
  comparing,
}: {
  rec: RecommendationItem
  index?: number
  isSaved?: boolean
  onToggleSave?: (productId: string) => void
  onCompare?: () => void
  comparing?: boolean
}) {
  const p = rec.product
  return (
    <motion.div
      layout
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.45, delay: Math.min(index, 8) * 0.04, ease: [0.22, 1, 0.36, 1] }}
      className={cx(
        'group flex flex-col rounded-2xl border bg-paper p-3 transition-shadow hover:shadow-[0_18px_40px_-22px_rgba(21,19,15,0.35)]',
        rec.excluded ? 'border-line opacity-60' : 'border-line/80',
        comparing && 'ring-2 ring-clay',
      )}
    >
      <div className="relative">
        <Link to={`/products/${p.id}`} className="block">
          <ProductVisual product={p} className="aspect-[4/3]" />
        </Link>
        <div className="absolute left-2 top-2 flex flex-wrap gap-1">
          <Badge tone="ink">{rec.match}% match</Badge>
          {p.origin === 'india' && <Badge tone="sage">India</Badge>}
        </div>
        {onToggleSave && (
          <button
            type="button"
            onClick={() => onToggleSave(p.id)}
            className={cx('absolute right-2 top-2 grid size-8 place-items-center rounded-full backdrop-blur transition', isSaved ? 'bg-clay text-white' : 'bg-white/70 text-ink hover:bg-white')}
            aria-label="Save product"
          >
            <Bookmark className="size-3.5" fill={isSaved ? 'currentColor' : 'none'} />
          </button>
        )}
      </div>
      <div className="flex flex-1 flex-col px-1.5 pb-1 pt-3">
        <div className="flex items-center justify-between font-mono text-[10px] uppercase tracking-wider text-muted">
          <span>{p.brand}</span>
          <span>{CATEGORY_LABEL[p.category] ?? p.category}</span>
        </div>
        <Link to={`/products/${p.id}`} className="mt-1 text-[15px] font-medium leading-snug hover:text-clay transition-colors">
          {p.name}
        </Link>
        <div className="mt-1 flex items-center gap-2 text-xs text-muted">
          <span className="inline-flex items-center gap-0.5 text-ink">
            <Star className="size-3 fill-amber text-amber" />
            {p.rating.toFixed(1)}
          </span>
          <span>({p.reviews.toLocaleString()})</span>
          <span>·</span>
          <span>{p.size}</span>
        </div>
        {rec.excluded ? (
          <p className="mt-2 text-xs text-clay">Filtered: {rec.excluded}</p>
        ) : (
          <ul className="mt-2 space-y-0.5 text-xs text-ink-2">
            {rec.reasons.slice(0, 2).map((r) => (
              <li key={r} className="flex gap-1.5">
                <span className="mt-1.5 size-1 shrink-0 rounded-full bg-sage" />
                {r}
              </li>
            ))}
          </ul>
        )}
        <div className="mt-auto flex items-center justify-between pt-3">
          <div>
            <span className="text-lg font-medium">${p.price.toFixed(2)}</span>
            {p.priceInr && <span className="ml-1.5 font-mono text-xs text-muted">₹{p.priceInr}</span>}
          </div>
          <div className="flex items-center gap-1.5">
            {p.sourceUrl && (
              <a
                href={p.sourceUrl}
                target="_blank"
                rel="noreferrer"
                className="grid size-7 place-items-center rounded-full border border-line text-muted hover:border-ink/40 hover:text-ink"
                title="Official product page"
                aria-label="Official product page"
              >
                <ExternalLink className="size-3" />
              </a>
            )}
            {onCompare && (
              <button
                type="button"
                onClick={onCompare}
                className={cx('rounded-full border px-3 py-1 text-xs font-medium transition', comparing ? 'border-clay bg-clay text-white' : 'border-line hover:border-ink/40')}
              >
                {comparing ? 'Comparing' : 'Compare'}
              </button>
            )}
          </div>
        </div>
      </div>
    </motion.div>
  )
}
