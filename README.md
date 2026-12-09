# bread&drink

面包与饮品配方网页共用一个仓库和开发工具链；两个站点分别维护自己的业务模型、环境配置和部署入口。

| 目录 | 内容 |
| --- | --- |
| [Bread/](Bread/README.md) | 已上线的麦间面包站：页面、计算、离线同步、素材、文档及 Cloudflare 配置 |
| [drink/](drink/Docs/PROJECT_BRIEF.md) | 饮方饮品站：两轮UI修订后获用户确认，已上线 drink.betterclipboard.top |
| Cloud/ | 两站共用的认证代理及其测试 |
| src/、Assets/ | 共用前端组件和素材；仅在确有复用时放入 |
| Docs/ | 项目级位置契约及跨站说明 |

根目录统一维护 `package.json`、`package-lock.json`、`node_modules/`、Git 与 CI。面包现有公网地址、云数据空间和账户配置保持原值。

需要 Node.js 24+，从本目录执行：

```powershell
npm ci
npm run dev
npm test
npm run build:production
```

当前 `dev`、`build`、`build:production`、`start`、`deploy` 和 `db:migrate` 默认进入 `Bread/` 执行；`test` 检查共用模块和面包测试。饮品开发使用 `npm run dev:drink`，预览 http://127.0.0.1:4280/；其构建与发布命令分别为 `build:drink`、`deploy:drink`，后续发布须等用户确认 UI。面包开发地址为 http://127.0.0.1:4180/，其环境文件位于 `Bread/`，构建产物位于 `Bread/Build/Debug/web/`。

创建、移动或生成文件前，读取 [AGENTS.md](AGENTS.md) 与 [目录契约](Docs/Project/PROJECT_LAYOUT.md)。
