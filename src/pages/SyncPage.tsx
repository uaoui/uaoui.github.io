import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { ArrowLeft, Check, ChevronDown, Laptop, LoaderCircle, Pencil, Plus, RotateCw, Smartphone, Trash2, Wifi, WifiOff, X } from 'lucide-react'
import { Link } from 'react-router'
import {
  SYNC_TARGETS,
  type PairResponse,
  type ServerInfo,
  type SyncItem,
  type SyncPhase,
  type SyncProgressEvent,
  type SyncResponse,
  type SyncTarget,
} from '@/lib/sync-protocol'
import './sync-page.css'

type Mode = 'checking' | 'lan' | 'remote'
type HistoryEntry = { at: string; text: string; ok: boolean }

const phasePercent: Record<SyncPhase, number> = {
  queued: 2,
  received: 12,
  writing: 45,
  committing: 72,
  pushing: 88,
  done: 100,
  error: 100,
}

function readJson<T>(key: string, fallback: T): T {
  try {
    const value = JSON.parse(localStorage.getItem(key) ?? 'null') as T | null
    return value ?? fallback
  } catch {
    return fallback
  }
}

function uid(): string {
  return typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(16).slice(2)}`
}

function errorMessage(error: unknown): string {
  if (error instanceof DOMException && error.name === 'AbortError') return '请求超时'
  return error instanceof Error ? error.message : String(error)
}

function detectDevice(): { name: string; platform: string } {
  const ua = navigator.userAgent
  if (/iPhone/.test(ua)) return { name: 'iPhone', platform: 'ios' }
  if (/iPad/.test(ua)) return { name: 'iPad', platform: 'ipados' }
  if (/Android/.test(ua)) return { name: 'Android 手机', platform: 'android' }
  return { name: '浏览器', platform: 'web' }
}

async function request<T>(path: string, token = '', init: RequestInit = {}, timeout = 9000): Promise<T> {
  const controller = new AbortController()
  const timer = window.setTimeout(() => controller.abort(), timeout)
  try {
    const headers: Record<string, string> = { accept: 'application/json' }
    if (init.body) headers['content-type'] = 'application/json'
    if (token) headers.authorization = `Bearer ${token}`
    const response = await fetch(path, { ...init, headers, signal: controller.signal })
    const data = await response.json().catch(() => ({})) as Record<string, unknown>
    if (!response.ok) throw new Error((data.error as string) || `HTTP ${response.status}`)
    return data as T
  } finally {
    window.clearTimeout(timer)
  }
}

function formatTime(value: string): string {
  return new Date(value).toLocaleString('zh-CN', { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' })
}

export default function SyncPage() {
  const [mode, setMode] = useState<Mode>('checking')
  const [online, setOnline] = useState(false)
  const [server, setServer] = useState<ServerInfo | null>(null)
  const [token, setToken] = useState(() => localStorage.getItem('mori.sync.token') ?? '')
  const [deviceId, setDeviceId] = useState(() => localStorage.getItem('mori.sync.deviceId') ?? '')
  const [code, setCode] = useState('')
  const [pairing, setPairing] = useState(false)
  const [pairError, setPairError] = useState('')
  const [queue, setQueue] = useState<SyncItem[]>(() => readJson<SyncItem[]>('mori.sync.queue', []))
  const [syncing, setSyncing] = useState(false)
  const [deploying, setDeploying] = useState(false)
  const [progress, setProgress] = useState(0)
  const [phaseText, setPhaseText] = useState('')
  const [history, setHistory] = useState<HistoryEntry[]>(() => readJson<HistoryEntry[]>('mori.sync.history', []))
  const [toast, setToast] = useState('')
  const [manualServer, setManualServer] = useState(() => localStorage.getItem('mori.sync.server') ?? '')
  const [manualCode, setManualCode] = useState('')
  const [editingId, setEditingId] = useState<string | null>(null)
  const [showAdvanced, setShowAdvanced] = useState(false)
  const [title, setTitle] = useState('')
  const [content, setContent] = useState('')
  const [tags, setTags] = useState('')
  const [target, setTarget] = useState<SyncTarget>('note')
  const toastTimer = useRef<number | undefined>(undefined)
  const progressTimer = useRef<number | undefined>(undefined)
  const deviceName = useMemo(() => detectDevice().name, [])
  const paired = Boolean(token)

  function notify(text: string) {
    window.clearTimeout(toastTimer.current)
    setToast(text)
    toastTimer.current = window.setTimeout(() => setToast(''), 3200)
  }

  useEffect(() => {
    try {
      if (token) localStorage.setItem('mori.sync.token', token)
      else localStorage.removeItem('mori.sync.token')
      if (deviceId) localStorage.setItem('mori.sync.deviceId', deviceId)
      else localStorage.removeItem('mori.sync.deviceId')
      localStorage.setItem('mori.sync.queue', JSON.stringify(queue))
      localStorage.setItem('mori.sync.history', JSON.stringify(history.slice(0, 8)))
      if (manualServer) localStorage.setItem('mori.sync.server', manualServer)
    } catch {
      // The queue remains usable in memory when storage is unavailable.
    }
  }, [token, deviceId, queue, history, manualServer])

  useEffect(() => {
    let active = true
    async function boot() {
      try {
        const health = await request<{ ok?: boolean }>('/api/health', '', {}, 3000)
        if (!health.ok) throw new Error('未检测到同步服务')
      } catch {
        if (active) setMode('remote')
        return
      }
      if (!active) return
      setMode('lan')
      try {
        const info = await request<ServerInfo>('/api/info', '', {}, 5000)
        if (!active) return
        setServer(info)
        setOnline(true)
        const queryCode = new URLSearchParams(window.location.search).get('code')
        if (queryCode) {
          setCode(queryCode)
          if (!token) {
            setPairing(true)
            const result = await request<PairResponse>('/api/pair', '', {
              method: 'POST',
              body: JSON.stringify({ code: queryCode, device: detectDevice() }),
            })
            if (!active) return
            setToken(result.token)
            setDeviceId(result.device.id)
            setServer(result.server)
            notify('配对成功，可以同步了')
          }
        }
      } catch (error) {
        if (!active) return
        setPairError(errorMessage(error))
        setOnline(false)
      } finally {
        if (active) setPairing(false)
      }
    }
    void boot()
    return () => { active = false }
    // Boot uses the persisted token captured on the first render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    if (mode !== 'lan') return
    let active = true
    async function checkHealth() {
      try {
        await request('/api/health', '', {}, 4000)
        if (!active) return
        if (!online) {
          const info = await request<ServerInfo>('/api/info', '', {}, 5000)
          if (active) setServer(info)
        }
        if (active) setOnline(true)
      } catch {
        if (active) setOnline(false)
      }
    }
    const timer = window.setInterval(() => void checkHealth(), 15_000)
    return () => {
      active = false
      window.clearInterval(timer)
    }
  }, [mode, online])

  useEffect(() => {
    if (!token || mode !== 'lan') return
    const events = new EventSource(`/api/events?token=${encodeURIComponent(token)}`)
    events.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data) as SyncProgressEvent
        setPhaseText(data.message)
        const next = phasePercent[data.phase] ?? 0
        setProgress((current) => Math.max(current, next))
      } catch {
        // Ignore malformed server-sent frames.
      }
    }
    return () => events.close()
  }, [token, mode])

  useEffect(() => () => {
    window.clearTimeout(toastTimer.current)
    window.clearTimeout(progressTimer.current)
  }, [])

  function resetComposer() {
    setTitle('')
    setContent('')
    setTags('')
    setTarget('note')
    setEditingId(null)
  }

  function saveDraft(event: FormEvent) {
    event.preventDefault()
    const nextTitle = title.trim() || '无标题笔记'
    const nextContent = content.trim()
    if (!nextContent && !title.trim()) {
      notify('先写点内容再保存')
      return
    }
    const nextTags = tags.split(/[,，\s#]+/).map((tag) => tag.trim()).filter(Boolean).slice(0, 12)
    const now = new Date().toISOString()
    if (editingId) {
      setQueue((items) => items.map((item) => item.id === editingId ? {
        ...item,
        title: nextTitle,
        content: nextContent,
        tags: nextTags,
        target,
        updatedAt: now,
      } : item))
      notify('已更新待同步内容')
    } else {
      setQueue((items) => [{
        id: uid(),
        title: nextTitle,
        content: nextContent,
        tags: nextTags,
        target,
        createdAt: now,
        updatedAt: now,
      }, ...items])
      notify('已加入待同步')
    }
    resetComposer()
  }

  function editDraft(item: SyncItem) {
    setEditingId(item.id)
    setTitle(item.title)
    setContent(item.content)
    setTags(item.tags.join(', '))
    setTarget(item.target)
    document.getElementById('sync-composer')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  function removeDraft(id: string) {
    setQueue((items) => items.filter((item) => item.id !== id))
    if (editingId === id) resetComposer()
  }

  function clearQueue() {
    setQueue([])
    resetComposer()
    notify('已清空待同步列表')
  }

  async function pair(event?: FormEvent) {
    event?.preventDefault()
    const trimmed = code.trim()
    if (!/^\d{6}$/.test(trimmed)) {
      setPairError('请输入 6 位数字配对码')
      return
    }
    setPairing(true)
    setPairError('')
    try {
      const result = await request<PairResponse>('/api/pair', '', {
        method: 'POST',
        body: JSON.stringify({ code: trimmed, device: detectDevice() }),
      })
      setToken(result.token)
      setDeviceId(result.device.id)
      setServer(result.server)
      setOnline(true)
      notify('配对成功，可以同步了')
    } catch (error) {
      setPairError(errorMessage(error))
    } finally {
      setPairing(false)
    }
  }

  async function syncNow() {
    if (syncing) return
    if (!online) {
      notify('电脑离线，请确认同步服务正在运行')
      return
    }
    if (!paired) {
      notify('请先输入配对码')
      return
    }
    setSyncing(true)
    setProgress(3)
    setPhaseText('正在连接电脑…')
    try {
      const result = await request<SyncResponse>('/api/sync', token, {
        method: 'POST',
        body: JSON.stringify({ deviceId, clientTime: new Date().toISOString(), items: queue }),
      }, 120_000)
      const written = result.files.filter((file) => ['created', 'updated', 'conflict'].includes(file.status)).length
      const rejected = result.files.filter((file) => file.status === 'rejected')
      const byId = new Map(result.files.map((file) => [file.documentId, file]))
      setQueue((items) => items.filter((item) => byId.get(item.id)?.status === 'rejected'))
      setProgress(100)
      const hasPrivateOnly = written > 0 && result.files.every((file) => file.scope === 'private' || file.status === 'rejected')
      const rejectedDetail = rejected.map((file) => `《${file.title || '无标题'}》${file.message ? `（${file.message}）` : ''}`).join('、')
      const nextPhase = rejected.length > 0
        ? `${written} 条已写入，${rejected.length} 条未同步：${rejectedDetail}`
        : hasPrivateOnly
          ? '私密随笔已仅写入本机，未进入公开站点'
          : written ? `已仅同步 ${written} 条内容到电脑，尚未推送部署` : '电脑端已是最新内容，尚未推送部署'
      setPhaseText(nextPhase)
      setHistory((items) => [{ at: new Date().toISOString(), text: nextPhase, ok: rejected.length === 0 }, ...items])
      notify(rejected.length > 0 ? `有 ${rejected.length} 条未同步成功，原因已写入同步记录` : '同步完成，尚未推送部署')
      const info = await request<ServerInfo>('/api/info', token)
      setServer(info)
    } catch (error) {
      const text = errorMessage(error)
      setPhaseText(text)
      setHistory((items) => [{ at: new Date().toISOString(), text, ok: false }, ...items])
      notify(`同步失败：${text}`)
      if (text.includes('令牌') || text.includes('配对')) {
        setToken('')
        setDeviceId('')
      }
    } finally {
      progressTimer.current = window.setTimeout(() => {
        setSyncing(false)
        progressTimer.current = window.setTimeout(() => setProgress(0), 1600)
      }, 500)
    }
  }

  async function deployNow() {
    if (deploying || syncing) return
    if (!online || !paired) {
      notify('请先连接并配对电脑')
      return
    }
    setDeploying(true)
    setPhaseText('正在把电脑端当前内容推送到 GitHub…')
    try {
      const result = await request<{ ok: boolean; sha?: string; message: string; detail?: string }>('/api/deploy', token, {
        method: 'POST',
        body: JSON.stringify({}),
      }, 200_000)
      if (!result.ok) throw new Error(`${result.message}${result.detail ? `：${result.detail}` : ''}`)
      const text = `${result.message}${result.sha ? ` · ${result.sha}` : ''}，Pages 正在构建`
      setPhaseText(text)
      setHistory((items) => [{ at: new Date().toISOString(), text, ok: true }, ...items])
      notify('推送部署成功')
      setServer(await request<ServerInfo>('/api/info', token))
    } catch (error) {
      const text = errorMessage(error)
      setPhaseText(text)
      setHistory((items) => [{ at: new Date().toISOString(), text, ok: false }, ...items])
      notify(`部署失败：${text}`)
    } finally {
      setDeploying(false)
    }
  }

  function openLanApp(event: FormEvent) {
    event.preventDefault()
    const raw = manualServer.trim().replace(/^https?:\/\//, '').replace(/\/+$/, '')
    if (!/^[a-zA-Z0-9.-]+(?::\d+)?$/.test(raw)) {
      notify('请输入有效地址，例如 192.168.1.2:5178')
      return
    }
    const withPort = /:\d+$/.test(raw) ? raw : `${raw}:5178`
    const query = manualCode.valueOf().trim() ? `?code=${encodeURIComponent(manualCode.trim())}` : ''
    window.location.href = `http://${withPort}/${query}#/sync`
  }

  async function unpair() {
    if (token) {
      await request('/api/devices/revoke', token, { method: 'POST', body: JSON.stringify({}) }).catch(() => undefined)
    }
    setToken('')
    setDeviceId('')
    setShowAdvanced(false)
    notify('已解除本机配对')
  }

  const statusLabel = mode === 'remote' ? '公开站点' : online ? '电脑在线' : '电脑离线'
  const progressPercent = Math.round(progress)

  return (
    <div className="sync-app">
      <header className="sync-top">
        <Link to="/" className="sync-back"><ArrowLeft size={15} aria-hidden="true" /> 博客</Link>
        <span className="sync-top-brand">SYNC · {server?.name ?? '手机同步'}</span>
        <span className={`sync-top-status ${!online && mode === 'lan' ? 'is-offline' : ''}`}>{statusLabel}</span>
      </header>

      <main className="sync-main">
        {mode === 'checking' && (
          <section className="sync-loading" role="status">
            <LoaderCircle className="sync-spin" size={20} aria-hidden="true" /> 正在检查电脑端服务…
          </section>
        )}

        {mode === 'remote' && (
          <>
            <section className="sync-card sync-intro">
              <span className="sync-eyebrow">ONE-TAP SYNC</span>
              <h1>手机写，电脑收。</h1>
              <p>当前页面没有连接到电脑端服务。同步面板需要在电脑启动的局域网版本中打开，数据只在你的手机和电脑之间流动。</p>
              <div className="sync-steps">
                <div><b>01</b><span>电脑上运行 <code>npm run sync</code></span></div>
                <div><b>02</b><span>记下电脑显示的地址和 6 位配对码</span></div>
                <div><b>03</b><span>打开局域网面板，写笔记，一键同步</span></div>
              </div>
            </section>

            <section className="sync-card">
              <h2>打开局域网同步面板</h2>
              <form onSubmit={openLanApp}>
                <label className="sync-field">
                  <span>电脑地址</span>
                  <input value={manualServer} onChange={(event) => setManualServer(event.target.value)} placeholder="192.168.1.2 或 192.168.1.2:5178" inputMode="url" />
                </label>
                <label className="sync-field">
                  <span>配对码（可选，扫码进入会自动填）</span>
                  <input value={manualCode} onChange={(event) => setManualCode(event.target.value.replace(/\D/g, '').slice(0, 6))} placeholder="6 位数字" inputMode="numeric" maxLength={6} />
                </label>
                <button className="sync-primary" type="submit">打开同步面板 <ArrowLeft className="rotate-180" size={16} aria-hidden="true" /></button>
              </form>
              <p className="sync-hint">手机和电脑需要连接同一个 Wi-Fi。也可以直接用手机相机扫描电脑终端里的二维码。</p>
            </section>

            <section className="sync-card sync-info-card">
              <h2>公开与私密，各有去处</h2>
              <p>技术文章和公开笔记会更新文档索引，并可按配置提交到 Git；私密随笔连同图片只写入电脑的 <code>private-sync/</code> 目录（图片在 <code>private-sync/images/</code>），不进入公开构建或 Git 提交。单篇写入失败会在上方和历史记录里列出篇名与原因。</p>
            </section>

            <section className="sync-card sync-muted-card">
              <h2>为什么不在公开站点直接同步？</h2>
              <p>浏览器会拦截 HTTPS 页面访问局域网 HTTP 接口。把同步面板放在电脑服务里，既避免混用内容，也不需要把配对码或令牌暴露到公网。</p>
            </section>
          </>
        )}

        {mode === 'lan' && !paired && (
          <section className="sync-card sync-pair-card">
            <span className="sync-eyebrow">PAIR DEVICE</span>
            <h1>和电脑配对</h1>
            <p>输入电脑终端里显示的 6 位配对码。配对一次后，这台手机会记住令牌。</p>
            <form className="sync-pair-row" onSubmit={pair}>
              <input aria-label="6 位配对码" value={code} onChange={(event) => setCode(event.target.value.replace(/\D/g, '').slice(0, 6))} className="sync-code-input" inputMode="numeric" maxLength={6} placeholder="000000" autoComplete="one-time-code" />
              <button className="sync-primary" type="submit" disabled={pairing}>{pairing ? '配对中…' : '配对'}</button>
            </form>
            {pairError && <p className="sync-error" role="alert">{pairError}</p>}
            <p className="sync-hint">配对码 10 分钟内有效，过期后重启服务即可刷新。</p>
          </section>
        )}

        {mode === 'lan' && paired && (
          <>
            <section className="sync-hero">
              <div className="sync-hero-head">
                <span><Smartphone size={14} aria-hidden="true" />{deviceName}</span>
                <span className={online ? 'sync-online' : 'sync-online is-offline'}>
                  {online ? <Wifi size={14} aria-hidden="true" /> : <WifiOff size={14} aria-hidden="true" />}
                  {online ? '电脑在线' : '电脑离线'}
                </span>
              </div>
              <button
                className={`sync-orb ${syncing ? 'is-syncing' : ''} ${progress > 0 ? 'has-progress' : ''}`}
                style={{ '--progress': `${progressPercent}%` } as React.CSSProperties}
                type="button"
                disabled={syncing || deploying || !online}
                onClick={syncNow}
                aria-label={syncing ? `正在同步 ${progressPercent}%` : `一键同步 ${queue.length} 条笔记`}
              >
                <span className="sync-orb-content">
                  {syncing ? <RotateCw className="sync-spin" size={22} aria-hidden="true" /> : <Check size={25} aria-hidden="true" />}
                  <strong>{syncing ? `${progressPercent}%` : '一键同步'}</strong>
                  <small>{queue.length ? `待同步 ${queue.length} 条` : online ? '同步到电脑' : '等待电脑'}</small>
                </span>
              </button>
              <p className="sync-phase" aria-live="polite">{phaseText || (online ? '写点东西，然后按一下' : '电脑端服务未运行')}</p>
              <div className="sync-hero-meta">
                {server?.lastCommit && <span>最近提交 {server.lastCommit.sha}</span>}
                {server?.lastSyncAt && <span>· {formatTime(server.lastSyncAt)}</span>}
                {server?.siteUrl && <a href={server.siteUrl} target="_blank" rel="noreferrer">公开主页 ↗</a>}
              </div>
            </section>

            <button type="button" className="sync-deploy" onClick={deployNow} disabled={deploying || syncing || !online}>
              {deploying ? <LoaderCircle className="sync-spin" size={17} aria-hidden="true" /> : <span aria-hidden="true">↑</span>}
              {deploying ? '正在推送部署…' : '推送部署到 GitHub'}
              <small>发布电脑端当前公开内容</small>
            </button>

            <section className="sync-card" id="sync-composer">
              <div className="sync-card-head">
                <h2>{editingId ? '编辑笔记' : '快速记录'}</h2>
                <span className="sync-count">{content.length} 字</span>
              </div>
              <form onSubmit={saveDraft}>
                <label className="sync-field">
                  <span>标题</span>
                  <input value={title} onChange={(event) => setTitle(event.target.value)} placeholder="可以留空" maxLength={120} />
                </label>
                <label className="sync-field">
                  <span>Markdown 正文</span>
                  <textarea value={content} onChange={(event) => setContent(event.target.value)} rows={7} placeholder="随手写点什么…" />
                </label>
                <label className="sync-field">
                  <span>标签</span>
                  <input value={tags} onChange={(event) => setTags(event.target.value)} placeholder="用空格或逗号分隔" />
                </label>
                <div className="sync-targets" aria-label="同步分类">
                  {(Object.entries(SYNC_TARGETS) as [SyncTarget, (typeof SYNC_TARGETS)[SyncTarget]][]).map(([id, item]) => (
                    <button key={id} type="button" className={target === id ? 'is-active' : ''} aria-pressed={target === id} onClick={() => setTarget(id)}>{item.label}</button>
                  ))}
                </div>
                <div className="sync-composer-actions">
                  {editingId && <button type="button" className="sync-text-button" onClick={resetComposer}><X size={14} aria-hidden="true" />取消编辑</button>}
                  <button className="sync-save" type="submit"><Plus size={16} aria-hidden="true" />{editingId ? '保存修改' : '加入待同步'}</button>
                </div>
              </form>
            </section>

            <section className="sync-card sync-queue-card">
              <div className="sync-card-head">
                <h2>待同步 <span className="sync-badge">{queue.length}</span></h2>
                {queue.length > 0 && <button type="button" className="sync-text-button" onClick={clearQueue}>清空</button>}
              </div>
              {queue.length === 0 ? (
                <div className="sync-empty">
                  <p>暂无待同步内容。</p>
                  <small>笔记会先保存在这台设备上，按「一键同步」后写入电脑。</small>
                </div>
              ) : (
                <ul className="sync-queue-list">
                  {queue.map((item) => (
                    <li key={item.id}>
                      <div className="sync-queue-main">
                        <h3>{item.title}</h3>
                        <p>{item.content.replace(/[#*`>-]/g, '').slice(0, 90) || '（空）'}</p>
                        <div className="sync-queue-meta">
                          <span>{SYNC_TARGETS[item.target].label}</span>
                          {item.tags.map((tag) => <span key={tag}>#{tag}</span>)}
                          <time>{formatTime(item.updatedAt)}</time>
                        </div>
                      </div>
                      <div className="sync-queue-actions">
                        <button type="button" onClick={() => editDraft(item)} aria-label={`编辑 ${item.title}`}><Pencil size={14} aria-hidden="true" />编辑</button>
                        <button type="button" className="is-danger" onClick={() => removeDraft(item.id)} aria-label={`删除 ${item.title}`}><Trash2 size={14} aria-hidden="true" />删除</button>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            {history.length > 0 && (
              <section className="sync-card sync-history">
                <div className="sync-card-head"><h2>同步记录</h2></div>
                <ul>
                  {history.slice(0, 5).map((entry, index) => (
                    <li key={`${entry.at}-${index}`} className={entry.ok ? '' : 'is-failed'}>
                      <time>{formatTime(entry.at)}</time><span>{entry.text}</span>
                    </li>
                  ))}
                </ul>
              </section>
            )}

            <section className="sync-card sync-install-card">
              <h2>当作 App 用</h2>
              <p>在手机浏览器菜单里选择「添加到主屏幕」，之后从桌面图标打开就是全屏同步面板。</p>
              <button type="button" className="sync-text-button" aria-expanded={showAdvanced} onClick={() => setShowAdvanced((value) => !value)}>
                连接信息 / 解除配对 <ChevronDown className={showAdvanced ? 'rotate-180' : ''} size={14} aria-hidden="true" />
              </button>
              {showAdvanced && (
                <div className="sync-advanced">
                  <p><span><Laptop size={14} aria-hidden="true" />局域网地址</span><code>{server?.lanUrls?.[0] ?? '—'}</code></p>
                  <p><span><Smartphone size={14} aria-hidden="true" />设备</span><code>{deviceName}</code></p>
                  <button type="button" className="sync-danger-button" onClick={unpair}>解除本机配对</button>
                </div>
              )}
            </section>
          </>
        )}
      </main>
      {toast && <div className="sync-toast" role="status">{toast}</div>}
    </div>
  )
}
