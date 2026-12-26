import { useMemo, useState } from 'react'
import { BookOpen, FileText } from 'lucide-react'
import { Link, useNavigate } from 'react-router'
import { SiteFooter } from '@/components/site-footer'
import { SiteHeader } from '@/components/site-header'
import { timelineEvents } from '@/data/timeline'

const filters = ['全部', '文章', '笔记'] as const

export default function TimelinePage() {
  const navigate = useNavigate()
  const [filter, setFilter] = useState<(typeof filters)[number]>('全部')
  const groups = useMemo(() => {
    const events = filter === '全部' ? timelineEvents : timelineEvents.filter((event) => event.kind === filter)
    const years = new Map<string, typeof timelineEvents>()
    for (const event of events) {
      const year = event.date.slice(0, 4)
      years.set(year, [...(years.get(year) ?? []), event])
    }
    return [...years.entries()].map(([year, items]) => ({ year, items }))
  }, [filter])

  return (
    <div className="min-h-[100dvh] bg-[#f8faf7] text-[#17211c]">
      <SiteHeader onOwnerEntry={() => navigate('/', { state: { ownerLogin: true } })} />
      <main>
        <header className="border-b border-[#dce2db] bg-white">
          <div className="site-container py-12 md:py-16">
            <p className="section-kicker">TIMELINE</p>
            <div className="mt-4 flex flex-col justify-between gap-5 md:flex-row md:items-end">
              <h1 className="text-4xl font-semibold tracking-[-0.05em] md:text-5xl">时间轴</h1>
              <p className="max-w-md text-sm leading-7 text-[#647068]">{timelineEvents.length} 条公开记录，按年份和时间倒序排列。</p>
            </div>
          </div>
        </header>

        <section className="site-container py-10 md:py-14" aria-label="公开思考时间轴">
          <div className="mb-8 flex flex-wrap gap-2" aria-label="筛选时间轴内容">
            {filters.map((item) => (
              <button key={item} type="button" aria-pressed={filter === item} onClick={() => setFilter(item)} className={`filter-button ${filter === item ? 'filter-button-active' : ''}`}>
                {item === '全部' ? '全部记录' : item === '文章' ? '公开文章' : '学习笔记'}
              </button>
            ))}
          </div>
          <p className="sr-only" aria-live="polite">当前显示 {groups.reduce((total, group) => total + group.items.length, 0)} 条记录</p>

          <div className="mx-auto max-w-5xl">
            {groups.map((group) => (
              <section key={group.year} className="timeline-year" aria-labelledby={`timeline-year-${group.year}`}>
                <header className="timeline-year-heading">
                  <h2 id={`timeline-year-${group.year}`} className="text-xl font-semibold tracking-[-0.04em] text-[#26352b] md:text-4xl">
                    {group.year}<span className="mt-1 block text-[10px] font-medium tracking-normal text-[#7a857d] md:ml-1 md:inline md:text-sm">年</span>
                  </h2>
                  <span className="mt-2 block text-[10px] text-[#8a938c] md:text-xs">{group.items.length} 条</span>
                </header>

                <ol className="min-w-0">
                  {group.items.map((event) => (
                    <li key={event.id} className="timeline-item">
                      <div className="timeline-marker" aria-hidden="true">
                        {event.kind === '文章' ? <FileText size={15} /> : <BookOpen size={15} />}
                      </div>
                      <Link to={`/docs/${event.documentId}`} className="group flex min-h-11 min-w-0 flex-col justify-center pb-6 no-underline md:pb-7" aria-label={`阅读：${event.title}`}>
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] leading-4 text-[#748078] md:hidden">
                          <time dateTime={event.date}>{event.displayDate.slice(5)}</time>
                          <span>{event.kind}</span>
                          <span className="text-[#8a938c]">{event.category}</span>
                        </div>
                        <div className="mt-1 md:mt-0 md:grid md:grid-cols-[88px_minmax(0,1fr)_120px] md:items-center md:gap-4">
                          <div className="hidden items-center gap-2 text-xs text-[#748078] md:flex">
                            <time dateTime={event.date}>{event.displayDate.slice(5)}</time>
                            <span>{event.kind}</span>
                          </div>
                          <h3 className="min-w-0 text-base font-medium leading-6 tracking-[-0.015em] text-[#26352b] transition-colors group-hover:text-[#587334] md:text-lg">{event.title}</h3>
                          <span className="hidden text-right text-xs text-[#7c877e] md:block">{event.category}</span>
                        </div>
                      </Link>
                    </li>
                  ))}
                </ol>
              </section>
            ))}
          </div>
        </section>
      </main>
      <SiteFooter />
    </div>
  )
}
