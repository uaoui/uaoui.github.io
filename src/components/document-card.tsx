import { ArrowUpRight, BookOpen, LockKeyhole } from 'lucide-react'
import type { PublicDocument } from '@/types/content'

interface DocumentCardProps {
  document: PublicDocument
  onOpen: (document: PublicDocument) => void
}

export function DocumentCard({ document, onOpen }: DocumentCardProps) {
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
