'use client'

import { Suspense, useEffect } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { Loader2 } from 'lucide-react'
import { AuthPage } from '@/components/auth/AuthPage'
import { AuthPanel } from '@/components/auth/AuthPanel'
import { useAuth } from '@/components/auth/AuthProvider'
import { safeReturnUrl } from '@/lib/utils'

const waiting = <div className="flex min-h-[70vh] items-center justify-center"><Loader2 className="h-8 w-8 animate-spin text-accent" aria-label="Đang tải" /></div>

function LoginContent() {
  const router = useRouter()
  const { user, loading } = useAuth()
  const returnUrl = safeReturnUrl(useSearchParams().get('returnUrl'))
  useEffect(() => { if (!loading && user) router.replace(returnUrl) }, [loading, returnUrl, router, user])
  if (loading || user) return waiting
  return <AuthPage><AuthPanel onAuthenticated={() => router.replace(returnUrl)} /></AuthPage>
}

export default function LoginPage() { return <Suspense fallback={waiting}><LoginContent /></Suspense> }
