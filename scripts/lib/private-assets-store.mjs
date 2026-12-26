import fs from 'node:fs'
import path from 'node:path'
import { createHash } from 'node:crypto'

// 私人图片密文存储格式（不含任何明文）：
// - index.json：{ version: 1, assets: { [原始图片路径]: { file, iv, mime, size, hash } } }
// - blobs/<hash>.bin：原始 AES-GCM 密文二进制（密文 + authTag，与 EncryptedPayload.data 解码后完全一致）
// 相比旧的整包 manifest.json，不再做 Base64 膨胀，且支持按单张下载。

export const PRIVATE_ASSETS_URL_BASE = '/private-assets'
export const INDEX_FILE_NAME = 'index.json'
export const BLOBS_DIR_NAME = 'blobs'
export const LEGACY_MANIFEST_NAME = 'manifest.json'

function sha256Hex(buffer) {
  return createHash('sha256').update(buffer).digest('hex')
}

export function writePrivateAssets(dir, assets) {
  const blobsDir = path.join(dir, BLOBS_DIR_NAME)
  fs.mkdirSync(blobsDir, { recursive: true })

  const indexAssets = {}
  const keepFiles = new Set()
  let totalBytes = 0

  for (const source of Object.keys(assets).sort()) {
    const asset = assets[source]
    if (!asset?.mime || !asset?.payload?.iv || !asset?.payload?.data) {
      throw new Error(`私人图片密文格式不完整：${source}`)
    }
    const bytes = Buffer.from(asset.payload.data, 'base64')
    const hash = sha256Hex(bytes)
    const fileName = `${hash.slice(0, 32)}.bin`
    const blobPath = path.join(blobsDir, fileName)
    keepFiles.add(fileName)
    if (!fs.existsSync(blobPath) || fs.statSync(blobPath).size !== bytes.length) {
      fs.writeFileSync(blobPath, bytes)
    }
    totalBytes += bytes.length
    indexAssets[source] = {
      file: `${PRIVATE_ASSETS_URL_BASE}/${BLOBS_DIR_NAME}/${fileName}`,
      iv: asset.payload.iv,
      mime: asset.mime,
      size: bytes.length,
      hash,
    }
  }

  // 清理不再被引用的旧 blob 文件
  for (const existing of fs.readdirSync(blobsDir)) {
    if (existing.endsWith('.bin') && !keepFiles.has(existing)) {
      fs.unlinkSync(path.join(blobsDir, existing))
    }
  }

  const indexRaw = JSON.stringify({ version: 1, assets: indexAssets })
  fs.writeFileSync(path.join(dir, INDEX_FILE_NAME), indexRaw, 'utf8')

  const legacyManifest = path.join(dir, LEGACY_MANIFEST_NAME)
  if (fs.existsSync(legacyManifest)) fs.unlinkSync(legacyManifest)

  return {
    imageCount: Object.keys(indexAssets).length,
    totalCiphertextBytes: totalBytes,
    indexBytes: Buffer.byteLength(indexRaw, 'utf8'),
  }
}

export function readPrivateAssets(dir) {
  const indexFile = path.join(dir, INDEX_FILE_NAME)
  if (fs.existsSync(indexFile)) {
    const index = JSON.parse(fs.readFileSync(indexFile, 'utf8'))
    if (index.version !== 1 || !index.assets || typeof index.assets !== 'object') {
      throw new Error(`不支持的私人图片索引格式：${indexFile}`)
    }
    const result = {}
    for (const [source, entry] of Object.entries(index.assets)) {
      const blobPath = path.join(dir, BLOBS_DIR_NAME, path.basename(entry.file))
      const bytes = fs.readFileSync(blobPath)
      result[source] = {
        mime: entry.mime,
        payload: { version: 1, iv: entry.iv, data: bytes.toString('base64') },
      }
    }
    return result
  }

  const legacyManifest = path.join(dir, LEGACY_MANIFEST_NAME)
  if (fs.existsSync(legacyManifest)) {
    return JSON.parse(fs.readFileSync(legacyManifest, 'utf8'))
  }
  return {}
}
