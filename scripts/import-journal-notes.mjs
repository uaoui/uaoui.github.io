import fs from 'node:fs'
import path from 'node:path'
import { randomBytes, pbkdf2Sync, createCipheriv, createDecipheriv, createHash } from 'node:crypto'
import { fileURLToPath } from 'node:url'
import { readPrivateAssets, writePrivateAssets } from './lib/private-assets-store.mjs'

// 将带「YYYY年M月D号」时间前缀的纯文本批量追加到现有「私人随笔」密文包：
// - 每个时间标记起一条新随笔，mood 统一为「随笔」，按 createdAt 倒序合并
// - 只增量追加（按稳定 id 跳过已导入项），不重跑全量迁移、不改动已有条目
// - 正文引用的相对路径图片用同一主人密钥加密后写入 public/private-assets（不写明文图片）
// - 明文只从命令行指定的外部文本读取，不写入仓库
// 用法：
//   node scripts/import-journal-notes.mjs --file <txt路径> [--image-root <图片相对路径的根目录>] --dry-run
//   OWNER_PASSWORD='...' node scripts/import-journal-notes.mjs --file <txt路径> [--image-root <目录>]

const appRoot = fileURLToPath(new URL('../', import.meta.url))

function parseArgs(argv) {
  const options = { dryRun: false, mood: '随笔', file: '', imageRoot: '' }
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i]
    if (arg === '--dry-run') options.dryRun = true
    else if (arg === '--file') options.file = argv[++i] ?? ''
    else if (arg === '--image-root') options.imageRoot = argv[++i] ?? ''
    else if (arg === '--mood') options.mood = argv[++i] ?? '随笔'
    else if (!arg.startsWith('--') && !options.file) options.file = arg
    else throw new Error(`未知参数：${arg}`)
  }
  return options
}

const options = parseArgs(process.argv.slice(2))
if (!options.file) throw new Error('请通过 --file 指定带日期前缀的文本文件路径。')
const sourceFile = path.resolve(options.file)
const imageRoot = path.resolve(options.imageRoot || path.dirname(sourceFile))
const rawText = fs.readFileSync(sourceFile, 'utf8').replace(/^\uFEFF/, '')

const MIME_BY_EXT = {
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
}

function pad2(value) {
  return String(value).padStart(2, '0')
}

function parseDateHeader(line) {
  const match = line.match(/^\s*(\d{4})年(\d{1,2})月(\d{1,2})(?:号|日)\s*/)
  if (!match) return null
  const year = Number(match[1])
  const month = Number(match[2])
  const day = Number(match[3])
  const check = new Date(Date.UTC(year, month - 1, day))
  if (check.getUTCFullYear() !== year || check.getUTCMonth() !== month - 1 || check.getUTCDate() !== day) {
    throw new Error(`无效日期：${match[0].trim()}`)
  }
  return {
    isoDate: `${year}-${pad2(month)}-${pad2(day)}`,
    compactDate: `${year}${pad2(month)}${pad2(day)}`,
    displayDate: `${year}.${pad2(month)}.${pad2(day)}`,
    headerLength: match[0].length,
  }
}

function normalizeBody(lines) {
  // 去掉首尾空行；非空行之间统一留空行，避免 Markdown 把连续单行折叠成一段
  const text = lines.join('\n').trim()
  if (!text) return ''
  return text.split(/\r?\n/).map((line) => line.trim()).filter(Boolean).join('\n\n')
}

function makeTitle(content) {
  const withoutImages = content.replace(/!\[[^\]]*\]\([^)]*\)/g, ' ').replace(/\s+/g, ' ').trim()
  const withoutListPrefix = withoutImages.replace(/^(?:\d+\s*[，,、.]\s*)+/, '').trim() || withoutImages
  if (!withoutListPrefix) return '图片记录'
  const chars = Array.from(withoutListPrefix)
  return chars.length > 14 ? `${chars.slice(0, 14).join('')}…` : chars.join('')
}

function parseEntries(text) {
  const blocks = []
  let current = null
  for (const line of text.replace(/\r\n/g, '\n').split('\n')) {
    const header = parseDateHeader(line)
    if (header) {
      if (current) blocks.push(current)
      current = { ...header, lines: [line.slice(header.headerLength)] }
    } else if (current) {
      current.lines.push(line)
    } else if (line.trim()) {
      throw new Error(`首个日期标记之前存在无法归属的文字：${line.slice(0, 30)}`)
    }
  }
  if (current) blocks.push(current)

  const dateCounters = new Map()
  return blocks.map((block) => {
    const content = normalizeBody(block.lines)
    if (!content) throw new Error(`${block.isoDate} 的随笔正文为空`)
    const seq = (dateCounters.get(block.isoDate) ?? 0) + 1
    dateCounters.set(block.isoDate, seq)
    return {
      id: `journal-note-${block.compactDate}-${pad2(seq)}`,
      title: makeTitle(content),
      rawContent: content,
      mood: options.mood,
      createdAt: block.displayDate,
      isoDate: block.isoDate,
    }
  })
}

const parsed = parseEntries(rawText)

// 预先收集并校验所有引用图片（dry-run 也会检查文件是否存在）
const imageRefs = new Map()
for (const entry of parsed) {
  for (const match of entry.rawContent.matchAll(/!\[([^\]]*)\]\(\s*([^)\s]+)(?:\s+[^)]*)?\)/g)) {
    const target = match[2]
    if (/^(https?:|blob:|data:)/i.test(target)) continue
    if (imageRefs.has(target)) continue
    const filePath = path.resolve(imageRoot, target.replace(/^[/\\]+/, ''))
    if (!fs.existsSync(filePath)) throw new Error(`找不到图片文件：${target}（解析为 ${filePath}）`)
    const ext = path.extname(filePath).toLowerCase()
    const mime = MIME_BY_EXT[ext]
    if (!mime) throw new Error(`不支持的图片格式：${filePath}`)
    const bytes = fs.readFileSync(filePath)
    const shortHash = createHash('sha256').update(bytes).digest('hex').slice(0, 8)
    const baseName = path.basename(filePath)
    imageRefs.set(target, {
      filePath,
      bytes,
      mime,
      assetPath: `/images/private-journal/${shortHash}-${baseName}`,
    })
  }
}

if (options.dryRun) {
  console.log(JSON.stringify({
    dryRun: true,
    sourceFile,
    imageRoot,
    mood: options.mood,
    entryCount: parsed.length,
    imageCount: imageRefs.size,
    entries: parsed.map(({ id, title, createdAt, rawContent }) => ({
      id,
      createdAt,
      title,
      chars: Array.from(rawContent).length,
      images: Array.from(imageRefs.keys()).filter((target) => rawContent.includes(target)).length,
    })),
  }, null, 2))
  process.exit(0)
}

const ownerPassword = process.env.OWNER_PASSWORD
if (!ownerPassword) {
  throw new Error('请仅在本机通过 OWNER_PASSWORD 环境变量临时提供主人密码；不要写入源码或命令行参数。')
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
const existingAssets = readPrivateAssets(privateAssetsDir)
const toAdd = parsed.filter((item) => !existingIds.has(item.id))

const usedImageTargets = new Set()
for (const entry of toAdd) {
  for (const match of entry.rawContent.matchAll(/!\[([^\]]*)\]\(\s*([^)\s]+)(?:\s+[^)]*)?\)/g)) {
    usedImageTargets.add(match[2])
  }
}

const addedImageAssets = {}
for (const [target, ref] of imageRefs) {
  // 只有本次新增条目真正用到的图片才写入密文索引
  if (!usedImageTargets.has(target)) continue
  if (existingAssets[ref.assetPath]) continue
  if (addedImageAssets[ref.assetPath]) throw new Error(`私人图片路径冲突：${ref.assetPath}`)
  addedImageAssets[ref.assetPath] = { mime: ref.mime, payload: encryptBuffer(key, ref.bytes) }
}

const newEntries = toAdd.map(({ id, title, rawContent, mood, createdAt }) => {
  const content = rawContent.replace(/!\[([^\]]*)\]\(\s*([^)\s]+)((?:\s+[^)]*)?)\)/g, (full, alt, target) => {
    const ref = imageRefs.get(target)
    return ref ? `![${alt}](${ref.assetPath})` : full
  })
  return { id, title, content, mood, createdAt, format: 'markdown' }
})

const merged = [...journal, ...newEntries].sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)))
const nextPayload = { version: 1, salt: ownerPayload.salt, ...encryptBuffer(key, Buffer.from(JSON.stringify(merged), 'utf8')) }
const nextSource = `import type { EncryptedPayload } from '@/types/content'\n\n// 仅含密文。主人密码由本机环境变量临时提供，不进入源码。\nexport const OWNER_JOURNAL_PAYLOAD: EncryptedPayload = ${JSON.stringify(nextPayload, null, 2)}\n`

if (fs.readFileSync(encryptedFile, 'utf8') !== originalSource
  || (fs.existsSync(indexFile) ? fs.readFileSync(indexFile, 'utf8') : '') !== originalIndexRaw) {
  throw new Error('加密文件在导入过程中被其他操作修改，本次未写入，请重新运行。')
}

fs.writeFileSync(encryptedFile, nextSource, 'utf8')
writePrivateAssets(privateAssetsDir, { ...existingAssets, ...addedImageAssets })

console.log(JSON.stringify({
  ok: true,
  added: newEntries.length,
  skippedExisting: parsed.length - newEntries.length,
  journalCount: merged.length,
  addedImages: Object.keys(addedImageAssets).length,
  addedDates: newEntries.map((entry) => entry.createdAt),
}, null, 2))
