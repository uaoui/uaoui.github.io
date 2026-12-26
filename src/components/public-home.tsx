import { useEffect, useMemo, useRef, useState } from 'react'
import { ChevronDown } from 'lucide-react'
import { useNavigate, useSearchParams } from 'react-router'
import { DocumentCard } from '@/components/document-card'
import { HeroCarousel } from '@/components/hero-carousel'
import { SiteFooter } from '@/components/site-footer'
import { SiteHeader } from '@/components/site-header'
import { useMediaQuery } from '@/hooks/use-media-query'
import type { PublicDocument } from '@/types/content'

interface PublicHomeProps {
  documents: PublicDocument[]
  isOwner: boolean
  onOpenDocument: (document: PublicDocument) => void
  onOwnerEntry: () => void
  onOpenPrivate: () => void
}

const COLLAPSED_TAG_COUNT = 5

export function PublicHome({
  documents,
  isOwner,
  onOpenDocument,
  onOwnerEntry,
  onOpenPrivate,
}: PublicHomeProps) {
  const [searchParams, setSearchParams] = useSearchParams()
  const navigate = useNavigate()
  const isDesktop = useMediaQuery('(min-width: 768px)')
  const categories = useMemo(() => ['全部', ...new Set(documents.map((document) => document.category))], [documents])
  const requestedCategory = searchParams.get('category')
  const category = requestedCategory && categories.includes(requestedCategory) ? requestedCategory : '全部'
  const filteredDocuments = useMemo(
    () => category === '全部' ? documents : documents.filter((document) => document.category === category),
    [category, documents],
  )
  const [moreOpen, setMoreOpen] = useState(false)
  const moreRef = useRef<HTMLDivElement>(null)
  const hiddenCategories = categories.slice(COLLAPSED_TAG_COUNT)
  const visibleCategories = useMemo(() => {
    const collapsed = categories.slice(0, COLLAPSED_TAG_COUNT)
    if (category !== '全部' && !collapsed.includes(category)) collapsed.push(category)
    return collapsed
  }, [categories, category])

  useEffect(() => {
    if (!moreOpen) return
    function onPointerDown(event: PointerEvent) {
      if (!moreRef.current?.contains(event.target as Node)) setMoreOpen(false)
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') setMoreOpen(false)
    }
    document.addEventListener('pointerdown', onPointerDown)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('pointerdown', onPointerDown)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [moreOpen])

  function selectCategory(item: string) {
    const next = new URLSearchParams(searchParams)
    if (item === '全部') {
      next.delete('category')
    } else {
      next.set('category', item)
    }
    setSearchParams(next, { replace: true })
  }

  function scrollToDocuments() {
    document.getElementById('documents')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  function openDocument(document: PublicDocument) {
    if (document.fullPage) {
      navigate(`/docs/${document.id}`)
    } else {
      onOpenDocument(document)
    }
  }

  return (
    <div className="min-h-[100dvh] bg-[#f8faf7] text-[#17211c]">
      <SiteHeader
        isOwner={isOwner}
        onOwnerEntry={onOwnerEntry}
        onOpenPrivate={onOpenPrivate}
      />

      <main id="top">
        <section className="site-container grid gap-10 pb-20 pt-14 md:grid-cols-[0.8fr_1.2fr] md:items-center md:gap-12 md:pb-28 md:pt-20 lg:min-h-[720px] lg:gap-16">
          <div className="max-w-2xl">
            <div className="mb-7 flex items-center gap-2 text-xs font-semibold tracking-[0.08em] text-[#5c695f]">
              <span className="h-2 w-2 rounded-full bg-[#7b9c3b]" />
              PERSONAL KNOWLEDGE SPACE
            </div>
            <h1 className="text-[clamp(2.75rem,5.5vw,4.8rem)] font-semibold leading-[1.06] tracking-[-0.065em] text-[#152019]">
              记录思考，<br />也连接世界。
            </h1>
            <p className="mt-7 max-w-lg text-base leading-8 text-[#5b675e] sm:text-lg">
              这里是我的数字花园。关于技术、产品与日常生活的长期观察，也收藏一些仍在生长的问题。
            </p>
            <div className="mt-8 flex items-center gap-5">
              <button
                type="button"
                onClick={scrollToDocuments}
                className="scroll-cue"
                aria-label="开始阅读"
                title="开始阅读"
              >
                <ChevronDown size={17} strokeWidth={1.5} aria-hidden="true" />
              </button>
            </div>
            <dl className="mt-12 grid max-w-lg grid-cols-2 border-t border-[#d9dfd8] pt-6">
              <div>
                <dt className="stat-label">公开内容</dt>
                <dd className="stat-value">{documents.length} 篇</dd>
              </div>
              <div>
                <dt className="stat-label">长期主题</dt>
                <dd className="stat-value">{categories.length - 1} 个</dd>
              </div>
            </dl>
          </div>

          {isDesktop && <HeroCarousel />}
        </section>

        <section id="documents" className="scroll-mt-24 border-t border-[#dce2db] bg-white py-20 md:py-28">
          <div className="site-container">
            <div className="flex flex-col justify-between gap-8 md:flex-row md:items-end">
              <div>
                <p className="section-kicker">NOTES & ESSAYS</p>
                <h2 className="section-title">最近写下的内容</h2>
              </div>
              <div className="flex flex-wrap gap-2" aria-label="按主题筛选文档">
                {visibleCategories.map((item) => (
                  <button
                    key={item}
                    type="button"
                    aria-pressed={category === item}
                    onClick={() => selectCategory(item)}
                    className={`filter-button ${category === item ? 'filter-button-active' : ''}`}
                  >
                    {item}
                  </button>
                ))}
                {hiddenCategories.length > 0 && (
                  <div
                    ref={moreRef}
                    className="relative"
                    onMouseEnter={() => setMoreOpen(true)}
                    onMouseLeave={() => setMoreOpen(false)}
                  >
                    <button
                      type="button"
                      className="filter-button inline-flex items-center gap-1.5"
                      aria-expanded={moreOpen}
                      aria-haspopup="true"
                      aria-label="展开更多主题标签"
                      onClick={() => setMoreOpen((value) => !value)}
                    >
                      更多
                      <ChevronDown
                        size={13}
                        aria-hidden="true"
                        className={`transition-transform duration-200 ${moreOpen ? 'rotate-180' : ''}`}
                      />
                    </button>
                    {moreOpen && (
                      <div className="absolute right-0 top-full z-30 min-w-36 pt-2">
                        <div className="flex flex-col gap-1 rounded-xl border border-[#e0e5df] bg-white p-2 shadow-[0_12px_32px_rgba(23,33,28,0.12)]">
                          {hiddenCategories.map((item) => (
                            <button
                              key={item}
                              type="button"
                              aria-pressed={category === item}
                              onClick={() => {
                                selectCategory(item)
                                setMoreOpen(false)
                              }}
                              className={`filter-button w-full whitespace-nowrap text-left ${category === item ? 'filter-button-active' : ''}`}
                            >
                              {item}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>

            <div className="mt-12 grid gap-x-10 gap-y-4 md:grid-cols-2">
              {filteredDocuments.slice(0, 5).map((document) => (
                <DocumentCard key={document.id} document={document} onOpen={openDocument} />
              ))}
            </div>
          </div>
        </section>

      </main>

      <SiteFooter />
    </div>
  )
}
