import type { Metadata } from 'next'
import { Suspense } from 'react'
import { PaymentResultPage } from '@/components/pages/PaymentResultPage'

export const metadata: Metadata = { title: 'Kết quả thanh toán | CineMind' }

export default function Page() {
  return <Suspense fallback={<div className="min-h-screen bg-bg" />}><PaymentResultPage /></Suspense>
}
