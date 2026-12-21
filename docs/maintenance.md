# 发布与维护

[项目首页](../README.md) · [首次部署](deployment.md)

## 本地验证

在仓库根目录使用 Node.js 24。首次检出或锁文件变化后运行 `npm ci`。

```sh
npm run check
npm test
npm run build
```

测试使用临时数据库和模拟的 GitHub 响应，覆盖榜单采集、历史数据、定时更新、登录回调、账号隔离与多会话同步。使用 `npm run dev` 启动本地 Worker 和本地 D1。前端改动后，重新运行 `npm run build` 并刷新页面。

| 目录 | 内容 |
| --- | --- |
| [app/](../app/) | 界面、主题、游客收藏与同步状态 |
| [worker/](../worker/) | HTTP 接口、登录、会话和定时入口 |
| [lib/](../lib/) | 数据源解析、榜单更新、收藏记录校验 |
| [migrations/](../migrations/) | D1 结构迁移和初始公开快照 |
| [tests/](../tests/) | 解析、数据库与 Worker 集成测试 |

## 发布顺序

1. 运行本地验证。检查改动中没有令牌、Cookie、数据库副本或本地环境文件。
2. 有数据库变更时，在 `migrations/` 中追加下一编号的 SQL，保留已应用的文件。运行 `npm run db:local` 并验证新旧代码的兼容性。生产变更前确认恢复方式。
3. 若下一版依赖新增表或字段，先用 `npx wrangler whoami` 和 `npx wrangler d1 migrations list DB --remote` 核对账号与待执行迁移，确认 `wrangler.jsonc` 指向目标数据库，再运行 `npm run db:remote`。删除字段等不兼容操作应单独安排在旧代码停用后。
4. 连接 Workers Builds 后，推送到 `main` 会执行 `npm run build` 和 `npx wrangler deploy`。这两条命令不会自动执行迁移。未连接自动构建的实例可使用 `npm run deploy` 完成检查、测试、构建、远程迁移和发布。
5. 查看 GitHub 提交的 Workers Builds 检查和 Cloudflare 部署记录。自动构建时，若环境提供完整的 `WORKERS_CI_COMMIT_SHA`，则 `/version.json` 的 `commit` 应与 `git rev-parse HEAD` 一致。Cloudflare 的版本 ID 与 Git 提交号各自独立。

需要回退时，先检查旧版本能否使用现有表结构，再在 Cloudflare 选择已验证的版本。回退 Worker 不会回退 D1。若站点已经换域名，避免恢复仍使用旧地址的登录配置。

## 上线检查

- 在无痕窗口打开首页，依次检查日榜、周榜、月榜、总星榜与历史日期。游客添加和取消书签后，刷新页面核对结果。
- 用测试账号登录，确认游客列表只在手动合并后上传。同一账号在另一台设备打开「我的收藏」，检查新增和取消操作。另一个测试账号应看到自己的列表。
- 退出当前浏览器的账号，确认其他设备仍保持登录。共用电脑上的游客副本会保留，测试结束后请清理自己创建的测试书签。

## 搜索和收藏追踪

- `POST /api/search` 收到同源 JSON 后按 `scope` 分流。`github` 使用匿名的 [仓库搜索](https://docs.github.com/en/rest/search/search#search-repositories) 或按仓库名精确读取公开信息。`history` 仅扫描 D1 的 `rankings` 表，按仓库全名去重，保留符合条件的最近一条记录。历史搜索不受日期菜单的长度限制。
- 每页 20 条，GitHub 搜索最多展示前 1,000 条。语言、最低 Star 数和时间均由服务端筛选。GitHub 模式按最近推送时间过滤，历史模式按快照日期过滤。直接粘贴链接时仅取仓库全名，忽略筛选条件。
- `17 * * * *` 每小时第 17 分钟单独检查一批云端收藏，最多 12 个到期的不同仓库。成功后约 24 小时再查。上游不可用时延后重试，限流时停止本批请求。积压或限流会让实际间隔变长。
- 追踪数据写入现有 `favorites.item`，不需要新增表、密钥或数据库迁移。仅更新现存书签，保留收藏时间和账号归属。每条书签最多保留 30 个北京时间日期的 Star 记录，取消收藏时一并移除。切勿将私人收藏写入公开榜单或日志。
- 发布后用一个未上榜的公开仓库检查链接导入、收藏和刷新。用历史中有过的仓库检查跨榜搜索与日期跳转。确认两条 Cron 均已部署。

## 榜单更新

定时触发器 `0 0 * * *` 对应北京时间每天 08:00。页面可见时约每 10 分钟检查一次，手动刷新有全站 60 秒更新间隔。每种榜单每天保留最后一次成功快照。遇到部分来源失败，页面继续显示已有数据。

涨星榜合并 GitHub Trending 综合榜和 Python、TypeScript、C++、Rust、JavaScript、Go、Java 分榜，按仓库全名去重。总星榜优先读取 GitHub 搜索的前 100 个结果。GitHub 的统计窗口可能与北京时间的自然日不同。

| 现象 | 建议检查 |
| --- | --- |
| 榜单时间没有更新 | 对照页面时间与 `GET /api/board` 返回的各榜单 `at`。检查 Cron、Worker 日志和上游限流。若只有部分来源异常，核对 [解析逻辑](../lib/provider.ts) 与上游页面结构。 |
| 某天缺少榜单 | 用 `GET /api/board?day=YYYY-MM-DD` 查询实际日期。早期存档可能不完整，不要用其他日期的快照补齐。 |
| 登录入口不可用 | 检查访问源与 `APP_ORIGIN` 是否完全一致，并用 `npx wrangler secret list` 核对两个 GitHub 变量名。 |
| 登录后没有返回网站 | 检查 GitHub App 的 Callback URL 是否精确指向当前域名的 `/auth/github/callback`，重新从首页发起登录。 |
| 收藏没有同步 | 确认设备使用相同站点与 GitHub 账号，在账号面板点击「立即同步」。检查游客收藏是否已确认合并。 |
| 自动构建没有启动 | 确认 Git 仓库、生产分支、构建路径及 GitHub App 授权，再查看该提交有无具体的 Workers Builds 检查任务。 |

需要直接核对更新时间时，仅查询公开榜单表。以下命令按 UTC 显示各榜最近成功时间。

```sh
npx wrangler d1 execute DB --remote --command "SELECT board, datetime(MAX(at)/1000, 'unixepoch') AS updated_utc FROM rankings GROUP BY board"
```

## 登录和域名变更

星流使用 GitHub 数字 ID 关联账号和收藏，保存用户名、站内账号创建时间、收藏项目与收藏时间。GitHub 访问令牌仅用于确认身份。会话通过 Secure、HttpOnly Cookie 传递，服务端保存与来源绑定的令牌哈希、账号关联和到期时间，会话最长 30 天。请勿在公开日志或 Issue 中粘贴回调参数、Cookie、密钥和个人收藏内容。

换域名前提醒游客按需登录并合并收藏。浏览器的本机存储按站点隔离，旧域名的游客书签和主题不会自动转移。保留 D1 绑定，核对新域名归属，并同步更新 `APP_ORIGIN`、GitHub App 主页及回调、仓库网站链接和 README。撤下旧回调，检查新地址的真实登录。用户在新站重新登录后即可读取已有云端收藏。
