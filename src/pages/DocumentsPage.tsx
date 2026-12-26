import { useMemo } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { ArrowLeft } from 'lucide-react'
import { DocumentCard } from '@/components/document-card'
import { SiteFooter } from '@/components/site-footer'
import { SiteHeader } from '@/components/site-header'
import { publicDocuments } from '@/data/public-documents'
import type { PublicDocument } from '@/types/content'

export default function DocumentsPage() {
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const categories = useMemo(() => ['全部', ...new Set(publicDocuments.map((document) => document.category))], [])
  const requestedCategory = searchParams.get('category')
  const category = requestedCategory && categories.includes(requestedCategory) ? requestedCategory : '全部'
  const filteredDocuments = category === '全部'
    ? publicDocuments
    : publicDocuments.filter((document) => document.category === category)

  function selectCategory(item: string) {
    const next = new URLSearchParams(searchParams)
    if (item === '全部') next.delete('category')
    else next.set('category', item)
    setSearchParams(next, { replace: true })
  }

  function openDocument(document: PublicDocument) {
    if (document.fullPage) navigate(`/docs/${document.id}`)
  }

  return (
    <div className="min-h-[100dvh] bg-[#f8faf7] text-[#17211c]">
      <SiteHeader onOwnerEntry={() => navigate('/', { state: { ownerLogin: true } })} />
      <main>
        <header className="border-b border-[#dce2db] bg-white">
          <div className="site-container py-10 md:py-16">
            <Link to="/?section=documents" className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-[#5b695f] no-underline hover:text-[#26392c]">
              <ArrowLeft size={16} aria-hidden="true" /> 返回最近内容
            </Link>
            <div className="mt-8 flex flex-col justify-between gap-5 md:flex-row md:items-end">
              <div>
                <p className="section-kicker">ALL DOCUMENTS</p>
                <h1 className="mt-4 text-4xl font-semibold tracking-[-0.05em] md:text-5xl">全部文档</h1>
              </div>
              <p className="max-w-md text-sm leading-7 text-[#647068]">{filteredDocuments.length} 篇公开内容，按时间倒序排列。</p>
            </div>
          </div>
        </header>

        <section className="site-container py-10 md:py-14" aria-label="全部公开文档">
          <div className="flex flex-wrap gap-2" aria-label="按主题筛选全部文档">
            {categories.map((item) => (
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
          </div>
          <p className="sr-only" aria-live="polite">当前显示 {filteredDocuments.length} 篇文档</p>
          <div className="mt-10 grid gap-x-10 gap-y-4 md:grid-cols-2">
            {filteredDocuments.map((document) => (
              <DocumentCard key={document.id} document={document} onOpen={openDocument} />
            ))}
          </div>
        </section>
      </main>
      <SiteFooter />
    </div>
  )
}
