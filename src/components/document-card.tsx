import { ArrowUpRight, BookOpen, LockKeyhole } from 'lucide-react'
import type { PublicDocument } from '@/types/content'
import { useMediaQuery } from '@/hooks/use-media-query'

interface DocumentCardProps {
  document: PublicDocument
  onOpen: (document: PublicDocument) => void
}

export function DocumentCard({ document, onOpen }: DocumentCardProps) {
  const isDesktop = useMediaQuery('(min-width: 768px)')
  const showPreview = isDesktop && Boolean(document.previewImage) && !document.locked
  const isPortraitPreview = showPreview && Boolean(document.previewImagePortrait)

  if (isPortraitPreview) {
    return (
      <article className="document-card">
        <button type="button" onClick={() => onOpen(document)} className="group flex w-full items-stretch gap-5 text-left">
          <div className="relative w-32 shrink-0 self-stretch overflow-hidden rounded-lg border border-[#e6ebe4] bg-[#f4f7f2]">
            <img
              src={document.previewImage}
              alt={document.title}
              className="absolute inset-0 h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.04]"
              loading="lazy"
              decoding="async"
            />
          </div>
          <div className="flex min-w-0 flex-1 flex-col">
            <div className="flex items-center justify-between gap-4 text-xs font-medium text-[#6c7770]">
              <span className="flex items-center gap-2">
                <BookOpen size={14} aria-hidden="true" />
                {document.category}
              </span>
              <span>{document.date}</span>
            </div>
            <h3 className="mt-3 text-[1.2rem] font-semibold leading-[1.45] tracking-[-0.025em] text-[#1b2720] transition-colors group-hover:text-[#526e2d]">
              {document.title}
            </h3>
            <p className="mt-2 flex-1 line-clamp-3 text-[0.95rem] leading-7 text-[#68736b]">
              {document.summary}
            </p>
            <div className="mt-4 flex items-center justify-between gap-3 border-t border-[#e4e8e3] pt-4 text-sm">
              <span className="truncate text-[#738078]">{document.fullPage ? `${document.readTime} · 全文阅读` : document.readTime}</span>
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-[#d7ded6] text-[#33483a] transition-transform group-hover:translate-x-1 group-hover:border-[#a8b89e]">
                <ArrowUpRight size={16} aria-hidden="true" />
              </span>
            </div>
          </div>
        </button>
      </article>
    )
  }

  return (
    <article className="document-card">
      <button type="button" onClick={() => onOpen(document)} className="group flex w-full flex-col text-left">
        <div className="flex items-center justify-between gap-4 text-xs font-medium text-[#6c7770]">
          <span className="flex items-center gap-2">
            {document.locked ? <LockKeyhole size={14} aria-label="加密文档" /> : <BookOpen size={14} aria-hidden="true" />}
            {document.category}
          </span>
          <span>{document.date}</span>
        </div>
        {showPreview && (
          <div className="mt-5 flex h-52 items-center justify-center overflow-hidden rounded-lg border border-[#e6ebe4] bg-[#f4f7f2]">
            <img
              src={document.previewImage}
              alt={document.title}
              className="h-full w-full object-contain transition-transform duration-300 group-hover:scale-[1.03]"
              loading="lazy"
              decoding="async"
            />
          </div>
        )}
        <h3 className="mt-5 text-[1.35rem] font-semibold leading-[1.45] tracking-[-0.025em] text-[#1b2720] transition-colors group-hover:text-[#526e2d]">
          {document.title}
        </h3>
        <p className="mt-3 flex-1 text-[0.95rem] leading-7 text-[#68736b]">{document.summary}</p>
        <div className="mt-7 flex items-center justify-between border-t border-[#e4e8e3] pt-4 text-sm">
          <span className="text-[#738078]">{document.locked ? '密码阅读' : document.fullPage ? `${document.readTime} · 全文阅读` : document.readTime}</span>
          <span className="flex h-9 w-9 items-center justify-center rounded-full border border-[#d7ded6] text-[#33483a] transition-transform group-hover:translate-x-1 group-hover:border-[#a8b89e]">
            {document.locked ? <LockKeyhole size={15} aria-hidden="true" /> : <ArrowUpRight size={17} aria-hidden="true" />}
          </span>
        </div>
      </button>
    </article>
  )
}
