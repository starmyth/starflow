# StarFlow 星流

[打开 GitHub 开源风向榜](https://starflow.open-trends.workers.dev)

星流汇总 GitHub Trending 和总星榜。可以切换日榜、周榜和月榜，按语言、仓库或作者筛选，按涨星数或相对增幅排序，并按日期回看历史榜单。

## 线上环境

- Cloudflare Worker 为 `starflow`，负责静态文件、榜单、仓库趋势和头像接口。
- D1 数据库为 `starflow-db`，绑定名为 `DB`。表结构和迁移时的公开榜单放在 `migrations/`。
- 每天北京时间 08:00 触发一次同步，对应 UTC 的 `0 0 * * *`。页面可见时每 10 分钟检查一次。手动刷新受全站 60 秒更新间隔限制。未能获取的榜单继续展示上次的有效记录。
- 收藏和主题保存在当前浏览器的当前域名下。更换域名、浏览器或设备后不会自动同步。

## 本地运行

建议使用 Node.js 24 和 npm。在仓库根目录执行下列命令。

```sh
npm ci
npm run dev
```

打开 Wrangler 输出的本地地址。开发命令构建前端、初始化本地 D1，并启动本地 Worker。改动前端后需要重新构建。使用 `npm run check` 进行类型检查，使用 `npm test` 运行解析、迁移与 Worker 集成测试。测试使用单独的临时数据库和模拟的 GitHub 响应。

## 更新生产版本

向 GitHub 推送代码只会更新源码。发布前，确认 Wrangler 登录到绑定数据库所属的个人 Cloudflare 账户。

```sh
npm ci
npx wrangler login
npx wrangler whoami
npm run deploy
```

部署命令会检查类型、运行测试、构建静态页面、应用尚未执行的远程数据库迁移，最后发布 Worker 和定时任务。现有数据库由 `wrangler.jsonc` 指定，数据库 ID 不是访问凭据。新结构请添加顺序编号的新 SQL 文件，保留已经应用的迁移。请勿提交登录凭据或本地 Wrangler 状态。

## 数据口径

- `lib/provider.ts` 读取 GitHub Trending 综合榜及 Python、TypeScript、C++、Rust、JavaScript、Go 和 Java 分榜，按仓库全名去重。排名覆盖收录范围，GitHub 原始采样时间可能与北京时间不同。
- 总星榜优先从 GitHub 搜索读取 100 个公开仓库，备用来源为 [EvanLi/Github-Ranking](https://github.com/EvanLi/Github-Ranking)。同一个北京时间日期、同一种榜单只保留最后一次成功结果。
- 历史初始化数据包含 2026-12-17 至 2026-12-21 的 17 份榜单，共 671 条上榜记录，另含 4 个仓库各 30 天的星标历史。部分早期榜单来自 [Tierlist 存档](https://tierlist.tech/daily/) 和 [GitHub Top Repos](https://github.com/nazsam/github-top-repos)。早期缺少的总榜日期保持为空。
- `GET /api/board` 返回最新结果，`GET /api/board?day=2026-12-20` 查询对应日期。详情的历史数据来自 GitHub 星标历史和 D1 中的累计快照。
- 如果网站仍可打开但数据过期，先核对页面更新时间、Workers 定时触发器和 D1 中最新的 `rankings.at`。GitHub 限流或页面格式变动可能造成部分榜单暂时无法更新。
