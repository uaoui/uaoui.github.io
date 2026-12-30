import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { Check, ChevronDown, LoaderCircle, Pencil, Plus, Settings2, X } from 'lucide-react'
import type { DocumentsResponse, ManagedDocument, PairResponse } from '@/lib/sync-protocol'
import './document-tags-manager.css'

async function request<T>(path: string, token = '', init: RequestInit = {}): Promise<T> {
  const headers: Record<string, string> = { accept: 'application/json' }
  if (init.body) headers['content-type'] = 'application/json'
  if (token) headers.authorization = `Bearer ${token}`
  const response = await fetch(path, { ...init, headers })
  const data = await response.json().catch(() => ({})) as { error?: string }
  if (!response.ok) throw new Error(data.error || `HTTP ${response.status}`)
  return data as T
}

function parseTags(value: string): string[] {
  return [...new Set(value.split(/[,，\s#]+/).map((tag) => tag.trim()).filter(Boolean))].slice(0, 12)
}

export function DocumentTagsManager() {
  const [localService, setLocalService] = useState(false)
  const [open, setOpen] = useState(false)
  const [token, setToken] = useState(() => localStorage.getItem('mori.sync.token') ?? '')
  const [pairCode, setPairCode] = useState('')
  const [documents, setDocuments] = useState<ManagedDocument[]>([])
  const [loading, setLoading] = useState(false)
  const [pairing, setPairing] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [editingId, setEditingId] = useState<string | null>(null)
  const [draft, setDraft] = useState('')
  const [savingId, setSavingId] = useState<string | null>(null)

  useEffect(() => {
    let active = true
    request<{ ok?: boolean }>('/api/health')
      .then((health) => { if (active) setLocalService(Boolean(health.ok)) })
      .catch(() => { if (active) setLocalService(false) })
    return () => { active = false }
  }, [])

  const loadDocuments = useCallback(async () => {
    if (!token) return
    setLoading(true)
    setError('')
    try {
      const result = await request<DocumentsResponse>('/api/documents', token)
      setDocuments(result.documents)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : '文档列表读取失败')
    } finally {
      setLoading(false)
    }
  }, [token])

  useEffect(() => {
    if (open && token) void loadDocuments()
  }, [open, token, loadDocuments])

  async function pair(event: FormEvent) {
    event.preventDefault()
    if (!/^\d{6}$/.test(pairCode)) {
      setError('请输入电脑终端显示的 6 位配对码')
      return
    }
    setPairing(true)
    setError('')
    try {
      const result = await request<PairResponse>('/api/pair', '', {
        method: 'POST',
        body: JSON.stringify({ code: pairCode, device: { name: 'Web 标签管理', platform: 'web' } }),
      })
      localStorage.setItem('mori.sync.token', result.token)
      localStorage.setItem('mori.sync.deviceId', result.device.id)
      setToken(result.token)
      setNotice('电脑配对成功')
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : '配对失败')
    } finally {
      setPairing(false)
    }
  }

  function beginEdit(document: ManagedDocument) {
    setEditingId(document.documentId)
    setDraft(document.tags.join(', '))
    setNotice('')
    setError('')
  }

  async function saveTags(document: ManagedDocument) {
    setSavingId(document.documentId)
    setError('')
    try {
      const result = await request<{ document: ManagedDocument }>(`/api/documents/${encodeURIComponent(document.documentId)}/tags`, token, {
        method: 'PATCH',
        body: JSON.stringify({ tags: parseTags(draft) }),
      })
      setDocuments((items) => items.map((item) => item.documentId === document.documentId ? result.document : item))
      setEditingId(null)
      setNotice('标签已保存到电脑，无需同步，也不会自动部署')
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : '标签保存失败')
    } finally {
      setSavingId(null)
    }
  }

  if (!localService) return null

  return (
    <section className="tag-manager" aria-label="电脑端文档标签管理">
      <button type="button" className="tag-manager-toggle" aria-expanded={open} onClick={() => setOpen((value) => !value)}>
        <span><Settings2 size={16} aria-hidden="true" />电脑端标签管理</span>
        <span className="tag-manager-local">本地服务</span>
        <ChevronDown size={16} className={open ? 'is-open' : ''} aria-hidden="true" />
      </button>

      {open && (
        <div className="tag-manager-body">
          <p className="tag-manager-intro">这里的标签只保存在电脑端。手机之后同步标题或正文时，会保留你在这里设置的标签。</p>
          {!token ? (
            <form className="tag-manager-pair" onSubmit={pair}>
              <label htmlFor="tag-manager-code">首次使用，输入电脑终端的 6 位配对码</label>
              <div>
                <input id="tag-manager-code" value={pairCode} onChange={(event) => setPairCode(event.target.value.replace(/\D/g, '').slice(0, 6))} inputMode="numeric" placeholder="000000" maxLength={6} />
                <button type="submit" disabled={pairing}>{pairing ? '配对中…' : '配对电脑'}</button>
              </div>
            </form>
          ) : loading ? (
            <p className="tag-manager-status"><LoaderCircle size={15} className="tag-manager-spin" aria-hidden="true" />正在读取同步文档…</p>
          ) : documents.length === 0 ? (
            <div className="tag-manager-empty">还没有带文档 ID 的 APP 同步文档。先在森记里新建并同步一篇。</div>
          ) : (
            <ul className="tag-manager-list">
              {documents.map((document) => (
                <li key={document.documentId}>
                  <div className="tag-manager-doc-head">
                    <div><h2>{document.title}</h2><code>ID · {document.documentId.slice(0, 8)}</code></div>
                    {editingId !== document.documentId && <button type="button" onClick={() => beginEdit(document)}><Pencil size={13} aria-hidden="true" />调整标签</button>}
                  </div>
                  {editingId === document.documentId ? (
                    <div className="tag-manager-editor">
                      <label htmlFor={`tags-${document.documentId}`}>用逗号或空格分隔，最多 12 个</label>
                      <input id={`tags-${document.documentId}`} value={draft} onChange={(event) => setDraft(event.target.value)} placeholder="例如：阅读, 灵感, 待整理" autoFocus />
                      <div>
                        <button type="button" className="tag-manager-cancel" onClick={() => setEditingId(null)}><X size={14} aria-hidden="true" />取消</button>
                        <button type="button" className="tag-manager-save" disabled={savingId === document.documentId} onClick={() => void saveTags(document)}>
                          {savingId === document.documentId ? <LoaderCircle size={14} className="tag-manager-spin" aria-hidden="true" /> : <Check size={14} aria-hidden="true" />}保存到电脑
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="tag-manager-tags">
                      {document.tags.length ? document.tags.map((tag) => <span key={tag}>#{tag}</span>) : <span className="tag-manager-none"><Plus size={12} aria-hidden="true" />还没有标签</span>}
                    </div>
                  )}
                </li>
              ))}
            </ul>
          )}
          {error && <p className="tag-manager-error" role="alert">{error}</p>}
          {notice && <p className="tag-manager-notice" role="status">{notice}</p>}
        </div>
      )}
    </section>
  )
}
