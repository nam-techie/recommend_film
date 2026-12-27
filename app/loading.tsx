import { HeroSkeleton, RailSkeleton } from '@/components/ui/PageSkeletons'

/**
 * Trang chủ SSR chờ PhimAPI (TTFB đo được ~1.2s trên production).
 * Trước khi có file này, khoảng thời gian đó là màn hình trắng hoàn toàn.
 */
export default function HomeLoading() {
  return (
    <div className="pb-8">
      <HeroSkeleton />
      <div className="page-shell mt-8 space-y-10 sm:mt-12 lg:space-y-14">
        <RailSkeleton />
        <RailSkeleton />
        <RailSkeleton />
      </div>
    </div>
  )
}
