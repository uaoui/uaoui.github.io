import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { FastifyInstance } from 'fastify'
import { loadConfig, type RelayConfig } from '../src/config'
import { SyncStore } from '../src/store'
import { buildServer } from '../src/server'
import type { PairResponse, SyncResponse } from '../../src/lib/sync-protocol'

let root = ''
let config: RelayConfig
let store: SyncStore
let app: FastifyInstance

beforeEach(async () => {
  root = fs.mkdtempSync(path.join(os.tmpdir(), 'mori-relay-server-'))
  config = loadConfig({
    contentRoot: path.join(root, 'content'),
    privateRoot: path.join(root, 'private-sync'),
    publicRoot: path.join(root, 'public'),
    siteDist: path.join(root, 'dist'),
    stateDir: path.join(root, '.relay'),
    repoRoot: root,
    port: 5199,
    git: { enabled: false },
  })
  fs.mkdirSync(config.contentRoot, { recursive: true })
  store = new SyncStore(config.stateDir, 10)
  ;({ app } = await buildServer({ config, store }))
})

afterEach(async () => {
  await app.close()
  fs.rmSync(root, { recursive: true, force: true })
})

const note = (id = 'n1') => ({
  id,
  title: `测试笔记 ${id}`,
  content: '你好，世界',
  tags: ['test'],
  target: 'note' as const,
  createdAt: '2026-11-23T10:00:00.000Z',
  updatedAt: '2026-11-23T10:00:00.000Z',
})

async function pairDevice() {
  const { code } = store.pairing
  const pair = await app.inject({
    method: 'POST',
    url: '/api/pair',
    payload: { code, device: { name: 'Pixel', platform: 'android' } },
  })
  expect(pair.statusCode).toBe(200)
  return pair.json<PairResponse>()
}

describe('relay API', () => {
  it('exposes health without auth', async () => {
    const response = await app.inject({ method: 'GET', url: '/api/health' })
    expect(response.statusCode).toBe(200)
    expect(response.json()).toMatchObject({ ok: true, protocol: 1 })
  })

  it('rejects a bad pairing code', async () => {
    const response = await app.inject({ method: 'POST', url: '/api/pair', payload: { code: '000000', device: { name: 'iPhone', platform: 'ios' } } })
    expect(response.statusCode).toBe(401)
  })

  it('pairs a device and syncs a public note', async () => {
    const { token, device } = await pairDevice()
    expect(token.length).toBeGreaterThan(20)
    const sync = await app.inject({
      method: 'POST',
      url: '/api/sync',
      headers: { authorization: `Bearer ${token}` },
      payload: { deviceId: device.id, clientTime: new Date().toISOString(), items: [note()] },
    })
    expect(sync.statusCode).toBe(200)
    const body = sync.json<SyncResponse>()
    expect(body.ok).toBe(true)
    expect(body.files[0]?.status).toBe('created')
    const written = path.join(config.contentRoot, 'notes', '移动端', path.basename(body.files[0]!.path))
    expect(fs.readFileSync(written, 'utf8')).toContain('你好，世界')
  })

  it('writes essays only into the private inbox', async () => {
    const { token, device } = await pairDevice()
    const sync = await app.inject({
      method: 'POST',
      url: '/api/sync',
      headers: { authorization: `Bearer ${token}` },
      payload: { deviceId: device.id, clientTime: new Date().toISOString(), items: [{ ...note('private'), target: 'essay' }] },
    })
    expect(sync.statusCode).toBe(200)
    const body = sync.json<SyncResponse>()
    expect(body.commit).toBeUndefined()
    expect(body.files[0]?.path.startsWith('private-sync/')).toBe(true)
    expect(fs.existsSync(path.join(config.privateRoot, 'posts', '随笔', path.basename(body.files[0]!.path)))).toBe(true)
  })

  it('requires a token for sync', async () => {
    const response = await app.inject({ method: 'POST', url: '/api/sync', payload: { deviceId: 'x', clientTime: '', items: [] } })
    expect(response.statusCode).toBe(401)
  })

  it('rejects oversized notes', async () => {
    const { token } = await pairDevice()
    const sync = await app.inject({
      method: 'POST',
      url: '/api/sync',
      headers: { authorization: `Bearer ${token}` },
      payload: { deviceId: 'x', clientTime: new Date().toISOString(), items: [{ ...note(), content: 'x'.repeat(300_000) }] },
    })
    expect(sync.statusCode).toBe(400)
  })

  it('returns pairing info via /api/info', async () => {
    const response = await app.inject({ method: 'GET', url: '/api/info' })
    expect(response.statusCode).toBe(200)
    expect(response.json()).toMatchObject({ name: config.name, protocol: 1, paired: false })
  })
})
