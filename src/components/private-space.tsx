import { lazy, Suspense, useEffect, useState } from 'react'
import { ArrowLeft, ArrowRight, FileText, LockKeyhole, LogOut, ShieldCheck } from 'lucide-react'
import type { JournalEntry, PrivateImagesState } from '@/types/content'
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

interface PrivateSpaceProps {
  entries: JournalEntry[]
  imageUrls: Record<string, string>
  imagesState: PrivateImagesState
  onPublic: () => void
  onLogout: () => void
  onRetryImages: () => void
}

export function PrivateSpace({ entries, imageUrls, imagesState, onPublic, onLogout, onRetryImages }: PrivateSpaceProps) {
  const [selectedEntryId, setSelectedEntryId] = useState<string | null>(null)
  const selectedEntry = entries.find((entry) => entry.id === selectedEntryId)
  const isDesktop = useMediaQuery('(min-width: 768px)')
  const imagesReady = imagesState === 'ready'

  useEffect(() => {
    window.scrollTo(0, 0)
  }, [selectedEntryId])

  function resolveImages(content: string) {
    return Object.entries(imageUrls).reduce((resolved, [source, url]) => resolved.replaceAll(source, url), content)
  }

  function renderFullContent(entry: JournalEntry) {
    return entry.format === 'markdown' ? (
      <div className="max-w-2xl text-[0.95rem] text-[#59675d]">
        <Suspense fallback={<p className="text-sm text-[#768078]">正在展开随笔…</p>}>
          <MarkdownContent markdown={imagesReady ? resolveImages(entry.content) : entry.content} images={imagesReady} />
        </Suspense>
      </div>
    ) : (
      <p className="max-w-2xl whitespace-pre-wrap text-[0.95rem] leading-7 text-[#59675d]">{entry.content}</p>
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
        {isDesktop && !imagesReady && (
          <div
            className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#dbe3d5] bg-[#f5f8ee] p-4 text-sm leading-6 text-[#59664f]"
            role="status"
          >
            <span>
              {imagesState === 'loading'
                ? '随笔已解密，可以阅读。私人图片的密文较大，正在后台下载并解密，期间不显示图片。'
                : '私人图片下载失败，不影响阅读随笔。'}
            </span>
            {imagesState === 'failed' && (
              <button type="button" className="button-secondary h-9 px-3" onClick={onRetryImages}>重试</button>
            )}
          </div>
        )}

        {selectedEntry ? (
          <article className="mx-auto max-w-3xl" aria-labelledby="journal-entry-heading">
            <button type="button" className="button-secondary px-4" onClick={() => setSelectedEntryId(null)}>
              <ArrowLeft size={15} aria-hidden="true" />返回随笔列表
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
              </div>
            </section>

            <div className="mt-6 flex items-start gap-2 rounded-lg border border-[#dbe3d5] bg-[#f5f8ee] p-4 text-sm leading-6 text-[#59664f]">
              <ShieldCheck className="mt-1 shrink-0" size={16} aria-hidden="true" />
              随笔以密文保存，输入主人密码后在当前浏览器解密显示；私人图片在解锁后才会解密显示。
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
                  const isLong = characters.length > JOURNAL_PREVIEW_LENGTH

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
