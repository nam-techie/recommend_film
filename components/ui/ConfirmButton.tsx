'use client'

import { useEffect, useState } from 'react'
import { Button, type ButtonProps } from '@/components/ui/button'

/** Asks once more in place before something that cannot be undone. */
export function ConfirmButton({ confirm, onConfirm, children, 'aria-label': label, ...props }: ButtonProps & { confirm: string; onConfirm: () => void }) {
  const [armed, setArmed] = useState(false)
  useEffect(() => { if (!armed) return; const timer = setTimeout(() => setArmed(false), 4000); return () => clearTimeout(timer) }, [armed])
  return <Button type="button" {...props} {...(armed && { variant: 'destructive', size: 'sm', className: '' })} aria-label={armed ? undefined : label} onBlur={() => setArmed(false)} onClick={() => { setArmed(!armed); if (armed) onConfirm() }}>{armed ? confirm : children}</Button>
}
