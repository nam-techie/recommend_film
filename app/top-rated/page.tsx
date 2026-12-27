import { MovieGrid } from '@/components/ui/MovieGrid'
import { PageHeader } from '@/components/ui/PageHeader'
import { getTopRatedFilms } from '@/lib/topics'

export const revalidate = 86_400
export const metadata = { title: 'Phim điểm cao - CineMind', description: 'Những phim chiếu rạp có điểm IMDb cao nhất trên CineMind, chỉ tính phim đủ lượt chấm.', alternates: { canonical: '/top-rated' } }

export default async function Page() {
  const { movies, total } = await getTopRatedFilms()
  return (
    <div className="page-shell py-8 lg:py-12">
      <PageHeader title="Phim điểm cao" description={`Cao nhất trong ${total ? `${total.toLocaleString('vi-VN')} ` : ''}phim chiếu rạp, xếp theo điểm IMDb. Phim dưới 1.000 lượt chấm IMDb thì tính điểm TMDB, từ 100 lượt trở lên.`} />
      {movies.length ? <MovieGrid movies={movies} /> : <p className="text-fg-secondary">Nguồn phim đang bận nên chưa xếp hạng được. Bạn quay lại sau ít phút nhé.</p>}
    </div>
  )
}
