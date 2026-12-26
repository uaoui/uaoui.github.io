import { useMemo, useState } from 'react'
import { ArrowLeft, BookOpen, FileText, LockKeyhole } from 'lucide-react'
import { Link } from 'react-router'
import { timelineEvents } from '@/data/timeline'
import type { JournalEntry } from '@/types/content'

type TimelineFilter = '全部' | '随笔' | '公开文档'

interface PrivateTimelineItem {
  id: string
  dateKey: string
  displayDate: string
  title: string
  category: string
  kindLabel: string
  group: '随笔' | '公开文档'
  year: string
  documentId?: string
  journalId?: string
  sourceOrder: number
}

function toDateKey(raw: string): string {
  const match = raw.match(/(\d{4})\D+(\d{1,2})\D+(\d{1,2})/)
  if (!match) return ''
  return `${match[1]}-${match[2].padStart(2, '0')}-${match[3].padStart(2, '0')}`
}

function formatDisplayDate(dateKey: string, fallback: string) {
  return dateKey ? dateKey.replaceAll('-', '.') : fallback
}

interface PrivateTimelineProps {
  entries: JournalEntry[]
  onBack: () => void
  onSelectJournal: (journalId: string) => void
}

export function PrivateTimeline({ entries, onBack, onSelectJournal }: PrivateTimelineProps) {
  const [filter, setFilter] = useState<TimelineFilter>('全部')

  const items = useMemo<PrivateTimelineItem[]>(() => {
    const journalItems: PrivateTimelineItem[] = entries.map((entry, index) => {
      const dateKey = toDateKey(entry.createdAt)
      return {
        id: `journal:${entry.id}`,
        dateKey,
        displayDate: formatDisplayDate(dateKey, entry.createdAt),
        title: entry.title,
        category: entry.mood || '随笔',
        kindLabel: '随笔',
        group: '随笔',
        year: dateKey ? dateKey.slice(0, 4) : '其他',
        journalId: entry.id,
        sourceOrder: index,
      }
    })
    const publicItems: PrivateTimelineItem[] = timelineEvents.map((event, index) => ({
      id: `public:${event.id}`,
      dateKey: event.date,
      displayDate: event.displayDate,
      title: event.title,
      category: event.category,
      kindLabel: event.kind,
      group: '公开文档',
      year: event.date.slice(0, 4) || '其他',
      documentId: event.documentId,
      sourceOrder: entries.length + index,
    }))
    return [...journalItems, ...publicItems].sort((a, b) =>
      b.dateKey.localeCompare(a.dateKey) || a.sourceOrder - b.sourceOrder,
    )
  }, [entries])

  const groups = useMemo(() => {
    const visible = filter === '全部' ? items : items.filter((item) => item.group === filter)
    const years = new Map<string, PrivateTimelineItem[]>()
    for (const item of visible) {
      years.set(item.year, [...(years.get(item.year) ?? []), item])
    }
    return [...years.entries()]
      .sort(([a], [b]) => {
        if (a === '其他') return 1
        if (b === '其他') return -1
        return Number(b) - Number(a)
      })
      .map(([year, yearItems]) => ({ year, items: yearItems }))
  }, [filter, items])

  const totalVisible = groups.reduce((total, group) => total + group.items.length, 0)

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button type="button" className="button-secondary px-4" onClick={onBack}>
          <ArrowLeft size={15} aria-hidden="true" />返回随笔
        </button>
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#68766c]">
          <LockKeyhole size={13} aria-hidden="true" />仅自己可见
        </span>
      </div>

      <section className="mt-6 rounded-2xl bg-[#1b2820] px-6 py-9 text-white sm:px-10 md:px-12 md:py-12">
        <p className="text-xs font-medium tracking-[0.14em] text-[#c1cec1]">TIMELINE</p>
        <div className="mt-4 flex flex-col justify-between gap-4 md:flex-row md:items-end">
          <h1 className="text-4xl font-medium tracking-[-0.05em] sm:text-5xl">时间轴</h1>
          <p className="text-sm text-[#bdc9bd]">
            {entries.length} 篇随笔 + {timelineEvents.length} 篇公开文档，共 {items.length} 条，按时间倒序排列
          </p>
        </div>
      </section>

      <section className="mt-10" aria-label="私人与公开混合时间轴">
        <div className="mb-8 flex flex-wrap gap-2" aria-label="筛选时间轴类型">
          {(['全部', '随笔', '公开文档'] as const).map((item) => (
            <button
              key={item}
              type="button"
              aria-pressed={filter === item}
              onClick={() => setFilter(item)}
              className={`filter-button ${filter === item ? 'filter-button-active' : ''}`}
            >
              {item === '全部' ? '全部记录' : item}
            </button>
          ))}
        </div>
        <p className="sr-only" aria-live="polite">当前显示 {totalVisible} 条记录</p>

        {groups.length > 0 ? (
          <div className="mx-auto max-w-5xl">
            {groups.map((group) => (
              <section key={group.year} className="timeline-year" aria-label={`${group.year} 年`}>
                <header className="timeline-year-heading">
                  <h2 className="text-xl font-semibold tracking-[-0.04em] text-[#26352b] md:text-4xl">
                    {group.year}
                    {group.year !== '其他' && (
                      <span className="mt-1 block text-[10px] font-medium tracking-normal text-[#7a857d] md:ml-1 md:inline md:text-sm">年</span>
                    )}
                  </h2>
                  <span className="mt-2 block text-[10px] text-[#8a938c] md:text-xs">{group.items.length} 条</span>
                </header>

                <ol className="m-0 list-none p-0">
                  {group.items.map((item) => {
                    const inner = (
                      <>
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] leading-4 text-[#748078] md:hidden">
                          <time dateTime={item.dateKey || undefined}>{item.displayDate}</time>
                          <span>{item.group === '随笔' ? '随笔' : item.kindLabel}</span>
                          <span className="text-[#8a938c]">{item.category}</span>
                        </div>
                        <div className="mt-1 md:mt-0 md:grid md:grid-cols-[132px_minmax(0,1fr)_120px] md:items-center md:gap-4">
                          <div className="hidden items-center gap-2 text-xs text-[#748078] md:flex">
                            <time dateTime={item.dateKey || undefined}>{item.displayDate}</time>
                            <span>{item.group === '随笔' ? '随笔' : item.kindLabel}</span>
                          </div>
                          <h3 className="m-0 min-w-0 text-base font-medium leading-6 tracking-[-0.015em] text-[#26352b] transition-colors group-hover:text-[#587334] md:text-lg">
                            {item.title}
                          </h3>
                          <span className="hidden text-right text-xs text-[#7c877e] md:block">{item.category}</span>
                        </div>
                      </>
                    )

                    return (
                      <li key={item.id} className="timeline-item">
                        <div className={`timeline-marker ${item.group === '随笔' ? 'bg-[#1b2820] text-[#dfff62]' : ''}`} aria-hidden="true">
                          {item.group === '随笔'
                            ? <LockKeyhole size={15} />
                            : item.kindLabel === '文章' ? <FileText size={15} /> : <BookOpen size={15} />}
                        </div>
                        {item.journalId ? (
                          <button
                            type="button"
                            onClick={() => onSelectJournal(item.journalId!)}
                            className="group flex w-full min-w-0 flex-col justify-center border-0 bg-transparent pb-6 text-left md:pb-7"
                            aria-label={`阅读随笔：${item.title}`}
                          >
                            {inner}
                          </button>
                        ) : (
                          <Link
                            to={`/docs/${item.documentId}`}
                            className="group flex min-h-11 min-w-0 flex-col justify-center pb-6 no-underline md:pb-7"
                            aria-label={`阅读公开文档：${item.title}`}
                          >
                            {inner}
                          </Link>
                        )}
                      </li>
                    )
                  })}
                </ol>
              </section>
            ))}
          </div>
        ) : (
          <p className="py-16 text-center text-sm text-[#6e7a70]">该类型下暂无记录。</p>
        )}
      </section>
    </div>
  )
}
