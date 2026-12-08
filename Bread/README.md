# 麦间 · 吐司配方

[在线使用](https://bread.betterclipboard.top) · [GitHub 公有仓库](https://github.com/NingAres/bread)

正式实现：一份配方联动含水率与原料成本，支持原料库、预食谱、份量缩放和液体换算。沿用顶部页签、原料卡片与弹窗方案。

本机使用 IndexedDB 自动保存；邮箱登录后通过 Neon 同步。断网可编辑，已缓存的正式构建可离线重开；并发修改保留双方供选择，配方支持另存两份。提供校验备份与恢复记录。

## 本机运行

需要 Node.js 24+。

此应用现位于 `bread&drink/Bread/`，依赖和锁文件统一在外层。以下命令从仓库根执行；本页后续 `src/`、`Cloud/`、`Assets/`、`Docs/`、`Build/` 及环境文件路径均相对 `Bread/`。可复用的认证代理在外层 `Cloud/auth.mjs`。

```powershell
npm ci
npm run dev
```

打开 **http://127.0.0.1:4180/**。前端为 4180，账户/数据 API 为 4181。修改 Cloud/ 代码后重启开发命令。

`.env.local` 已配置本次 Neon **development** 分支，文件已忽略，不提交、不分享。其他电脑按 `.env.example` 配置；未配置云端时仍可本机使用。数据库连接只放服务端变量，不能添加 `VITE_` 前缀。

## 检查与构建

```powershell
npm test
npm run build
```

构建位于 `Build/Debug/web/`，包含离线页面缓存；开发服务器不提供离线页面壳。正式构建须由 `Cloud/server.mjs` 或等价 Node 托管入口同时提供网页与 `/api`。

本机检查构建时，将 `APP_ORIGIN` 和 `PORT` 设为实际访问地址与端口，再执行 `npm start`。公网访问须 HTTPS。

## Cloudflare 发布

正式网址为 **https://bread.betterclipboard.top**，网页和 `/api` 由 Cloudflare Workers 同源托管，数据库与账户使用独立 Neon production 分支。本机开发分支保持独立，开发账户和本机浏览器资料不会自动转移到正式域名。

```powershell
npm test
npm run deploy
```

`deploy` 先按 `bread-production` 构建，再使用固定版本 Wrangler 发布；需要已登录 Cloudflare 且有对应账户权限。`wrangler.jsonc` 保存域名与非敏感配置；`DATABASE_URL`、`NEON_AUTH_BASE_URL`、`NEON_AUTH_JWKS_URL` 由 Worker Secrets 提供，不写入前端或仓库。首次部署到自己的账户时需调整域名和账户 ID，并单独配置这些 Secrets。

Neon 新环境按 `.env.example` 配置直接连接后，运行 `npm run db:migrate`；生产迁移应明确使用独立生产配置，不能覆盖开发文件。当前生产业务表已初始化。邮箱密码登录可用，邮件仍用 Neon 共享服务；真实邮箱验证码和密码重置投递尚未验收。GitHub Actions 负责测试与生产构建检查，发布使用上述命令。

## 文档

- [实施与 API](Docs/IMPLEMENTATION.md)：目录、Neon 环境、账户隔离和同步协议。
- [本次验证](Docs/ACCEPTANCE.md)：自动化、真实 Neon、双浏览器及未验证边界。
- [项目简报](Docs/PROJECT_BRIEF.md)：用户决定与当前状态。
- [Excel 分析](Docs/EXCEL_ANALYSIS.md)：原始公式、错误与待核规格。
- 历史原型保留在本机 `Prototype/`，不包含在公有源码仓库；正式代码在根 `src/`。

原料库仅预置指定 Excel 两页中的材料，共 39 项（34 项采购原料及 5 项含水参考）；总统、安佳、多美鲜黄油保留原表价格，无盐黄油与其他黄油保留缺价，烤肠 33g 规格待核实。旧库会一次性补导缺少的来源材料、清理未修改且未使用的非来源预置项，升级前保留恢复副本，用户新增和修改的资料保留。

新配方的六项基础位置显示通用名称与虚线，选料并填写后显示实际材料；删除基础原料会原位恢复待填写。详情中的「待补采购资料」可直接定位原料库编辑，补价后返回并保留用量草稿。

「快速识别」可粘贴常见文字教程，校对原料、克重和做法后新建配方；支持克重在前/后、分行、加号、逗号、简易表格及常见质量单位。未确定的用量、材料匹配和份量矛盾会提示，原文保留供查看，不自动套用品牌价格。识别使用本地规则，不调用付费模型；复杂叙述需要在预览中手动校对。原料库对应采用可展开的图标卡片，支持搜索和分类，并默认筛选识别出的材料类别；识别条目支持左滑删除与撤销。

「制作流程」位于含水量与成本计算之间，展示一次/两次发酵、揉面、一发、分割整形、二发、烘烤时间/上下火和出炉装饰。旧配方可手动补录；流程随配方复制、保存、备份及同步。
