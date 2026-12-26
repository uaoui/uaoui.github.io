import { lazy, Suspense, useEffect, useMemo, useState } from 'react'
import { ArrowLeft, ArrowRight, Clock, FileText, LockKeyhole, LogOut, ShieldCheck } from 'lucide-react'
import { PrivateTimeline } from '@/components/private-timeline'
import type { JournalEntry } from '@/types/content'
import { useMediaQuery } from '@/hooks/use-media-query'

const MarkdownContent = lazy(() => import('@/components/markdown-content').then((module) => ({ default: module.MarkdownContent })))
const JOURNAL_PREVIEW_LENGTH = 300

function getJournalPlainText(entry: JournalEntry) {
  const content = entry.format === 'markdown'
    ? entry.content
      .replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1')
      .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
      .replace(/^\s{0,3}(?:#{1,6}|>|[-+*]|\d+\.)\s+/gm, '')
      .replace(/<[^>]+>/g, ' ')
      .replace(/[*_~`]/g, '')
    : entry.content

  return content.replace(/\s+/g, ' ').trim()
}

function isLongEntry(entry: JournalEntry) {
  return Array.from(getJournalPlainText(entry)).length > JOURNAL_PREVIEW_LENGTH
}

function extractImageSources(markdown: string): string[] {
  const sources = new Set<string>()
  for (const match of markdown.matchAll(/!\[[^\]]*\]\(\s*([^)\s]+)[^)]*\)/g)) {
    sources.add(match[1])
  }
  for (const match of markdown.matchAll(/<img\b[^>]*\bsrc=["']([^"']+)["']/gi)) {
    sources.add(match[1])
  }
  return [...sources]
}

interface PrivateSpaceProps {
  entries: JournalEntry[]
  imageUrls: Record<string, string>
  failedImages: Record<string, string>
  onLoadImages: (sources: string[]) => void
  onPublic: () => void
  onLogout: () => void
}

export function PrivateSpace({ entries, imageUrls, failedImages, onLoadImages, onPublic, onLogout }: PrivateSpaceProps) {
  const [view, setView] = useState<'journal' | 'timeline'>('journal')
  const [selectedEntryId, setSelectedEntryId] = useState<string | null>(null)
  const selectedEntry = entries.find((entry) => entry.id === selectedEntryId)
  const isDesktop = useMediaQuery('(min-width: 768px)')

  const entryImageSources = useMemo(() => new Map(
    entries.map((entry) => [entry.id, entry.format === 'markdown' ? extractImageSources(entry.content) : []] as const),
  ), [entries])

  // 当前屏幕上真正展示全文的随笔：详情页为当前篇；列表页为直接展开全文的短随笔（长摘要与纯文本时间轴不含图片）
  const visibleSourcesKey = useMemo(() => {
    if (selectedEntry) return (entryImageSources.get(selectedEntry.id) ?? []).join('\n')
    if (view !== 'journal') return ''
    return entries
      .filter((entry) => entry.format === 'markdown' && !isLongEntry(entry))
      .flatMap((entry) => entryImageSources.get(entry.id) ?? [])
      .join('\n')
  }, [entries, entryImageSources, selectedEntry, view])

  useEffect(() => {
    window.scrollTo(0, 0)
  }, [selectedEntryId, view])

  // 仅在桌面端按需拉取当前可见内容涉及的图片；手机端（< 768px）不发出任何图片或图片索引请求
  useEffect(() => {
    if (!isDesktop || !visibleSourcesKey) return
    onLoadImages(visibleSourcesKey.split('\n'))
  }, [isDesktop, onLoadImages, visibleSourcesKey])

  function resolveImages(content: string) {
    return Object.entries(imageUrls).reduce((resolved, [source, url]) => resolved.replaceAll(source, url), content)
  }

  function renderFullContent(entry: JournalEntry) {
    if (entry.format !== 'markdown') {
      return <p className="max-w-2xl whitespace-pre-wrap text-[0.95rem] leading-7 text-[#59675d]">{entry.content}</p>
    }

    const sources = entryImageSources.get(entry.id) ?? []
    const failedSources = sources.filter((source) => source in failedImages)
    const loadedCount = sources.filter((source) => source in imageUrls).length
    const pendingCount = Math.max(0, sources.length - loadedCount - failedSources.length)

    return (
      <div className="max-w-2xl text-[0.95rem] text-[#59675d]">
        <Suspense fallback={<p className="text-sm text-[#768078]">正在展开随笔…</p>}>
          <MarkdownContent markdown={resolveImages(entry.content)} images={false} />
        </Suspense>
        {isDesktop && sources.length > 0 && (pendingCount > 0 || failedSources.length > 0) && (
          <div className="mt-4 flex flex-wrap items-center gap-3 text-xs text-[#768078]" role="status">
            {pendingCount > 0 && (
              <span>本篇私人图片按需加载中（已就绪 {loadedCount}/{sources.length}），不影响阅读文字。</span>
            )}
            {failedSources.length > 0 && (
              <>
                <span className="text-[#9a5b4f]">{failedSources.length} 张私人图片加载失败。</span>
                <button type="button" className="button-secondary h-8 px-3 text-xs" onClick={() => onLoadImages(failedSources)}>
                  重试失败的图片
                </button>
              </>
            )}
          </div>
        )}
      </div>
    )
  }

  return (
    <div className="min-h-[100dvh] bg-[#f3f6f2] text-[#17211c]">
      <header
        className="cursor-pointer border-b border-[#dce2db] bg-[#f8faf7]"
        title="返回公开主页"
        onClick={(event) => {
          if (!(event.target as HTMLElement).closest('a,button')) onPublic()
        }}
      >
        <div className="site-container flex min-h-[72px] flex-wrap items-center justify-between gap-3 py-3">
          <button type="button" onClick={onPublic} className="brand-link" aria-label="返回公开主页">
            MORI<span className="text-[#77933f]">.</span>
            <span className="ml-2 border-l border-[#ccd4cc] pl-3 text-[10px] font-medium tracking-[0.14em] text-[#6c786e]">PRIVATE</span>
          </button>
          <div className="flex items-center gap-2" onClick={(event) => event.stopPropagation()}>
            <button
              type="button"
              className="button-secondary h-10 px-3"
              onClick={() => {
                setSelectedEntryId(null)
                setView(view === 'timeline' ? 'journal' : 'timeline')
              }}
              aria-label={view === 'timeline' ? '返回随笔' : '打开时间轴'}
            >
              <Clock size={15} aria-hidden="true" />
              <span className="hidden sm:inline">{view === 'timeline' ? '返回随笔' : '时间轴'}</span>
            </button>
            <button type="button" className="button-secondary h-10 px-3" onClick={onPublic} aria-label="返回公开主页">
              <ArrowLeft size={15} aria-hidden="true" />
              <span className="hidden sm:inline">公开主页</span>
            </button>
            <button type="button" className="button-secondary h-10 px-3" onClick={onLogout}>
              <LogOut size={15} aria-hidden="true" />退出
            </button>
          </div>
        </div>
      </header>

      <main className="site-container py-10 md:py-16">
        {selectedEntry ? (
          <article className="mx-auto max-w-3xl" aria-labelledby="journal-entry-heading">
            <button type="button" className="button-secondary px-4" onClick={() => setSelectedEntryId(null)}>
              <ArrowLeft size={15} aria-hidden="true" />{view === 'timeline' ? '返回时间轴' : '返回随笔列表'}
            </button>
            <header className="mt-8 border-b border-[#d8dfd7] pb-8">
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-[#768078]">
                <time>{selectedEntry.createdAt}</time>
                <span>{selectedEntry.mood}</span>
              </div>
              <h1 id="journal-entry-heading" className="mt-4 text-3xl font-semibold leading-tight tracking-[-0.04em] text-[#223027] sm:text-4xl">
                {selectedEntry.title}
              </h1>
            </header>
            <div className="mt-8 pb-8">{renderFullContent(selectedEntry)}</div>
          </article>
        ) : view === 'timeline' ? (
          <PrivateTimeline
            entries={entries}
            onBack={() => setView('journal')}
            onSelectJournal={(journalId) => setSelectedEntryId(journalId)}
          />
        ) : (
          <>
            <section className="rounded-2xl bg-[#1b2820] px-6 py-9 text-white sm:px-10 md:px-12 md:py-12">
              <div>
                <div className="flex items-center gap-2 text-xs font-medium text-[#c1cec1]">
                  <LockKeyhole size={14} aria-hidden="true" /> 仅自己可见
                </div>
                <h1 className="mt-5 text-4xl font-medium tracking-[-0.05em] sm:text-5xl">随笔</h1>
                <p className="mt-4 max-w-xl text-base leading-7 text-[#bdc9bd]">
                  不必完整，也无需解释。把那些还没有准备好公开的想法，先放在这里。
                </p>
                <div className="mt-8 flex flex-wrap items-center gap-4">
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedEntryId(null)
                      setView('timeline')
                    }}
                    className="inline-flex min-h-11 items-center gap-2 rounded-lg border-0 bg-[#dfff62] px-5 text-sm font-semibold text-[#17211c] transition-colors hover:bg-[#d4f54d]"
                  >
                    <Clock size={16} aria-hidden="true" />时间轴
                  </button>
                  <span className="text-xs text-[#aeb9ae]">随笔与全部公开文档混合排列</span>
                </div>
              </div>
            </section>

            <div className="mt-6 flex items-start gap-2 rounded-lg border border-[#dbe3d5] bg-[#f5f8ee] p-4 text-sm leading-6 text-[#59664f]">
              <ShieldCheck className="mt-1 shrink-0" size={16} aria-hidden="true" />
              随笔以密文保存，输入主人密码后在当前浏览器解密显示；桌面端打开含图片的随笔时才按需下载并解密对应图片，手机端不加载私人图片。
            </div>

            <section className="mt-12" aria-labelledby="journal-heading">
              <div className="flex items-end justify-between border-b border-[#d8dfd7] pb-5">
                <div>
                  <p className="section-kicker">PRIVATE JOURNAL</p>
                  <h2 id="journal-heading" className="mt-2 text-2xl font-semibold tracking-[-0.035em]">最近的思考</h2>
                </div>
                <span className="text-sm text-[#6e7a70]">{entries.length} 条</span>
              </div>

              <div className="border-b border-[#dfe4de]">
                {entries.map((entry) => {
                  const plainText = getJournalPlainText(entry)
                  const characters = Array.from(plainText)
                  const isLong = isLongEntry(entry)

                  return (
                    <article key={entry.id} className="timeline-row">
                      <div className="pt-1 text-xs leading-5 text-[#768078]">
                        <time className="block">{entry.createdAt}</time>
                        <span className="mt-2 block text-[#8a938c]">{entry.mood}</span>
                      </div>
                      <div className="min-w-0">
                        <h3 className="text-xl font-semibold leading-7 tracking-[-0.025em] text-[#223027]">
                          {isLong ? (
                            <button
                              type="button"
                              className="inline-flex min-h-11 items-center gap-2 text-left transition-colors duration-200 hover:text-[#5a7046]"
                              onClick={() => setSelectedEntryId(entry.id)}
                              aria-label={`阅读全文：${entry.title}`}
                            >
                              {entry.title}<ArrowRight className="shrink-0" size={17} aria-hidden="true" />
                            </button>
                          ) : entry.title}
                        </h3>
                        {isLong ? (
                          <>
                            <p className="mt-3 max-w-2xl text-[0.95rem] leading-7 text-[#59675d]">
                              {characters.slice(0, JOURNAL_PREVIEW_LENGTH).join('')}……
                            </p>
                            <button
                              type="button"
                              className="mt-3 inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-[#496634] transition-colors duration-200 hover:text-[#263a2d]"
                              onClick={() => setSelectedEntryId(entry.id)}
                            >
                              阅读全文<ArrowRight size={15} aria-hidden="true" />
                            </button>
                          </>
                        ) : (
                          <div className="mt-3">{renderFullContent(entry)}</div>
                        )}
                      </div>
                    </article>
                  )
                })}
                {entries.length === 0 && (
                  <div className="py-16 text-center text-[#6a766c]">
                    <FileText className="mx-auto mb-4" size={26} aria-hidden="true" />
                    这里还没有随笔。
                  </div>
                )}
              </div>
            </section>
          </>
        )}
      </main>
    </div>
  )
}
