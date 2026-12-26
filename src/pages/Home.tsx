import { useEffect, useState } from 'react'
import { useLocation, useSearchParams } from 'react-router'
import '../App.css'
import { PublicHome } from '@/components/public-home'
import { PrivateSpace } from '@/components/private-space'
import { DocumentDialog, OwnerLoginDialog } from '@/components/dialogs'
import { publicDocuments } from '@/data/public-documents'
import { OWNER_JOURNAL_PAYLOAD } from '@/data/encrypted'
import { decryptBytesWithKey, decryptWithKey, deriveKey } from '@/lib/crypto'
import type { EncryptedAsset, JournalEntry, PublicDocument } from '@/types/content'

export default function Home() {
  const [searchParams] = useSearchParams()
  const location = useLocation()
  const section = searchParams.get('section')
  const [view, setView] = useState<'public' | 'private'>('public')
  const [ownerKey, setOwnerKey] = useState<CryptoKey | null>(null)
  const [entries, setEntries] = useState<JournalEntry[]>([])
  const [privateImageUrls, setPrivateImageUrls] = useState<Record<string, string>>({})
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
    const key = await deriveKey(password, OWNER_JOURNAL_PAYLOAD.salt)
    const plaintext = await decryptWithKey(key, OWNER_JOURNAL_PAYLOAD)
    const decryptedEntries = JSON.parse(plaintext) as JournalEntry[]
    if (!Array.isArray(decryptedEntries)) throw new Error('随笔数据格式不正确')
    const manifestResponse = await fetch('/private-assets/manifest.json')
    if (!manifestResponse.ok) throw new Error('私人图片密文暂时无法读取')
    const privateImagePayloads = await manifestResponse.json() as Record<string, EncryptedAsset>
    const imageEntries = await Promise.all(Object.entries(privateImagePayloads).map(async ([source, asset]) => {
      const bytes = await decryptBytesWithKey(key, asset.payload)
      return [source, URL.createObjectURL(new Blob([bytes], { type: asset.mime }))] as const
    }))
    setPrivateImageUrls(Object.fromEntries(imageEntries))
    setOwnerKey(key)
    setEntries(decryptedEntries)
    setView('private')
  }

  function logout() {
    Object.values(privateImageUrls).forEach((url) => URL.revokeObjectURL(url))
    setPrivateImageUrls({})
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
          imageUrls={privateImageUrls}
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
