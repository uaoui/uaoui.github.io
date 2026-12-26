import { useEffect, useRef, useState } from 'react'
import { useLocation, useSearchParams } from 'react-router'
import '../App.css'
import { PublicHome } from '@/components/public-home'
import { PrivateSpace } from '@/components/private-space'
import { DocumentDialog, OwnerLoginDialog } from '@/components/dialogs'
import { publicDocuments } from '@/data/public-documents'
import { OWNER_JOURNAL_PAYLOAD } from '@/data/encrypted'
import { decryptBytesWithKey, decryptWithKey, deriveKey } from '@/lib/crypto'
import type { EncryptedAsset, JournalEntry, PrivateImagesState, PublicDocument } from '@/types/content'

const PRIVATE_IMAGES_URL = '/private-assets/manifest.json'
const PRIVATE_IMAGES_ATTEMPTS = 3
const PRIVATE_IMAGES_RETRY_DELAY_MS = 2000

function delay(ms: number, signal: AbortSignal) {
  return new Promise<void>((resolve) => {
    if (signal.aborted) {
      resolve()
      return
    }
    const timer = window.setTimeout(() => {
      signal.removeEventListener('abort', onAbort)
      resolve()
    }, ms)
    const onAbort = () => {
      window.clearTimeout(timer)
      resolve()
    }
    signal.addEventListener('abort', onAbort, { once: true })
  })
}

export default function Home() {
  const [searchParams] = useSearchParams()
  const location = useLocation()
  const section = searchParams.get('section')
  const [view, setView] = useState<'public' | 'private'>('public')
  const [ownerKey, setOwnerKey] = useState<CryptoKey | null>(null)
  const [entries, setEntries] = useState<JournalEntry[]>([])
  const [privateImageUrls, setPrivateImageUrls] = useState<Record<string, string>>({})
  const [privateImagesState, setPrivateImagesState] = useState<PrivateImagesState>('loading')
  const imageRequest = useRef<AbortController | null>(null)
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

  useEffect(() => () => imageRequest.current?.abort(), [])

  async function loadPrivateImages(key: CryptoKey) {
    imageRequest.current?.abort()
    const request = new AbortController()
    imageRequest.current = request
    setPrivateImagesState('loading')

    let payloads: Record<string, EncryptedAsset> | null = null
    for (let attempt = 1; attempt <= PRIVATE_IMAGES_ATTEMPTS && !payloads; attempt += 1) {
      try {
        const response = await fetch(PRIVATE_IMAGES_URL, { signal: request.signal })
        if (!response.ok) throw new Error(`HTTP ${response.status}`)
        payloads = await response.json()
      } catch {
        if (request.signal.aborted) return
        if (attempt < PRIVATE_IMAGES_ATTEMPTS) await delay(PRIVATE_IMAGES_RETRY_DELAY_MS * attempt, request.signal)
        if (request.signal.aborted) return
      }
    }
    if (!payloads) {
      setPrivateImagesState('failed')
      return
    }

    try {
      const imageEntries = await Promise.all(Object.entries(payloads).map(async ([source, asset]) => {
        const bytes = await decryptBytesWithKey(key, asset.payload)
        return [source, URL.createObjectURL(new Blob([bytes], { type: asset.mime }))] as const
      }))
      const imageUrls = Object.fromEntries(imageEntries)
      if (request.signal.aborted) {
        Object.values(imageUrls).forEach((url) => URL.revokeObjectURL(url))
        return
      }
      setPrivateImageUrls(imageUrls)
      setPrivateImagesState('ready')
    } catch {
      if (!request.signal.aborted) setPrivateImagesState('failed')
    }
  }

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
    void loadPrivateImages(key)
  }

  function logout() {
    imageRequest.current?.abort()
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
          imagesState={privateImagesState}
          onPublic={() => setView('public')}
          onLogout={logout}
          onRetryImages={() => void loadPrivateImages(ownerKey)}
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
