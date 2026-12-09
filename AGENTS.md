# bread&drink

项目 ID：`bread`（沿用现有仓库身份）。根目录是两个网页的共用工作区；面包在 `Bread/`，饮品在 `drink/`，名称大小写按用户指定保留。

<!-- program-planner:begin -->
创建、生成、移动或改址文件前，读取 [.project-layout.json](.project-layout.json) 和 [位置与执行规范](Docs/Project/PROJECT_LAYOUT.md)。登记表是位置定义的唯一来源；文档包含 Agent 字典和产物规则。新增位置先登记，同次更新运行、测试、CI 与部署消费者。
<!-- program-planner:end -->

业务变更先读对应子项目的 `Docs/PROJECT_BRIEF.md`；实现与验收分别见对应 `Docs/IMPLEMENTATION.md`、`Docs/ACCEPTANCE.md`。2026-12-09 用户要求先完成饮品站，并在内置浏览器共同校验 UI；后续发布须等用户确认 UI，目标 `drink.betterclipboard.top`。最新待办见 `drink/Docs/TODO.md`。

个人协作规则以 https://github.com/NingAres/personal-agent-profile/blob/main/AGENTS.md 为权威；新会话核对 main SHA，按入口加载当前项目记录。新建或修改本文件后按该库 ONBOARDING 登记版本。只把本项目明确决定写入本项目记录。
