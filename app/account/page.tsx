import { Suspense } from 'react'
import { AccountPage } from '@/components/account/AccountPage'

export const metadata = { title: 'Tài khoản - CineMind' }

export default function Page() {
  return <Suspense fallback={<main className="min-h-[70vh] bg-bg" />}><AccountPage /></Suspense>
}
