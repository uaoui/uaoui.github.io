import { useEffect, useState } from 'react'
import { useLocation, useSearchParams } from 'react-router'
import '../App.css'
import { PublicHome } from '@/components/public-home'
import { PrivateSpace } from '@/components/private-space'
import { DocumentDialog, OwnerLoginDialog } from '@/components/dialogs'
import { publicDocuments } from '@/data/public-documents'
import { OWNER_JOURNAL_PAYLOAD } from '@/data/encrypted'
import { decryptWithKey, deriveKey } from '@/lib/crypto'
import { useMediaQuery } from '@/hooks/use-media-query'
import { usePrivateImages } from '@/hooks/use-private-images'
import type { JournalEntry, PublicDocument } from '@/types/content'

export default function Home() {
  const [searchParams] = useSearchParams()
  const location = useLocation()
  const section = searchParams.get('section')
  const [view, setView] = useState<'public' | 'private'>('public')
  const [ownerKey, setOwnerKey] = useState<CryptoKey | null>(null)
  const [entries, setEntries] = useState<JournalEntry[]>([])
  const isDesktop = useMediaQuery('(min-width: 768px)')
  const privateImages = usePrivateImages(ownerKey, isDesktop && view === 'private')
  const [loginOpen, setLoginOpen] = useState(() => Boolean((location.state as { ownerLogin?: boolean } | null)?.ownerLogin))
  const [selectedDocument, setSelectedDocument] = useState<PublicDocument | null>(null)

  useEffect(() => {
    if (view === 'private') {
      window.scrollTo(0, 0)
      return
    }
    const frame = window.requestAnimationFrame(() => {
      if (section) {
        document.getElementById(section)?.scrollIntoView({ block: 'start' })
      } else {
        window.scrollTo(0, 0)
      }
    })
    return () => window.cancelAnimationFrame(frame)
  }, [view, section])

  async function unlockOwner(password: string) {
    if (!OWNER_JOURNAL_PAYLOAD.salt) throw new Error('缺少主人密钥盐值')
    if (!window.crypto?.subtle) throw new Error('当前页面不是 HTTPS 安全环境，浏览器无法解密，请改用 https:// 地址打开。')
    const key = await deriveKey(password, OWNER_JOURNAL_PAYLOAD.salt)
    let plaintext: string
    try {
      plaintext = await decryptWithKey(key, OWNER_JOURNAL_PAYLOAD)
    } catch {
      throw new Error('密码不正确。')
    }
    let decryptedEntries: JournalEntry[]
    try {
      decryptedEntries = JSON.parse(plaintext) as JournalEntry[]
    } catch {
      throw new Error('本地随笔数据已损坏。')
    }
    if (!Array.isArray(decryptedEntries)) throw new Error('随笔数据格式不正确')
    setOwnerKey(key)
    setEntries(decryptedEntries)
    setView('private')
  }

  function logout() {
    setOwnerKey(null)
    setEntries([])
    setSelectedDocument(null)
    setView('public')
  }

  return (
    <>
      {view === 'private' && ownerKey ? (
        <PrivateSpace
          entries={entries}
          imageUrls={privateImages.imageUrls}
          failedImages={privateImages.failedImages}
          onLoadImages={privateImages.loadImages}
          onPublic={() => setView('public')}
          onLogout={logout}
        />
      ) : (
        <PublicHome
          documents={publicDocuments}
          isOwner={Boolean(ownerKey)}
          onOpenDocument={setSelectedDocument}
          onOwnerEntry={() => setLoginOpen(true)}
          onOpenPrivate={() => setView('private')}
        />
      )}

      <OwnerLoginDialog open={loginOpen} onOpenChange={setLoginOpen} onUnlock={unlockOwner} />
      <DocumentDialog document={selectedDocument} onClose={() => setSelectedDocument(null)} />
    </>
  )
}
