# 部署星流

[项目首页](../README.md) · [发布与维护](maintenance.md)

这份指南用于搭建一份独立的星流。每个实例使用自己的 Cloudflare 账号、D1 数据库和 GitHub App。若只想浏览和收藏，直接使用项目首页的在线入口即可。

## 1. 准备环境

使用 Node.js 24 和 npm。在仓库根目录安装锁定版本的依赖，登录 Cloudflare，核对当前账号。

```sh
npm ci
npx wrangler login
npx wrangler whoami
```

在 Cloudflare 的 Workers & Pages 中确认账号的 `workers.dev` 子域名。它会出现在公开网址中，建议使用不含个人账号、联系方式或其他身份信息的中性名称。已有其他 Worker 时，先评估更名对所有默认网址的影响。

## 2. 创建数据库并设置站点地址

首次部署时创建专用于该站点的 D1 数据库。已有数据库的实例应复用原绑定，避免切换到空库。

```sh
npx wrangler d1 create starflow-db
```

用命令输出中的 ID 更新 [wrangler.jsonc](../wrangler.jsonc)。示例站点使用保留域名，实际部署时请全部换成自己的配置。

| 配置项 | 设置方法 |
| --- | --- |
| `name` | 使用自己的 Worker 名称，与 Cloudflare 项目名一致 |
| `d1_databases[0].binding` | 保持为 `DB` |
| `d1_databases[0].database_name` | 填写上一步创建的数据库名称 |
| `d1_databases[0].database_id` | 填写该数据库的 ID，勿沿用上游仓库的 ID |
| `vars.APP_ORIGIN` | 填写唯一的 HTTPS 站点源地址，例如 `https://starflow.example.org`，不含路径和末尾斜杠 |

默认网址格式为 `https://<Worker 名称>.<账号子域名>.workers.dev`。如果使用自定义域名，请先在 Cloudflare 完成绑定，并将 `APP_ORIGIN` 设为该域名对应的 HTTPS 地址。

## 3. 首次发布

确认远程 D1 的目标无误后运行以下命令。

```sh
npm run deploy
```

该命令先检查类型、运行测试、构建静态资源，再应用远程 D1 迁移并发布 Worker 和定时任务。初始迁移包含公开榜单快照。打开正式网址，确认可以查看榜单、收藏与取消收藏。只需要游客模式时，到这里即可。

## 4. 开通 GitHub 登录和云端收藏

在 [GitHub Apps 设置](https://github.com/settings/apps) 里创建自己的 GitHub App。公开站点应允许其他用户授权。星流只需要确认公开身份，无需请求仓库读写权限，也无需用户将应用安装到仓库。

| GitHub App 字段 | 示例 |
| --- | --- |
| Homepage URL | `https://starflow.example.org` |
| Callback URL | `https://starflow.example.org/auth/github/callback` |
| Webhook | 关闭 Active。表单要求 URL 时，填入自己站点下的 `/api/github/webhook`，保持停用 |

将 Client ID 和生成的 Client secret 分别粘贴到对应命令的交互提示中。请勿把值写入仓库、命令参数、截图或 Issue。

```sh
npx wrangler secret put GITHUB_CLIENT_ID
npx wrangler secret put GITHUB_CLIENT_SECRET
```

站点地址、`APP_ORIGIN` 和回调地址的源必须一致。使用无痕窗口访问 `/api/me`，应看到 `loginEnabled` 为 `true`、`user` 为 `null`、`favorites` 为空列表。再从首页点击「GitHub 登录」，确认授权后返回同一站点。

## 5. 连接自动发布

在 Worker 的「设置 → 构建」中连接自己的 GitHub 仓库，只授权需要部署的仓库。将生产分支设为 `main`，根目录设为仓库根目录，构建命令使用 `npm run build`，部署命令使用 `npx wrangler deploy`。无需预览时关闭其他分支的自动构建。

将 GitHub 登录凭据保留在 Worker 运行时的加密变量中。自动发布仅更新网站和 Worker，数据库变更请按[维护指南](maintenance.md)单独执行。

## 相关文档

- [Cloudflare 默认域名](https://developers.cloudflare.com/workers/configuration/routing/workers-dev/)
- [Workers Builds 与 Git 集成](https://developers.cloudflare.com/workers/ci-cd/builds/git-integration/)
- [GitHub App 授权回调](https://docs.github.com/en/apps/creating-github-apps/registering-a-github-app/about-the-user-authorization-callback-url)
