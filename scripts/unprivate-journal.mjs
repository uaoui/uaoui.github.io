import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { randomBytes, pbkdf2Sync, createCipheriv, createDecipheriv } from 'node:crypto'

const appRoot = fileURLToPath(new URL('../', import.meta.url))
const ownerPassword = process.env.OWNER_PASSWORD
const defaultTargetIds = ['journal-posts--随笔--壁纸', 'journal-posts--随笔--心灵鸡汤']
const targetIds = process.argv.length > 2 ? process.argv.slice(2) : defaultTargetIds

if (!ownerPassword) {
  throw new Error('请仅在本机通过 OWNER_PASSWORD 环境变量临时提供主人密码；不要写入源码或命令行参数。')
}

const encryptedFile = path.join(appRoot, 'src/data/encrypted.ts')
const source = fs.readFileSync(encryptedFile, 'utf8')
const jsonMatch = source.match(/export const OWNER_JOURNAL_PAYLOAD: EncryptedPayload = ([\s\S]*)\s*$/)
if (!jsonMatch) throw new Error('未在 src/data/encrypted.ts 找到 OWNER_JOURNAL_PAYLOAD。')

const payload = JSON.parse(jsonMatch[1])
if (!payload.salt) throw new Error('密文缺少 salt。')
const salt = Buffer.from(payload.salt, 'base64')
const key = pbkdf2Sync(ownerPassword, salt, 210_000, 32, 'sha256')

function decrypt(enc) {
  // data 字段在 encrypt-private.mjs 中是密文与 authTag 拼接后的 base64
  const raw = Buffer.from(enc.data, 'base64')
  const tag = raw.subarray(raw.length - 16)
  const data = raw.subarray(0, raw.length - 16)
  const d = createDecipheriv('aes-256-gcm', key, Buffer.from(enc.iv, 'base64'))
  d.setAuthTag(tag)
  return Buffer.concat([d.update(data), d.final()]).toString('utf8')
}

function encrypt(text) {
  const iv = randomBytes(12)
  const cipher = createCipheriv('aes-256-gcm', key, iv)
  const data = Buffer.concat([cipher.update(text, 'utf8'), cipher.final(), cipher.getAuthTag()])
  return { version: 1, iv: iv.toString('base64'), data: data.toString('base64') }
}

const journal = JSON.parse(decrypt(payload))
if (!Array.isArray(journal)) throw new Error('解密结果不是数组。')

const removedTitles = journal.filter((entry) => targetIds.includes(entry.id)).map((entry) => entry.title)
const remaining = journal.filter((entry) => !targetIds.includes(entry.id))

if (removedTitles.length === 0) {
  console.log(JSON.stringify({ removed: false, reason: '目标条目均已不在密文中', journalCount: journal.length }, null, 2))
  process.exit(0)
}

const nextPayload = { version: 1, salt: payload.salt, ...encrypt(JSON.stringify(remaining)) }
const nextOutput = `import type { EncryptedPayload } from '@/types/content'\n\n// 仅含密文。主人密码由本机环境变量临时提供，不进入源码。\nexport const OWNER_JOURNAL_PAYLOAD: EncryptedPayload = ${JSON.stringify(nextPayload, null, 2)}\n`
fs.writeFileSync(encryptedFile, nextOutput, 'utf8')
console.log(JSON.stringify({ removed: true, removedTitles, remainingJournals: remaining.length }, null, 2))
