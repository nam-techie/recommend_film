import { clsx, type ClassValue } from "clsx"
import { twMerge } from "tailwind-merge"

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

/** Only a path on this site. The URL parser decides, because browsers also read "/\host" and "/<tab>/host" as another site. */
export function safeReturnUrl(value: string | null) {
  const base = 'http://this.site'
  try { return value?.startsWith('/') && new URL(value, base).origin === base ? value : '/account' } catch { return '/account' }
}
