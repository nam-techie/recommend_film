import type { Metadata } from 'next'
import { Patrick_Hand } from 'next/font/google'
import { TourPage } from '@/components/tour/TourPage'

const hand = Patrick_Hand({ weight: '400', subsets: ['latin', 'vietnamese'], variable: '--font-hand', display: 'swap' })

export const metadata: Metadata = {
  title: 'Khám phá CineMind',
  description: 'Rạp phim 3D, karaoke cùng bạn bè, tìm phim theo tâm trạng và nhiều thứ khác trong CineMind, kèm hướng dẫn từng bước.',
}
export default function Page() { return <div className={hand.variable}><TourPage /></div> }
