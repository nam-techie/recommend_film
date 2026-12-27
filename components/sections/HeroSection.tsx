'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import dynamic from 'next/dynamic'
import Link from '@/components/AppLink'
import { ChevronLeft, ChevronRight, Info, Pause, Play, Star } from 'lucide-react'
import { MovieImage } from '@/components/ui/MovieImage'
import { TitleText } from '@/components/effects/TitleText'
import { LiquidGlass } from '@/components/effects/LiquidGlass'
import { Button } from '@/components/ui/button'
import { useAppearance } from '@/hooks/useAppearance'
import { useShowcase } from '@/hooks/useShowcase'
import { episodeLabel, getImageUrl, movieScore, type Movie } from '@/lib/api'
import { SITE_THEMES } from '@/lib/appearance'
import imageLoader, { sameOriginImage } from '@/lib/image-loader'
import { cn } from '@/lib/utils'

const MorphSlider = dynamic(() => import('@/components/effects/MorphSlider'), { ssr: false })

const picture = (movie: Movie) => getImageUrl(movie.thumb_url || movie.poster_url)

export function HeroSection({ movies }: { movies: Movie[] }) {
  const [currentIndex, setCurrentIndex] = useState(0)
  const [paused, setPaused] = useState(false)
  const [userPaused, setUserPaused] = useState(false)
  const touchStart = useRef<number | null>(null)
  const morph = useShowcase('morph')
  const { theme } = useAppearance()
  const [morphReady, setMorphReady] = useState(false)
  const slides = useMemo(() => movies.map((item) => ({ image: sameOriginImage(picture(item), 1600) })), [movies])
  useEffect(() => { if (!morph) setMorphReady(false) }, [morph])

  const changeSlide = useCallback((index: number) => {
    if (!movies.length) return
    setCurrentIndex((index + movies.length) % movies.length)
  }, [movies.length])

  useEffect(() => {
    if (paused || userPaused || movies.length < 2 || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') setCurrentIndex((value) => (value + 1) % movies.length)
    }, 8000)
    return () => window.clearInterval(timer)
  }, [movies.length, paused, userPaused])

  if (!movies.length) {
    return <div className="hero-shell flex items-center justify-center bg-surface-2 text-fg-secondary">Chưa có phim nổi bật.</div>
  }

  const movie = movies[currentIndex]
  const score = movieScore(movie)
  const facts = [movie.year || '', movie.time, episodeLabel(movie), ...(movie.category || []).slice(0, 2).map((item) => item.name)].filter(Boolean)

  return (
    <section
      className="hero-shell group touch-pan-y"
      aria-label="Phim nổi bật"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocusCapture={() => setPaused(true)}
      onBlurCapture={() => setPaused(false)}
      onTouchStart={(event) => { touchStart.current = event.touches[0].clientX }}
      onTouchEnd={(event) => {
        const moved = event.changedTouches[0].clientX - (touchStart.current ?? event.changedTouches[0].clientX)
        touchStart.current = null
        if (Math.abs(moved) > 48) changeSlide(currentIndex + (moved < 0 ? 1 : -1))
      }}
    >
      <MovieImage
        key={movie.slug}
        src={picture(movie)}
        alt=""
        fill
        priority={currentIndex === 0}
        quality={72}
        sizes="100vw"
        className="object-cover object-top motion-safe:animate-hero-fade"
      />
      {/* Sits over the plain picture and only shows once it has drawn, so there is no dark flash. */}
      {morph && slides.length > 1 && (
        <div className={cn('absolute inset-0 transition-opacity duration-500', morphReady ? 'opacity-100' : 'opacity-0')}>
          <MorphSlider items={slides} activeIndex={currentIndex} onReady={() => setMorphReady(true)} radius={0} drift={0.2} overlayColor={SITE_THEMES[theme].bg} showCaptions={false} showControls={false} showIndicators={false} />
        </div>
      )}
      <div className="absolute inset-0 hidden bg-gradient-to-r from-bg via-bg/60 to-transparent lg:block" />
      <div className="absolute inset-0 bg-gradient-to-t from-bg from-25% via-bg/80 via-55% to-black/10 lg:from-0% lg:via-transparent lg:via-50% lg:to-black/20" />

      <div className="page-shell relative z-10 flex items-end pb-16 pt-28 lg:items-center lg:pb-20 short:pb-14 short:pt-20">
        {/* Full width even without a description: the masked title sizes itself from this box. */}
        <div className="w-full max-w-3xl">
          <h1 className="text-display max-w-3xl text-fg"><TitleText key={movie.slug} text={movie.name} otherText={movie.origin_name} image={imageLoader({ src: picture(movie), width: 1080 })} /></h1>
          {movie.origin_name && movie.origin_name !== movie.name && <p className="mt-2 text-sm text-fg-secondary sm:text-lg">{movie.origin_name}</p>}
          <p className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm font-medium text-fg-secondary">
            {score && <span className="inline-flex items-center gap-1.5 font-bold text-fg"><Star className="h-4 w-4 fill-rating text-rating" aria-hidden />{score.value.toFixed(1)} <span className="font-medium text-fg-secondary">{score.source}</span></span>}
            {facts.map((fact) => <span key={fact}>{fact}</span>)}
          </p>
          {movie.content && <p className="mt-4 line-clamp-3 max-w-2xl short:hidden text-sm leading-6 text-fg-secondary sm:text-base sm:leading-7">{movie.content.replace(/<[^>]*>/g, '')}</p>}
          <div className="mt-6 short:mt-4">
            <LiquidGlass>
              <div className="flex gap-3">
                <Button asChild size="lg" variant="play" className="rounded-full px-7">
                  <Link href={`/movie/${movie.slug}?watch=1`}><Play className="h-5 w-5 fill-current" aria-hidden /> Xem ngay</Link>
                </Button>
                <Button asChild size="lg" variant="glass" className="rounded-full px-6">
                  <Link href={`/movie/${movie.slug}`}><Info className="h-5 w-5" aria-hidden /> Chi tiết</Link>
                </Button>
              </div>
            </LiquidGlass>
          </div>
        </div>
      </div>

      {movies.length > 1 && (
        <>
          <button type="button" onClick={() => changeSlide(currentIndex - 1)} aria-label="Phim nổi bật trước" className="hero-arrow left-6"><ChevronLeft className="h-5 w-5" /></button>
          <button type="button" onClick={() => changeSlide(currentIndex + 1)} aria-label="Phim nổi bật tiếp theo" className="hero-arrow right-6"><ChevronRight className="h-5 w-5" /></button>
          <div className="page-shell absolute inset-x-0 bottom-3 z-20 flex items-center gap-1 lg:bottom-6 lg:justify-end lg:gap-2">
            {movies.map((item, index) => (
              <button
                key={item.slug}
                type="button"
                onClick={() => changeSlide(index)}
                aria-label={`Xem ${item.name}`}
                aria-current={index === currentIndex}
                /* Vùng bấm 44px (py-5 + px-1.5) nhưng vạch chỉ báo vẫn mảnh về thị giác.
                   Trước đây target chỉ cao 6px — không bấm được trên mobile. */
                className="group/dot flex h-11 items-center px-1.5 first:pl-0 lg:h-auto lg:px-0"
              >
                {/* Thumbnails load lazily and only where they are shown (lg and up). */}
                <span className={`relative hidden h-14 w-24 overflow-hidden rounded-md border-2 transition-[border-color,opacity] lg:block ${index === currentIndex ? 'border-fg' : 'border-transparent opacity-60 group-hover/dot:opacity-100'}`}>
                  <MovieImage src={picture(item)} alt="" fill sizes="96px" className="object-cover" />
                </span>
                <span
                  className={`block h-1.5 rounded-full lg:hidden transition-[width,background-color] ${
                    index === currentIndex ? 'w-9 bg-accent' : 'w-3 bg-white/40 group-hover/dot:bg-white/80'
                  }`}
                />
              </button>
            ))}
            {/* WCAG 2.2.2: carousel tự chạy phải có cách dừng tường minh, không chỉ dựa vào hover. */}
            <button
              type="button"
              onClick={() => setUserPaused((value) => !value)}
              aria-label={userPaused ? 'Chạy lại trình chiếu phim nổi bật' : 'Tạm dừng trình chiếu phim nổi bật'}
              className="ml-2 flex h-9 w-9 items-center justify-center rounded-full border border-white/20 bg-black/40 text-fg transition-colors hover:bg-black/70"
            >
              {userPaused ? <Play className="h-4 w-4 fill-current" aria-hidden /> : <Pause className="h-4 w-4 fill-current" aria-hidden />}
            </button>
          </div>
        </>
      )}
    </section>
  )
}
