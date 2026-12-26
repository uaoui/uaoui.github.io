import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { readPrivateAssets, writePrivateAssets } from './lib/private-assets-store.mjs'

// 将旧的整包 manifest.json 无损拆成 index.json + blobs/*.bin（只重排密文，不需要密码、不重新加密）。
const appRoot = fileURLToPath(new URL('../', import.meta.url))
const assetsDir = path.join(appRoot, 'public/private-assets')

const existing = readPrivateAssets(assetsDir)
const stats = writePrivateAssets(assetsDir, existing)
console.log(JSON.stringify({ ok: true, ...stats }, null, 2))
