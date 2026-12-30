# AGENTS.md · MORI 个人主页 — 助手接手指南

> AI 助手进入本项目时**先读这份**。目标是让你在几分钟内知道：项目是什么、哪些线不能碰、怎么把检查跑起来、东西放在哪。
> 架构评估、带编号的问题清单与优化路线见 [`ARCHITECTURE.md`](ARCHITECTURE.md)。
> 本文事实于 **2026-12-26** 逐项对照代码核实。之后若改动了相关代码，请同步更新本文。

## 1. 项目是什么

Vite 7 + React 19 + TypeScript 的**个人知识空间**，Hash 路由，可纯静态托管；同一仓库里附带**森记原生 Android APP**和一个**局域网同步服务**。由四个可以独立替换的平面组成：

| 平面 | 代码位置 | 信任边界 | 做什么 |
|---|---|---|---|
| 公开站点 | `src/`（密文数据除外） | 全部公开 | 首页（混合最新编辑 10 篇，桌面端卡片按 `previewImage` 与 `previewImagePortrait` 显示正文首图/封面缩略图：竖图左图右文、横图上下排版，手机端不渲染 `<img>`）、全部文档（右栏原地阅读）、文章页、全文搜索 |
| 加密私人空间 | `src/lib/crypto.ts`、`src/data/encrypted.ts`、`public/private-assets/` | 密文公开下发，密钥只存在于浏览器内存 | 主人输入密码后本地解密私人随笔和加密图片，并提供“随笔 + 全部公开文档”混合时间轴（时间轴不公开） |
| 森记 APP | `android/` | 草稿与配对令牌仅保存在手机本地 | 原生 Android 编辑器、统一标签、稳定文档 ID、独立同步与部署操作 |
| 局域网 relay | `relay/`、`src/pages/SyncPage.tsx` | 仅局域网 + 配对令牌 | 手机写、电脑收：落盘到 `content/` 或 `private-sync/`；仅在用户主动部署时提交、推送 Git |

内容规模：32 篇公开文档（19 篇文章 + 13 篇笔记），全部来自 `content/`；其中「空间说说」分类共 9 篇（7 篇微博提取 + 日月幽而复明、鸡汤有毒）。

**尚未实现、不要当成已有功能**：真实账号、云端跨设备同步、密码找回、可用的"单篇加密文档"。公开站点已配置 GitHub Actions → GitHub Pages，推送到 `master` 自动发布。

## 2. 文档地图

| 文档 | 用途 | 什么时候读 | 注意 |
|---|---|---|---|
| `AGENTS.md` | 本文件，接手入口 | 每次开始前 | — |
| `ARCHITECTURE.md` | 架构评估、问题清单（带编号）、优化路线、扩展操作指南 | 要改结构、要判断"为什么这样写"、要排期 | 事实以代码为准 |
| `README.md` | 使用说明：运行、功能、隐私边界、主要文件 | 要了解功能怎么用 | 有 3 处与代码不符，见 §7 |
| `DESIGN.md` | 产品与视觉方案、安全模型、部署方案、云端接口合同 | 涉及产品、安全、部署 | 有 3 处与代码不符，见 §7 |
| `CREDITS.md` | 图片、字体、图标、参考实现的来源与许可 | 要替换或新增素材 | — |
| `info.md` | 脚手架生成时的输出 | 可不读 | 版本号已过时 |
| `content/notes/*.md` | **不是项目文档**，是主人的公开笔记（站点内容） | 不要当说明来读 | — |
| `verification/*.jpg` | 冒烟验收的截图输出 | 可不读 | 含私人空间截图，不要提交 |
| `../backend-requirements.md` | 云端后端 API 合同（在项目根之外） | 做云端同步时 | 未接入前端 |

文档与代码冲突时**以代码为准**，并顺手修正文档。

## 3. 不能碰的线

1. **私人明文**：`../local-private/`、`../reference-blog/private-src/`、`.secrets/`、`relay/.relay/`、`private-sync/` 一律不读、不打印、不提交、不复制进项目。`../local-private/generated/` 里有两个 `.backup`，来源不明，同样不要打开。
2. **主人密码**只由主人在本机通过 `OWNER_PASSWORD` 环境变量临时提供。不要索要、记录、写进代码或文档，也不要尝试离线破解密文。
3. `public/private-assets/` 的名字有误导性：它在 `public/` 下，**会原样发布**。里面只能放密文（`index.json` 和 `blobs/*.bin` 单图二进制密文）。
4. **生成物不要手改**：`src/data/public-documents.ts`（由 `content/` 生成）、`src/data/encrypted.ts` 与 `public/private-assets/`（由加密脚本生成，或 `npm run split:private-assets` 从旧 `manifest.json` 无损拆分）、`dist/`、`verification/`。
5. `src/lib/sync-protocol.ts` 是前端与 relay **共用**的线协议。改字段要同时改两端；破坏性变更要提升 `PROTOCOL_VERSION`。
6. Markdown 渲染必须保持 `rehypeRaw` → `rehypeSanitize` 链路：内容里有原生 HTML，手机同步来的内容也会进入 `content/`。
7. 手机端（< 768px）**零图片元素、零图片请求**是硬约束，靠条件渲染实现（`src/hooks/use-media-query.ts`），不能改成 CSS 隐藏。
8. `scripts/migrate-content.mjs` 和 `scripts/encrypt-private.mjs` 会改写 `content/`、图片和密文，并且依赖项目根之外的目录。**不要主动运行**，除非主人明确要求。
9. 公开仓库为 `uaoui/uaoui.github.io`。S-7、S-8 通过 `.gitignore` 排除 `scripts/verify.mjs` 与 `verification/` 处理：本地验收脚本含私人标题，截图可能含解锁后的私人正文，二者都不得提交。

## 4. 环境与命令

**需要 Node ≥ 22.12**（Vite 7 与 vitest 5 的硬性要求）。`package.json` 目前没有 `engines` 字段，Node 版本过低时的报错极具误导性：

- `npm run lint` → `structuredClone is not defined`
- `npm run test:sync` → `'node:fs/promises' does not provide an export named 'constants'`
- `npm run dev` / `npm run build` → Vite 直接拒绝启动

**本机现状（Windows，2026-12-27 更新）**：已安装 **Node 22.24.0**（官方 zip 解压版，SHA256 校验通过）到 `D:\NodeJS\node22`，并置于**系统 PATH 最前**；npm 全局目录与缓存为 `D:\NodeJS\npm-global`、`D:\NodeJS\npm-cache`（写入用户级 `C:\Users\juyao\.npmrc` 的 prefix/cache 两行）。新开终端 `node -v` 即 22.x，全部 npm script 可直接运行，不再需要 DSH 运行时或临时 PATH 前缀。旧 Node 16.14.2 仍在 `D:\Vue\Node`，PATH 排在其后，不再默认生效（旧项目如需可显式调用 `D:\Vue\Node\node.exe`）。下方表格"Node 16 能否运行"一列为历史记录，说明那些误导性报错的来源。

| 命令 | 作用 | Node 16 能否运行 |
|---|---|---|
| `npm run dev` | 开发服务器，端口 3000 | 否 |
| `npm run build` | `generate:content` → `tsc -b` → `vite build` | 否 |
| `npm run preview` | 预览 `dist/` | 否 |
| `npm run generate:content` | `content/` → `src/data/public-documents.ts` | 能 |
| `npx tsc -b` | 前端类型检查 | 能 |
| `npm run typecheck:sync` | relay 类型检查 | 能 |
| `npm run lint` | ESLint | 否 |
| `npm run test:sync` | relay 单测，共 22 个 | 否 |
| `npm run sync` | 启动局域网 relay，端口 5178 | 否 |
| `npm run build:android` | 构建并签名森记 APK，输出 `android/mori-2.0.apk` | 不适用 |
| `npm run test:android` | APP 标签、旧数据迁移与私密路由规则测试 | 不适用 |
| `npm run encrypt:private` | 重新生成私人密文，需要 `OWNER_PASSWORD` | 仅主人本机 |
| `npm run test:smoke` | Playwright 验收，需要预览服务 + `OWNER_PASSWORD` | 仅主人；**当前已失效**，见 §7 |

Git Bash 的坑：以 `/` 开头的命令参数（如 `/v`、`/images/...`）会被 MSYS 改写成 Windows 路径，需要加 `MSYS_NO_PATHCONV=1`。

## 5. 目录地图

```text
app/
├── content/                   公开内容的唯一事实源（Markdown + YAML frontmatter）
│   ├── posts/<分类>/*.md      kind = 文章；category 缺省取父目录名
│   └── notes/<组>/*.md        kind = 笔记；分组 → 分类的映射在 scripts/generate-content.mjs 的 noteGroups
├── public/                    原样拷进 dist/
│   ├── images/                公开图片：32 个文件，当前只有 8 个被引用
│   └── private-assets/        ⚠ 名字有误导：全是公开可下载的密文（index.json + blobs/*.bin）
├── src/
│   ├── App.tsx                路由表：/ · /documents · /docs/:id · /sync（/timeline 重定向回 /）
│   ├── pages/                 Home（含主人解锁）· DocumentPage · DocumentsPage · SyncPage
│   ├── components/            public-home · private-space · dialogs · markdown-content · article-search
│   │                          hero-carousel · site-header · site-footer · document-card · private-timeline（解锁后混合时间轴）
│   │   └── ui/                shadcn 组件 53 个，实际只用 dialog
│   ├── data/                  ⛔ 生成物：public-documents.ts · encrypted.ts
│   │                          演示密文：encrypted-document.ts ｜ 手写常量：hero-images.ts · site-links.ts ｜ timeline.ts（从 public-documents 派生，供私人时间轴取公开条目）
│   ├── content/links/*.ts     页脚链接，放一个文件就自动注册
│   ├── lib/                   crypto.ts（WebCrypto）· content-loader.ts（按需加载正文）
│   │                          sync-protocol.ts（⚠ 前后端共用协议）· utils.ts
│   ├── hooks/                 use-media-query.ts（768px 分界，决定是否渲染图片）
│   └── types/                 content.ts · site-link.ts
├── relay/                     局域网同步服务（Fastify 5），独立 tsconfig，用 tsx 直接运行
│   ├── src/                   server.ts（路由、鉴权、SSE）· content.ts（落盘、冲突）· git.ts
│   │                          store.ts（状态文件）· config.ts · main.ts
│   ├── test/                  vitest 单测
│   └── relay.config.json      名称、端口、siteUrl、git
├── scripts/
│   ├── generate-content.mjs   content/ → src/data/public-documents.ts（每次 build 自动执行）
│   ├── migrate-content.mjs    ⚠ 一次性迁移：读 ../reference-blog，会改写 content/ 与图片
│   ├── encrypt-private.mjs    ⚠ 读 ../reference-blog 的私人随笔并生成密文；硬性要求 12 篇、13 图
│   └── verify.mjs             Playwright 冒烟验收，输出截图到 verification/
├── verification/              verify.mjs 的截图输出
├── dist/                      构建产物（已被 .gitignore 忽略）
└── *.md 与各配置文件            见 §2
```

项目根之外、被脚本或文档引用的目录（`app/` 的上一级）：

```text
<工作区>/
├── app/                     ← 本项目
├── reference-blog/          旧站副本，是 migrate / encrypt 脚本的数据源；其中的 private-src/ 不要读
├── reference-blog0614/      更早的旧站，首页签名与 bggroup 图片的来源
├── local-private/           ⛔ 私人随笔与图片的明文原件
├── backups/                 迁移内容前的完整备份
├── backend-requirements.md  云端后端 API 合同
└── verification/            早期截图
```

## 6. 五条关键数据流

1. **公开内容**：`content/*.md` →（构建时）`scripts/generate-content.mjs` → `publicDocuments[]` 进入主包 → 打开文章时按需加载该 `.md` → 懒加载的 `MarkdownContent` 渲染。搜索在**首次打开搜索框时**加载全部正文并转成纯文本。
2. **主人解锁**：密码 → PBKDF2（210,000 次，SHA-256）→ AES-GCM-256 解开 `OWNER_JOURNAL_PAYLOAD`（当前 25 条）→ **立即进入私人空间**。图片密文存放在小索引 `public/private-assets/index.json`（路径 → file / iv / mime / size / hash）和逐张二进制密文 `blobs/*.bin`（原始 AES-GCM 密文+tag 字节，无 Base64）。**仅桌面端（≥768px）**在当前展示内容涉及图片时才懒加载索引并下载对应单张 `.bin` 解密为 Blob URL（`src/hooks/use-private-images.ts`），逐张就绪逐张渲染（`MarkdownContent` 传 `images={false}` 时只渲染 `blob:` 图），状态提示只出现在对应随笔内，单张失败只重试该张；**手机端不请求索引和图片密文**。退出时中止下载、清空状态并撤销 URL。增量导入微博到私人随笔用 `npm run import:weibo`（`scripts/import-weibo-journal.mjs`，支持 `--dry-run`，只追加不重建，勿用旧的 `encrypt-private.mjs` 覆盖新状态）；增量导入**纯文本随笔**用 `npm run import:journal:text -- --file <txt> [--dry-run]`（`scripts/import-journal-notes.mjs`，每条以「YYYY年M月D号」开头，正文里的相对路径图片会一并加密，标题自动取正文前 14 字——开头别写成「数字 + 逗号」，会被当列表序号剥掉）；导入微博到公开「空间说说」分类用 `npm run import:weibo:public`（写 `content/posts/空间说说/` 与 `public/images/weibo/`，随后运行 `npm run generate:content`）；三个加密脚本都通过 `scripts/lib/private-assets-store.mjs` 写入同一拆分格式。弹窗按真实原因报错（密码不正确 / 非 HTTPS / 数据损坏）。不要改回"图片下完再进入"或整包 manifest。
3. **手机同步**：森记或浏览器同步页通过 6 位配对码换令牌 → `POST /api/sync` → relay 校验、按稳定 `documentId` 写文件、保留 Web 管理的标签 → 重新生成文档索引（索引失败不影响已写入文件的返回结果，会在终端和 SSE 报错）→ 通过 SSE 推送进度；此阶段不执行 Git。私密随笔连同图片只写入 `private-sync/`（图片在 `private-sync/images/`，正文引用改写为 `../../images/<name>` 本地相对路径，绝不写 `public/`）。电脑终端逐篇打印状态与拒绝原因；单篇被拒时 APP 弹窗列出篇名和服务端 `message` 并在列表标红「同步失败」（`lastStatus === "rejected"`），手机端图片丢失或超 3MB 也会提醒。APP 界面只有“标签”，`android/app/src/com/juyao/mori/TagRules.java` 内置当前标签并处理旧 `target` 迁移：私密标签优先派生 `essay`，技术 / 技术栈派生 `tech`，其余派生 `note`，线协议保持不变。Web 标签管理通过 `GET /api/documents` 与 `PATCH /api/documents/:id/tags` 直接修改电脑本地元数据，无需回传 APP。
4. **独立部署**：用户在森记或浏览器同步页点击“推送部署” → `POST /api/deploy` → relay 只暂存公开内容、公开手机图片与生成的文档索引 → 按配置提交、推送。`RELAY_GIT=0` 时部署被拒绝，同步仍可使用。
5. **构建**：`npm run build` = `generate:content` → `tsc -b` → `vite build`（`base: './'`）；`npm run build:android` 使用旧工程的免 Gradle 原生 Java 工具链构建并签名森记 APK。

## 7. 已知问题（容易误导你的那些）

1. 首页底部已恢复"查看更多公开文档"链接进入 `/documents`，全部文档页已改为左侧分类树 + 右侧列表布局；`scripts/verify.mjs` 若在本地恢复，需核对分类选择器等断言是否适配新页面。`DESIGN.md:26` 仍漏写顶栏的"手机同步"图标。
2. `relay/relay.config.json:4` 的 `siteUrl` 指向参考站 `https://uaoui.github.io/`，不是主人主页；同步页的"公开主页 ↗"会跳错。
3. 索引生成器只读 `description`（`scripts/generate-content.mjs:68`），而 12 篇文章用的都是 `excerpt`，手写摘要全部没有生效。
4. `category: 随笔` 的文章会被生成器**静默排除**；没有 `date` 的文档同样会被静默排除。
5. **新增私人随笔只有一条通路**：`scripts/encrypt-private.mjs` 只读 `../reference-blog`，并且硬性要求恰好 12 篇、13 张图（`:80`、`:87`），不能用来加新篇；新篇要走 `npm run import:journal:text -- --file <txt>`（见 §6 第 2 条）。手机同步来的"私密随笔"会以**明文**落到 `private-sync/`，**不会自动**进入加密包，需整理成带「YYYY年M月D号」前缀的文本后再导入。
6. 52 个未使用的 shadcn 组件、`DesignDialog`、单篇加密文档（全局只有一个演示密文 `LOCKED_DOCUMENT_PAYLOAD`）都是演示期残留，不要在它们之上继续搭建。
7. 站点使用根绝对路径（`/images/...`、`/private-assets/...`），只能部署在**域名根**，不能放在 `用户名.github.io/仓库名/` 下。
8. **GitHub Pages 在主人网络下很慢且不稳定**：2026-12-26 实测，旧的 2.58 MB 整包 `manifest.json` 在浏览器里下载了 144 秒，小片段请求也会超时。已改为拆包按需加载（索引约 6 KB，单图几十到几百 KB），慢网络下单篇内的图片仍可能要等一会儿才出现，但不再互相阻塞，也不是解密失败。

完整的问题清单、证据与修法见 `ARCHITECTURE.md` §5。

## 8. 交付前检查

- 改了 `content/` → 运行 `npm run generate:content`，确认 `src/data/public-documents.ts` 只发生预期变化。
- 至少跑通：`npx tsc -b`、`npm run typecheck:sync`、`npm run lint`、`npm run test:sync`。
- 改了 Markdown 渲染或图片逻辑 → 在 375px 宽度下确认页面里没有 `<img>`。
- 改了 `src/lib/sync-protocol.ts` → 前端和 relay 一起改，一起测。
- 改了文档里描述的行为 → 同步更新 `README.md`、`DESIGN.md` 和 `scripts/verify.mjs`。
- 公开站点已于 2026-12-26 由 Actions 发布到 `https://uaoui.github.io/`；但不要声称"云同步""账号体系"可用，这些都还没实现。
