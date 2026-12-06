# 正式实现验证 · 2026-12-05

下文2026-12-05记录为本机正式源码＋Neon development 的历史验证。最新 Cloudflare 发布与 production 检查另见文末；原型检查不能替代正式验证。

## 自动检查

`npm test`：23项通过。覆盖源 Excel 算术、糖价、预食谱、缺价/免费、份量/换算、空输入、六项分类、源成本库完整性；IndexedDB 重启/原子回滚/多页签/账户隔离、上传期间编辑、确认丢失重试、并发和删改冲突、删除不复活、备份校验；JWT 签名/过期/受众、伪造 owner、来源/环境限制与邮箱允许名单。

`npm run build`：TypeScript 与 Vite 通过，输出 Build/Debug/web，含 sw.js。第三方 zod 的两条 PURE 注释位置警告不影响构建输出。Neon Auth 的传递依赖 @better-fetch/fetch 存在上游 peer 警告，未用 overrides 或替换认证实现隐藏；本次实际会话和业务流程通过，但未来升级仍需重验。

## 真实 Neon 接口

`node --env-file=.env.local Cloud/live-check.mjs` 已通过：合成账户注册、会话 JWT、身份验证、上传/读取、重复操作返回同一版本、旧基线返回冲突、退出/重新登录。测试不会向真实邮箱发验证邮件，开发分支保持其当前邮箱密码配置。

开发项目 rough-river-59434993，分支 br-plain-moon-bi5ftc1p，数据库 bread。已用参数化只读查询直接核对 QA 账户快照：revision5，milk-toast 中牛奶170g，另一个稳定编号的云端副本160g，与界面72.8%/76.4%一致。未读取或改动其他项目业务数据。

最终补测后再次直接读取为revision7，原配方175g、独立副本160g；与第二轮冲突选择云端版本后的内容一致，175g/180g提交均保留在开发环境回执/恢复历史中。

## 浏览器与交互

当前无 Browser 插件，使用已有 Playwright＋Edge 无头运行。两个独立浏览器上下文分别模拟1440px桌面与390px手机，不等同于两台真实硬件。

真实构建通过4182提供同源网页/API，并连接上述 Neon 开发分支。已验证：

- 邮箱登录、会话恢复、另一上下文下载、注册、退出和错误密码反馈；另建账户拥有独立工作区，无法看到前一账户的两份配方。
- 设备B断网前保留150g基线；A改160g并同步；B改170g，断网刷新后仍为170g/76.4%，状态「离线·已保存」，由已安装的离线页面壳加载。
- B恢复网络后显示同配方冲突；选择「两份都保留」，A下载后显示170g/76.4%与160g/72.8%两份，不覆盖任一内容。
- 删除其中一份后另一上下文同步变为一份；导入先前导出的校验备份，再恢复为两份，原工作区留恢复记录。
- 备份导出无数据库连接、密码或会话令牌；导入有可取消预览。
- 手机账户弹窗360px宽、545px高，无横溢，稳定后opacity1；测试流程无页面运行错误。

截图位于忽略的 Build/Intermediate/cloud-qa/：desktop-synced.png、mobile-account.png、mobile-conflict.png。最终冲突弹窗在动画结束后重新截图：360px宽、812px高、opacity1，无横溢，可滚动。另复测175g/180g冲突选择云端版本、刷新后保持；错误密码以中文提示。稳定账户及冲突画面均已视觉检查。

业务协作聊天另外完成并记录三组浏览器回归（详见 COLLABORATION.md）：取消与焦点、采购只读、零规格/零元、预食谱、数量缩放、自定义原料入库补价、空换算、草稿新目标补水、配方CRUD/最后删除保持空、同浏览器多页签、375/390/768/1182px四页无横溢。异步创建/复制激活竞态已修正并重验。

## 问题与修正

| 发现 | 修正与证据 |
| --- | --- |
| 原地修改后与已变更对象比较，漏标dirty | 先复制再应用转换；重启、并发、删除与上传期间修改测试通过 |
| 本机HTTP代理保留Partitioned，浏览器拒收Cookie | 同源代理去掉跨站属性；浏览器登录/刷新会话通过 |
| 离线重开后configured为false，联网时没有恢复配置 | 恢复会话前重新获取配置；断网刷新→联网冲突实测通过 |
| SDK类型未暴露部分插件便捷方法 | 使用官方getSession JWT和$fetch密码恢复接口；未用类型断言伪造方法 |
| 用户改目标后旧闭包补水、新配方保存前激活 | 使用提交目标；保存事务后激活；业务回归通过 |
| 原型示例采购价与源资料不同 | 正式初始化按Excel资料；通用黄油、可疑烤肠保留缺价，源行核对测试通过 |

## 尚未验收

- 用户自己的邮箱及真实手机Safari/Chrome、软键盘、后台/锁屏、进程终止与长时间恢复。
- 邮箱验证码/密码重置邮件的实际投递，生产自定义SMTP与验证策略。
- 公网HTTPS托管、生产Auth/迁移、部署回滚、production备份恢复。
- 完整辅助技术/200%缩放/全浏览器矩阵和完整一天的Neon配额消费测量。

当前能交付可运行的本机正式开发版本；不能据此声称已经公网可用，或电脑关机后当前本机网址仍能访问。

## 本轮界面精简检查

价格缺价计数改为右上红点，红点存在/隐藏时金额的bounding box完全相同；成本页移除整条缺价横幅，在标题右侧显示警告图形。两个提示均验证悬停、点击固定、键盘聚焦、Escape和外部点击关闭；375px窄屏自动避让边缘，无横向溢出。配方管理移除「几项·几个」行。右上角为默认头像/未登录，真实Neon登录后显示Maijian QA昵称与首字头像；保存/同步状态仍在账户弹窗内可查看。

## 原料图标检查

32种既有图标库预设、四组折叠选择。真实浏览器验证选柠檬图标、切分类不丢手动选择、保存与刷新保留、再选蘑菇后取消仍保留柠檬；375px四列选择网格无横溢。原料图标使用已有icon字段，配方按原料库当前图标解析。未增加依赖或数据库迁移。

合成QA账户新增奶酪图标材料，通过真实同步并刷新保留；直接查询Neon开发分支得到对应材料稳定ID d71f5b29-7a47-4d6d-96ed-9c5d27a4b2c5、icon=cheese，revision8。仅核验本轮合成记录。浏览器完整脚本Build/Intermediate/ui-refinements/check.mjs通过，页面/控制台错误0；本轮23项回归与构建通过。图标展开后新增桌面弹窗高度约束，沿用既有下移58px定位并保证长表单在视口内。

截图：同目录desktop-main.png、desktop-cost-tooltip.png、desktop-recipes.png、desktop-icon-picker.png、mobile-icon-picker.png、mobile-cost-final.png、mobile-profile-final.png。当前会话无Browser插件，沿用已有Playwright/Edge；截图已视觉核对，真实手机仍未实机验收。

## 2026-12-05 空闲检查间隔调整

用户确认通常单设备使用，以跨设备取用数据为主，空闲轮询放宽至30分钟。本次只调整成功同步后的定时检查，保存后800ms上传、打开/回到前台、恢复网络、手动同步和错误重试规则保留。

- `npm test` 的23项测试及 `npm run build` 通过，第三方 zod 注释仍有两条非阻断警告。
- 在4180的独立浏览器环境使用虚拟时钟和隔离同步引擎，确认29分59.999秒时未再次同步，30分钟时触发；800ms编辑调度仍准时触发。未使用云端账户或写云端资料，未实等半小时。
- 本次仅更新本机源码与构建，未执行公网部署；未测量调整后的实际Neon费用。

## 2026-12-06 Cloudflare 正式发布

网址：https://bread.betterclipboard.top；源码公有仓库：https://github.com/NingAres/bread。

- `npm test`：26项通过，新增 Worker 静态/API路由、生产配置不泄密、1 MiB请求体限制、跨域写入拒绝和生产安全 Cookie 代理检查。
- `npm run build:production`、Wrangler dry-run 和实际发布通过。Cloudflare Custom Domain 已绑定，DNS 返回 Cloudflare 地址；首页、`/api/config`、Service Worker、图标均通过 HTTPS 返回200，配置为 `bread-production` 且 configured=true。
- 独立 Neon production 分支已执行现有业务迁移并启用 Managed Auth，正式域名已加入可信来源。通过正式域名执行 `Cloud/live-check.mjs`：合成账户注册、JWT、身份验证、保存/读取、重复操作幂等、旧基线冲突、退出/登录全部通过。没有使用用户真实邮箱或配方。
- 浏览器：现有Playwright 1.65.2/Edge，1182×1000桌面和390×844手机视口；Browser插件未提供。正式页面身份、非空内容、页签交互、登录、牛奶改180g得到80%、刷新会话和配方保留、独立手机会话下载同一结果、无横向溢出均通过；生产 Cookie 为 Secure＋HttpOnly。无框架错误覆盖或意外页面/控制台错误；断网测试期间两条预期网络失败单独记录。
- 离线回归：首次线上检查复现断网刷新ERR_FAILED。Cloudflare把`/index.html`重定向至`/`，缓存响应的redirected=true；Service Worker已激活且缓存存在。将离线导航回退改为非重定向首页缓存后，同一`Build/Intermediate/deploy-qa/offline-diagnose.mjs`输出`OFFLINE RESULT 麦间 · 吐司配方`，完整`check.mjs`复测通过。
- 截图已视觉核对：忽略的`Build/Intermediate/deploy-qa/desktop.png`与`mobile.png`；验证脚本、截图、合成账户凭据均不推送公有仓库。待提交文件敏感模式扫描0项，环境文件、`.context/`、Build和历史Prototype均不在Git跟踪范围。

最新Worker版本：`6168086d-e440-44ee-8ed8-f921a41beaa9`。未启用付费SMTP、付费套餐或常驻本机隧道。真实手机、用户自己的邮箱、验证码/密码重置邮件投递、生产备份恢复演练和长期费用仍未验收。开发账户与本机浏览器数据不自动转移至生产域名。


## 2026-12-06 六项占位、快捷补价与来源清理

### 六项基础位置

1182×1253、390×844、375×812 的 Playwright/Edge 检查通过。当前无 Browser 插件，复用已有 Playwright；独立浏览器通过隔离 config 禁用云端，不读写用户资料。新配方为面粉、液体、糖、黄油、盐、酵母六张虚线待填写卡，不预选品牌。逐项填写成为实线；逐项删除恢复原位占位，刷新后重新打开该配方仍为六项待填写。已有无槽位标记的旧配方删除面粉后，刷新仍显示面粉占位，不影响其他已填写克数。

### 采购资料快捷入口

从成本卡详情用键盘 Enter 激活「待补采购资料」，原料库准确打开同一材料的包装净重和价格输入。草稿45g保留，500g/20元保存后返回成本编辑，预览及保存后的卡片均为1.80元；375px的25g对应1.00元，保存按钮可滚动到达。取消采购编辑返回时草稿仍保留。配方里继续只读采购价，不直接出现采购输入。

### Excel 来源与旧资料升级

本轮重新核实原文件SHA-256与Docs/excel-source.json一致；39项默认材料由34项采购材料和5项额外含水参考组成。逐行对照源快照的名称/净重/价格，总统62.9元/500g、安佳45.9元/400g、多美鲜33.9元/454g均保留；有盐黄油等非来源项不再默认插入。源表缺价和烤肠待核规格保持缺价。

新增回归覆盖旧原型库补导、未修改且未使用的非来源项清理、用户修改/自建/在用引用保留、迁移前副本、未确认pending不变、跨设备同步、升级后主动删除不复活、空库/全自建库不灌入。34项自动测试和TypeScript/Vite构建通过，无新增依赖或数据库迁移。实际用户账户的旧资料要在新版打开/同步后才执行升级，未直接修改用户数据库记录。

页面身份、非空内容、无框架覆盖、页面/控制台错误0、交互与截图检查均通过；截图已查看，位于忽略的Build/Intermediate/ui-refinements/six-pending-desktop.png、six-pending-mobile.png、purchase-shortcut-mobile.png。真实手机、软键盘仍未实机验收。原型历史分工不再限制本轮用户明确要求修改的业务文件。


### 本轮线上复核

已发布至https://bread.betterclipboard.top，Worker版本311465ab-467d-4eb9-9ac2-cb2807c80014。线上首页引用本次构建资源，生产config正确。独立未登录浏览器在真实HTTPS页面验证39项来源库、安佳原价、无有盐黄油预置、新建六项虚线、快捷补价返回25g并计算1.00元、删除恢复虚线及1182/390px无横溢；页面/控制台错误0。线上用游客本机资料验证，未读写用户真实账户。旧账户的升级通过34项测试中的真实Repository/同步引擎回归验证，新版打开并同步后执行，不声称已代用户检查或修改其生产账户。已查看线上截图online-six-desktop.png、online-six-mobile.png。

## 2026-12-06 账户与数据面板替换

参考 Radix Dialog 官方文档与 shadcn/ui Dialog 官方实现，复用已有 Radix/Tabler 依赖，采用账户资料、同步状态、备份操作行和退出登录底栏布局；未新增依赖或改动数据协议。仅账户/冲突弹窗应用新外壳，其他弹窗保持原样。参考：https://www.radix-ui.com/primitives/docs/components/dialog 、https://ui.shadcn.com/docs/components/radix/dialog 。

本机 http://127.0.0.1:4180，Browser 插件不可用，使用已有 Playwright/Edge。1182×900、390/375/320×812 无横向溢出，已查看桌面与手机截图。页面身份、非空内容、无 Vite 错误覆盖、页面/控制台错误0和交互均通过。真实游客 IndexedDB 完成导出→导入→恢复、恢复记录、注册/重置表单导航、键盘导入及 Esc 关闭返回焦点。已登录资料、未同步/待同步/同步中/离线及相应按钮禁用采用隔离运行时数据验证，没有请求真实账户同步。34项测试和 TypeScript/Vite 构建通过，存在既有 zod 注释警告。

证据位于忽略目录 Build/Intermediate/account-ui/：checks.json、account-panel.png、account-desktop.png、account-mobile.png、guest-desktop.png、guest-mobile.png。未发布本次账户面板，未复测真实云端认证、邮件或实机手机。共享工作区中其他来源的 workspace.ts、recipe-import.ts、recipe-process.ts 改动未纳入本次界面修改。

### 账户面板发布与 GitHub 同步

用户明确要求发布并纠正每次更新应同步GitHub。账户面板源码已提交78929d62923bda87dd51484ae1f110898b76d71d并推送main，发布使用该基线与本次三份界面文件的隔离快照，未包含共享工作区中正在开发的配方识别/制作流程代码。隔离快照34项测试和生产构建通过。

2026-12-06已部署https://bread.betterclipboard.top，Cloudflare版本7dd04a01-0a1b-441d-9ef0-026fa5b22515。独立游客Edge/Playwright实测首页引用index-BBwLxj2J.js，API为bread-production且configured=true；桌面1182×900及390×844账户面板、备份导出、键盘导入、Esc焦点返回均通过，页面/控制台错误0。截图已查看，证据Build/Intermediate/account-ui/online-checks.json、online-desktop.png、online-mobile.png。未操作真实用户账户或复测邮件投递。
