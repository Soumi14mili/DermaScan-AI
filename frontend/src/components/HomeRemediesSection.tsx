import { AlertTriangle, Leaf, Sparkles } from 'lucide-react'
import { Badge, Card, Eyebrow } from '@/components/ui'
import { CONCERNS } from '@/data/concerns'
import type { HomeRemedy } from '@/lib/types'

export default function HomeRemediesSection({
  remedies,
  disclaimer,
  title = 'Gentle home remedies',
  eyebrow = 'Alternative natural care',
}: {
  remedies: HomeRemedy[]
  disclaimer?: string
  title?: string
  eyebrow?: string
}) {
  if (!remedies.length) return null

  return (
    <section className="mt-10 space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <Eyebrow>{eyebrow}</Eyebrow>
          <h2 className="mt-1 font-serif text-3xl">{title}</h2>
        </div>
        <Badge tone="sage">
          <Leaf className="size-3" /> Allergen & sensitivity filtered
        </Badge>
      </div>

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        {remedies.map((rem, i) => (
          <Card key={rem.id} delay={Math.min(i, 6) * 0.04} className="flex flex-col justify-between p-5">
            <div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <Badge tone="neutral">{rem.frequency}</Badge>
                <Badge tone={rem.sensitivitySafe === 'high' ? 'sage' : 'amber'}>
                  {rem.sensitivitySafe === 'high' ? 'Sensitive-skin gentle' : 'Moderate skin'}
                </Badge>
              </div>
              <h3 className="mt-3 font-serif text-2xl leading-snug">{rem.title}</h3>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {rem.matchedConcerns.map((c) => (
                  <Badge key={c} tone="clay">
                    <Sparkles className="size-2.5" /> {CONCERNS[c]?.short ?? c}
                  </Badge>
                ))}
              </div>
              <div className="mt-3 text-xs text-ink-2">
                <span className="font-mono text-[10px] uppercase tracking-wider text-muted">Ingredients: </span>
                {rem.ingredients.join(' · ')}
              </div>
              <p className="mt-3 text-xs leading-relaxed text-muted">
                <strong className="font-medium text-ink">Prep:</strong> {rem.preparation}
              </p>
              <p className="mt-1.5 text-xs leading-relaxed text-muted">
                <strong className="font-medium text-ink">Use:</strong> {rem.application}
              </p>
            </div>

            <div className="mt-4 flex items-start gap-2 rounded-xl border border-amber/30 bg-amber-soft/40 p-2.5 text-[11px] text-ink-2">
              <AlertTriangle className="mt-0.5 size-3.5 shrink-0 text-amber" />
              <span>{rem.avoidWarning}</span>
            </div>
          </Card>
        ))}
      </div>

      {disclaimer && (
        <p className="rounded-xl border border-line bg-paper/70 px-4 py-2.5 text-xs text-muted">{disclaimer}</p>
      )}
    </section>
  )
}
