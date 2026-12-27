import { TopicIndexPage } from '@/components/pages/TopicIndexPage'
import { getCountryTopics } from '@/lib/topics'

export const revalidate = 86_400
export const metadata = { title: 'Phim theo quốc gia - CineMind', description: 'Phim Hàn Quốc, Trung Quốc, Âu Mỹ, Nhật Bản, Thái Lan, Việt Nam và nhiều nước khác, có phụ đề tiếng Việt.', alternates: { canonical: '/countries' } }

export default async function Page() {
  return <TopicIndexPage title="Quốc gia" description="Nước nào nhiều phim nhất thì nằm trước." topics={await getCountryTopics()} />
}
