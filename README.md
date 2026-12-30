# MORI 个人主页 · 本地内容版

在线地址：<https://uaoui.github.io/>。公开源码推送到 `master` 后，由 GitHub Actions 构建并发布到 GitHub Pages。

一版“产品官网式个人主页”：桌面端简约带图，手机端无图轻量；公开文档与主人私密随笔分离，支持 Markdown 长文、全文搜索、主人解锁后的混合时间轴、单篇文档密码阅读和自动扩展页脚。

当前共有 **32 篇公开文档**（19 篇文章、13 篇笔记，含「空间说说」分类 9 篇）与 **25 篇加密私人随笔**。首页不按分类区分、混合展示最近编辑的 10 篇公开文档，其余进入“全部文档”页。

## 本地运行

```bash
npm install
npm run dev
```

生产构建：

```bash
npm run build
npm run preview
```

## 森记 APP 与手机同步（局域网）

「森记」是沿用 MORI 视觉风格的原生 Android 编辑器，包名 `com.juyao.mori`，支持 Android 7.0 及以上。构建安装包：

```bash
npm run build:android
```

APK 输出到 `android/mori-2.0.apk`，并复制一份到 `public/downloads/mori-2.0.apk` 供本地下载。也可以继续使用浏览器同步页。

先在电脑上构建并启动同步服务：

```bash
npm run build
npm run sync
```

终端会显示局域网地址、二维码和 6 位配对码。手机与电脑连接同一 Wi-Fi 后，在森记中填写电脑地址并配对；浏览器可扫码或点击网站右上角“手机同步”（位于搜索后面）进入面板。公开静态页面只提供连接指引，真正接收内容时必须运行电脑端服务。

- 森记支持离线草稿、编辑、删除、刷新恢复、统一标签、配对令牌保存、待同步列表、进度与历史记录。标签区内置「笔记、技术、技术栈、私密随笔」和当前 Web 正文标签 `problem`、`空间说说`、`daily`、`github`、`vuepress`，首次同步前仍可添加自定义标签。
- 文档首次保存时生成稳定 UUID，并写入 Markdown 的 `documentId`；APP 与电脑 relay 共用该 ID，不依赖可变的文件名识别文档。
- 图片使用 Android 13 及以上的系统照片选择器，以方形缩略图网格展示，支持一次选择最多 8 张，无需申请相册权限；旧安卓版本使用兼容的文档选择器。图片仍在后台压缩、转向后插入正文。
- APP 不再单独显示“去向”：含“技术 / 技术栈”标签时写入 `content/posts/技术栈/`，其余公开标签写入 `content/notes/移动端/`；含“私密随笔”时始终优先写入本地私密目录。`target` 仅是由标签派生的内部同步字段。之后在 Web 全部文档页的“电脑端标签管理”中按文档 ID 修改，标签只保存到电脑，无需回传 APP。手机再次同步标题或正文时会保留 Web 端标签。
- **同步到电脑**只写本地文件并重新生成公开文档索引，不再自动提交或推送。**推送部署**是独立按钮，由用户确认后才提交并推送当前电脑端的公开内容，再由 GitHub Actions 发布。
- “私密随笔”连同图片只写入已被 Git 忽略的 `private-sync/`（图片存 `private-sync/images/`，正文引用改写为相对路径 `../../images/`，可在本地 Markdown 阅读器直接看图），不会进入 `public/`、公开文档、构建产物或 Git 提交。
- 电脑 relay 终端会逐篇打印同步状态（`created/updated/unchanged/conflict/rejected`）与拒绝原因。单篇被拒时 APP 会弹出失败篇名与具体原因、在笔记列表标红「同步失败」，并在「上次结果」里保留详情；图片因丢失或超过 3MB 未上传也会明确提醒，不再静默跳过。网页同步页遇到部分失败同样会在状态栏与历史中写明失败明细。
- 正文冲突通过排除标签的内容哈希判断；电脑原文被修改后会保留冲突副本，不会直接覆盖。
- 配对状态和令牌哈希仅保存在 `relay/.relay/`；GitHub token 可放在 `.secrets/github.token`，也可使用系统已有 Git 凭据。
- 禁用 Git 部署：`RELAY_GIT=0 npm run sync`；部署时只提交、不推送：`RELAY_PUSH=0 npm run sync`。

标签规则与同步服务测试：

```bash
npm run test:android
npm run typecheck:sync
npm run test:sync
```

## 本地加密与隐私边界

- 主人密码不写入源码、测试、文档或 GitHub；只在本机重新生成密文时通过 `OWNER_PASSWORD` 环境变量临时传入。
- 25 篇私人随笔（含 13 条从旧微博存档导入的随笔）的原文仅以密文保存，公开首页、全部文档页、搜索和直接文章路由均不提供这些正文；时间轴也仅在主人密码解锁后的私人空间内显示。
- 私人随笔引用的图片密文已拆分为小索引 `public/private-assets/index.json`（记录路径、IV、hash、单文件地址，约 6 KB）和单张二进制密文 `public/private-assets/blobs/*.bin`。桌面端打开含图片的随笔（或列表中直接展示全文的短随笔）时才按需下载对应图片并解密为临时 Blob URL，逐张就绪逐张显示，单张失败只重试该张；手机端（< 768px）不请求图片索引和图片密文，也不渲染 `<img>`。
- 原始私人文件保存在工作区 `../local-private/`，此目录不能上传或发布。
- 当前采用四位数字密码是用户指定的本地方案。密文若被下载，弱密码可能被离线穷举，因此不适合高敏感内容；正式版仍应使用高强度密码和鉴权后端。

重新生成私人密文（仅在本机执行）：

```bash
OWNER_PASSWORD='你的密码' npm run encrypt:private

# 增量导入指定微博到现有私人随笔（保留现有密文条目，不重建）：
# node scripts/import-weibo-journal.mjs --dry-run  # 先预览
npm run import:weibo  # 本机临时提供 OWNER_PASSWORD 后执行
npm run import:weibo:public  # 将微博写入公开「空间说说」分类（无需密码），再执行 npm run generate:content
```

## 已实现

- 公开首页不做分类筛选，将全部公开文档混合后按最后编辑时间倒序展示前 10 篇，底部“查看更多公开文档”进入 `#/documents`；全部文档页采用左侧分类树与右侧阅读区的主从布局：点击左侧分类下的标题或右侧卡片，正文直接在右侧原地打开（URL 不跳转、不离开 `/documents`），支持返回列表、上一篇/下一篇切换、分类筛选与侧栏标题搜索。
- 顶部栏与 MORI 品牌可一键返回首页顶部；按钮点击不会误触回顶。
- 搜索支持公开文章标题、摘要、分类和全文检索；全文索引仅在打开搜索后建立，私人随笔不参与索引。
- 主人入口为单一钥匙图标；错误密码会被拒绝，退出后清除内存中的密钥、明文和私人图片 URL。
- 桌面首屏使用 7 张图片与旧站整理的 7 条签名，随机起点、每五秒随机切换；悬停或聚焦暂停，支持减少动态效果偏好。
- `#/docs/:id` 支持 Markdown 标题、列表、代码、表格、链接和图文，以及直接打开、刷新、上一篇／下一篇。
- 时间轴已移入私人空间：主人密码解锁后在“仅自己可见 / 随笔”卡片（或顶栏）点击“时间轴”进入；混合收录全部私人随笔与全部公开文档，按日期倒序、年份分组排列，支持全部／随笔／公开文档筛选。原 `#/timeline` 公开路由跳回首页，公开页脚不再显示时间轴链接。
- 私人空间按时间倒序排列 25 篇 Markdown 随笔（含微博导入条目）；超过 300 字的长文先显示摘要，点击进入独立阅读页查看全文，短文直接完整显示。桌面端解密显示图片；随笔为只读，全部来自部署的密文，页面内不提供新增。
- 单篇密码文档引擎仍保留，但当前 32 篇公开文档均未启用锁定。
- 小于 768px 时通过条件渲染不生成图片元素；当前 32 篇公开文档与私人空间共用同一套条件渲染逻辑，保证手机端零图片元素、零图片请求。
- Hash 路由避免静态托管直接访问子页面时发生服务端 404。

## 内容同步

迁移脚本只读取工作区副本中的公开 `posts`、`notes` 和公开图片，不修改原站：

```bash
npm run migrate:content
```

脚本将公开正文写入 `content/posts`、`content/notes`，重新生成 `src/data/public-documents.ts`；分类为“随笔”的 12 篇文章会移到 `../local-private/content/`，其独占图片移到 `../local-private/images/`。本次同步结果为 25 篇公开文档、12 篇私人随笔、13 个私人图片文件；无日期的私人随笔未迁移。

首页只加载公开元数据，打开文章时才加载对应 Markdown，打开搜索时才建立全文索引。正文中的外部图片仍需要联网，手机端不会请求这些图片。

## 浏览器验收

另开终端启动预览后，运行：

```bash
BASE_URL=http://127.0.0.1:7101/ OWNER_PASSWORD='你的密码' npm run test:smoke
```

验收覆盖首页最新 10 篇、全部文档页完整列表、分类、随机轮播与签名、公开全文搜索、私人内容排除、旧私人路由、公开时间轴跳转回首页与解锁后混合时间轴、错误密码、私人 Markdown 与 Blob 图片、刷新后重新解密、平板和手机端，以及公开构建中的抽样私人明文扫描。

## 自动添加页脚链接

在 `src/content/links/` 新增一个 `.ts` 文件并默认导出链接配置，构建后就会自动出现在页脚：

```ts
import type { SiteLink } from '@/types/site-link'

export default {
  title: '新项目',
  description: '项目简介',
  href: '/projects',
  group: '浏览',
  order: 30,
  external: false,
} satisfies SiteLink
```

新增内部路径时还要在 `src/App.tsx` 配置对应页面。站外链接设置 `external: true` 并填写真实 HTTPS 地址。

## 主要文件

- `src/components/public-home.tsx`：首页与最近编辑的 10 篇。
- `src/pages/DocumentsPage.tsx`：帮助中心式全部文档页（左侧导航，右侧原地阅读正文）。
- `src/components/document-card.tsx`：共用文档卡片。
- `src/components/hero-carousel.tsx`、`src/data/hero-images.ts`：随机图片与历史签名。
- `src/components/article-search.tsx`：公开全文搜索。
- `src/pages/DocumentPage.tsx`、`src/components/markdown-content.tsx`：Markdown 阅读。
- `src/components/private-timeline.tsx`：解锁后私人空间内的混合时间轴。
- `src/pages/Home.tsx`、`src/components/private-space.tsx`：主人解锁、私人图片解密与随笔空间。
- `src/data/encrypted.ts`：仅含私人随笔密文、盐与 IV。
- `public/private-assets/index.json`、`public/private-assets/blobs/`：私人图片索引与逐张二进制密文（由加密脚本或 `npm run split:private-assets` 生成，不含明文）。
- `scripts/encrypt-private.mjs`：本机私人正文与图片加密。
- `scripts/migrate-content.mjs`：旧站公开内容同步与私人原文迁移。
- `scripts/generate-content.mjs`：根据当前 `content/` 重新生成公开文档索引（编辑时间取 frontmatter `updated`、未提交改动的文件修改时间或 Git 最后提交时间）。
- `src/pages/SyncPage.tsx`、`relay/`：手机配对、离线队列、局域网接收、冲突保护及独立的 Git 部署。
- `src/components/document-tags-manager.tsx`：配对后的 Web 文档 ID 与标签管理。
- `android/`：森记原生 Android APP、图标资源与免 Gradle 构建脚本。
- `scripts/verify.mjs`：完整浏览器验收。
- `DESIGN.md`：正式上线与安全部署方案。
- `CREDITS.md`：图片、字体和图标来源。

## 当前边界

公开站点已通过 GitHub Actions 部署，但未接入真实账号或云端数据库。纯静态密文不能阻止离线密码尝试，正式私密随笔仍应使用唯一主人身份、鉴权 API 和端到端密文同步。手机同步属于同一局域网内的“手机写、电脑收”，不是云端账号同步；公开部署的静态页面仅提供入口和连接指引，必须在本机运行 `npm run sync` 才能接收内容。
