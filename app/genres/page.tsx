import { TopicIndexPage } from '@/components/pages/TopicIndexPage'
import { getGenreTopics } from '@/lib/topics'

export const revalidate = 86_400
export const metadata = { title: 'Thể loại phim - CineMind', description: 'Tất cả thể loại phim trên CineMind: hành động, tình cảm, cổ trang, kinh dị, hoạt hình và nhiều thể loại khác.', alternates: { canonical: '/genres' } }

export default async function Page() {
  return <TopicIndexPage title="Thể loại" description="Chọn một thể loại để xem phim mới cập nhật trước." topics={await getGenreTopics()} />
}
