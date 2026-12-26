import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { randomBytes, pbkdf2Sync, createCipheriv, createDecipheriv } from 'node:crypto'
import { readPrivateAssets, writePrivateAssets } from './lib/private-assets-store.mjs'

// 增量导入指定微博到现有「私人随笔」密文包：
// - 只解密现有 OWNER_JOURNAL_PAYLOAD，追加新条目后重新加密，不重跑全量迁移、不改动已有条目
// - 已有 index.json / blobs 中的图片密文原样保留，新增微博图片用同一主人密钥加密后逐张写入
// - 微博明文只从旧站本地 private-src/weibo-archive.html 读取，绝不写入仓库明文文件
// 用法：
//   node scripts/import-weibo-journal.mjs --dry-run   （只解析 HTML 预览，不需要密码、不写文件）
//   OWNER_PASSWORD='...' node scripts/import-weibo-journal.mjs

const appRoot = fileURLToPath(new URL('../', import.meta.url))
const archiveFile = process.env.WEIBO_ARCHIVE_HTML
  ? path.resolve(process.env.WEIBO_ARCHIVE_HTML)
  : path.resolve(appRoot, '../blog/private-src/weibo-archive.html')
const dryRun = process.argv.includes('--dry-run')

const TARGET_TIMESTAMPS = [
  '2022-05-05 12:32',
  '2022-04-08 13:16',
  '2021-05-09 16:33',
  '2020-07-17 18:09',
  '2020-05-07 22:37',
  '2020-04-16 21:03',
  '2019-10-09 11:53',
  '2019-08-13 14:50',
  '2018-01-08 23:44',
  '2017-10-28 21:13',
  '2017-10-29 20:41',
  '2022-11-27 13:47',
  '2021-05-16 23:41',
]

const IMAGE_EXT = {
  'image/jpeg': '.jpg',
  'image/jpg': '.jpg',
  'image/png': '.png',
  'image/gif': '.gif',
  'image/webp': '.webp',
}

function decodeEntities(value) {
  const named = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' }
  return value
    .replace(/(?:\s*<br\s*\/?>\s*)+/gi, '\n\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&(#x[0-9a-fA-F]+|#\d+|[a-zA-Z]+);/g, (match, code) => {
      if (code.startsWith('#')) {
        const hex = code[1] === 'x' || code[1] === 'X'
        const num = Number.parseInt(code.slice(hex ? 2 : 1), hex ? 16 : 10)
        return Number.isFinite(num) ? String.fromCodePoint(num) : match
      }
      return named[code] ?? match
    })
    .trim()
}

function makeTitle(text) {
  const clean = text.replace(/\s+/g, ' ').trim()
  const chars = Array.from(clean)
  return chars.length > 14 ? `${chars.slice(0, 14).join('')}…` : clean
}

function toDisplayDate(timestamp) {
  return `${timestamp.slice(0, 4)}.${timestamp.slice(5, 7)}.${timestamp.slice(8)}`
}

function extractWeiboEntries(html) {
  const blocks = html.match(/<article\b[^>]*class="[^"]*\bpost\b[^"]*"[^>]*>[\s\S]*?<\/article>/g) ?? []
  const byTime = new Map()
  for (const block of blocks) {
    const timeMatch = block.match(/<time[^>]*>([^<]+)<\/time>/)
    if (!timeMatch) continue
    const timestamp = timeMatch[1].trim()
    if (!byTime.has(timestamp)) byTime.set(timestamp, [])
    byTime.get(timestamp).push(block)
  }

  return TARGET_TIMESTAMPS.map((timestamp) => {
    const matched = byTime.get(timestamp) ?? []
    if (matched.length !== 1) {
      throw new Error(`时间点 ${timestamp} 匹配到 ${matched.length} 条微博，预期恰好 1 条`)
    }
    const block = matched[0]
    const textMatch = block.match(/<div class="text">([\s\S]*?)<\/div>/)
    const text = decodeEntities(textMatch ? textMatch[1] : '')
    if (!text) throw new Error(`时间点 ${timestamp} 的微博正文为空`)

    const linkMatch = block.match(/href="(https:\/\/weibo\.com\/[^"]+)"/)
    const weiboCode = linkMatch ? linkMatch[1].split('/').filter(Boolean).pop() : timestamp.replace(/\D/g, '')
    const id = `journal-weibo-${weiboCode}`

    const images = []
    const imgRegex = /<img\b[^>]*\bsrc="([^"]+)"[^>]*>/g
    let imgMatch
    while ((imgMatch = imgRegex.exec(block))) {
      const dataUriMatch = imgMatch[1].match(/^data:([^;]+);base64,([\s\S]+)$/)
      if (!dataUriMatch) continue
      const mime = dataUriMatch[1].toLowerCase()
      const bytes = Buffer.from(dataUriMatch[2], 'base64')
      const ext = IMAGE_EXT[mime] || '.jpg'
      images.push({ mime, bytes, ext })
    }

    return { timestamp, id, title: makeTitle(text), text, images }
  })
}

function encryptBuffer(key, buffer) {
  const iv = randomBytes(12)
  const cipher = createCipheriv('aes-256-gcm', key, iv)
  const data = Buffer.concat([cipher.update(buffer), cipher.final(), cipher.getAuthTag()])
  return { version: 1, iv: iv.toString('base64'), data: data.toString('base64') }
}

function decryptPayload(key, payload) {
  const raw = Buffer.from(payload.data, 'base64')
  const tag = raw.subarray(raw.length - 16)
  const data = raw.subarray(0, raw.length - 16)
  const decipher = createDecipheriv('aes-256-gcm', key, Buffer.from(payload.iv, 'base64'))
  decipher.setAuthTag(tag)
  return Buffer.concat([decipher.update(data), decipher.final()]).toString('utf8')
}

const html = fs.readFileSync(archiveFile, 'utf8')
const extracted = extractWeiboEntries(html)

if (dryRun) {
  console.log(JSON.stringify({
    dryRun: true,
    archiveFile,
    matchedCount: extracted.length,
    totalNewImages: extracted.reduce((sum, item) => sum + item.images.length, 0),
    entries: extracted.map(({ timestamp, id, title, text, images }) => ({
      timestamp,
      id,
      title,
      chars: Array.from(text).length,
      images: images.length,
      imageBytes: images.reduce((sum, img) => sum + img.bytes.length, 0),
    })),
  }, null, 2))
  process.exit(0)
}

const ownerPassword = process.env.OWNER_PASSWORD
if (!ownerPassword) {
  throw new Error('请仅在本机通过 OWNER_PASSWORD 环境变量临时提供主人密码；不要写入源码或命令行参数。')
}

const encryptedFile = path.join(appRoot, 'src/data/encrypted.ts')
const privateAssetsDir = path.join(appRoot, 'public/private-assets')
const indexFile = path.join(privateAssetsDir, 'index.json')
const originalSource = fs.readFileSync(encryptedFile, 'utf8')
const originalIndexRaw = fs.existsSync(indexFile) ? fs.readFileSync(indexFile, 'utf8') : ''
const jsonMatch = originalSource.match(/export const OWNER_JOURNAL_PAYLOAD: EncryptedPayload = ([\s\S]*?)\s*$/)
if (!jsonMatch) throw new Error('未在 src/data/encrypted.ts 找到 OWNER_JOURNAL_PAYLOAD。')

const ownerPayload = JSON.parse(jsonMatch[1])
if (!ownerPayload.salt) throw new Error('主人随笔密文缺少 salt。')
const key = pbkdf2Sync(ownerPassword, Buffer.from(ownerPayload.salt, 'base64'), 210_000, 32, 'sha256')

let journal
try {
  journal = JSON.parse(decryptPayload(key, ownerPayload))
} catch {
  throw new Error('无法解密现有主人随笔，主人密码可能不正确。')
}
if (!Array.isArray(journal)) throw new Error('现有主人随笔数据格式不正确。')

const existingIds = new Set(journal.map((entry) => entry.id))
const toAdd = extracted.filter((item) => !existingIds.has(item.id))

const existingAssets = readPrivateAssets(privateAssetsDir)
const addedImageAssets = {}
const newEntries = toAdd.map((item) => {
  const imageMarkdown = item.images.map((image, index) => {
    const keyPath = `/images/weibo/${item.id.replace('journal-weibo-', '')}/${String(index + 1).padStart(2, '0')}${image.ext}`
    if (existingAssets[keyPath] || addedImageAssets[keyPath]) {
      throw new Error(`私人图片路径冲突：${keyPath}`)
    }
    addedImageAssets[keyPath] = { mime: image.mime, payload: encryptBuffer(key, image.bytes) }
    return `![](${keyPath})`
  }).join('\n\n')

  return {
    id: item.id,
    title: item.title,
    content: imageMarkdown ? `${item.text}\n\n${imageMarkdown}` : item.text,
    mood: '微博',
    createdAt: toDisplayDate(item.timestamp),
    format: 'markdown',
  }
})

const merged = [...journal, ...newEntries].sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)))
const nextPayload = { version: 1, salt: ownerPayload.salt, ...encryptBuffer(key, Buffer.from(JSON.stringify(merged), 'utf8')) }
const nextSource = `import type { EncryptedPayload } from '@/types/content'\n\n// 仅含密文。主人密码由本机环境变量临时提供，不进入源码。\nexport const OWNER_JOURNAL_PAYLOAD: EncryptedPayload = ${JSON.stringify(nextPayload, null, 2)}\n`

// 写入前再次检查：避免覆盖同时进行的 unprivate:journal 等并发修改
if (fs.readFileSync(encryptedFile, 'utf8') !== originalSource
  || (fs.existsSync(indexFile) ? fs.readFileSync(indexFile, 'utf8') : '') !== originalIndexRaw) {
  throw new Error('加密文件在导入过程中被其他操作修改，本次未写入，请重新运行。')
}

fs.writeFileSync(encryptedFile, nextSource, 'utf8')
writePrivateAssets(privateAssetsDir, { ...existingAssets, ...addedImageAssets })

const result = {
  ok: true,
  added: newEntries.length,
  skippedExisting: extracted.length - newEntries.length,
  journalCount: merged.length,
  addedImages: Object.keys(addedImageAssets).length,
  imageAssetCount: Object.keys({ ...existingAssets, ...addedImageAssets }).length,
  addedTimestamps: toAdd.map((item) => item.timestamp),
}
if (process.env.IMPORT_STATUS_FILE) {
  fs.writeFileSync(process.env.IMPORT_STATUS_FILE, JSON.stringify(result, null, 2), 'utf8')
}
console.log(JSON.stringify(result, null, 2))
