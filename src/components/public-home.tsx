import { useMemo } from 'react'
import { ChevronDown } from 'lucide-react'
import { Link, useNavigate } from 'react-router'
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

export function PublicHome({
  documents,
  isOwner,
  onOpenDocument,
  onOwnerEntry,
  onOpenPrivate,
}: PublicHomeProps) {
  const navigate = useNavigate()
  const isDesktop = useMediaQuery('(min-width: 768px)')
  const themeCount = useMemo(() => new Set(documents.map((document) => document.category)).size, [documents])
  const recentDocuments = useMemo(
    () => [...documents]
      .sort((a, b) => (b.updatedAt ?? b.isoDate).localeCompare(a.updatedAt ?? a.isoDate))
      .slice(0, 10),
    [documents],
  )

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
                <dd className="stat-value">{themeCount} 个</dd>
              </div>
            </dl>
          </div>

          {isDesktop && <HeroCarousel />}
        </section>

        <section id="documents" className="scroll-mt-24 border-t border-[#dce2db] bg-white py-20 md:py-28">
          <div className="site-container">
            <div className="flex flex-col justify-between gap-4 md:flex-row md:items-end">
              <div>
                <p className="section-kicker">NOTES & ESSAYS</p>
                <h2 className="section-title">最近更新的内容</h2>
              </div>
              <p className="text-sm text-[#7b877e]">所有公开文档混合排列 · 按编辑时间倒序</p>
            </div>

            <div className="mt-12 grid gap-x-10 gap-y-4 md:grid-cols-2">
              {recentDocuments.map((document) => (
                <DocumentCard key={document.id} document={document} onOpen={openDocument} />
              ))}
            </div>
            <div className="mt-12 flex justify-center">
              <Link to="/documents" className="button-secondary px-5 no-underline">
                查看更多公开文档
              </Link>
            </div>
          </div>
        </section>

      </main>

      <SiteFooter />
    </div>
  )
}
