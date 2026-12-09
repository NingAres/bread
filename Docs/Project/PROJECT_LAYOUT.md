# bread&drink 位置与执行规范

更新：2026-12-09。用户指定项目名 `bread&drink`，面包子目录 `Bread`，饮品子目录 `drink`；共用文件留在外层。机器路径登记表为根 `.project-layout.json`，本文件解释职责，不另设第二张权威路径表。

## 根与路径解析

本机项目根：`F:/progranm/AI/CodexProgram/bread&drink`。所有仓库路径相对根解析，其他电脑以自身 checkout 为根，不硬编码此盘符。PowerShell 中含 `&` 的路径必须用引号，文件操作使用 `-LiteralPath`。

旧目录 `bread` 的内容已迁入新根；Windows 拒绝直接重命名，旧目录残留情况在本次验收记录中说明。Git 根、历史和远端仍属原仓库 `NingAres/bread`，本次未改名远端仓库，也不因此重建 Neon 项目。

## Agent 字典与存放职责

| 内容 | 权威入口／位置 | 写入与版本管理 |
| --- | --- | --- |
| 路径角色 | 根 `.project-layout.json` | 先登记后写入；改址同时修复消费者 |
| Agent 入口 | 根 `AGENTS.md` | 指向本规范和对应业务简报，不复制业务需求 |
| 共用依赖与命令 | 根 `package.json`、`package-lock.json` | npm workspaces；依赖统一安装，锁文件跟踪 |
| 共用前端代码、素材 | 根 `src/`、`Assets/` | 有实际复用才抽取；保持来源、许可和运行时引用 |
| 共用云模块 | 根 `Cloud/` | 当前为认证代理及测试；具体业务校验留在各站 |
| 共用文档 | 根 `Docs/` | 跨站结构与迁移规范 |
| 仓库配置 | 根 `.gitignore`、`.github/` | CI 从根运行统一命令 |
| 面包业务 | `Bread/README.md`、`Bread/Docs/PROJECT_BRIEF.md` | 页面／模型在 `Bread/src/`，API／数据库在 `Bread/Cloud/` |
| 面包运行素材 | `Bread/Assets/public/` | Vite 复制到面包构建；现有许可与来源保留 |
| 面包部署 | `Bread/vite.config.ts`、`Bread/wrangler.jsonc` | 构建 `Bread/Build/Debug/web/`；独立 Worker 和原域名 |
| 面包环境文件 | `Bread/.env.example` 及忽略的真实配置 | 真实值留本机与 Worker Secrets，禁止提交或放入前端 |
| 饮品业务 | `drink/Docs/PROJECT_BRIEF.md` | 源码、素材、云适配和配置在 `drink/` 对应子目录；UI 待办见 `drink/Docs/TODO.md` |
| 原型 | 各站 `Prototype/`；跨站内容放根 `Prototype/` | 历史面包原型含独立 Git，整体保留；不作为正式产物 |
| 依赖、工具状态 | 根 `node_modules/`、`.context/`、各站 `.wrangler/` | 已有第三方环境，Git 忽略；全量位置扫描明确排除 |

根 `Assets/`、`Docs/`、`src/`、`Prototype/`、`Release/`、`Build/` 为共用分区；没有内容的分区只保留占位，不提前制造组件或文档。具体站点业务优先归自己子目录。只有已经具备跨站用途的内容放根，避免为规划抽象接口。

## 运行、改址和验证

1. 从根安装依赖、运行统一命令。默认开发、构建、启动、部署和迁移委托 `Bread` workspace；`npm test` 同时覆盖共用与面包测试。
2. `Bread` 内的框架配置及环境文件使用子项目相对路径。开发脚本和生产构建脚本用相对 `import.meta.url` 的绝对路径访问根工具链；共享认证通过 `../../Cloud/auth.mjs` 导入。
3. 移动文件前选位置角色，确认源目标在本项目内且无覆盖冲突；移动后核对引用、忽略规则、CI、构建输出及运行加载。原始素材、用户数据与独立原型仓库随目录保留。
4. 共用云服务不代表共用业务快照。饮品接入同账号时需独立业务数据空间；尚未修改数据库或跨站 Cookie。
5. 本次整理不自动部署、创建付费服务或更改远端仓库名称。源码按已有面包项目的验证后提交／推送约定处理。

## 产物与素材规则

调试输出使用各站 `Build/Debug/` 的固定目标；缓存、中间文件和候选产物分别进入 `Build/Cache/`、`Build/Intermediate/`、`Build/Staging/`，以真实工具配置为准。同一目标增量更新，不叠加永久历史副本。仅确认可再生且归本流程管理的产物可清理，不能按目录名推断所有内容都可删除。

根 `Release/` 当前无发布槽位，不写交付成品。后续需要离线发布包时先登记精确目标，在 Staging 验证后替换当前有效成品；失败保留旧版本。网页构建与 Cloudflare 发布分别记录，不把构建通过当成上线或用户验收。

原型素材供正式文档使用时，复制到对应 `Docs/References/`，保留来源与同步关系；原稿不覆盖。此次没有新增或加工媒体，已有食材 SVG 和 Tabler 许可随面包素材整体迁移。

## 位置检查

使用 `program-planner` 技能的只读 `scripts/check_project_layout.py --root <checkout> --scan`；脚本位置由当前技能目录解析，不写死某台电脑为唯一入口。其验证路径与类型；计算、浏览器、发布打包和云同步仍由各自工具验证。

全量扫描排除 Git 内部、统一 node_modules、个人档案工具副本、Cloudflare 本机状态及原型的嵌套 Git／依赖。历史缓存 `Bread/Build/Intermediate/account-release-20261206/node_modules` 是指向旧根的 Junction，仅用于旧验收副本，按第三方依赖精确排除；自动审批拒绝重建此链接，保留原状，当前应用不使用该缓存。面包原型源码、文档及其余构建缓存仍按已登记位置检查，没有以排除业务源码掩盖路径问题。

根 `Release/` 保持为空，校验器按无交付槽位检查，不在其中放占位成品。Windows 和自动审批阻止清理旧根的空 `.git` 外壳，该外壳没有任何 Git 文件；有效仓库及完整历史均在新根。桌面应用的原项目入口仍可能指向旧根，后续工作需明确选择新根，不能把空旧目录当项目源码。

## 饮品当前入口

饮品 workspace 已启用：本机4280／4281，`dev:drink`、`build:drink`、`deploy:drink`，产物 `drink/Build/Debug/web/`。生产使用同Neon项目／Auth、独立drink业务schema和Worker。2026-12-09用户要求先在内置浏览器共同验UI，确认后再发布后续版本；不把源码推送或构建当成发布批准。
