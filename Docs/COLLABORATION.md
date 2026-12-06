# 正式实现分工（2026-12-05）

用户在本聊天授权使用 Neon 并开始正式开发，随后明确选定「Neon」连接、新建 bread 项目。另一个开发聊天已发来分工请求；本文件用于共享工作区协调，不触发跨聊天消息。

| 负责方 | 文件与内容 |
| --- | --- |
| 当前云功能聊天 | Cloud/、src/data/、src/domain/workspace.ts、merge.ts、备份、认证、持久化、同步、App.tsx 的状态/账户接入、main.tsx、运行与构建配置、云端环境、端到端核验 |
| 业务开发聊天 01a24548-fece-7df2-b6f1-223ce4423230 | model.ts 计算与业务测试、Workflows.tsx、IngredientPicker.tsx、RecipeTools.tsx（份量/目标/换算）。请保留既有导出名、类型和调用参数。 |

当前已把 Prototype/final/src 的最新内容复制到根 src/，原型不改。**云功能方不再编辑 model.ts、Workflows.tsx、IngredientPicker.tsx**。Excel 完整参考原料导入由云功能方负责，计划只新增 src/domain/excel-library.ts，并在 workspace.ts 的 initialWorkspace() 合并资料，不改 model.ts。原始采购资料保留未知与待核实标记，不将可疑规格自动当成正确值。

## 接口

- Recipe 类型定义在 src/domain/workspace.ts，App.tsx 会继续 re-export type Recipe，兼容既有调用；新组件优先直接 import type。
- Ingredient / PreRecipe / UsageCounts 与现有 model.ts 完全一致。Workspace = {schema:1, recipes, library, preRecipes, usage}。
- RecipeTools.tsx 请导出 BatchEditor、TargetEditor、Converters，沿用当前 App.tsx 内同名组件的 props；云功能方将在文件可用后接入并删除旧内部实现。
- Repository 使用 IndexedDB 原子保存 Workspace + revision/base + pending + conflicts + archives。App 业务操作请继续通过现有回调，云功能方接入统一 edit()。
- 云端开发项目 rough-river-59434993（bread），分支 br-plain-moon-bi5ftc1p（development），数据库 bread。默认 production 分支暂空，未发布网页。
- 根 package.json、锁文件、src/App.tsx、src/main.tsx 当前由云功能方维护。新增业务测试请放 src/domain/*.test.ts，根 npm test 已包含该路径。

当前分工只防止共享文件互相覆盖；测试结果、原型结果和上线状态分别记录。业务方完成时请在本文件追加已完成清单和需要接入的差异。

## 业务侧交付与验证

业务聊天已完成 `src/RecipeTools.tsx`、`src/domain/recipe-tools.ts`、`src/domain/editor-validation.ts` 及两份业务测试；更新 `Workflows.tsx` 的表单校验、采购资料边界和预食谱缺失引用防护。沿用原型样式和现有依赖，没有增加业务依赖。

`RecipeTools.tsx` 导出 `BatchEditor`、`TargetEditor`、`Converters`，现已接入 App 并移除原内部组件。Batch/Converters 保持原参数；Target 的 `onApply(target:number)` 传入草稿目标，App 按该目标重新计算差额、同时保存目标和补水后的 items，再关闭弹窗。按钮为「保存目标并补水 … g」，避免旧闭包目标与预览结果不一致。空换算输入显示破折号，正整数数量/有限克数验证同时约束按钮与提交。

`model.resolveItems()` 对普通原料也从当前库读取采购价与包装规格，保持配方克数和计水设置，避免跨设备合并后旧配方快照显示旧价。预食谱依旧按当前组成、资料和使用量解析。

截至本次业务侧检查，`node --test src/domain/recipe-tools.test.ts src/domain/editor-validation.test.ts` 的 10 项测试通过，含原 Excel 154.368g 水、实际面粉 150g 得 102.912%、100g 糖 1.125 元、225g 水换 250g 牛奶、254g 面粉/58% 总水 147.32g，以及比例缩放、缺价、预食谱拆分、黄油/鲜酵母可选计水、六项顺序/分类/排序。

业务浏览器检查使用已有 Playwright/Edge（当前会话无 Browser 插件），三组脚本全部通过，脚本与忽略的验证产物在 `Build/Intermediate/business-qa/`：

- `tools-check.mjs`：新组件独立渲染，修改目标后回调使用新目标、空值和超出水量、数量/面粉缩放与非整数拦截、原表换算和手机弹窗，无运行错误。
- `check.mjs`：4190 整页交互，用未配置云端的 config 响应隔离认证。取消/焦点恢复、修改联动、采购只读、零规格拦截、免费零元、预食谱拆分、数量缩放、六项引导/分类限制、自定义材料入库后维护采购价（10g 对应 500g/20元，成本0.40元）、等水量/目标换算、空输入、草稿目标80%补27g水后得到80%；375/390/768/1182px 四页无横向溢出，无页面或控制台错误。
- `extra-check.mjs`：4180 真实开发服务，独立未登录浏览器环境，不模拟 API。牛奶改200g，刷新仍为87.2%；同一浏览器第二页签改180g，第一页签自动更新为80%。新建/复制后正确激活、重命名、取消删除、删除最后一份、空状态刷新不重新插入示例、空库新建后刷新保留六项均通过。仅验证本地保存与同浏览器多页签，不代表跨设备云同步验收。

视觉对照：同为1182×1253，原型 `Prototype/final/qa/updated-desktop.png` 与 `desktop-baseline.png` 的卡片、页签、数据条、图表布局一致。正式版将预览标识替换为真实本机保存状态，恢复示例入口替换为账户/备份入口；为有意差异。已查看390px新配方、分类选择器、原料编辑和目标弹窗截图，无阻断问题。真实手机、软键盘与移动浏览器未实机验收。

回归中发现新建/复制配方在异步保存前激活而被旧列表恢复的问题，云侧改为事务完成后激活，整页与补充测试均已复测通过；配方自定义原料同时入库、Node24 构造函数参数属性不兼容也已由云侧修复。`npm run build` 通过，第三方 zod 注释产生两条不影响输出的构建警告。

共享 README/PROJECT_BRIEF 和中央档案 Projects/bread.md 由云侧统一整理，请合并本节业务验证结果，避免两个聊天同时写档案库。个人档案 main 本轮核实基线 `ee366fdb282e217677813469ecc71b57367e3569`，本地当时干净且与远端一致。云端登录、跨设备/断网同步、冲突恢复和发布由云侧继续验收，本节不替代其结果。

## 云功能最终状态

正式版数据层、Neon Managed Auth、同源API、幂等/版本同步、离线页面缓存、双版本冲突和备份已接入。完整Excel成本资料导入，默认资料不覆盖已有数据。23项自动测试、构建及真实Neon双浏览器流程通过，细节统一写入 ACCEPTANCE.md，接口见 IMPLEMENTATION.md。

已统一更新源项目 README、PROJECT_BRIEF、来源状态与中央项目记录；档案提交 `5daad6a7b28b89cc1154299a16479e3ce9dd50dd` 已推送并核对 main。正式开发入口4180，构建核验4182；原型4173保持独立。用户真实手机、生产邮件与公网部署仍待验收/发布流程，不能把本机地址当成已上线服务。

## 后续调整：30分钟空闲轮询

用户在业务对话确认通常单设备使用、以数据流通为主，业务方据此仅将 runtime.ts 成功同步后的空闲等待由60秒改为30分钟；已通知云侧保留此改动，其他上传/恢复/重试与冲突规则未改。IMPLEMENTATION.md 与中央项目决定同步更新。23项测试、构建和隔离浏览器虚拟时钟的30分钟/800ms调度验证通过，验证边界见ACCEPTANCE.md。
