<div align="center">
  <img src="public/favicon.svg" alt="" width="66">
  <h1>StarFlow 星流</h1>
  <p>每天发现 GitHub 上涨星最快的开源项目，收藏起来，换台设备接着看。</p>
  <p><strong><a href="https://starflow.open-trends.workers.dev">打开星流 ↗</a></strong> · <a href="https://github.com/starmyth/starflow/issues">反馈问题</a> · <a href="docs/deployment.md">自行部署</a></p>
  <p>
    <img alt="React" src="https://img.shields.io/badge/React-19-087EA4">
    <img alt="TypeScript" src="https://img.shields.io/badge/TypeScript-3178C6">
    <img alt="Cloudflare Workers" src="https://img.shields.io/badge/Cloudflare-Workers-F6821F">
    <a href="LICENSE"><img alt="MIT License" src="https://img.shields.io/badge/License-MIT-6657D9"></a>
  </p>
</div>

**直接打开网站就能看榜和收藏，无需安装或部署。** 想知道这周哪些 Python 项目突然走红？在「涨星榜」切到「本周」，筛选 Python，再按「增长率」排序。点击项目名称，可以继续查看它的星标趋势。

<a href="https://starflow.open-trends.workers.dev">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/home-dark.jpg">
    <img alt="星流今日涨星榜，按新增 Star 数排列，右侧可直接收藏" src="docs/home.jpg" width="100%">
  </picture>
</a>

<p align="center"><a href="docs/home.jpg">浅色预览</a> · <a href="docs/home-dark.jpg">深色预览</a> · <a href="docs/login.jpg">登录与同步</a></p>

## 发现项目

- **看涨势**　切换日榜、周榜、月榜，比较新增 Star 数和增长率。想看长期积累的人气，可以切到总星榜。
- **找仓库**　在「仓库搜索 → GitHub 全站」按关键词、编程语言、最低 Star 数和最近推送时间查找公开仓库，可按相关度、Star 数或更新时间排序。按 `/` 可聚焦当前搜索框。
- **链接导入**　粘贴 GitHub 仓库网址或输入 `owner/repo`，读取项目信息后点击书签。未上榜的公开项目也可以收藏。
- **查找往期项目**　在「仓库搜索 → 历史收录」跨日期、跨榜单搜索。点击结果里的日期可回到当时的榜单。
- **回看历史**　在「历史榜单」选择日期，找回当时上榜的项目。榜单每天北京时间 08:00 定时更新。
- **稍后再看**　点击仓库右侧的书签，保存到「我的收藏」。再次点击即可取消。

## 个人收藏与隐私

| 使用方式 | 收藏保存在哪里 | 如何在另一台设备上查看 |
| --- | --- | --- |
| 游客 | 当前浏览器的本地存储 | 先在原浏览器登录，核对清单并确认合并 |
| GitHub 登录 | 当前账号的云端收藏夹 | 用同一 GitHub 账号登录，打开「我的收藏」 |

星流通过 GitHub 确认你的公开身份，无需授予仓库读写权限。账号收藏不会公开展示，也不会改变你的 GitHub Star。

在榜单搜索框里输入时，星流只筛选当前列表。提交全站搜索后，星流将查询条件发给 GitHub，不在 D1 保存搜索词。每次搜索最多可翻阅 GitHub 返回的前 1,000 条结果。查询过于频繁时，页面会提示何时重试。

星流定期按云端收藏的仓库名查询公开数据，不向 GitHub 提交收藏者信息。项目详情可显示最近 30 个有记录日期的 Star 趋势。仓库暂时无法访问时保留上次数据。

游客收藏只有在你确认后才会上传。合并会跳过已有项目，并保留本机副本。**如果使用共用电脑，退出账号后，其他使用同一浏览器的人仍能看到游客收藏。**

## 本地开发

前端使用 React 和 TypeScript，由 esbuild 构建。Cloudflare Workers 提供榜单、登录和收藏接口，D1 保存历史快照与账号数据。

准备好 Git、Node.js 24 和 npm，运行以下命令。

```sh
git clone https://github.com/starmyth/starflow.git
cd starflow
npm ci
npm run dev
```

打开终端显示的本地地址。无需配置登录密钥即可浏览榜单、使用游客收藏。

- [部署指南](docs/deployment.md)涵盖独立站点、数据库与 GitHub 登录配置。
- [维护指南](docs/maintenance.md)涵盖测试、发布、数据库迁移、版本核对和故障排查。

## 数据来源与致谢

涨星榜汇总 [GitHub Trending](https://github.com/trending) 综合榜和部分语言榜，按仓库去重，排名只覆盖收录项目。总星榜来自 [GitHub 搜索](https://github.com/search?q=stars%3A%3E10000&type=repositories&s=stars&o=desc)，备用来源为 [GitHub Ranking](https://github.com/EvanLi/Github-Ranking)。部分早期快照来自 [Tierlist](https://tierlist.tech/daily/) 和 [GitHub Top Repos](https://github.com/nazsam/github-top-repos)。

## 许可

星流原创代码采用 [MIT 许可](LICENSE)，允许商用、修改和再发布。分发副本或实质性部分时，请保留版权和许可声明。[第三方依赖](public/third-party-notices.txt)沿用各自的许可，仓库内容、头像、标志和榜单数据的权利归各自权利人所有。
