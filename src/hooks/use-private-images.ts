import { useCallback, useEffect, useRef, useState } from 'react'
import { decryptRawBytesWithKey } from '@/lib/crypto'
import type { PrivateImageIndex } from '@/types/content'

const PRIVATE_INDEX_URL = '/private-assets/index.json'
const INDEX_ATTEMPTS = 3
const IMAGE_ATTEMPTS = 2
const RETRY_DELAY_MS = 1500
const IMAGE_TIMEOUT_MS = 30_000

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

export function usePrivateImages(key: CryptoKey | null, enabled: boolean) {
  const [imageUrls, setImageUrls] = useState<Record<string, string>>({})
  const [loadingImages, setLoadingImages] = useState<Record<string, boolean>>({})
  const [failedImages, setFailedImages] = useState<Record<string, string>>({})

  const sessionController = useRef<AbortController | null>(null)
  const urlsRef = useRef(new Map<string, string>())
  const inflightRef = useRef(new Map<string, Promise<void>>())
  const indexPromiseRef = useRef<Promise<PrivateImageIndex> | null>(null)

  // 切换密钥、开关（如手机端）或卸载时：中止所有请求并释放全部 Blob URL
  useEffect(() => {
    const controller = key && enabled ? new AbortController() : null
    const urls = urlsRef.current
    const inflight = inflightRef.current
    sessionController.current = controller
    setImageUrls({})
    setLoadingImages({})
    setFailedImages({})

    return () => {
      controller?.abort()
      if (sessionController.current === controller) sessionController.current = null
      for (const url of urls.values()) URL.revokeObjectURL(url)
      urls.clear()
      inflight.clear()
      indexPromiseRef.current = null
    }
  }, [key, enabled])

  const ensureIndex = useCallback((signal: AbortSignal): Promise<PrivateImageIndex> => {
    if (!indexPromiseRef.current) {
      const promise = (async () => {
        for (let attempt = 1; attempt <= INDEX_ATTEMPTS; attempt += 1) {
          try {
            const response = await fetch(PRIVATE_INDEX_URL, { signal })
            if (!response.ok) throw new Error(`索引 HTTP ${response.status}`)
            const data = (await response.json()) as PrivateImageIndex
            if (data.version !== 1 || !data.assets) throw new Error('索引格式不正确')
            return data
          } catch (error) {
            if (signal.aborted) throw error
            if (attempt < INDEX_ATTEMPTS) await delay(RETRY_DELAY_MS * attempt, signal)
          }
        }
        throw new Error('图片索引下载失败')
      })().catch((error) => {
        indexPromiseRef.current = null
        throw error
      })
      indexPromiseRef.current = promise
    }
    return indexPromiseRef.current
  }, [])

  const loadOne = useCallback(async (source: string, cryptoKey: CryptoKey, signal: AbortSignal) => {
    setLoadingImages((prev) => ({ ...prev, [source]: true }))
    setFailedImages((prev) => {
      if (!(source in prev)) return prev
      const next = { ...prev }
      delete next[source]
      return next
    })

    try {
      const index = await ensureIndex(signal)
      const entry = index.assets[source]
      if (!entry) throw new Error('图片不在加密索引中')

      let blobUrl: string | null = null
      for (let attempt = 1; attempt <= IMAGE_ATTEMPTS; attempt += 1) {
        try {
          const fetchSignal = AbortSignal.any([signal, AbortSignal.timeout(IMAGE_TIMEOUT_MS)])
          const response = await fetch(entry.file, { signal: fetchSignal })
          if (!response.ok) throw new Error(`HTTP ${response.status}`)
          const ciphertext = await response.arrayBuffer()
          const bytes = await decryptRawBytesWithKey(cryptoKey, entry.iv, ciphertext)
          const url = URL.createObjectURL(new Blob([bytes], { type: entry.mime }))
          if (signal.aborted) {
            URL.revokeObjectURL(url)
            return
          }
          blobUrl = url
          break
        } catch (error) {
          if (signal.aborted) return
          if (attempt < IMAGE_ATTEMPTS) await delay(RETRY_DELAY_MS, signal)
          else throw error
        }
      }

      if (!blobUrl || signal.aborted) {
        if (blobUrl) URL.revokeObjectURL(blobUrl)
        return
      }
      urlsRef.current.set(source, blobUrl)
      setImageUrls((prev) => ({ ...prev, [source]: blobUrl }))
    } catch (error) {
      if (!signal.aborted) {
        setFailedImages((prev) => ({
          ...prev,
          [source]: error instanceof Error ? error.message : '图片加载失败',
        }))
      }
    } finally {
      if (!signal.aborted) {
        setLoadingImages((prev) => {
          if (!(source in prev)) return prev
          const next = { ...prev }
          delete next[source]
          return next
        })
      }
    }
  }, [ensureIndex])

  // 幂等：已加载或正在加载的图片自动跳过，失败的图片再次调用即重试
  const loadImages = useCallback((sources: string[]) => {
    const controller = sessionController.current
    if (!enabled || !key || !controller || controller.signal.aborted) return

    for (const source of new Set(sources)) {
      if (!source || urlsRef.current.has(source) || inflightRef.current.has(source)) continue
      const task = loadOne(source, key, controller.signal).finally(() => {
        inflightRef.current.delete(source)
      })
      inflightRef.current.set(source, task)
    }
  }, [enabled, key, loadOne])

  return { imageUrls, loadingImages, failedImages, loadImages }
}
