import { useEffect, useState, type FormEvent } from 'react'
import { ArrowLeft, ArrowRight, LockKeyhole, ShieldCheck } from 'lucide-react'
import { Link, Navigate, useNavigate, useParams } from 'react-router'
import { MarkdownContent } from '@/components/markdown-content'
import { SiteFooter } from '@/components/site-footer'
import { SiteHeader } from '@/components/site-header'
import { LOCKED_DOCUMENT_PAYLOAD } from '@/data/encrypted-document'
import { publicDocuments } from '@/data/public-documents'
import { useMediaQuery } from '@/hooks/use-media-query'
import { loadDocumentMarkdown } from '@/lib/content-loader'
import { decryptWithPassword } from '@/lib/crypto'

export default function DocumentPage() {
  const { id } = useParams()
  const navigate = useNavigate()
  const isDesktop = useMediaQuery('(min-width: 768px)')
  const [password, setPassword] = useState('')
  const [decryptedBody, setDecryptedBody] = useState<string[]>([])
  const [markdown, setMarkdown] = useState('')
  const [loading, setLoading] = useState(false)
  const [loadError, setLoadError] = useState('')
  const [reloadToken, setReloadToken] = useState(0)
  const [error, setError] = useState('')
  const [pending, setPending] = useState(false)
  const document = publicDocuments.find((item) => item.id === id)
  const documentIndex = publicDocuments.findIndex((item) => item.id === id)
  const nextDocument = documentIndex >= 0 ? publicDocuments[(documentIndex + 1) % publicDocuments.length] : null

  useEffect(() => {
    setPassword('')
    setDecryptedBody([])
    setError('')
    setPending(false)
    setMarkdown('')
    setLoadError('')
    if (!document || document.locked) {
      setLoading(false)
      return
    }

    let active = true
    setLoading(true)
    loadDocumentMarkdown(document)
      .then((content) => {
        if (!active) return
        setMarkdown(content)
        setLoading(false)
      })
      .catch(() => {
        if (!active) return
        setLoadError('正文暂时无法加载，请重试。')
        setLoading(false)
      })
    return () => { active = false }
  }, [document, reloadToken])

  if (!document) return <Navigate to="/" replace />

  const locked = Boolean(document.locked && decryptedBody.length === 0)

  async function unlockDocument(event: FormEvent) {
    event.preventDefault()
    if (!password) {
      setError('请输入文档密码。')
      return
    }
    setPending(true)
    setError('')
    try {
      const plaintext = await decryptWithPassword(password, LOCKED_DOCUMENT_PAYLOAD)
      setDecryptedBody(JSON.parse(plaintext) as string[])
    } catch {
      setError('密码不正确，请重试。')
    } finally {
      setPending(false)
    }
  }

  return (
    <div className="min-h-[100dvh] bg-[#f8faf7] text-[#17211c]">
      <SiteHeader onOwnerEntry={() => navigate('/', { state: { ownerLogin: true } })} />
      <main>
        <div className="site-container py-8 md:py-12">
          <Link to="/documents" className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-[#5b695f] no-underline transition-colors hover:text-[#26392c]">
            <ArrowLeft size={16} aria-hidden="true" /> 返回文档列表
          </Link>
        </div>

        <article>
          <header className="border-y border-[#dfe4de] bg-white">
            <div className="site-container py-14 md:py-20">
              <div className="mx-auto max-w-4xl">
                <div className="flex flex-wrap items-center gap-3 text-xs font-semibold tracking-[0.06em] text-[#69756c]">
                  <span>{document.category}</span><span aria-hidden="true">·</span>
                  <time dateTime={document.isoDate}>{document.date}</time><span aria-hidden="true">·</span><span>{document.readTime}</span>
                  {document.locked && <span className="inline-flex items-center gap-1"><LockKeyhole size={13} aria-hidden="true" />加密文档</span>}
                </div>
                <h1 className="mt-7 max-w-3xl text-[clamp(2.25rem,5vw,4.6rem)] font-semibold leading-[1.13] tracking-[-0.055em] text-[#17211c]">{document.title}</h1>
                <p className="mt-7 max-w-2xl text-lg leading-8 text-[#647068]">{document.summary}</p>
              </div>
            </div>
          </header>

          <div className="site-container py-14 md:py-20">
            {locked ? (
              <section className="mx-auto max-w-xl rounded-xl border border-[#dfe4df] bg-[#f0f3ee] p-6 sm:p-9" aria-labelledby="locked-title">
                <LockKeyhole className="mb-5 text-[#405448]" size={25} aria-hidden="true" />
                <h2 id="locked-title" className="text-xl font-semibold text-[#213028]">这篇文档已加密</h2>
                <p className="mt-2 text-sm leading-6 text-[#657068]">正文以密文保存，输入独立访问密码后在当前浏览器解密。</p>
                <form className="mt-6 flex flex-col gap-3 sm:flex-row" onSubmit={unlockDocument}>
                  <input
                    aria-label="文档密码"
                    type="password"
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    className="h-12 min-w-0 flex-1 rounded-lg border border-[#cbd3cb] bg-white px-4 text-base outline-none transition focus:border-[#526b59] focus:ring-3 focus:ring-[#dfff62]"
                    placeholder="输入文档密码"
                  />
                  <button type="submit" className="button-primary shrink-0" disabled={pending}>{pending ? '解密中…' : '解锁阅读'}</button>
                </form>
                {error && <p role="alert" className="mt-3 text-sm text-[#a13932]">{error}</p>}
              </section>
            ) : (
              <div className="mx-auto max-w-[740px]">
                {document.cover && isDesktop && (
                  <img src={document.cover} alt="" className="mb-12 max-h-[620px] w-full rounded-[4px] object-cover" loading="eager" decoding="async" />
                )}
                {document.locked ? decryptedBody.map((paragraph, index) => (
                  <div className="article-section" key={index}><p>{paragraph}</p></div>
                )) : (
                  <>
                    {loading && <p className="text-base text-[#68736b]" role="status">正在读取正文…</p>}
                    {loadError && (
                      <div className="rounded-lg border border-[#e0d7c8] bg-[#faf6ed] p-5" role="alert">
                        <p className="text-[#76552d]">{loadError}</p>
                        <button type="button" className="button-secondary mt-4" onClick={() => setReloadToken((value) => value + 1)}>重新加载</button>
                      </div>
                    )}
                    {!loading && !loadError && markdown && <MarkdownContent markdown={markdown} />}
                  </>
                )}
                {document.locked && (
                  <div className="mt-9 flex items-center gap-2 rounded-lg bg-[#eef4e6] p-4 text-sm text-[#3f533f]">
                    <ShieldCheck size={17} aria-hidden="true" />已在本地解密，刷新页面后需重新输入密码。
                  </div>
                )}
              </div>
            )}
          </div>
        </article>

        {nextDocument && !locked && (
          <aside className="border-t border-[#dce2db] bg-white py-12" aria-label="继续阅读">
            <div className="site-container">
              <Link to={`/docs/${nextDocument.id}`} className="group mx-auto flex max-w-[740px] items-center justify-between gap-6 no-underline">
                <div>
                  <p className="text-xs font-semibold tracking-[0.08em] text-[#758078]">继续阅读</p>
                  <h2 className="mt-3 text-xl font-semibold tracking-[-0.025em] text-[#243229] transition-colors group-hover:text-[#5c763b] sm:text-2xl">{nextDocument.title}</h2>
                </div>
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-[#d3dbd2] text-[#34483a] transition-transform group-hover:translate-x-1"><ArrowRight size={18} aria-hidden="true" /></span>
              </Link>
            </div>
          </aside>
        )}
      </main>
      <SiteFooter />
    </div>
  )
}
