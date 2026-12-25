import type { Metadata } from 'next'
import { MovieNightPage } from '@/components/movie-nights/MovieNightPage'
export const metadata: Metadata = { title: 'Chọn phim cùng bạn · CineMind', robots: { index: false, follow: false } }
export default function Page({ params }: { params: { ownerUid: string; id: string } }) {
  const { ownerUid, id } = params
  return <MovieNightPage ownerUid={ownerUid} id={id} />
}
