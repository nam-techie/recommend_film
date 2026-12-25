import { Check, Lock } from 'lucide-react'
import { CINEMA_THEME_IDS, getCinemaTheme, type CinemaThemeId } from '@/lib/cinema-themes'
import { cn } from '@/lib/utils'

/** Six small previews, each painted with its own colours. Used for the site and for a 3D room. */
export function ThemeSwatches({ label, allowed, value, disabled = false, onPick }: { label: string; allowed: readonly CinemaThemeId[]; value: CinemaThemeId; disabled?: boolean; onPick: (theme: CinemaThemeId) => void }) {
  return (
    <div role="radiogroup" aria-label={label} className="grid grid-cols-2 gap-2 min-[420px]:grid-cols-3">
      {CINEMA_THEME_IDS.map((id) => {
        const locked = !allowed.includes(id), selected = value === id, { name } = getCinemaTheme(id)
        return (
          <button key={id} type="button" role="radio" aria-checked={selected} aria-label={locked ? `${name}, chưa mở khóa` : name} disabled={disabled || locked} onClick={() => onPick(id)} className={cn('rounded-lg border p-1.5 text-left transition-colors disabled:cursor-not-allowed', selected ? 'border-accent bg-accent/10' : 'border-border hover:border-fg/30', locked && 'opacity-55')}>
            <span data-theme={id} aria-hidden className="relative block rounded-md bg-bg p-2.5">
              {locked ? <Lock className="absolute right-2 top-2 h-3.5 w-3.5 text-fg-muted" /> : selected && <Check className="absolute right-2 top-2 h-4 w-4 text-accent-soft" />}
              <span className="block h-2 w-2/3 rounded-full bg-fg/80" />
              <span className="mt-1.5 block h-1.5 w-1/2 rounded-full bg-fg-muted" />
              <span className="mt-3 flex gap-1.5"><span className="h-4 flex-1 rounded-full bg-accent" /><span className="h-4 w-4 rounded-full bg-accent-strong" /><span className="h-4 w-4 rounded-full bg-surface-3" /></span>
            </span>
            <span className="flex min-h-8 items-center whitespace-nowrap px-1 pt-1 text-sm font-semibold text-fg">{name}</span>
          </button>
        )
      })}
    </div>
  )
}
