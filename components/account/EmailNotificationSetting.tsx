'use client'

import { Mail } from 'lucide-react'

export function EmailNotificationSetting({ enabled, disabled, onChange }: { enabled: boolean; disabled: boolean; onChange: (enabled: boolean) => void }) {
  return <label className="flex cursor-pointer items-center gap-4 rounded-lg border border-border bg-surface-1 p-4">
    <Mail className="h-5 w-5 shrink-0 text-accent-soft" aria-hidden />
    <span className="min-w-0 flex-1"><span className="block font-medium text-fg">Email mời xem chung</span><span className="block text-sm text-fg-muted">Email thanh toán và bảo mật vẫn luôn được gửi.</span></span>
    <input type="checkbox" checked={enabled} disabled={disabled} onChange={(event) => onChange(event.target.checked)} className="h-5 w-5 shrink-0" />
  </label>
}
