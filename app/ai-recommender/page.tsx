import { MovieMoodRecommender } from "@/components/movie-mood-recommender"
import { NaturalLanguageDiscovery } from "@/components/discovery/NaturalLanguageDiscovery"

export default function AIRecommender() {
    return (
        <div>
            <NaturalLanguageDiscovery />
            <details open className="mx-auto max-w-7xl px-4 pb-12 sm:px-6">
                <summary className="cursor-pointer border-t border-white/10 py-5 text-lg font-semibold">Bộ lọc thể loại và tâm trạng cơ bản</summary>
                <MovieMoodRecommender />
            </details>
        </div>
    )
}
