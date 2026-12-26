import { useEffect, useState } from 'react'
import { ChevronLeft, ChevronRight, Quote } from 'lucide-react'
import { heroImages } from '@/data/hero-images'

export function HeroCarousel() {
  const [activeImageIndex, setActiveImageIndex] = useState(() => Math.floor(Math.random() * heroImages.length))
  const [activeQuoteIndex, setActiveQuoteIndex] = useState(() => Math.floor(Math.random() * heroImages.length))
  const [paused, setPaused] = useState(false)
  const [reducedMotion, setReducedMotion] = useState(false)

  useEffect(() => {
    const query = window.matchMedia('(prefers-reduced-motion: reduce)')
    const update = () => setReducedMotion(query.matches)
    update()
    query.addEventListener('change', update)
    return () => query.removeEventListener('change', update)
  }, [])

  useEffect(() => {
    if (paused || reducedMotion) return
    const timer = window.setInterval(() => {
      setActiveImageIndex((current) => {
        const next = Math.floor(Math.random() * heroImages.length)
        return next === current ? (next + 1) % heroImages.length : next
      })
    }, 5000)
    return () => window.clearInterval(timer)
  }, [paused, reducedMotion])

  useEffect(() => {
    if (paused || reducedMotion) return
    const timer = window.setInterval(() => {
      setActiveQuoteIndex((current) => {
        const next = Math.floor(Math.random() * heroImages.length)
        return next === current ? (next + 1) % heroImages.length : next
      })
    }, 7000)
    return () => window.clearInterval(timer)
  }, [paused, reducedMotion])

  function showPrevious() {
    setActiveImageIndex((current) => (current - 1 + heroImages.length) % heroImages.length)
  }

  function showNext() {
    setActiveImageIndex((current) => (current + 1) % heroImages.length)
  }

  return (
    <figure
      className="relative m-0"
      aria-roledescription="轮播图"
      aria-label="工作空间照片"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocusCapture={() => setPaused(true)}
      onBlurCapture={() => setPaused(false)}
    >
      <div
        className="group relative isolate aspect-[4/3.4] overflow-hidden rounded-[20px] bg-[#26332b] shadow-[0_24px_64px_-32px_rgba(23,33,28,0.45)] ring-1 ring-[#17211c]/10"
        data-carousel-root
      >
        <div id="hero-carousel-slides" className="absolute inset-0">
          {heroImages.map((image, index) => (
            <img
              key={image.src}
              src={image.src}
              alt={index === activeImageIndex ? image.alt : ''}
              aria-hidden={index !== activeImageIndex}
              className={`absolute inset-0 h-full w-full object-cover transition-opacity duration-300 ${index === activeImageIndex ? 'opacity-100' : 'pointer-events-none opacity-0'}`}
              width="1200"
              height="1020"
              loading={index === activeImageIndex ? 'eager' : 'lazy'}
              fetchPriority={index === activeImageIndex ? 'high' : 'low'}
              draggable="false"
              data-carousel-image={index}
            />
          ))}
        </div>

        <div className="pointer-events-none absolute inset-x-0 top-0 h-24 bg-gradient-to-b from-[#101712]/50 to-transparent" aria-hidden="true" />
        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-[62%] bg-gradient-to-t from-[#101712]/95 via-[#101712]/55 to-transparent" aria-hidden="true" />

        <div className="absolute right-5 top-5 flex items-baseline gap-1.5 font-semibold tabular-nums text-[#f8faf7]" aria-hidden="true">
          <span className="text-sm tracking-[0.08em]">{String(activeImageIndex + 1).padStart(2, '0')}</span>
          <span className="text-[10px] text-[#f8faf7]/60">/</span>
          <span className="text-[11px] text-[#f8faf7]/70">{String(heroImages.length).padStart(2, '0')}</span>
        </div>

        <figcaption className="absolute inset-x-0 bottom-[76px] px-6" aria-live="polite">
          <Quote className="mb-3 h-4 w-4 fill-[#dfff62] text-[#dfff62]" aria-hidden="true" />
          <span key={activeQuoteIndex} className="block max-w-[32ch] text-[17px] font-medium leading-7 tracking-[0.01em] text-[#f8faf7] animate-in fade-in duration-300">
            {heroImages[activeQuoteIndex].quote}
          </span>
        </figcaption>

        <div className="absolute inset-x-0 bottom-0 flex h-[68px] items-center gap-3 border-t border-white/15 bg-[#101712]/25 px-4 backdrop-blur-md">
          <div className="flex min-w-0 flex-1 items-center" role="group" aria-label="选择轮播图片">
            {heroImages.map((image, index) => (
              <button
                key={image.src}
                type="button"
                className="group flex h-11 min-w-0 flex-1 items-center justify-center px-0.5"
                aria-label={`查看第 ${index + 1} 张图片`}
                aria-pressed={index === activeImageIndex}
                aria-controls="hero-carousel-slides"
                onClick={() => setActiveImageIndex(index)}
              >
                <span
                  className={`h-[3px] w-full rounded-full transition-colors duration-200 group-hover:bg-white/80 ${index === activeImageIndex ? 'bg-[#dfff62]' : 'bg-white/35'}`}
                />
              </button>
            ))}
          </div>

          <div className="flex shrink-0 items-center gap-1" role="group" aria-label="切换轮播图片">
            <button
              type="button"
              className="flex h-11 w-11 items-center justify-center rounded-full border border-white/20 bg-white/5 text-[#f8faf7] transition-[background-color,border-color,transform] duration-200 hover:border-white/40 hover:bg-white/15 active:scale-95"
              aria-label="上一张图片"
              aria-controls="hero-carousel-slides"
              onClick={showPrevious}
              data-carousel-previous
            >
              <ChevronLeft className="h-[18px] w-[18px]" aria-hidden="true" />
            </button>
            <button
              type="button"
              className="flex h-11 w-11 items-center justify-center rounded-full border border-white/20 bg-white/5 text-[#f8faf7] transition-[background-color,border-color,transform] duration-200 hover:border-white/40 hover:bg-white/15 active:scale-95"
              aria-label="下一张图片"
              aria-controls="hero-carousel-slides"
              onClick={showNext}
              data-carousel-next
            >
              <ChevronRight className="h-[18px] w-[18px]" aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>
    </figure>
  )
}
