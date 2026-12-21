# StarFlow 星流 · GitHub 开源风向榜

[打开星流](https://starflow.open-trends.workers.dev) · [反馈问题](https://github.com/starmyth/starflow/issues) · [MIT 许可](LICENSE)

今天哪些开源项目涨星最快？切换日榜、周榜和月榜，按编程语言筛选，或者回到某一天，看看当时有哪些项目上榜。找到感兴趣的仓库，点击右侧的书签即可收藏。

[![星流首页，展示今日涨星数、增长率和各仓库的收藏按钮](docs/home.jpg)](https://starflow.open-trends.workers.dev)

## 个人收藏

直接打开网站即可使用，无需下载或部署。星流的书签独立于 GitHub Star，收藏和取消收藏都不会更改你的 GitHub Star。

| 使用方式 | 收藏存在哪里 | 换设备后如何查看 |
| --- | --- | --- |
| 游客 | 当前浏览器、当前域名的本地存储 | 在原浏览器登录并确认合并 |
| GitHub 登录 | 按 GitHub 账号分开的云端收藏夹 | 用同一账号登录，打开「我的收藏」 |

- 已有游客收藏时，登录后可以先查看清单，再选「合并到当前账号」或「暂不合并」。合并仅补充缺少的仓库，保留浏览器里的游客副本。在共享电脑上，请先核对清单。
- 切回页面或打开「我的收藏」会拉取更新。停留在收藏页时，每 30 秒检查一次。也可以点击账号菜单里的「立即同步」。
- 退出登录只结束当前浏览器的会话。游客收藏和深色模式设置仍保留在本机。

<details>
<summary>查看登录界面和数据说明</summary>

![星流的 GitHub 登录提示与游客入口](docs/login.jpg)

星流通过 GitHub 确认公开身份，无需安装到个人仓库。服务端使用 GitHub 数字 ID 区分账号，保存用户名、创建时间、收藏的公开仓库信息和收藏时间。应用不会保存 GitHub 访问令牌。登录会话使用 Secure、HttpOnly Cookie，数据库只保存会话令牌的哈希值、账号关联和到期时间，最长有效期 30 天。

网站没有公开个人收藏列表的接口。运行中的账号、会话、个人收藏及登录密钥都不在这个仓库中。

</details>

## 看榜与查找

- 按仓库或作者搜索，按 `/` 聚焦搜索框。通过总星数、涨星数或相对增幅排序，点击仓库查看星标趋势。
- 在「历史榜单」按日期回看快照。每天北京时间 08:00 自动更新，页面可见时每 10 分钟检查一次。手动刷新有全站 60 秒间隔。某个来源暂时不可用时，保留该榜单上次的有效记录。

## 本地开发

使用 Node.js 24 和 npm。在仓库根目录执行以下命令。

```sh
npm ci
npm run dev
```

打开 Wrangler 输出的本地地址。开发命令先构建前端、初始化本地 D1，再启动 Worker。改动前端后需要重新构建。未配置 GitHub 登录时仍可浏览榜单和使用游客收藏。

```sh
npm run check
npm test
npm run build
```

测试使用独立的临时数据库和模拟的 GitHub 响应，覆盖榜单采集、历史数据、登录回调、跨会话同步和账号隔离。前端在 `app/`，Worker 接口在 `worker/`，采集与数据处理在 `lib/`。

## 自行部署到 Cloudflare

仅自行运营另一份站点时需要以下步骤。

1. 运行 `npx wrangler login` 和 `npx wrangler whoami` 确认自己的 Cloudflare 账号，用 `npx wrangler d1 create starflow-db` 创建数据库。
2. 编辑 `wrangler.jsonc`，将 `database_id` 替换为自己的 D1 ID，保留绑定名 `DB`。按需修改 Worker 名称，将 `APP_ORIGIN` 设为实际网站的 HTTPS 源地址，末尾不加斜杠。
3. 运行 `npm run deploy`。该命令会进行类型检查、测试、构建、应用尚未执行的远程数据库迁移，然后发布 Worker 和每日定时任务。
4. 如需登录，创建自己的 GitHub App，主页填实际站点地址，用户授权回调填 `https://你的域名/auth/github/callback`。允许其他用户授权，禁用 Webhook，不申请仓库读写权限。用以下命令在提示符中分别输入 Client ID 和 Client secret。

```sh
npx wrangler secret put GITHUB_CLIENT_ID
npx wrangler secret put GITHUB_CLIENT_SECRET
```

请勿将密钥、登录令牌、本地数据库或 Wrangler 状态提交到 Git。变更数据库结构时，在 `migrations/` 中追加新编号的 SQL，保留已应用的迁移。

### 自动发布

正式站通过 Cloudflare Workers Builds 连接 `main` 分支，构建命令为 `npm run build`，部署命令为 `npx wrangler deploy`。Fork 后需要在自己的 Cloudflare 账户中单独连接仓库。

推送前请先运行 `npm run check` 和 `npm test`。自动发布命令不执行数据库迁移。如果新版依赖新表或新列，请在合并前确认目标数据库并运行 `npm run db:remote`，保证变更兼容当前运行的版本。

## 数据口径

- `lib/provider.ts` 读取 GitHub Trending 综合榜及 Python、TypeScript、C++、Rust、JavaScript、Go 和 Java 分榜，按仓库全名去重。排名覆盖收录范围，GitHub 原始采样时间可能与北京时间不同。
- 总星榜优先从 GitHub 搜索读取 100 个公开仓库，备用来源为 [EvanLi/Github-Ranking](https://github.com/EvanLi/Github-Ranking)。同一个北京时间日期、同一种榜单只保留最后一次成功结果。
- 历史初始化数据包含 2026-12-17 至 2026-12-21 的 17 份榜单，共 671 条上榜记录，另含 4 个仓库各 30 天的星标历史。部分早期榜单来自 [Tierlist 存档](https://tierlist.tech/daily/) 和 [GitHub Top Repos](https://github.com/nazsam/github-top-repos)。早期缺少的总榜日期保持为空。
- `GET /api/board` 返回最新结果，`GET /api/board?day=2026-12-20` 查询对应日期。详情的历史数据来自 GitHub 星标历史和 D1 中的累计快照。
- 如果网站仍可打开但数据过期，先核对页面更新时间、Workers 定时触发器和 D1 中最新的 `rankings.at`。GitHub 限流或页面格式变动可能造成部分榜单暂时无法更新。

## 许可

星流原创代码采用 [MIT 许可](LICENSE)，允许商用、修改和再发布，分发副本或实质性部分时须保留版权及许可声明。依赖项目沿用[各自的许可](public/third-party-notices.txt)。第三方仓库内容、头像、标志和榜单数据的权利归各自权利人所有。
