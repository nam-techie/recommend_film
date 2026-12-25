import type { Metadata } from 'next'
import { CommunityPage } from '@/components/pages/CommunityPage'

export const metadata: Metadata = { title: 'Cộng đồng phim | CineMind', description: 'Bạn bè đang xem gì, đánh giá ra sao, và ai có cùng gu phim với bạn.' }
export default function Page() { return <CommunityPage /> }
