import type { Metadata } from 'next'
import { MovieNightHub } from '@/components/movie-nights/MovieNightHub'
export const metadata: Metadata = { title: 'Nhóm phim · CineMind', robots: { index: false, follow: false } }
export default function Page() { return <MovieNightHub /> }
