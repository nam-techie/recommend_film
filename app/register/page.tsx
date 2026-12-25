'use client'

import { useRouter } from 'next/navigation'
import { AuthPage } from '@/components/auth/AuthPage'
import { AuthPanel } from '@/components/auth/AuthPanel'

export default function RegisterPage() {
  const router = useRouter()
  return <AuthPage><AuthPanel initialMode="register" onAuthenticated={() => router.replace('/account')} /></AuthPage>
}
