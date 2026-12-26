/** Browser ↔ LAN relay wire protocol. This module must stay dependency-free. */
export const PROTOCOL_VERSION = 1

export const API = {
  health: '/api/health',
  info: '/api/info',
  pair: '/api/pair',
  sync: '/api/sync',
  events: '/api/events',
  revoke: '/api/devices/revoke',
} as const

/**
 * 随笔 preserves the reference client's target key, but stays in a local-only
 * inbox in MORI. Public targets are indexed and can be committed to git.
 */
export const SYNC_TARGETS = {
  essay: { label: '私密随笔', dir: 'posts/随笔', private: true },
  tech: { label: '技术', dir: 'posts/技术栈', private: false },
  note: { label: '笔记', dir: 'notes/移动端', private: false },
} as const

export type SyncTarget = keyof typeof SYNC_TARGETS

export interface SyncImage {
  name: string
  data: string
}

export interface SyncItem {
  id: string
  title: string
  content: string
  tags: string[]
  target: SyncTarget
  createdAt: string
  updatedAt: string
  images?: SyncImage[]
}

export interface DeviceInfo {
  id: string
  name: string
  platform: string
  addedAt: string
  lastSeenAt: string
}

export interface ServerInfo {
  name: string
  version: string
  protocol: number
  siteUrl?: string
  lanUrls: string[]
  paired: boolean
  lastSyncAt?: string
  lastCommit?: {
    sha: string
    message: string
    pushed: boolean
    at: string
  }
}

export interface PairResponse {
  token: string
  device: DeviceInfo
  server: ServerInfo
}

export type SyncFileStatus = 'created' | 'updated' | 'unchanged' | 'conflict' | 'rejected'

export interface SyncFileResult {
  path: string
  title: string
  status: SyncFileStatus
  message?: string
  scope?: 'public' | 'private'
}

export interface SyncResponse {
  ok: boolean
  received: number
  files: SyncFileResult[]
  commit?: {
    sha: string
    message: string
    pushed: boolean
  }
  serverTime: string
  error?: string
}

export type SyncPhase = 'queued' | 'received' | 'writing' | 'committing' | 'pushing' | 'done' | 'error'

export interface SyncProgressEvent {
  phase: SyncPhase
  message: string
  at: string
}

export const LIMITS = {
  maxItems: 100,
  maxItemBytes: 200_000,
  maxTitleChars: 120,
  maxImagesPerItem: 8,
  maxImageBytes: 3_000_000,
  maxTotalImageBytes: 20_000_000,
  maxTotalRequestBytes: 32_000_000,
} as const

export function slugify(input: string): string {
  const base = input
    .normalize('NFKC')
    .replace(/[\\/:*?"<>|]/g, ' ')
    .replace(/\s+/g, '-')
    .replace(/^[-.]+|[-.]+$/g, '')
    .slice(0, 60)
  return base || 'note'
}
