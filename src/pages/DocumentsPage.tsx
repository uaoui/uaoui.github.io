import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { ArrowLeft, ChevronDown, ChevronRight, Search, X } from 'lucide-react'
import { SiteFooter } from '@/components/site-footer'
import { SiteHeader } from '@/components/site-header'
import { DocumentTagsManager } from '@/components/document-tags-manager'
import { publicDocuments } from '@/data/public-documents'
import { useMediaQuery } from '@/hooks/use-media-query'
import { loadDocumentMarkdown } from '@/lib/content-loader'
import type { PublicDocument } from '@/types/content'

const MarkdownContent = lazy(() => import('@/components/markdown-content').then((module) => ({ default: module.MarkdownContent })))

export default function DocumentsPage() {
  const navigate = useNavigate()
  const isDesktop = useMediaQuery('(min-width: 768px)')
  const [searchParams, setSearchParams] = useSearchParams()
  const [query, setQuery] = useState('')
  const [selectedDocId, setSelectedDocId] = useState<string | null>(null)
  const [loadedMarkdown, setLoadedMarkdown] = useState<{ id: string; text: string; error?: boolean } | null>(null)
  const [reloadToken, setReloadToken] = useState(0)
  const mainRef = useRef<HTMLElement>(null)

  const categories = useMemo(
    () => ['全部', ...new Set(publicDocuments.map((document) => document.category))],
    [],
  )
  const requestedCategory = searchParams.get('category')
  const category = requestedCategory && categories.includes(requestedCategory) ? requestedCategory : '全部'
  const [expandedOverride, setExpandedOverride] = useState<string | null | undefined>(undefined)
  const expandedCategory = expandedOverride === undefined
    ? (category === '全部' ? null : category)
    : expandedOverride

  const normalizedQuery = query.trim().toLowerCase()
  const matchingDocuments = useMemo(() => {
    const sorted = [...publicDocuments].sort((a, b) => b.isoDate.localeCompare(a.isoDate))
    if (!normalizedQuery) return sorted
    return sorted.filter((document) =>
      [document.title, document.summary, document.category].some((field) => field.toLowerCase().includes(normalizedQuery)),
    )
  }, [normalizedQuery])

  const filteredDocuments = useMemo(
    () => category === '全部' ? matchingDocuments : matchingDocuments.filter((document) => document.category === category),
    [category, matchingDocuments],
  )

  const documentsByCategory = useMemo(() => {
    const map = new Map<string, typeof publicDocuments>()
    for (const item of categories.slice(1)) {
      map.set(item, matchingDocuments.filter((document) => document.category === item))
    }
    return map
  }, [categories, matchingDocuments])

  const selectedDocument = selectedDocId
    ? publicDocuments.find((document) => document.id === selectedDocId) ?? null
    : null
  const selectedIndex = selectedDocument
    ? filteredDocuments.findIndex((document) => document.id === selectedDocument.id)
    : -1
  const previousDocument = selectedIndex > 0 ? filteredDocuments[selectedIndex - 1] : null
  const nextDocument = selectedIndex >= 0 && selectedIndex < filteredDocuments.length - 1
    ? filteredDocuments[selectedIndex + 1]
    : null

  useEffect(() => {
    if (!selectedDocument || selectedDocument.locked) return
    let active = true
    loadDocumentMarkdown(selectedDocument)
      .then((text) => {
        if (active) setLoadedMarkdown({ id: selectedDocument.id, text })
      })
      .catch(() => {
        if (active) setLoadedMarkdown({ id: selectedDocument.id, text: '', error: true })
      })
    return () => { active = false }
  }, [selectedDocument, reloadToken])

  function scrollMainIntoView() {
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    requestAnimationFrame(() => {
      mainRef.current?.scrollIntoView({ behavior: reducedMotion ? 'auto' : 'smooth', block: 'start' })
    })
  }

  function selectCategory(item: string) {
    const next = new URLSearchParams(searchParams)
    if (item === '全部') next.delete('category')
    else next.set('category', item)
    setSelectedDocId(null)
    setExpandedOverride(undefined)
    setSearchParams(next, { replace: true })
  }

  function openDocument(document: PublicDocument) {
    setSelectedDocId(document.id)
    scrollMainIntoView()
  }

  function closeDocument() {
    setSelectedDocId(null)
    scrollMainIntoView()
  }

  function handleCategoryClick(item: string) {
    if (item === category) {
      if (selectedDocId) {
        setSelectedDocId(null)
      } else {
        setExpandedOverride(expandedCategory === item ? null : item)
      }
      return
    }
    selectCategory(item)
  }

  function toggleCategoryExpanded(item: string) {
    if (item !== category) {
      selectCategory(item)
      return
    }
    setExpandedOverride(expandedCategory === item ? null : item)
  }

  const currentMarkdown = selectedDocument && loadedMarkdown?.id === selectedDocument.id
    ? loadedMarkdown
    : null

  return (
    <div className="min-h-[100dvh] bg-white text-[#17211c]">
      <SiteHeader onOwnerEntry={() => navigate('/', { state: { ownerLogin: true } })} />

      <div className="site-container py-6 md:py-10 lg:py-8">
        <div className="flex flex-col gap-8 lg:flex-row lg:items-start lg:gap-12">
          <aside className="lg:sticky lg:top-[88px] lg:flex lg:max-h-[calc(100dvh-112px)] lg:w-[248px] lg:shrink-0 lg:flex-col lg:gap-4 lg:self-start">
            <div className="flex h-10 items-center gap-2 rounded-xl border border-[#dce2da] bg-[#f5f7f3] px-3 focus-within:border-[#8fa67c] focus-within:bg-white">
              <Search size={17} className="shrink-0 text-[#7b877e]" aria-hidden="true" />
              <input
                type="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="搜索文档..."
                aria-label="搜索文档"
                className="min-w-0 flex-1 bg-transparent text-sm text-[#17211c] outline-none placeholder:text-[#8a958d]"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery('')}
                  className="flex h-6 w-6 items-center justify-center rounded-full text-[#7b877e] hover:bg-[#e6ebe3] hover:text-[#17211c]"
                  aria-label="清空搜索"
                >
                  <X size={14} aria-hidden="true" />
                </button>
              )}
            </div>

            <nav aria-label="文档分类导航" className="lg:min-h-0 lg:flex-1 lg:overflow-y-auto">
              <ul className="m-0 flex list-none gap-2 overflow-x-auto pb-1 lg:block lg:space-y-1 lg:overflow-visible lg:pb-0">
                {categories.map((item) => {
                  const selected = category === item
                  const expanded = selected && expandedCategory === item
                  const childDocuments = item === '全部' ? matchingDocuments : (documentsByCategory.get(item) ?? [])
                  return (
                    <li key={item} className="shrink-0 lg:shrink lg:pb-0">
                      <div
                        className={`flex items-center rounded-xl transition-colors ${
                          selected ? 'bg-[#f0f3ee] text-[#17211c]' : 'text-[#2d3a31] hover:bg-[#f5f7f4]'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => {
                            if (item === '全部') selectCategory(item)
                            else handleCategoryClick(item)
                          }}
                          aria-current={selected && !selectedDocId ? 'page' : undefined}
                          aria-expanded={item === '全部' ? undefined : expanded}
                          className="min-h-11 flex-1 rounded-xl px-3 py-2 text-left text-sm font-medium transition-colors lg:min-h-0 lg:px-4"
                        >
                          {item === '全部' ? '全部文档' : item}
                        </button>
                        {item !== '全部' && (
                          <button
                            type="button"
                            onClick={() => toggleCategoryExpanded(item)}
                            aria-label={`${expanded ? '收起' : '展开'}${item}文档列表`}
                            className="mr-2 hidden h-7 w-7 items-center justify-center rounded-lg text-[#8a958d] hover:bg-[#e7ece4] hover:text-[#17211c] lg:flex"
                          >
                            {expanded
                              ? <ChevronDown size={16} aria-hidden="true" />
                              : <ChevronRight size={16} aria-hidden="true" />}
                          </button>
                        )}
                      </div>
                      {item !== '全部' && expanded && (
                        <ul className="m-0 hidden list-none pb-2 pt-1 lg:block">
                          {childDocuments.length > 0 ? childDocuments.map((document) => {
                            const activeDoc = document.id === selectedDocId
                            return (
                              <li key={document.id} className="my-0.5">
                                <button
                                  type="button"
                                  onClick={() => openDocument(document)}
                                  aria-current={activeDoc ? 'true' : undefined}
                                  className={`block w-full rounded-xl px-7 py-2 text-left text-sm leading-5 transition-colors line-clamp-2 ${
                                    activeDoc
                                      ? 'bg-[#e8efe2] font-medium text-[#3f5a2b]'
                                      : 'text-[#5f6c63] hover:bg-[#f5f7f4] hover:text-[#17211c]'
                                  }`}
                                >
                                  {document.title}
                                </button>
                              </li>
                            )
                          }) : (
                            <li className="px-7 py-2 text-xs text-[#939d96]">无匹配文档</li>
                          )}
                        </ul>
                      )}
                    </li>
                  )
                })}
              </ul>
            </nav>
          </aside>

          <main ref={mainRef} className="min-w-0 flex-1 scroll-mt-24 pb-16 lg:pb-20">
            {selectedDocument ? (
              <article aria-labelledby="inline-document-title">
                <nav aria-label="面包屑导航" className="flex min-w-0 items-center gap-2 text-sm text-[#7b877e]">
                  <Link to="/documents" onClick={() => setSelectedDocId(null)} className="shrink-0 transition-colors hover:text-[#17211c]">
                    文档中心
                  </Link>
                  <ChevronRight size={14} className="shrink-0" aria-hidden="true" />
                  <button
                    type="button"
                    onClick={closeDocument}
                    className="shrink-0 transition-colors hover:text-[#17211c]"
                  >
                    {selectedDocument.category}
                  </button>
                  <ChevronRight size={14} className="shrink-0" aria-hidden="true" />
                  <span className="truncate text-[#2d3a31]">{selectedDocument.title}</span>
                </nav>

                <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
                  <button type="button" onClick={closeDocument} className="button-secondary px-4">
                    <ArrowLeft size={15} aria-hidden="true" />返回文档列表
                  </button>
                  <div className="flex flex-wrap items-center gap-2 text-xs text-[#748078]">
                    <span>{selectedDocument.category}</span><span aria-hidden="true">·</span>
                    <time dateTime={selectedDocument.isoDate}>{selectedDocument.date}</time><span aria-hidden="true">·</span>
                    <span>{selectedDocument.readTime}</span>
                  </div>
                </div>

                <header className="mt-8 border-b border-[#e2e7e0] pb-7">
                  <h1 id="inline-document-title" className="text-2xl font-semibold leading-snug tracking-[-0.03em] text-[#17211c] sm:text-3xl">
                    {selectedDocument.title}
                  </h1>
                  <p className="mt-4 text-sm leading-7 text-[#647068] sm:text-base">{selectedDocument.summary}</p>
                  {selectedDocument.tags && selectedDocument.tags.length > 0 && (
                    <div className="mt-4 flex flex-wrap gap-2" aria-label="文档标签">
                      {selectedDocument.tags.map((tag) => <span key={tag} className="rounded-full bg-[#eef3e9] px-3 py-1 text-xs text-[#52683b]">#{tag}</span>)}
                    </div>
                  )}
                </header>

                <div className="mt-8">
                  {selectedDocument.cover && isDesktop && (
                    <img
                      src={selectedDocument.cover}
                      alt=""
                      className="mb-10 max-h-[520px] w-full rounded-lg object-cover"
                      loading="eager"
                      decoding="async"
                    />
                  )}
                  {currentMarkdown?.error ? (
                    <div className="rounded-lg border border-[#e0d7c8] bg-[#faf6ed] p-5" role="alert">
                      <p className="text-[#76552d]">正文暂时无法加载，请重试。</p>
                      <button
                        type="button"
                        className="button-secondary mt-4"
                        onClick={() => {
                          setLoadedMarkdown(null)
                          setReloadToken((value) => value + 1)
                        }}
                      >
                        重新加载
                      </button>
                    </div>
                  ) : !currentMarkdown ? (
                    <p className="text-base text-[#68736b]" role="status">正在读取正文…</p>
                  ) : (
                    <Suspense fallback={<p className="text-base text-[#68736b]" role="status">正在渲染正文…</p>}>
                      <MarkdownContent markdown={currentMarkdown.text} />
                    </Suspense>
                  )}
                </div>

                {(previousDocument || nextDocument) && (
                  <nav aria-label="切换文档" className="mt-14 flex flex-wrap items-center justify-between gap-4 border-t border-[#e2e7e0] pt-6">
                    {previousDocument ? (
                      <button type="button" onClick={() => openDocument(previousDocument)} className="button-secondary px-4 text-left">
                        <ArrowLeft size={15} aria-hidden="true" />
                        <span className="max-w-48 truncate">{previousDocument.title}</span>
                      </button>
                    ) : <span />}
                    {nextDocument && (
                      <button type="button" onClick={() => openDocument(nextDocument)} className="button-secondary px-4 text-left">
                        <span className="max-w-48 truncate">{nextDocument.title}</span>
                        <ChevronRight size={15} aria-hidden="true" />
                      </button>
                    )}
                  </nav>
                )}
              </article>
            ) : (
              <>
                <nav aria-label="面包屑导航" className="flex items-center gap-2 text-sm text-[#7b877e]">
                  <Link to="/documents" className="transition-colors hover:text-[#17211c]">
                    文档中心
                  </Link>
                  <ChevronRight size={14} aria-hidden="true" />
                  <span className="text-[#2d3a31]">{category === '全部' ? '全部文档' : category}</span>
                </nav>

                <header className="mt-5">
                  <h1 className="text-[28px] font-semibold leading-tight tracking-[-0.03em] text-[#17211c] md:text-[32px]">
                    {category === '全部' ? '全部文档' : category}
                  </h1>
                  <p className="mt-2 text-sm text-[#7b877e]">{filteredDocuments.length} 篇文档</p>
                </header>

                <DocumentTagsManager />

                <p className="sr-only" aria-live="polite">当前显示 {filteredDocuments.length} 篇文档</p>

                {filteredDocuments.length > 0 ? (
                  <div className="mt-8 space-y-4">
                    {filteredDocuments.map((document) => (
                      <article
                        key={document.id}
                        className="rounded-xl border border-[#dfe4de] bg-white p-2 transition-colors hover:border-[#c6d0c3]"
                      >
                        <button
                          type="button"
                          onClick={() => openDocument(document)}
                          className="group flex w-full items-center gap-4 rounded-lg px-3 py-3 text-left transition-colors hover:bg-[#f3f5f1] sm:px-4"
                        >
                          <div className="min-w-0 flex-1">
                            <h2 className="truncate text-[15px] font-medium leading-6 text-[#1b2720] group-hover:text-[#3f5a2b] sm:text-base">
                              {document.title}
                            </h2>
                            <p className="mt-1 truncate text-xs leading-5 text-[#7b877e]">{document.summary}</p>
                          </div>
                          <div className="flex shrink-0 items-center gap-3">
                            <time dateTime={document.isoDate} className="hidden text-xs text-[#8a958d] sm:inline">
                              {document.date}
                            </time>
                            <ChevronRight
                              size={17}
                              aria-hidden="true"
                              className="text-[#9aa49d] transition-transform group-hover:translate-x-0.5 group-hover:text-[#4f6546]"
                            />
                          </div>
                        </button>
                      </article>
                    ))}
                  </div>
                ) : (
                  <div className="mt-8 rounded-xl border border-dashed border-[#d4dcd2] py-16 text-center">
                    <p className="text-sm font-medium text-[#39483d]">没有找到匹配的文档</p>
                    {query && (
                      <button
                        type="button"
                        onClick={() => setQuery('')}
                        className="mt-4 rounded-lg bg-[#f0f3ee] px-4 py-2 text-xs font-medium text-[#2d3a31] hover:bg-[#e5ebe2]"
                      >
                        清空搜索条件
                      </button>
                    )}
                  </div>
                )}
              </>
            )}
          </main>
        </div>
      </div>

      <SiteFooter />
    </div>
  )
}
