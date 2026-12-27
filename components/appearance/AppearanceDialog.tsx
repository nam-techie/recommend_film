'use client'

import Link from '@/components/AppLink'
import { useEffect, useState } from 'react'
import { Check, Lock } from 'lucide-react'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { ThemeSwatches } from '@/components/appearance/ThemeSwatches'
import { useAppearance } from '@/hooks/useAppearance'
import { TITLE_STYLES } from '@/lib/appearance'
import { cn } from '@/lib/utils'

function Switch({ label, hint, checked, locked, onChange }: { label: string; hint: string; checked: boolean; locked?: boolean; onChange: (value: boolean) => void }) {
  return (
    <button type="button" role="switch" aria-checked={checked && !locked} disabled={locked} onClick={() => onChange(!checked)} className="flex min-h-14 w-full items-center gap-3 rounded-lg border border-white/10 bg-surface-2 px-4 py-2 text-left disabled:opacity-60">
      <span className="min-w-0 flex-1"><span className="block text-sm font-semibold text-fg">{label}</span><span className="block text-xs text-fg-muted">{hint}</span></span>
      {locked ? <Lock className="h-4 w-4 text-fg-muted" aria-hidden /> : <span aria-hidden className={cn('flex h-6 w-11 shrink-0 rounded-full p-0.5 transition-colors', checked ? 'justify-end bg-accent' : 'justify-start bg-surface-3')}><span className="h-5 w-5 rounded-full bg-fg" /></span>}
    </button>
  )
}

export default function AppearanceDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const { plan, allowed, themes, prefs, titleStyle, theme, update } = useAppearance()
  // The effects stand down when the system asks for less motion; say so instead of looking broken.
  const [reduced, setReduced] = useState(false)
  useEffect(() => { setReduced(Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches)) }, [open])
  const planName = plan === 'ultra' ? 'CinePass Ultra' : plan === 'premium' ? 'CinePass Plus' : 'CinePass'

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[85dvh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Giao diện</DialogTitle>
          <DialogDescription>Bạn đang dùng {planName}. Lựa chọn được nhớ trên máy này.</DialogDescription>
        </DialogHeader>
        <div>
          <h3 className="mb-2 text-sm font-semibold text-fg">Màu của trang</h3>
          <ThemeSwatches label="Màu của trang" allowed={themes} value={theme} onPick={(next) => update({ theme: next })} />
        </div>
        {reduced && <p role="status" className="rounded-lg border border-warn/30 bg-warn/10 px-4 py-3 text-sm text-warn">Máy bạn đang tắt hiệu ứng chuyển động nên các hiệu ứng tạm nghỉ. Bấm phím Windows + U → Hiệu ứng hình ảnh (Visual effects) → bật Hiệu ứng hoạt ảnh (Animation effects), rồi tải lại trang.</p>}
        <div className="space-y-2">
          <Switch label="Hiệu ứng trình diễn" hint={allowed.showcases.length ? 'Banner và hàng phim chuyển động, chỉ trên máy tính' : 'Từ CinePass Plus'} checked={prefs.effects} locked={!allowed.showcases.length} onChange={(effects) => update({ effects })} />
          <Switch label="Thẻ thành viên treo dây" hint={allowed.lanyard === 'none' ? 'Từ CinePass Plus' : 'Bấm để lật, kéo đi khắp nơi, nhấn đúp vào dây để cất'} checked={prefs.lanyard} locked={allowed.lanyard === 'none'} onChange={(lanyard) => update({ lanyard })} />
        </div>
        <fieldset>
          <legend className="mb-2 text-sm font-semibold text-fg">Kiểu chữ tiêu đề</legend>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {TITLE_STYLES.map((style) => {
              const locked = style.id !== 'default' && !allowed.textEffects.includes(style.id)
              return (
                <button key={style.id} type="button" disabled={locked} aria-pressed={titleStyle === style.id} onClick={() => update({ titleStyle: style.id })} className={cn('flex min-h-14 items-center gap-2 rounded-lg border px-3 py-2 text-left disabled:opacity-60', titleStyle === style.id ? 'border-accent bg-accent/15' : 'border-white/10 bg-surface-2 hover:border-white/30')}>
                  <span className="min-w-0 flex-1"><span className="block text-sm font-semibold text-fg">{style.label}</span><span className="block text-xs text-fg-muted">{style.hint}</span></span>
                  {locked ? <Lock className="h-4 w-4 shrink-0 text-fg-muted" aria-label="Chưa mở khóa" /> : titleStyle === style.id && <Check className="h-4 w-4 shrink-0 text-accent-soft" aria-hidden />}
                </button>
              )
            })}
          </div>
        </fieldset>
        {plan !== 'ultra' && <p className="text-sm text-fg-secondary"><Link href="/pricing" onClick={() => onOpenChange(false)} className="font-semibold text-accent-soft underline underline-offset-4">Xem Ultra có gì</Link> hoặc <Link href="/redeem" onClick={() => onOpenChange(false)} className="font-semibold text-accent-soft underline underline-offset-4">nhập mã vé</Link> để mở hết.</p>}
      </DialogContent>
    </Dialog>
  )
}
