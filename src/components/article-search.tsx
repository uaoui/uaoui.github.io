import { useEffect, useMemo, useState } from 'react'
import { ArrowUpRight, Search } from 'lucide-react'
import { useNavigate } from 'react-router'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { publicDocuments } from '@/data/public-documents'
import { loadDocumentSearchText } from '@/lib/content-loader'

interface ArticleSearchProps {
  open: boolean
  onOpenChange: (open: boolean) => void
}

export function ArticleSearch({ open, onOpenChange }: ArticleSearchProps) {
  const [query, setQuery] = useState('')
  const [bodyTexts, setBodyTexts] = useState<Record<string, string>>({})
  const [indexState, setIndexState] = useState<'idle' | 'ready' | 'error'>('idle')
  const [indexError, setIndexError] = useState('')
  const navigate = useNavigate()

  useEffect(() => {
    if (!open || indexState !== 'idle') return
    let active = true
    Promise.all(publicDocuments.map(async (document) => [document.id, await loadDocumentSearchText(document)] as const))
      .then((entries) => {
        if (!active) return
        setBodyTexts(Object.fromEntries(entries))
        setIndexState('ready')
      })
      .catch(() => {
        if (!active) return
        setIndexError('部分正文暂时无法索引，仍可按标题和摘要搜索。')
        setIndexState('error')
      })
    return () => { active = false }
  }, [open, indexState])

  const indexing = open && indexState === 'idle'

  const results = useMemo(() => {
    const normalized = query.trim().toLocaleLowerCase()
    if (!normalized) return publicDocuments.map((document) => ({ document, snippet: document.summary }))

    return publicDocuments.flatMap((document) => {
      const body = bodyTexts[document.id] ?? ''
      const searchable = [document.title, document.summary, document.category, body].join(' ').toLocaleLowerCase()
      if (!searchable.includes(normalized)) return []

      const bodyIndex = body.toLocaleLowerCase().indexOf(normalized)
      const summaryMatches = document.summary.toLocaleLowerCase().includes(normalized)
      const snippet = bodyIndex >= 0 && !summaryMatches
        ? `${bodyIndex > 24 ? '…' : ''}${body.slice(Math.max(0, bodyIndex - 24), bodyIndex + 76)}${bodyIndex + 76 < body.length ? '…' : ''}`
        : document.summary
      return [{ document, snippet }]
    })
  }, [query, bodyTexts])

  function changeOpen(nextOpen: boolean) {
    if (!nextOpen) {
      setQuery('')
      if (indexState === 'error') {
        setIndexState('idle')
        setIndexError('')
      }
    }
    onOpenChange(nextOpen)
  }

  function openArticle(id: string) {
    setQuery('')
    onOpenChange(false)
    navigate(`/docs/${id}`)
  }

  return (
    <Dialog open={open} onOpenChange={changeOpen}>
      <DialogContent className="max-h-[84dvh] overflow-y-auto border-[#dfe4df] bg-[#fbfcfa] p-0 sm:max-w-2xl">
        <div className="p-6 sm:p-8">
          <DialogHeader>
            <DialogTitle className="text-2xl tracking-[-0.035em] text-[#17211c]">搜索文章</DialogTitle>
            <DialogDescription className="pt-1 text-left text-[#68736b]">输入标题或正文中的关键词。</DialogDescription>
          </DialogHeader>
          <div className="relative mt-5">
            <Search className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-[#6f7b72]" size={18} aria-hidden="true" />
            <input
              aria-label="搜索文章标题或正文"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              className="form-input pl-11 pr-4"
              placeholder="例如：能力、VuePress、遗憾"
              autoFocus
            />
          </div>
          <p className="mt-4 text-xs text-[#748078]" aria-live="polite">
            {indexing ? '正在建立全文索引…' : query.trim() ? `找到 ${results.length} 篇相关文章` : `全部 ${publicDocuments.length} 篇文章`}
          </p>
          {indexError && <p className="mt-2 text-xs text-[#8c642d]" role="status">{indexError}</p>}
        </div>

        <div className="border-t border-[#e0e5df] px-6 pb-4 sm:px-8">
          {results.map(({ document, snippet }) => (
            <button
              key={document.id}
              type="button"
              data-search-result={document.id}
              onClick={() => openArticle(document.id)}
              className="group flex w-full items-start justify-between gap-4 border-b border-[#e4e8e3] py-5 text-left last:border-b-0"
            >
              <span className="min-w-0">
                <span className="block text-xs font-medium text-[#748078]">{document.category} · {document.date}</span>
                <span className="mt-2 block text-lg font-semibold leading-7 tracking-[-0.025em] text-[#223027] transition-colors group-hover:text-[#587334]">{document.title}</span>
                <span className="mt-2 line-clamp-2 block break-words text-sm leading-6 text-[#68736b]">{snippet}</span>
              </span>
              <ArrowUpRight className="mt-5 shrink-0 text-[#53665a] transition-transform group-hover:translate-x-0.5" size={18} aria-hidden="true" />
            </button>
          ))}
          {results.length === 0 && (
            <div className="py-12 text-center">
              <p className="font-medium text-[#35443a]">没有找到相关文章</p>
              <p className="mt-2 text-sm text-[#748078]">试试更短的关键词，或换一个表达。</p>
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  )
}
