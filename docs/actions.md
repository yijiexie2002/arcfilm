# 在浏览器里做第一支片

登录 GitHub 就能试。代码在你自己的仓库副本里运行，无需安装软件、填写密钥或调用付费生图。第一次建议保留默认的「资兴」。

| 在「主题」里填 | 解压后先看 | 你会看到 |
| --- | --- | --- |
| `资兴` | `film.mp4` | 25 张内置 AI 画面剪成的 20 秒无声样片，1920 × 1080 |
| `做一支泉州的旅游宣传片` | `draft.mp4` | 泉州专属分镜，用抽象图形预演题字、切点和片尾，960 × 540 |
| `一支关于咖啡的宣传片` 等其他主题 | `draft.mp4` | 以待核实的选题任务起稿的无声预演，具体画面可自行改写 |

## 运行和下载

1. 在项目首页点 **Fork → Create fork**，确认页面左上角的仓库属于你的账号。
2. 打开副本的 **Actions**。首次使用若出现提示，先[启用工作流](https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows#workflows-in-forked-repositories)。
3. 在左侧选 **Make a film**，点 **Run workflow**。保留默认分支，填写一行主题，再点 **Run workflow**。
4. 点开最新一次运行。绿色对勾出现后，在 **Summary** 点 **下载无声视频和分镜（ZIP）**，也可以在页面下方 **Artifacts** 点 `arcfilm-…`。请在 7 天内[下载](https://docs.github.com/en/actions/how-tos/manage-workflow-runs/download-workflow-artifacts)。

解压后，`contact.jpg` 可一眼看完整片，`storyboard.md` 列出每一镜的时间和提示词。打开同目录的 `review.html` 可逐帧看，按 A 切换参考弧线。包里还有弧线校对图、质量报告、首帧、字幕、切点表和可编辑的 `film.json`。继续制作时可按[本地流程](../README.md)补图、配乐。图片原件单独放在[资兴样片目录](../examples/zixing/images/)。

**没看到 Run workflow？** 确认你在自己的副本里，选中的是 **Make a film**。旧副本先点 **Sync fork → Update branch**。[手动运行](https://docs.github.com/en/actions/how-tos/manage-workflow-runs/manually-run-a-workflow)需要仓库写权限，默认分支也要包含这个工作流。

公开仓库使用的[标准 GitHub 托管运行器免费](https://docs.github.com/en/billing/concepts/product-billing/github-actions)。有读取权限的登录用户可以下载结果，运行日志也可能显示主题，请勿填入隐私信息或密钥。
