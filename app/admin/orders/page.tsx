import type { Metadata } from 'next'
import { OrdersAdminPage } from '@/components/admin/OrdersAdminPage'

export const metadata: Metadata = { title: 'Đơn hàng | CineMind Admin', robots: { index: false, follow: false } }
export default function Page() { return <OrdersAdminPage /> }
