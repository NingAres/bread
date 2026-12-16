# 饮方实现与协议

## 2026-12-16 [Changed] 结算和杯图预设

`src/App.tsx:276` 单杯成本说明仅供读屏使用，结算标题下直接显示金币和金额。

`src/App.tsx:253`、`src/ui-review.css:332` 居中显示单杯成本，缺价时用空心双问号。`src/DrinkGlass.tsx:5` 按茶名区分茶汤，图例共用色值。芒果、柠檬、青柠、草莓、珍珠、西米、芋泥按名称绘制，重复图案只画一次。插图不代表体积；无换算系数的克数不计入液层。内置浏览器检查茉莉茶底和居中，独立组件验证五种茶色与五种插图；80 项测试及饮品构建通过。

## 2026-12-16 [Changed] 茶底选茶

`src/BrewPanel.tsx:65`、`src/ui-review.css:307`：新增和编辑茶底时，名称下拉复用原料卡片，仅列茶叶。选择后草稿名称自动加「茶底」后缀，保留泡制参数，保存沿用茶底 ID。拼配按所选分项替换，不改其他茶叶和水。展示卡只显示茶底名称。

## 2026-12-16 [Changed] 原料库缩放和配方标题

`src/ui-review.css:64` 原料卡片与加号展开、收回均为 280ms，缩放和文字淡出同时启动，第 80ms 新文字开始淡入，不再串行等待。

`src/App.tsx:44` 以卡片或加号和编辑区共用的 `material-zoom` 做双向过渡，保存后定位已存原料，取消恢复原位置。`src/ui-review.css:57` 隐藏纵向滚动条并保留滚动；配方名和分类图标标签同排整体居中。缩放只作用于背景，前后文字分段显示。

更新：2026-12-16。所属工程 bread&drink，子目录 drink/。

## 2026-12-16 [Changed] 原位编辑与撤销

`src/RowActions.tsx:99`、`src/row-actions.css:1`：左滑仅露出垃圾桶，5 秒自动收起。整份配方从详情或列表删除均须弹窗确认。其他记录首次点击卡片标红轻抖，4 秒内再次点同一按钮确认。撤销只显示图标。

`src/RowActions.tsx:9` 统一组成、步骤、茶底和试做的空白取消，保存只用勾。编辑已有组成与步骤保留加号行，步骤左侧拖动换序。`src/domain/deletion.ts:20` 在写入时检查引用，5 秒内可按相邻项插回最新数据，不覆盖期间的编辑。

`src/Trials.tsx:30` 记录本地日期和时间、三项五星与改良状态。`src/domain/workspace.ts:35` 兼容只有总分的旧记录；新记录保留取整均分供旧客户端读取。

`src/Trials.tsx:68` 原位改分和笔记保留历史快照与成本；按配方可见内容比较，忽略内部编号和库顺序。`src/App.tsx:201` 快照弹窗复用组成、茶底、步骤和结算，只读。详情移除复制和待补下拉，单杯金额用人民币图标，未知显示 ??。`src/ui-review.css:247` 茶底卡宽 410px，窄于卡宽时自适应缩小。整组居中，额外空间分给两侧和列间距；并排时加号半宽，点击渐展至全宽，取消缩回；上下排列时保持等宽，均高 176px。

## 2026-12-16 [Fixed] 小屏切换与编辑

`src/App.tsx:37` 三个工作区通过 Activity 保留各自的编辑表单，按页恢复搜索、分类、滚动；切换账户重建。小屏原料表单在页内打开。`SwipeRow` 以原生横向滚动吸附显示编辑和删除，鼠标拖动用于预览。`src/ui-review.css:54` 调整列表花叶、焦点、详情切换与标题布局，步骤指标独立一行。`src/recipe-parts.css:42` 单行选料和用量；`src/Editors.tsx:93` 等选料弹窗关闭后聚焦。

## 2026-12-15 [Changed] 新增卡片

`src/App.tsx:65,99`、`src/ui-review.css:52,200` 共用 `AddCard`，分类按钮占标题行一半。内置浏览器桌面实测标题和分类按钮中心均为 y=285，茶底卡 410×150、新增卡 205×150；列表新建配方、茶底新增及取消通过。饮品构建通过，未验真机，未发布。

## 2026-12-15 [Changed] 茶底与分类

`src/BrewPanel.tsx:1` 供配方和茶底库共用。点卡片原位编辑三个参数；列表末尾加号卡原位新建。`src/App.tsx:64`、`src/CategoryPicker.tsx:34` 将饮品筛选收进「我的配方」右侧；`src/Editors.tsx:59` 选料卡展示同样参数。`src/model.ts:56`、`src/domain/drink.test.ts:11` 验证按比例备茶和成本。

74/74、饮品构建通过。内置浏览器独立本机库实测新建、改为 1:20／90°C／6 分钟并刷新保留；末尾加号卡与现有卡片同高，展开和取消通过；全部 → 果茶 → 全部列表正确。未验真机、生产同步，未发布。

## 手动填写与快速识别

`src/CategoryPicker.tsx` 提供共用的 `CategoryCards` 图标网格和 `CategoryPicker` 下拉入口。原料编辑直接展示卡片；手动新建、编辑与快速识别使用同一套饮品类别，识别的新原料使用原料分类。已匹配条目点整行名称可更换来源，分类跟随库资料。

新建饮品配方 → 快速识别 → 粘贴名称、配料与做法 → 校对 → 确认新建。`src/domain/recognition.ts` 在本机解析，支持数量前置或后置、g／克、mL／毫升、cc、加号和分行。缺单位直接填 g，合量不拆分，原文存入备注。

两种录入方式共用 `src/NewRecipe.tsx` 的 `RecipeRows`。保存优先使用明确选择，其余按名称、别名和同类近似程度匹配；最高分并列须指定来源。茶默认查茶底库，干茶、茶叶和茶包查原料库。新茶底仅登记名称，泡制参数留空。配方与新增来源一起保存，分次使用只新增一条，取消不入库。

2026-12-16 [Changed] `src/domain/materialMatch.ts:17`、`src/domain/recognition.ts:12`、`src/App.tsx:68` 处理匹配、茶底与连写水果；逐项给量或写「各」才拆分，合量保留。`src/MaterialIcon.tsx:4`、`src/CategoryPicker.tsx:73`、`src/NewRecipe.tsx:82` 按名称显示水果与豆谷图标。`src/domain/recognition.test.ts:7` 覆盖复用、去重和合量。内置浏览器校对 10 项，确认茉莉绿茶对应茉莉茶底、牛奶对应鲜牛奶，双柠各自用量正确；未保存测试配方。

2026-12-15 [Changed] `src/Editors.tsx:31`、`src/CategoryPicker.tsx:68`、`src/recognition.css:27`、`src/category-picker.css:1` 调整选择控件和留白。`src/domain/recognition.test.ts:35` 覆盖手填、改名与去重。74/74、饮品构建通过；独立 localhost 空库先手填石榴汁，再识别满杯红玉石榴，刷新确认共 5 项且石榴汁唯一。未验真机及生产同步。

做法可用「操作流程：」等标题，按换行、句号、分号或箭头分步。时间统一记分钟，原句保留；未提供步骤不生成。已有配方从「编辑步骤 → 粘贴制作步骤 → 识别并追加」补录，保存前可校对。

## 业务与计量

`src/model.ts` 定义采购原料、预制配方、成品饮品、制作步骤与试做记录。工作区为 `{schema:1,app:'drink',recipes,library,preRecipes,usage}`，在本地存储、导入与云端写入边界校验，避免面包备份误入饮品空间。

单位 g 表示质量，mL／cc 表示等价体积。跨量纲转换使用原料或茶底显式 g/mL 系数，缺资料时拒绝推算该项完整成本。体积与质量分别展示，不将冰块质量当成体积加总。

采购原料按价格／包装净含量分摊。茶底按配方体积和茶水比（茶叶 g : 水 mL）展开采购成本：180 mL、1:30 即水 180 mL、茶叶 6 g，不再重复套用旧出汤率。调整茶水比保留拼配占比；其他非茶预制品仍按实际产量分摊。零价视为免费，未填价保留待补状态。

杯数缩放只修改成品原料用量，不修改茶底定义或历史试做。试做快照保留当时成品配方、实际引用的原料／茶底和已知成本，不跟随后续采购价格或配比变化。

## 界面与入口

`src/App.tsx` 组合配方导航、组成／制作／试做页签、茶底概览、成本结算、原料库及账户面板；`src/Editors.tsx` 管理编辑草稿，等待事务提交后关闭。Radix 提供弹窗焦点和键盘语义。薄荷绿导航与白色工作区、侧边结算区别于面包界面；主体采用原料行和分区，手机使用列表／详情切换。

设计参考保存在本机 `Prototype/design-concept.png`，为内置 Image Gen 生成的 UI 方向，非用户已批准的最终原型。按用户最新要求，在实际内置浏览器中评审实现。食材采用现有 MIT Tabler 图标，无新媒体下载或付费服务。

## 云端与身份

共用 Neon 项目 `rough-river-59434993`、数据库 `bread`；开发分支 `br-plain-moon-bi5ftc1p`，生产分支 `br-crimson-credit-binxde7x`。认证沿用相同分支的 Managed Auth；生产可信来源新增饮品域名，保留面包域名。两站账号共用、Cookie 各域独立，不宣称跨子域 SSO。

业务快照与幂等回执位于 `drink.workspaces`、`drink.operations` 和 `drink.save_workspace`，与 `bread.*` 分开。迁移是新增饮品 schema／表／函数，已应用开发及生产；没有迁移或覆盖面包用户资料。数据库凭据仅服务器使用。

`Cloud/worker.mjs` 与 `Cloud/server.mjs` 共用饮品 API；认证代理复用根 `Cloud/auth.mjs`。JWT 验证签名、issuer／audience、sub 与有效期，owner 来自验证后的身份。业务请求头为 `X-Drink-Environment`，写入另验证 Origin，禁止客户端选择 owner。单次 API 数据最大 1 MiB。

| 接口 | 行为 |
| --- | --- |
| GET /api/config | 环境、协议与是否配置，不含凭据 |
| /api/auth/* | 同源受限认证代理，HttpOnly Cookie |
| GET /api/session | 验证后的账户、邮箱、环境和协议 |
| GET /api/workspace | 当前账户 revision 与 workspace |
| PUT /api/workspace | protocol、operationId、baseRevision、workspace；冲突返回409 |

生产环境标识 `drink-production`，开发 `drink-development`。环境标识防误连，数据库 schema 才隔离两站的业务记录。新增 Worker `drink`，域名 `drink.betterclipboard.top`，密钥由忽略的生产配置通过标准输入注入 Worker Secrets，未打印、未提交。

## 保存、同步与恢复

`src/data/` 适配面包已有的 IndexedDB 事务、持久发件箱、同步引擎、账户生命周期和校验备份，保留协议1、原操作编号幂等重试、三方合并、删改冲突与双配方保留。移除面包 Excel 原料迁移。存储、广播与最近账户缓存使用 drink 前缀。

首次打开为空库；示例由用户主动载入，采购价留空。首次登录可选择合并访客资料；账户空间独立。修改约800ms后合并同步，前台空闲检查30分钟，离线／隐藏时不持续轮询；联网和前台恢复重试。退出登录返回访客空间，不承诺关闭浏览器后继续后台同步。

备份格式 `drink-backup`，包含业务、待确认提交、冲突与恢复历史的 SHA-256 校验；不含密钥。恢复先校验／预览并保留当前副本，旧账户身份和操作号不直接重放。Service Worker 在正式构建缓存页面与资源，API 不进入页面缓存；完整生产离线刷新待最终发布验收。

## 开发与发布

根依赖、锁文件与 CI 共用，新增 drink npm workspace。开发端口4280／4281；产物 `drink/Build/Debug/web/`；`dev:drink`、`build:drink`、`db:migrate:drink`、`deploy:drink` 为根入口。CI检查两个应用构建。Windows 根路径包含 `&`，普通构建使用 Node 直接执行编译器与 Vite，避免 npm 的 Windows cmd shim 错误解析路径。

2026-12-09两轮UI修订后，用户明确要求发布；随后线上截图暴露宽屏1500px上限，已在ui-review.css移除并发布修正。drink.betterclipboard.top当前Worker版本57a2f483，生产HTTP与资源一致性检查通过，实际浏览器登录／同步／离线刷新尚待验证。见 `TODO.md` 与 `ACCEPTANCE.md`。
