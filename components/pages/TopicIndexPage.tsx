import { TopicTile } from '@/components/sections/TopicTiles'
import { PageHeader } from '@/components/ui/PageHeader'
import type { Topic } from '@/lib/topics'

/** The genres page and the countries page. */
export function TopicIndexPage({ title, description, topics }: { title: string; description: string; topics: Topic[] }) {
  return (
    <div className="page-shell py-8 lg:py-12">
      <PageHeader title={title} description={description} />
      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 lg:gap-4 xl:grid-cols-5">
        {topics.map((topic) => <li key={topic.href}><TopicTile {...topic} /></li>)}
      </ul>
    </div>
  )
}
