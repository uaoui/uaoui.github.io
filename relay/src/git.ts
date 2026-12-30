import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import type { GitConfig } from './config'

const run = promisify(execFile)

export interface GitOutcome {
  committed: boolean
  sha?: string
  pushed: boolean
  message: string
  detail?: string
}

interface GitRunOptions {
  repoRoot: string
  git: GitConfig
  token?: string
}

function authArgs(token: string | undefined): string[] {
  if (!token) return []
  const basic = Buffer.from(`x-access-token:${token}`).toString('base64')
  return ['-c', `http.https://github.com/.extraheader=AUTHORIZATION: basic ${basic}`]
}

async function git(args: string[], options: GitRunOptions): Promise<string> {
  const { stdout } = await run('git', args, {
    cwd: options.repoRoot,
    env: { ...process.env, GIT_TERMINAL_PROMPT: '0', GIT_ASKPASS: 'echo' },
    timeout: 180_000,
    maxBuffer: 8 * 1024 * 1024,
    windowsHide: true,
  })
  return stdout.trim()
}

/** Commit only public content, then push the computer's current HEAD explicitly. */
export async function deployCurrentContent(options: GitRunOptions): Promise<GitOutcome> {
  const { git: config } = options
  if (!config.enabled) return { committed: false, pushed: false, message: 'Git 部署已关闭', detail: 'RELAY_GIT=0' }

  try {
    await git(['rev-parse', '--is-inside-work-tree'], options)
  } catch {
    return { committed: false, pushed: false, message: '当前目录不是 Git 仓库', detail: options.repoRoot }
  }

  let committed = false
  try {
    await git(['add', '--', 'content', 'public/images/mobile', 'src/data/public-documents.ts'], options)
    const staged = await git(['diff', '--cached', '--name-only'], options)
    if (staged) {
      await git([
        '-c', `user.name=${config.authorName}`,
        '-c', `user.email=${config.authorEmail}`,
        'commit', '-m', 'deploy: 发布电脑端内容',
      ], options)
      committed = true
    }
    const sha = await git(['rev-parse', '--short', 'HEAD'], options)
    if (!config.push) return { committed, sha, pushed: false, message: committed ? '已提交到本地，自动推送已关闭' : '没有新改动，自动推送已关闭' }
    try {
      await git([...authArgs(options.token), 'push', config.remote, `HEAD:${config.branch}`], options)
      return { committed, sha, pushed: true, message: committed ? '已提交并推送到 GitHub' : '当前内容已推送到 GitHub' }
    } catch (error) {
      const detail = error instanceof Error ? error.message : String(error)
      return { committed, sha, pushed: false, message: committed ? '已提交到本地，但推送失败' : '推送失败', detail: detail.slice(0, 600) }
    }
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error)
    return { committed, pushed: false, message: '部署失败，电脑端内容已保留', detail: detail.slice(0, 600) }
  }
}
