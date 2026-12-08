# 麦间正式实现

## 2026-12-08 目录迁移

仓库根现为 `bread&drink`，本面包应用位于 `Bread/`。本文既有 `src/`、`Cloud/`、`Assets/`、`Build/` 和环境配置路径均以 `Bread/` 为基准；下述历史实现与云协议未改变。根包统一维护依赖，根 npm 命令委托面包 workspace，CI 继续从仓库根运行。认证代理已移到根 `Cloud/auth.mjs`，面包 Node／Worker 通过相对路径引用。完整路径与产物规范见 `../../Docs/Project/PROJECT_LAYOUT.md`。

更新：2026-12-06；项目 ID：bread。用户已授权正式实现、Neon，以及 Cloudflare 发布至 `bread.betterclipboard.top` 和建立 GitHub 公有仓库。

## 正式发布

网站：https://bread.betterclipboard.top；公有源码：https://github.com/NingAres/bread。

Cloudflare Workers 的 `bread` 服务同时提供静态资源与同源 `/api`；域名通过 Worker Custom Domain 绑定并提供 HTTPS。`Cloud/worker.mjs` 复用已有 API、Neon 驱动、JWT 验证与抽出的 `Cloud/auth.mjs`，Node 本机入口继续可用。Worker 在处理前限制 API 请求体为 1 MiB，静态资源保持内容哈希缓存，首页和 Service Worker 使用重新验证策略。

生产使用 Neon `br-crimson-credit-binxde7x`（production）、数据库 `bread`，已应用现有 `001_workspace.sql` 并启用独立 Managed Auth；可信域名为正式 HTTPS 地址。`bread-production` 在前后端一致，与本机 development 的账户、工作区和发件箱隔离。不迁移开发账户、合成资料或浏览器本机资料。生产连接和 Auth 地址通过 Worker Secrets 注入；开发 `.env.local` 保持原值，生产本机配置 `.env.production.local` 被 Git 忽略。

`npm run deploy` 按生产环境构建后执行固定版本 Wrangler，未新增应用依赖。GitHub Actions 在 main 推送和 PR 时运行完整测试与生产构建；部署仍通过命令执行。公有源码不含 `.context/`、环境文件、QA 凭据、Build 缓存或历史 Prototype 仓库。

生产邮箱密码注册/登录、JWT、配方读写与冲突接口已在正式域名验证。邮件仍使用 Neon 共享服务，未配置付费 SMTP，未验证真实邮箱投递、真实手机或完整一天配额消费。线上浏览器验收见 ACCEPTANCE.md 最新发布节。

## 文件与运行

| 位置 | 内容 |
| --- | --- |
| src/ | 正式 React 界面和业务代码 |
| src/domain/ | 数据校验、三方合并、Excel 资料、计算规则及测试 |
| src/data/ | IndexedDB、同步发件箱、账户生命周期与备份 |
| Cloud/ | Node 服务、Neon 驱动、认证代理、API、迁移及测试 |
| Assets/public/ | 正式图标和许可证，复制自原型 |
| Docs/ | 决定、来源、实施、验收和协作记录 |
| Prototype/ | 历史评审参考，保持独立 |
| Build/Debug/web/ | 可再生构建与离线页面壳 |
| Build/Cache/、Build/Intermediate/ | 忽略的工具缓存、合成测试凭据与截图；不发布 |
| Release/ | 尚无发布产物 |

根 package.json/锁文件、tsconfig.json、vite.config.ts、index.html 是框架入口。`.env.local` 为忽略的本机配置，`.env.example` 只含占位值。未新增 Agent 规则文件。

复用 React/TypeScript/Vite、Radix Dialog 和 Tabler；云端采用 Neon 官方 serverless 驱动、Managed Auth SDK 及 jose。未引入 ORM、付费邮件或实时网关。fake-indexeddb 仅用于测试。

原料编辑提供32种预设图标，按四组折叠选择，仍使用现有Tabler和本地食材SVG。选择保存在已有Ingredient.icon字段；原料库的图标为同一原料的显示来源，配方卡片与预食谱组成随其更新，不影响分类、含水率和成本。默认源资料补齐奶酪、肉类、瓶装油、瓜果等图形；不覆盖用户已有选择。右上角读取服务会话的头像/昵称，无头像时显示首字或默认用户图形。

## Neon 环境

| 项目 | 已核实配置 |
| --- | --- |
| 连接 | Neon（用户明确选择） |
| 组织 | org-orange-truth-13142297 |
| 项目 | bread / rough-river-59434993 |
| 区域 / Postgres | aws-ap-southeast-1 / 17 |
| 默认/生产分支 | production / br-crimson-credit-binxde7x；业务迁移、独立 Auth 与 Cloudflare 发布已完成 |
| 本次开发分支 | development / br-plain-moon-bi5ftc1p |
| 数据库 / 环境标识 | bread / bread-development |
| 身份 | 开发分支的 Neon Managed Better Auth |
| 业务表 | bread.workspaces：账户快照；bread.operations：幂等回执与冲突提交 |
| Compute | min=max 0.25 CU，使用平台默认空闲暂停设置；未改套餐 |

测试使用 example.invalid 合成账户，不使用用户真实配方或邮箱。数据库连接仅在服务端配置中，不进入浏览器构建或备份。前后端环境标识必须一致。

## API 与身份

同源 `/api/auth/*` 仅代理本应用使用的注册、登录、会话、退出和邮箱密码恢复方法。保留 HttpOnly，移除上游域与跨站 Partitioned 属性；HTTP 仅用于本机回环地址，生产须 HTTPS。不携带 Cookie 跟随任意重定向。

浏览器用 Neon SDK 取得 JWT。业务服务通过本分支 JWKS 验证 EdDSA 签名、issuer、audience、sub、iat、exp；owner 取验证后的 sub，不接受客户端指定身份。ALLOWED_EMAILS 可限制个人邮箱。已签发 JWT 按 Neon 的短时有效期处理，不承诺退出后即时撤销已签发令牌。

| 接口 | 行为 |
| --- | --- |
| GET /api/config | 环境标识、协议版本、配置状态；无凭据 |
| GET /api/session | 验证业务身份，返回 owner/email/environment/protocol |
| GET /api/workspace | 当前账户 {revision,workspace,environment}；新账户 workspace 为 null |
| PUT /api/workspace | JSON {protocol:1,operationId:UUID,baseRevision,workspace}；单次最大 1 MiB |

业务接口要求 Bearer 和 X-Maijian-Environment；写入另检查 APP_ORIGIN。未登录/过期返回401，账户/来源不允许403，非法数据400，环境或版本冲突409，服务异常503。错误不泄露连接、SQL 或令牌，本机修改保留。

数据库函数在单一事务中锁定账户行、比较版本、保存快照与回执。同一操作重试返回原回执；同编号不同内容拒绝。旧版本提交返回冲突快照，不覆盖云端。SQL 参数化，bread schema/表/函数撤销 PUBLIC 权限。

## 本机与同步

IndexedDB 按环境＋账户隔离，在单一事务保存 workspace、base/revision、dirty、pending、conflicts 与恢复记录。提交完成才提示本机成功，存储失败保留原数据。账户缓存隔离不等同于设备加密。

待发送操作有固定 UUID、基线与快照，超时或重启后原样重试；上传期间的新编辑不会被旧确认覆盖。多页签读改写由 IndexedDB 事务串行化，BroadcastChannel 通知刷新。

云端采用带版本的完整工作区快照，适合当前小型个人配方库。三方合并按配方/原料/预食谱的稳定编号识别独立修改；同项并发或删改冲突保留双方，配方可另存为两个编号。删除由基线差异表达，下载到空配方库不会重新插入示例。使用次数按最大已知值合并，仅用于排序。

保存后800ms合并同步；已登录、在线且可见时，每次同步完成后等待30分钟再做空闲检查，回到前台/恢复网络时重试，另有手动入口。用户于2026-12-05确认通常单设备使用，以跨设备取用数据为主，不要求多端同时实时协作。错误重试仍逐步退避、最长60秒，隐藏页暂停轮询。后台和进程关闭后不保证继续运行。

首次登录可明确勾选导入本机配方；已有账户与本机同编号记录不一致时进入冲突选择。账户切换需验证服务身份并打开独立空间；旧空间的同步不能使用新账户令牌上传。退出回到访客空间，账户缓存保留供后续恢复。

备份有版本与 SHA-256 校验，包含业务数据、冲突与恢复历史，不含凭据。导入先校验/预览，确认后恢复业务内容并留存当前版本；旧账户身份和操作编号不作为当前发件箱重放。恢复历史目前不自动删减。

## 文字教程与制作流程

Recipe 新增可选 process 字段，旧配方无需迁移，Workspace.schema 继续为1。process 保存发酵方式（once/twice/unknown）、准备、firstRise/shaping/secondRise、baking（文字/分钟/统一炉温/上下火）、出炉装饰、分割份数/每份克重、待补用量材料、备注及原文。文字、数量与时长上限由 recipe-process.ts 在本机、备份和API边界统一校验，超过500℃或非正有限时长拒绝写入。库表仍保存原有JSON，无SQL迁移；既有三方合并按完整配方记录保护并发修改。

recipe-import.ts 用本地规则处理常见中文教程、前/后置数量、加号/逗号/分行/简易表格、kg/g/mg/斤/两、小数和分数，质量单位转克；ml/个/百分比/范围保留为待补。只做明确别名归一化，只有唯一确切名称才关联原料库，不给通用粉或黄油选采购品牌。重复提及不累计克重；不同用量提示核对。未知或复杂叙述保留原文，预览可增改、排除材料、选择采购资料和调整所有流程字段。原料关联复用IngredientPicker的图标卡片、搜索/分类与已选指示，替代下拉框。IngredientPicker新增可选initialCategory，由识别名称或已关联材料提供分类，打开默认只显示该类别，仍可手动切换；原有调用未传参数时行为保持。名称、克重和匹配按钮共享标签行与46px控件行。RecognitionMaterialRow区分横向左滑与竖向滚动，左滑超过72px删除；输入编辑中不启用手势，不显示额外删除按钮，聚焦条目后Delete键删除，撤销恢复原始位置、克重与对应材料。删除只影响预览，确认前不写库。

确认后 runtime.edit 一次事务写入新材料、新配方和实际使用记录；取消不写入。未填克重的材料只记待补清单，不伪造0g/价格；含水量提示其未参与，成本显示已知部分并提示缺价/缺用量。分割总重与已知原料重量差超过1g或1%时提示，不自动改克数。新配方份数采用明确识别到的分割数，原料与流程均可后续手动修正。

RecipeRecognition 按需加载，识别不发往外部模型，无新依赖、密钥或费用。ProcessPanel 用发酵/时长/烘烤概览和顺序时间线展示，编辑时同步相应单一时长/温度与步骤文字；原始教程独立保留。processStepDescription仅在展示层移除与结构化数值相同的单一时长/炉温，范围、至少/约等限定、多段计时及不同数值保留；不回写步骤数据。时间置于步骤卡右侧，以52px（窄屏40px）为主数值，概览炉温与烘烤时长同等突出。缩放不推断新的发酵/烘烤时长或自动改写原文份量，份量不符继续提示。Service Worker 缓存新增动态模块，离线识别依赖已缓存的正式构建。

## Excel 来源

excel-library.ts 按 excel-source.json 的成本库逐行导入，并补齐含水量页参考原料。未照搬错误的手填总面粉量或糖价引用。种根据实际组成计算，不根据旧表名称的百分数猜配方。

正式初始化仅使用两页来源的39项资料：成本页34项采购原料、含水页额外5项参考材料。无盐黄油不套用任何品牌价格；具体品牌保留源价。烤肠33g/46.8元规格待核实，暂留缺价。

Workspace.schema 保持1，新增可选 sourceLibraryVersion:1 标记一次性资料升级。Repository 打开旧本地空间、接收旧云资料或导入旧备份时，通过 source-library.ts 补齐来源项，清理与旧默认定义完全相同且未被使用的非来源项；自建、已改资料和在用引用保留。升级前本地/云端资料进入已有恢复历史，空库/完全自建库不灌入默认材料，已生成的 pending 快照保持原内容。合并时将三方基线统一到同一资料版本，上传仍使用服务端原始基线；升级后用户删除的材料不会因刷新再插入。无需数据库迁移。

六项基础位置使用独立 core-* 占位编号、通用名称和零用量，不绑定具体采购材料。旧配方在界面解析时补齐槽位；删除基础项使用同一占位构造器原位重置。原料详情补价入口定位实际库记录，保存/取消后返回原来的配方编辑器并保留未提交用量；库价格经现有解析与同步流程更新配方成本。

## 费用与发布边界

未新增常驻网关或 Realtime。空闲轮询已由60秒放宽至30分钟，理想空闲情况下由每小时60轮降为2轮；编辑、前台恢复、认证和失败重试仍会产生请求。原先基于每分钟访问、计算持续活跃的费用估算不再作为当前方案估算，尚无完整一天的消费测量。实际配额和计费以 Neon 控制台为准，不承诺长期零费用。回执和恢复记录会增长，需按实际量评估保留策略。

已发布正式域名并完成 production 迁移与独立 Auth 接入。当前保留现有邮箱密码开放注册与逐账户隔离，没有擅自指定个人邮箱允许名单。真实手机、真实邮件投递、生产备份恢复演练和长期配额仍待验收；未自动启用付费 SMTP、扩大 Compute、改动其他项目或发布原型。

## 2026-12-07 配方编辑权限与零价规则

IngredientEditor按origin区分权限，不再用isNew开放配方原料身份编辑；库资料作为静态名称/分类和采购参考呈现，仅用量与适用的含水率可编辑。自定义材料先在库中保存，等待runtime.flush后返回用量草稿；取消返回选择器。采购资料操作区定位相同材料ID，保存、取消、叉号和Escape返回时保留未提交用量及含水率。编辑库资料时保留所有配方的weight/coreSlot/waterPercent/includeWater覆盖值。

未填价（兼容历史null）与0元均按零成本展示和计算，即使缺少包装净重；新建、教程识别及Excel初始化的空价默认0。已填正价而缺净重仍返回null，提示补包装净重，不推算重量。legacyInitialLibrary与源Excel快照保持原样，避免破坏旧预置项识别与迁移；无批量覆盖用户资料，也无需修改云端协议或数据库。此规则替代此前空价作为缺价的处理。

含水量页的提醒关闭只清空当前配方process.unweighedMaterials，经既有事务保存、备份与同步机制持久化；不改原料、其他制作字段或sourceText。
