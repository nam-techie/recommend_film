import Link from '@/components/AppLink'
import { ArrowRight } from 'lucide-react'

export function SectionHeading({ title, subtitle, href }: { title: string; subtitle?: string; href?: string }) {
  return (
    <div className="mb-4 flex items-end justify-between gap-4">
      <div className="min-w-0">
        <h2 className="text-title-2 text-fg">{title}</h2>
        {subtitle && <p className="mt-1 text-sm text-fg-muted">{subtitle}</p>}
      </div>
      {href && <Link href={href} className="flex min-h-11 shrink-0 items-center gap-1 text-sm font-semibold text-fg-secondary hover:text-accent-soft">Xem tất cả <ArrowRight className="h-4 w-4" aria-hidden /></Link>}
    </div>
  )
}
