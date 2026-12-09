# 饮方 · 饮品配方手记

记录纯茶、奶茶、奶昔、果茶、咖啡和养生饮品。原料、预制茶底与成品配方分开维护；支持 g／mL／cc、整份与单杯成本、杯数缩放、泡制参数、制作步骤和带历史快照的试做记录。

当前：用户两轮UI反馈已落实，按其明确要求发布到 https://drink.betterclipboard.top 。当前Worker版本7f4c9bb2，源码516642b；具体待办、发布检查及未测边界见 [TODO](Docs/TODO.md) 和 [验收记录](Docs/ACCEPTANCE.md)。

在外层 `bread&drink/` 执行：

```powershell
npm run dev:drink
npm test
npm run build:drink
```

本机预览 http://127.0.0.1:4280/，API 为 4281。依赖沿用外层 React／TypeScript／Vite、Radix、Tabler、Neon Auth／serverless 和 jose，没有新增供应商或重要依赖。

第一次打开为空库，可新建配方，或主动点击「先看看示例配方」。示例明确标名，不编造采购价，不自动混入用户真实账户。采购价与换算资料缺失时显示已知部分成本和按需展开的问题清单。

本机 IndexedDB 保存，登录后同步；同一邮箱密码可在面包、饮品分别登录，未实现跨站免登录。共用现有 Neon 项目和 Auth，业务数据单独存于 `drink.*`。生产密钥仅位于忽略配置与 Worker Secrets。

- [项目简报](Docs/PROJECT_BRIEF.md)
- [实现与协议](Docs/IMPLEMENTATION.md)
- [验收与边界](Docs/ACCEPTANCE.md)
- [UI 待办与发布门槛](Docs/TODO.md)
