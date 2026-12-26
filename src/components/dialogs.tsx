import { useEffect, useState, type FormEvent } from 'react'
import { ArrowRight, KeyRound, LockKeyhole, ShieldCheck } from 'lucide-react'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { decryptWithPassword } from '@/lib/crypto'
import { LOCKED_DOCUMENT_PAYLOAD } from '@/data/encrypted-document'
import type { PublicDocument } from '@/types/content'

interface OwnerLoginDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  onUnlock: (password: string) => Promise<void>
}

export function OwnerLoginDialog({ open, onOpenChange, onUnlock }: OwnerLoginDialogProps) {
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [pending, setPending] = useState(false)

  useEffect(() => {
    if (!open) {
      setPassword('')
      setError('')
      setPending(false)
    }
  }, [open])

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    if (!password) {
      setError('请输入主人密码。')
      return
    }
    setPending(true)
    setError('')
    try {
      await onUnlock(password)
      onOpenChange(false)
    } catch (error) {
      setError(error instanceof Error ? error.message : '密码不正确，或本地随笔数据已损坏。')
    } finally {
      setPending(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="overflow-hidden border-[#dce1dc] bg-[#f8faf7] p-0 sm:max-w-md">
        <div className="h-1 bg-[#dfff62]" />
        <div className="p-7 sm:p-9">
          <div className="mb-7 flex h-11 w-11 items-center justify-center rounded-full bg-[#e8ede7] text-[#213229]">
            <KeyRound size={20} aria-hidden="true" />
          </div>
          <DialogHeader>
            <DialogTitle className="text-2xl tracking-[-0.03em] text-[#17211c]">验证身份</DialogTitle>
            <DialogDescription className="pt-2 text-left leading-6 text-[#5f6962]">
              密码仅用于在本机派生解密密钥，不会被上传或保存。
            </DialogDescription>
          </DialogHeader>
          <form className="mt-7 space-y-4" onSubmit={handleSubmit}>
            <label className="block text-sm font-medium text-[#26332c]" htmlFor="owner-password">
              主人密码
            </label>
            <input
              id="owner-password"
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              className="h-12 w-full rounded-lg border border-[#cfd6cf] bg-white px-4 text-base text-[#17211c] outline-none transition focus:border-[#526b59] focus:ring-3 focus:ring-[#dfff62]"
              placeholder="输入密码以解密"
              autoFocus
            />
            {error && <p role="alert" className="text-sm text-[#a13932]">{error}</p>}
            <button type="submit" className="button-primary w-full" disabled={pending}>
              {pending ? '正在解密…' : '验证并进入'}
              {!pending && <ArrowRight size={17} aria-hidden="true" />}
            </button>
          </form>
          <div className="mt-6 rounded-lg bg-[#edf1eb] p-4 text-xs leading-5 text-[#59645c]">
            密码只在本机用于派生解密密钥，不会上传或保存。
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}

interface DocumentDialogProps {
  document: PublicDocument | null
  onClose: () => void
}

export function DocumentDialog({ document, onClose }: DocumentDialogProps) {
  const [password, setPassword] = useState('')
  const [paragraphs, setParagraphs] = useState<string[]>([])
  const [error, setError] = useState('')
  const [pending, setPending] = useState(false)

  useEffect(() => {
    setPassword('')
    setParagraphs(document?.body ?? [])
    setError('')
    setPending(false)
  }, [document])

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
      setParagraphs(JSON.parse(plaintext) as string[])
    } catch {
      setError('密码不正确，请重试。')
    } finally {
      setPending(false)
    }
  }

  const locked = Boolean(document?.locked && paragraphs.length === 0)

  return (
    <Dialog open={Boolean(document)} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[88dvh] overflow-y-auto border-[#dfe4df] bg-[#fbfcfa] p-0 sm:max-w-3xl">
        {document && (
          <article className="px-6 py-10 sm:px-12 sm:py-12">
            <div className="mb-5 flex flex-wrap items-center gap-3 pr-8 text-xs font-semibold tracking-[0.08em] text-[#647068]">
              <span>{document.category}</span>
              <span aria-hidden="true">·</span>
              <span>{document.date}</span>
              <span aria-hidden="true">·</span>
              <span>{document.readTime}</span>
            </div>
            <DialogHeader>
              <DialogTitle className="max-w-2xl text-left text-3xl leading-[1.25] tracking-[-0.04em] text-[#17211c] sm:text-4xl">
                {document.title}
              </DialogTitle>
              <DialogDescription className="max-w-2xl pt-3 text-left text-base leading-7 text-[#667169]">
                {document.summary}
              </DialogDescription>
            </DialogHeader>

            {locked ? (
              <div className="mt-10 rounded-xl border border-[#dfe4df] bg-[#f0f3ee] p-6 sm:p-8">
                <LockKeyhole className="mb-5 text-[#405448]" size={25} aria-hidden="true" />
                <h3 className="text-lg font-semibold text-[#213028]">这篇文档已加密</h3>
                <p className="mt-2 text-sm leading-6 text-[#657068]">
                  密文可以被公开存储，但只有正确密码才能还原正文。
                </p>
                <form className="mt-6 flex flex-col gap-3 sm:flex-row" onSubmit={unlockDocument}>
                  <input
                    aria-label="文档密码"
                    type="password"
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    className="h-12 min-w-0 flex-1 rounded-lg border border-[#cbd3cb] bg-white px-4 text-base outline-none transition focus:border-[#526b59] focus:ring-3 focus:ring-[#dfff62]"
                    placeholder="输入文档密码"
                  />
                  <button type="submit" className="button-primary shrink-0" disabled={pending}>
                    {pending ? '解密中…' : '解锁阅读'}
                  </button>
                </form>
                {error && <p role="alert" className="mt-3 text-sm text-[#a13932]">{error}</p>}
              </div>
            ) : (
              <div className="article-body mt-9 border-t border-[#dfe4df] pt-8">
                {paragraphs.map((paragraph, index) => (
                  <p key={`${document.id}-${index}`}>{paragraph}</p>
                ))}
                {document.locked && (
                  <div className="mt-9 flex items-center gap-2 rounded-lg bg-[#eef4e6] p-4 text-sm text-[#3f533f]">
                    <ShieldCheck size={17} aria-hidden="true" />
                    已在本地解密，关闭页面后需重新输入密码。
                  </div>
                )}
              </div>
            )}
          </article>
        )}
      </DialogContent>
    </Dialog>
  )
}

interface DesignDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
}

export function DesignDialog({ open, onOpenChange }: DesignDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[88dvh] overflow-y-auto border-[#dfe4df] bg-[#fbfcfa] sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle className="text-2xl tracking-[-0.03em] text-[#17211c]">从 Demo 到正式上线</DialogTitle>
          <DialogDescription className="pt-2 text-left leading-6 text-[#657068]">
            一个公开橱窗，一个私人空间；安全边界放在数据层，而不是只隐藏入口。
          </DialogDescription>
        </DialogHeader>
        <div className="mt-3 grid gap-3 sm:grid-cols-3">
          {[
            ['访客', '浏览公开主页、筛选文档；加密文档需要独立密码。'],
            ['主人', '通过唯一账号识别身份，进入私密随笔，不依赖设备或 IP。'],
            ['发布', '公开仓库只放构建结果，私密原文保留在私有仓库或后端。'],
          ].map(([title, description], index) => (
            <section key={title} className="rounded-xl bg-[#eef2ec] p-5">
              <span className="text-xs font-semibold text-[#66736a]">0{index + 1}</span>
              <h3 className="mt-4 font-semibold text-[#203027]">{title}</h3>
              <p className="mt-2 text-sm leading-6 text-[#5e6b61]">{description}</p>
            </section>
          ))}
        </div>
        <div className="mt-4 rounded-xl border border-[#e1e5df] p-5 text-sm leading-7 text-[#566159]">
          <strong className="text-[#25352b]">需要特别注意：</strong>
          普通 GitHub Pages 是公开静态托管，即使源码仓库设为私有，发布后的网页仍可能公开访问。因此私密随笔正式版应放在带鉴权的后端，并由服务端只保存浏览器加密后的密文；纯静态加密适合“知道密码即可阅读”的文档，但不能阻止别人下载密文并离线尝试密码。
        </div>
      </DialogContent>
    </Dialog>
  )
}
