# MORI 架构评估与优化路线

> 评审日期：2026-12-26。
> 方法：通读全部源码、脚本、配置与文档，并实际运行检查（见 §9）。未查看任何私人明文与截图内容。
> 与其他文档的关系：`README.md` 回答"怎么用"，`DESIGN.md` 回答"产品与安全方案"，本文回答"**架构怎么样、哪里会卡住、下一步怎么改**"。接手用的精简版在 `AGENTS.md`。
> 文中每条问题都带代码位置；行号对应评审当日的代码。

## 0. 结论先行

**总体评价：边界清晰、防御意识到位的小型项目，核心设计不需要推倒重来。** 三个平面（公开静态站、加密私人空间、局域网 relay）彼此独立，可以单独替换；relay 的鉴权、限流、路径校验、冲突处理都做对了；文档对"什么没做"也很诚实。

**主要短板不在核心设计，而在四处外围：**

1. **环境没有护栏。** Node 版本没有任何约束，版本不对时报错极具误导性（E-1）。
2. **文档、测试与代码已经漂移。** 冒烟验收脚本引用了已删除的界面，README 与 DESIGN 共有 6 处与代码不符（D-1 ~ D-3）。
3. **内容管线是一次性迁移，不是可持续的流水线。** 私人随笔没有增量通道、手写摘要被忽略、标签只写不读、搜索是运行时全量加载（X-1、X-4、X-5、C-2）。
4. **带着演示期的负担。** 53 个 UI 组件只用 1 个，58 个运行时依赖约 38 个用不到，4.9 MB 图片有 58% 未被引用，单篇加密文档只是空壳（X-2、X-7、P-1）。

| 维度 | 评级 | 一句话 |
|---|---|---|
| 分层与边界 | A− | 三平面解耦，协议单一来源；脚本层有重复逻辑 |
| 安全与隐私（在其声明的威胁模型内） | B+ | relay 扎实；四位密码是已知硬伤；有两处首次提交前的隐私隐患 |
| 功能正确性 | B | 核心流程正确，类型、单测、构建全部通过；有 1 处配置错误和几处内容层小错 |
| 扩展性 | B− | 加公开文档、页脚链接极好；加私人随笔、加密单篇、标签、大规模搜索都没有通路 |
| 性能与体积 | B− | 懒加载设计好；但首屏轮播 1.3 MB、58% 无用图片、解锁时整包下载 2 MB |
| 可测试性 | B− | relay 有 18 个单测；前端逻辑零单测，冒烟测试已失效，没有 CI |
| 文档一致性 | C+ | 文档诚实且详尽，但 6 处漂移，`info.md` 过时，`content/notes` 容易被误当成文档 |

## 1. 系统全景

```text
浏览器 ─ HashRouter：/ · /documents · /docs/:id · /timeline · /sync

  公开平面   content/*.md ─(build)─▶ publicDocuments[]（元数据，进主包）
                                     ├─ 打开文章 ─▶ 按需加载该篇 .md ─▶ MarkdownContent（懒加载）
                                     └─ 打开搜索 ─▶ 加载全部正文 ─▶ 转纯文本 ─▶ 子串匹配

  私人平面   主人密码 ─▶ PBKDF2 ─▶ AES-GCM 解密 12 篇随笔 + 13 张图片
             （密文随静态站公开下发；密钥只在内存；退出即清除）

  同步平面   SyncPage ─▶ /api/*（局域网 · Bearer 令牌 · SSE 进度）
                         │
                 relay（Fastify :5178，同时托管 dist/）
                         │  配对码 → 令牌 → zod 校验 + 限额 → 写文件 → 重跑索引 → git → SSE
                         ├─▶ content/ 与 public/images/mobile   （公开，进 git）
                         └─▶ private-sync/                       （明文，不进 git）
```

三个平面的信任边界各不相同，这是整个设计里最值得保留的部分：

- **公开平面**没有任何秘密，可以部署到任何静态托管。
- **私人平面**的密文是公开的，安全性完全依赖密码强度和浏览器端的解密实现。
- **同步平面**只在自己的局域网里可信，靠私网地址白名单 + 配对令牌把关。

## 2. 分层与目录职责

| 层 | 位置 | 职责 | 依赖方向 |
|---|---|---|---|
| 内容 | `content/` | 公开 Markdown 的唯一事实源 | 被脚本和前端读取 |
| 构建 | `scripts/generate-content.mjs` | 解析 frontmatter，生成元数据索引 | `content/` → `src/data/` |
| 展示 | `src/pages/`、`src/components/` | 5 个路由与可复用组件 | 依赖 `data/`、`lib/` |
| 数据 | `src/data/` | 生成物（索引、密文）与手写常量 | — |
| 领域逻辑 | `src/lib/` | 加解密、内容加载、同步协议 | — |
| 服务 | `relay/` | 局域网同步 | 反向依赖 `src/lib/sync-protocol.ts` 与 `scripts/generate-content.mjs` |
| 运维脚本 | `scripts/migrate-content.mjs`、`encrypt-private.mjs`、`verify.mjs` | 迁移、生成密文、验收 | 依赖项目根之外的 `../reference-blog` |

**值得知道的三个跨层耦合点：**

- `relay/src/server.ts:235` 用子进程调用 `scripts/generate-content.mjs`。服务在运行期依赖一个构建脚本。
- `relay/` 直接 `import` 前端目录下的 `src/lib/sync-protocol.ts`。这是有意为之的好设计（协议单一来源），但意味着前端目录不能单独发布。
- `src/pages/Home.tsx:8` 静态 `import` 密文常量。将来换成云端接口时必须改页面组件（X-9）。

## 3. 关键设计决策

| 决策 | 位置 | 为什么好 | 代价与边界 |
|---|---|---|---|
| 内容即文件，构建期生成索引 | `content/`、`scripts/generate-content.mjs` | 加文档等于加文件；每篇 `.md` 自动成为独立 chunk | frontmatter 约定是隐式的（C-2）；脚本是迁移产物（X-6） |
| 三个平面物理隔离 | `src/`、`relay/`、`public/private-assets/` | 任一平面可单独替换，relay 不跑也不影响站点 | 耦合点隐式，见 §2 |
| 前后端共用一份协议 | `src/lib/sync-protocol.ts` | 单一事实源，两套 tsconfig 都会检查它 | 改动必须两端同步（X-3） |
| Hash 路由 | `src/main.tsx` | 纯静态托管没有 404，relay 托管也简单 | 路由状态只能靠 `location.state`，语义弱（R-4） |
| 条件渲染实现移动端省流 | `src/hooks/use-media-query.ts` | 真正的零图片请求，而不是 CSS 隐藏 | 私人图片仍被下载并解密（P-2）；768px 断点散落在 3 处 |
| 浏览器端加解密 | `src/lib/crypto.ts` | 密码不出浏览器；密钥不可导出；每次随机 IV | 公开密文加弱密码等于可离线穷举（S-1） |
| relay 直接写文件 | `relay/src/content.ts` | 与现有 `content/` 管线无缝衔接 | 强依赖目录结构；没有删除语义（R-3） |
| 冲突时保留副本 | `relay/src/content.ts:143` | 永不覆盖电脑端的修改；`.conflict-` 文件不会进入索引 | 副本需要人工处理 |
| `rehypeRaw` + `rehypeSanitize` | `src/components/markdown-content.tsx:38` | 兼容旧站 HTML，同时防 XSS | 内联 `style` 会被剥离；消毒 schema 需要持续维护 |

## 4. 分维度评估

### 4.1 分层与边界 — A−

**好的一面。** 代码量不大（前端约 36 个 TS/TSX 文件、relay 6 个文件，均不含 `components/ui/`），但每一层职责单一：`lib/` 没有界面代码，`pages/` 只做编排，`data/` 只有数据。协议、配置、加密各自是一个文件，读一遍就能建立心智模型。relay 的配置分三层（默认值 → `relay.config.json` → 环境变量），覆盖方式清晰。

**扣分点。** 脚本层有重复逻辑：Markdown 转纯文本有三份实现（`src/lib/content-loader.ts:11`、`scripts/generate-content.mjs:28`、`src/components/private-space.tsx:8`），frontmatter 解析和摘要生成在 `migrate-content.mjs` 与 `generate-content.mjs` 里各写了一遍。三份 tsconfig、两条类型检查命令，`build` 不包含 relay 的类型检查（E-2）。

### 4.2 功能正确性 — B

**可以确认正确的部分**（类型检查、18 个 relay 单测、构建全部通过，见 §9）：

- 文档索引与 `content/` 一致（25 篇，日期倒序，分类与年份正确）。
- relay 的配对、令牌、落盘、私密隔离、限额、冲突副本都有单测覆盖。
- 加解密使用标准原语，Node 端加密（密文后接 16 字节认证标签）与浏览器端解密格式一致。据 DESIGN.md §10 的记录，浏览器内解锁验收曾通过；本次因 D-1 与缺少主人密码未能复跑。
- Markdown 渲染先解析原生 HTML 再消毒；`blob:` 协议只对私人图片放行。

**现在就不对的部分：** relay 的公开主页地址指向了参考站（C-1）；手写摘要全部没生效，摘要里还会漏出 VuePress 的 `:::` 语法（C-2）；有 2 个死链（C-3）。

**特定条件下才会出问题的部分：** 见 §5 的 R 组，共 5 项。

### 4.3 扩展性 — B−

这个项目的扩展性**很不均匀**，要分开看：

| 想做什么 | 现在的体验 | 评价 |
|---|---|---|
| 加一篇公开文档 | 放一个 `.md` 文件，`npm run build` | 很好 |
| 加一个页脚链接 | 放一个 `.ts` 文件，自动注册 | 很好 |
| 加一个页面 | 建 `pages/*.tsx`，在 `App.tsx` 加一行路由 | 好 |
| 加一个同步目标 | 改 3 ~ 4 处（协议常量、zod 枚举、分类映射、笔记分组映射） | 一般（X-3） |
| 给文章加标签并展示 | 标签已写进 frontmatter，但没有任何地方读取 | 无通路（X-4） |
| 加一篇私人随笔 | 没有通路，加密脚本硬性要求恰好 12 篇 | 无通路（X-1） |
| 加密单篇文档 | 只有演示空壳 | 无通路（X-2） |
| 内容量涨到几百篇 | 搜索要发几百个请求，列表没有分页 | 有上限（X-5） |
| 把私人随笔搬到云端 | 必须改 `Home.tsx` | 缺一层抽象（X-9） |

另外两个现成的扩展位值得留意：`TimelineEvent.kind` 已为"非文档节点"留了 `'节点'` 这个取值（`src/types/content.ts:59`），但 `src/data/timeline.ts` 目前只是文档的一比一映射，没有任何代码会产生节点。

### 4.4 安全与隐私 — B+

**在其声明的威胁模型内做得是对的：**

- relay：私网地址白名单（`relay/src/config.ts:123`）；令牌 32 字节随机、落盘只存哈希、比较用 `timingSafeEqual`（`relay/src/store.ts:105`、`:129`）；配对码 6 位、10 分钟有效、每 IP 10 分钟 10 次（`relay/src/server.ts:143`）；请求体 40 MB 上限加 zod 校验；笔记目录、图片目录、图片文件名三重防路径穿越；私密目标永远不会进入 git 暂存列表；状态文件先写临时文件再重命名。
- 前端：PBKDF2 210,000 次加 AES-GCM-256，密钥 `extractable: false`；退出时清空状态并撤销所有 Blob URL。

**硬伤与隐患：** 四位数字密码配公开密文，多核 CPU 上几分钟就能穷举，README 与 DESIGN 已如实声明（S-1）；`public/private-assets/` 这个目录名会让人误以为它是私有的（S-2）；首次 `git init` 之前有两处必须处理：私人标题硬编码在 `scripts/verify.mjs` 里（S-7），私人空间截图所在的 `verification/` 没有被 `.gitignore` 排除（S-8）。

### 4.5 性能与体积 — B−

**好的一面。** 首页只带元数据；每篇正文是独立 chunk；Markdown 渲染器（357 KB）和同步页（25 KB）都是懒加载。主包 392 KB（gzip 后 137 KB），CSS 110 KB（gzip 后 21 KB），对一个内容站来说可以接受。

**可以省掉的体积：**

| 项目 | 现状 | 可省 |
|---|---|---|
| `public/images/` | 32 个文件，4.90 MB | 只有 8 个被引用（2.05 MB），其余 2.85 MB 白白发布 |
| 桌面首屏轮播 | 7 张图全部加载，约 1.3 MB | 只加载当前和下一张 |
| 解锁私人空间 | 随笔解密后立即进入；图片已拆成 `index.json`（约 6 KB）+ `blobs/*.bin` 单张密文，桌面端打开对应随笔才按需下载解密，手机端零图片请求（2026-12-26 已完成） | — |
| 主包里的私人密文 | 24 KB | 改成解锁时动态 `import` |
| 依赖 | 58 个运行时依赖，约 38 个用不到 | 安装时间和安全审计噪音 |

### 4.6 可测试性 — B−

relay 有 18 个 vitest 单测，覆盖了最容易出事的落盘与冲突逻辑，这是加分项。缺口在三处：前端逻辑（内容加载、搜索、加解密）没有任何单测；最关键的"公开产物里不含私人明文"扫描，写在一个需要 `OWNER_PASSWORD` 的浏览器验收脚本末尾（`scripts/verify.mjs:233`），而这个扫描本身并不需要密码；没有 CI，所有检查都靠人记得去跑（T-1）。而这个人会忘的证据，就是冒烟测试已经失效了（D-1）。

### 4.7 文档一致性 — C+

README 与 DESIGN 写得诚实、具体，"当前边界""已验证与未验证"这类章节很少见，值得保留。问题在于没有机制保证它们跟着代码走，已经积累了 6 处漂移（D-2、D-3）。另外 `info.md` 是脚手架输出，版本号已过时；`content/notes/` 下是主人的站点内容，文件名（`guide.md`、`introduce.md`）却很像项目文档，容易被误读（D-4）。

## 5. 问题清单

优先级：**P0** 现在就会造成误判或无法工作；**P1** 上线或继续开发前应处理；**P2** 建议处理。

编号含义：E 环境，D 文档与测试漂移，C 当前行为不符，R 健壮性，X 扩展性，P 性能与体积，S 安全与隐私，T 可测试性。

### 5.1 P0

**E-1 · Node 版本没有任何约束**

- 现象：`npm run lint` 报 `structuredClone is not defined`；`npm run test:sync` 报 `'node:fs/promises' does not provide an export named 'constants'`；`npm run dev` 与 `build` 直接被 Vite 拒绝。这些报错看起来都像代码问题，实际是 Node 太旧。
- 证据：本机 Node 为 16.14.2（`D:\Vue\Node`，注册表 `HKLM\SOFTWARE\Node.js`）。`vite@7.3.0` 要求 `^20.19.0 || >=22.12.0`，`vitest@5.1.2` 要求 `^22.12.0 || ^24.0.0 || >=26.0.0`。`package.json` 没有 `engines`，仓库里也没有 `.nvmrc`。2026-12-27 更新：本机已正式安装 Node 22.24.0 到 `D:\NodeJS\node22` 并置于系统 PATH 最前，上述报错不再复现；但 `engines`/`.nvmrc` 仍缺失，本条未关闭。
- 影响：任何人换一台机器都可能得出"项目坏了"的结论；`info.md` 记录的 Node 20 环境也已经不满足 vitest 5。
- 修法：

  ```json
  // package.json
  "engines": { "node": ">=22.12.0" }
  ```
  ```text
  // .nvmrc
  22
  ```
  ```ini
  // .npmrc —— 版本不符时直接报错，而不是只打印警告
  engine-strict=true
  ```

**D-1 · 冒烟验收脚本已经失效**

- 现象：`scripts/verify.mjs:81` 与 `:200` 会点击一个名为"查看更多公开文档"的链接，但这个链接在 `src/` 里已经不存在。
- 证据：全仓库搜索该字符串，只命中 `verify.mjs` 自身的两行。首页的"更多"现在是悬停下拉菜单（`src/components/public-home.tsx:151`），只展开被折叠的分类，不跳转。
- 影响：验收脚本在桌面端第 81 行就会超时失败，后面的隐私扫描也跑不到。README 里"浏览器验收"这一节描述的保障，目前实际上并不存在。
- 修法：见 §10 的决定 1。推荐在首页"最近写下的内容"标题右侧恢复一个跳转到 `/documents?category=…` 的链接，这样验收脚本、README、DESIGN 三者同时恢复正确。

### 5.2 P1

| 编号 | 现象与证据 | 影响 | 建议 |
|---|---|---|---|
| **C-1** | `relay/relay.config.json:4` 的 `siteUrl` 是 `https://uaoui.github.io/`，即 CREDITS.md 里写明的参考站 | 同步页"公开主页 ↗"会跳到别人的网站 | 改成主人主页，或删掉该字段（界面会自动隐藏链接） |
| **C-2** | 索引生成器只读 `description`（`scripts/generate-content.mjs:68`），而 12 篇文章全部使用 `excerpt`，没有一个用 `description`。另外两套 Markdown 转纯文本的实现都不认识 VuePress 的 `::: details` 容器语法 | 手写摘要全部没生效。例：《记录成长，记录问题》的摘要里直接出现了 `::: details 解决方案` | 改为 `data.description ?? data.excerpt`；`plainText` 里删除 `^:::.*$` 行 |
| **C-3** | `content/notes/index.md:30`、`:33` 链接到 `/znote/other/friends.html`，`public/` 下没有这个文件。`markdown-content.tsx:21` 的 `resolveHref` 只映射 `/posts/`、`/notes/` 前缀，而全部内容里没有一条这种链接 | 2 个死链：静态托管下 404，relay 下跳回首页；映射逻辑命中 0 条 | 改写或删除这 2 个链接；`resolveHref` 要么接上真实约定，要么删除 |
| **C-4** | 首页没有通往完整文档列表的显式入口，唯一的路径是页脚的"全部文档" | 访客很难发现另外 20 篇；与 README、DESIGN 的描述不符 | 同 D-1 的修法 |
| **X-1** | `scripts/encrypt-private.mjs:11` 只从 `../reference-blog` 读取私人随笔，`:80` 与 `:87` 硬性要求恰好 12 篇、13 张图。relay 的"私密随笔"目标把新内容以明文写进 `private-sync/`，没有任何后续步骤 | 新写的私人随笔永远进不了加密包；加密脚本只要文章数量变化就会报错 | 见 §6 阶段 2 |
| **S-7** | 私人随笔的标题和路由硬编码在 `scripts/verify.mjs:103`、`:107`、`:151`、`:236` | 如果仓库公开，这些标题会泄露 | 把扫描用的关键词移到不入库的文件；仓库保持私有 |
| **S-8** | `verification/` 没有被 `.gitignore` 排除，而 `scripts/verify.mjs:157` 会把解锁后的私人空间截图存为 `verification/desktop-private.jpg` | 首次提交就会把私人随笔的页面截图提交进仓库 | `.gitignore` 加入 `verification/`，至少排除 `verification/*private*` |
| **S-2** | `public/private-assets/` 位于 `public/` 下，会原样发布，名字却像私有目录 | 将来很容易有人把明文放进去 | 改名为 `public/encrypted-assets/`，同步修改 `encrypt-private.mjs:91` 与 `Home.tsx:73` |
| **D-2** | README 三处与代码不符：`:5` 与 `:62` 说"更多"进入 `#/documents`；`:137` 提到的"浏览器内新增私人随笔"功能已被移除（`verify.mjs:154` 反向证实） | 误导使用者与新接手的助手 | 随 C-4 的决定一并修订 |
| **D-3** | DESIGN.md 三处与代码不符：`:20` 同 README；`:26` 说顶栏只有品牌、搜索、钥匙，实际还有"手机同步"图标（`site-header.tsx:43`）；`:31` 说私人随笔"完整正文直接展开"，实际是超过 300 字先显示摘要再进入独立页（`private-space.tsx:148`） | 同上 | 修订这三行 |

### 5.3 P2

**R · 健壮性（特定条件下触发）**

| 编号 | 现象与证据 | 触发条件 | 建议 |
|---|---|---|---|
| R-1 | 搜索索引用 `Promise.all` 加载全部正文（`article-search.tsx:29`），一篇失败则整个索引失败 | 任何一篇文档 `locked` 或加载出错 | 改用 `Promise.allSettled`，逐篇降级 |
| R-2 | relay 先写图片、再写笔记（`server.ts:204` → `:206`）。笔记失败时该条记为 `rejected`，但已落盘的图片仍在提交列表里 | 图片合法而笔记写入抛错 | 两个都成功后再把文件加入提交列表，或失败时删除已写的图片 |
| R-3 | 电脑端删掉的笔记，手机再同步时会以 `updated` 状态重新写回（`relay/src/content.ts:151`） | 电脑删文件后手机同步同一篇 | 明确删除语义：按 `previous` 记录视为更新是合理的，但应告知用户，或提供"从电脑删除"的操作 |
| R-4 | 登录框的开关来自 `location.state.ownerLogin`（`Home.tsx:44`），关闭对话框不会清掉这个 state | 在首页关闭登录框，跳到别的页再按后退，登录框会重新弹出 | 消费后用 `navigate('.', { replace: true, state: null })` 清理，或改用查询参数 |
| R-5 | 文档卡片对非 `fullPage` 文档的点击没有任何效果（`DocumentsPage.tsx:28`） | 索引里出现 `fullPage: false` 的文档 | 目前生成器总是写 `fullPage: true`，可连同 `fullPage` 字段一起移除 |

**X · 扩展性**

| 编号 | 现象与证据 | 影响 | 建议 |
|---|---|---|---|
| X-2 | 单篇加密文档是演示残留：全部文档共用一个 `LOCKED_DOCUMENT_PAYLOAD`（`encrypted-document.ts`），正文格式是旧的 `body: string[]`；`types/content.ts:26` ~ `:29` 的 `locked`、`fullPage`、`body`、`sections` 只有这条链路在用；`DesignDialog`（`dialogs.tsx:195`）没有任何引用 | 看起来支持，实际不可用，容易让人在其上搭建 | 要么删除，要么按 DESIGN.md §6 做成真正的构建期逐篇加密 |
| X-3 | 新增一个同步目标要改 3 ~ 4 处：`sync-protocol.ts:17` 的常量、`server.ts:41` 的 zod 枚举、`content.ts:77` 的分类映射；如果是新的笔记分组还要改 `generate-content.mjs:45` | 协议号称单一来源，实际不是 | zod 枚举与分类映射改为从 `SYNC_TARGETS` 派生 |
| X-4 | relay 把 `tags` 写进 frontmatter（`relay/src/content.ts:78`），但索引生成器不读，搜索也不搜（`article-search.tsx:51`） | 标签是只写不读的数据 | 索引输出 `tags`，搜索范围加入标签，可选加标签筛选 |
| X-5 | 搜索在首次打开时对每篇文档发一个请求并全量转纯文本；文档列表没有分页；时间轴是文档的一比一映射 | 估算超过 100 ~ 200 篇后，首次搜索延迟和 chunk 数量会明显变差 | 达到这个规模前改为构建期生成 `search-index.json` |
| X-6 | 重复实现：Markdown 转纯文本有 3 份（见 4.1）；`migrate-content.mjs:51` ~ `:96` 与 `generate-content.mjs:48` ~ `:84` 是同一套逻辑的两个副本 | 修一个漏两个，C-2 就是例子 | 抽出 `scripts/lib/content.mjs`，三个脚本共用 |
| X-7 | `src/components/ui/` 有 53 个组件，应用只引用 `dialog`；58 个运行时依赖里，直接用到的 18 个，加上 `tsx` 与 `@radix-ui/react-dialog` 共 20 个，其余约 38 个只被未使用的组件引用或完全没有引用 | 安装时间、依赖审计噪音、阅读负担 | 删除未使用的组件与依赖；确有需要的可以随时用 shadcn CLI 加回 |
| X-8 | `vite.config.ts:8` 设了 `base: './'`，`index.html:8` 用相对路径，但 `Home.tsx:44`、`hero-images.ts:13` ~ `:18`、封面字段和正文里的图片全是根绝对路径 `/images/...`、`/private-assets/...` | 站点只能部署在域名根，放在 `用户名.github.io/仓库名/` 下会全部 404 | 要么在 README 明确"必须部署在域名根"，要么统一改成 `import.meta.env.BASE_URL` 前缀 |
| X-9 | `Home.tsx:8` 静态 `import` 密文常量，私人日志没有数据访问层 | DESIGN.md §9 与 `../backend-requirements.md` 定义的云端接口无法在不改页面组件的前提下接入 | 抽出 `lib/journal-source.ts`，见 §8 |

**P · 性能与体积**

| 编号 | 现象与证据 | 影响 | 建议 |
|---|---|---|---|
| P-1 | `public/images/` 有 32 个文件共 4.90 MB，被引用的只有 8 个（2.05 MB）。`toppic/` 12 个文件 1.31 MB 全部未引用，`bggroup/` 11 个里 5 个未引用，另有 6 个零散文件未引用。根因是 `migrate-content.mjs:104` 整目录复制 | 每次发布多传 2.85 MB；`dist/` 共 9.0 MB，图片占 5.0 MB | 生成器输出一份"被引用图片清单"，只复制清单内的文件；删除前请主人确认（决定 3） |
| P-2 | ~~解锁后后台整包下载 `manifest.json` 并解密全部图片~~ **已解决（2026-12-26）**：拆为 `index.json` + 单张二进制密文 `blobs/*.bin`，桌面端按当前展示随笔逐张加载、逐张显示、失败单张重试；手机端完全不请求索引与图片密文（`src/hooks/use-private-images.ts`、`src/components/private-space.tsx`） | — | — |
| P-3 | 轮播的 7 个 `<img>` 渲染在同一个容器里（`hero-carousel.tsx:64`），都处在视口内，所以桌面首屏会加载全部 7 张，约 1.3 MB | 首屏变重 | 只渲染当前与下一张，或给非当前图设置真实的延迟加载 |
| P-4 | 私人随笔密文（`encrypted.ts`，24 KB）被打进主包 | 所有访客都会下载 | 改为解锁时动态 `import` |
| P-5 | 主包 `index-*.js` 392 KB（gzip 后 137 KB），没有进一步拆分 | 目前可接受 | 需要时用 `rollup-plugin-visualizer` 分析后再拆 |

**S · 安全与隐私**

| 编号 | 现象与证据 | 影响 | 建议 |
|---|---|---|---|
| S-1 | 主人密码是四位数字，密文随静态站公开；PBKDF2 210,000 次（`crypto.ts:5`）。README:52 与 DESIGN.md:166 已如实声明 | 一万种组合，多核 CPU 上几分钟即可穷举 | 不适合高敏感内容；换成高强度密码，或按 DESIGN.md §4 迁到带鉴权的后端 |
| S-3 | SSE 的令牌通过查询串传递（`SyncPage.tsx:197`，服务端 `server.ts:108` 接受） | 令牌可能出现在代理日志与浏览器历史中 | 用令牌换一个短期一次性的 SSE ticket |
| S-4 | CORS 设为 `origin: true`（`server.ts:124`），且 `/api/health`、`/api/info` 不需要鉴权 | 局域网内任何网页都能探测到 relay 在运行，并读出主机名、局域网 IP 和最近一次提交 | 把 `info` 纳入鉴权；CORS 只放行自己的 origin |
| S-5 | 主人密码输入框设置了 `autoComplete="current-password"`（`dialogs.tsx:72`） | 浏览器可能提示保存主人密码 | 改为 `autoComplete="off"` |
| S-6 | 同步上传的图片只校验扩展名与 Base64 字符集（`relay/src/content.ts:16`、`:40`），不校验文件内容 | 理论上可以上传任意字节，只是以图片扩展名发布 | 写入前校验文件头（JPEG、PNG、WebP 的魔数） |

**E · 工具链，D · 文档，T · 测试**

| 编号 | 现象与证据 | 影响 | 建议 |
|---|---|---|---|
| E-2 | `scripts/*.mjs` 不在任何类型检查内；`eslint.config.js:19` 对 relay 也使用 `globals.browser`；`npm run build` 不跑 relay 的类型检查 | 脚本层的错误只能等到运行时 | 给 `scripts/` 加 `// @ts-check` 与 JSDoc；relay 单独一组 ESLint 配置；`build` 前串联 `typecheck:sync` |
| D-4 | `info.md` 是脚手架输出（Vite 7.2.4，实际 7.3.0，路径还是 `/mnt/agents/output/app`）；`content/notes/` 是站点内容却像项目文档；`DESIGN.md:149` 引用的 `backend-requirements.md` 在项目根之外 | 误导读者 | 删除 `info.md`；在 `content/` 下放一个 `README.md` 说明这是站点内容 |
| T-1 | 前端逻辑没有单测；隐私扫描被困在需要密码的验收脚本末尾；没有 CI | 回归只能靠人发现 | 把隐私扫描抽成独立的 `scripts/scan-dist.mjs`；加一条 GitHub Actions：类型检查、lint、单测、构建、扫描 |

## 6. 优化路线

每个阶段都能独立交付。规模：S 半天以内，M 一到两天，L 更多。

| 阶段 | 目标 | 内容 | 解决的编号 | 规模 |
|---|---|---|---|---|
| **0** | 护栏 | 加 `engines`、`.nvmrc`、`.npmrc`；处理 C-4 并修复 `verify.mjs`；`.gitignore` 排除 `verification/`；修正 `relay.config.json`；修订 README 与 DESIGN 的 6 处漂移；删除 `info.md`，在 `content/` 下加一份说明 | E-1、D-1、D-2、D-3、D-4、C-1、C-4、S-7、S-8 | S |
| **1** | 统一内容管线 | 抽出 `scripts/lib/content.mjs`，供三个脚本共用；支持 `excerpt`；处理 `:::` 语法；索引输出 `tags`；只复制被引用的图片 | C-2、X-4、X-6、P-1 | M |
| **2** | 私人随笔增量加密 | 加密脚本改读 `../local-private/content`；去掉硬编码数量；逐篇加密；relay 的私密目标增加"收件箱 → 确认入库 → 加密"流程；图片按需解密 | X-1、P-2、P-4 | M 到 L |
| **3** | 清理演示残留 | 删除 52 个未使用的组件与约 38 个未使用的依赖；删除 `DesignDialog`、`body`、`sections`、`fullPage`；单篇加密要么删除，要么做成构建期加密 | X-2、X-7 | S（删除）或 M（做成） |
| **4** | 健壮性 | `Promise.allSettled`；relay 的图片与笔记写入保持一致；定义删除语义；清理 `ownerLogin` state | R-1 ~ R-5 | S |
| **5** | 隐私加固 | 目录改名；SSE ticket；收紧 CORS；图片魔数校验；关闭自动填充；修复 2 个死链 | S-2 ~ S-6、C-3 | S |
| **6** | 规模准备（按需） | 构建期搜索索引；时间轴支持非文档节点；列表分页；轮播只加载当前与下一张 | X-5、P-3、P-5 | M |
| **7** | 上云与发布 | `journal-source` 抽象并接入 DESIGN.md §9 的接口；确定部署路径；建立 CI；抽出隐私扫描脚本 | X-8、X-9、T-1、E-2 | L |

阶段 0 和阶段 1 的收益最高：前者让所有检查重新可信，后者一次性消除一类"改一处漏两处"的问题。

## 7. 扩展操作指南（按当前代码）

**加一篇公开文档。** 在 `content/posts/<分类>/` 或 `content/notes/<组>/` 下新建 `.md`，frontmatter 至少写 `title` 和 `date`，然后 `npm run build`。注意三点：没有 `date` 的文档会被静默跳过；`category: 随笔` 的文章会被静默排除；目前手写的 `excerpt` 不会生效（C-2）。

**加一个分类。** 文章：在 `content/posts/` 下建一个同名目录即可，分类默认取父目录名。笔记：需要修改 `scripts/generate-content.mjs:45` 的 `noteGroups`，否则会归入"参考"。

**加一个页脚链接。** 在 `src/content/links/` 下新建一个 `.ts` 文件并默认导出 `SiteLink`，构建后自动出现。指向站内新路径时，还要在 `src/App.tsx` 注册路由。

**加一个页面。** 在 `src/pages/` 新建组件，在 `src/App.tsx` 的 `<Routes>` 里加一行；建议像现有页面一样用 `lazy()`。

**加一个同步目标。** 依次修改 `src/lib/sync-protocol.ts:17`、`relay/src/server.ts:41`、`relay/src/content.ts:77`，必要时还有 `generate-content.mjs:45`，然后同步更新 `SyncPage` 的界面文案。

**加一篇私人随笔。** 目前没有通路（X-1）。手机同步的"私密随笔"只会以明文落进 `private-sync/`。

**加密单篇文档。** 目前不可用（X-2）。

**换首屏图片或签名。** 修改 `src/data/hero-images.ts`，保持图片与签名数量一致（轮播用同一个长度做随机）。

## 8. 目标架构示意

只调整管线与访问层，三个平面的边界保持不变。

```text
事实源      公开：content/*.md（frontmatter: title · date · category · excerpt · tags）
            私人：../local-private/content/*.md（仓库外的明文，逐篇一个文件）

构建脚本    scripts/lib/content.mjs —— 唯一一份 frontmatter / 摘要 / 纯文本实现
              ├─ generate-content.mjs   → 文档索引 · search-index.json · timeline.json · 被引用图片清单
              ├─ sync-public-images.mjs → 只复制被引用的图片
              └─ encrypt-private.mjs    → 逐篇密文 + encrypted-assets/（不写死数量，可增量）

前端        lib/journal-source.ts    load(): Promise<JournalBundle>
              ├─ static  现在的静态密文包
              └─ cloud    DESIGN.md §9 / ../backend-requirements.md 的 GET、PUT /api/journal（页面组件不改）

relay       SYNC_TARGETS 仍是单一来源；zod schema 与分类映射由它派生
            私密目标 = 收件箱（private-sync/）→ 主人确认入库 → 加密脚本
```

## 9. 本次评审的验证记录

| 检查 | 怎么跑的 | Node | 结果 |
|---|---|---|---|
| 类型检查（前端） | `npx tsc -b` | 16.14.2 | 通过 |
| 类型检查（relay） | `npm run typecheck:sync` | 16.14.2 | 通过 |
| ESLint | `npm run lint` | 16.14.2 | **无法启动**：`structuredClone is not defined` |
| ESLint | 直接调用 `node_modules/eslint/bin/eslint.js .` | 24.21.0 | 通过，0 个问题 |
| relay 单测 | `npm run test:sync` | 16.14.2 | **无法启动**：`node:fs/promises` 不导出 `constants` |
| relay 单测 | 直接调用 `node_modules/vitest/vitest.mjs run relay/test` | 24.21.0 | **18 / 18 通过**（content 11，server 7） |
| 构建 | `vite build --outDir <临时目录>` | 24.21.0 | 成功，12.9 秒；产物文件名哈希与现有 `dist/` 完全一致；现有 `dist/` 未被改动 |
| 索引同步 | 在内存中运行 `generate-content.mjs` 并与现有文件比对，不落盘 | 24.21.0 | 一致 |
| 冒烟验收 | `npm run test:smoke` | — | **未运行**：需要主人的 `OWNER_PASSWORD`；且 D-1 已确定它会在第 81 行失败 |
| relay 端到端 | `npm run sync` | — | **未运行**：需要真机与 git 仓库；目前只有单测覆盖 |

Node 24.21.0 取自 DSH（DeepSeek 桌面版）自带的私有运行时，用法见 `AGENTS.md` §4。它不是长期方案，DSH 更新后路径可能变化。2026-12-27 更新：本机已正式安装 Node 22.24.0 到 `D:\NodeJS\node22` 并置于系统 PATH 最前，不再依赖 DSH 运行时。

## 10. 需要主人决定的事项

1. **首页是否恢复"查看更多公开文档"入口。** 推荐恢复：一次解决 C-4、D-1、D-2、D-3。如果不恢复，则要改 README、DESIGN 和 `verify.mjs` 来匹配现在的下拉行为。
2. **Node 环境。** 已解决（2026-12-27）：Node 22.24.0 正式安装到 `D:\NodeJS\node22`，系统 PATH 最前；npm 全局目录与缓存也放在 D 盘。原建议为"正式安装 Node 22 或 24 LTS"。
3. **未被引用的 24 个图片文件是否删除。** 其中 `toppic/` 的 12 张看起来是备用壁纸，`icon-192`、`icon-512` 像是给 PWA 准备的，但目前没有 PWA 清单。
4. **未使用的 UI 组件与依赖是否清理。**
5. **单篇加密文档的去留。** 删除，或按 DESIGN.md §6 做成真正的功能。
6. **部署位置。** 域名根（用户站或自定义域），还是仓库子路径（需要处理 X-8）。
7. **四位密码是否保留。** 只适合非敏感内容。
