# 在 Codex 里制作宣传片

偶尔做一支片子，可以直接把这句话发给能访问 GitHub、运行命令的 Codex。

```text
请按 https://github.com/yijiexie2002/arcfilm/blob/v1.1.0/.agents/skills/arcfilm/SKILL.md 在当前目录做一支泉州宣传片，用会话里的生图能力逐镜配图，导出无声 MP4 和逐镜预览。
```

已经打开 ArcFilm 仓库或安装过技能时，直接写 `$arcfilm` 和需求即可。

```text
$arcfilm 做一支泉州文旅宣传片，从渔港拍到蟳埔的簪花和南音。先看分镜和节奏，暂时不要生图，不用音乐。
```

## 安装一次，换目录继续用

准备 Node.js 20 或更新版和 npm。在终端运行这条命令，把技能装给当前用户的 Codex。

```sh
npx --yes skills add yijiexie2002/arcfilm@v1.1.0 -s arcfilm -a codex -g -y
```

要限定在一个项目里使用，就进入该目录，将 `-g` 换成 `-p`。两种方式选一种即可。

| 作用域 | Codex 读取的目录 |
| --- | --- |
| `-g` 当前用户 | `~/.agents/skills/arcfilm/` |
| `-p` 当前项目 | `.agents/skills/arcfilm/`，项目根目录还会写入 `skills-lock.json` |

打开准备存片的文件夹，在 Codex 对话框输入 `$arcfilm` 和需求。技能没有出现时，重启 Codex 再试。也可以直接说「做一支茶馆宣传片」，由 Codex 根据请求选择技能。显式写出 `$arcfilm` 最直接。

安装命令使用 [Vercel 的 skills CLI](https://github.com/vercel-labs/skills/blob/main/docs/commands.md)，只安装技能说明。Codex 按[本地技能目录规则](https://developers.openai.com/codex/skills/)发现它。在 ArcFilm 仓库外，技能通过 [npx](https://docs.npmjs.com/cli/v11/commands/npx/) 运行 GitHub 上的指定版本。首次获取需要联网，工作目录无需创建 `package.json`。渲染需要中文字体，导出 MP4 还要有可用的 FFmpeg，详见[环境设置](directing.md#环境设置)。

## 接着做同一支片子

1. 先读 `outputs/泉州-draft/storyboard.md`，播放 `outputs/泉州-draft/draft.mp4`。缺图位置使用抽象图形，方便看字幕和切点。
2. 确定选题后，继续在同一个文件夹发出指令。

```text
$arcfilm 沿用 projects/泉州/film.json。把第 22 至 25 张画面（最后两张保持同一题字）改成夜里的渔港，用当前会话的生图能力逐镜配图，看 guide.jpg 校准弧顶和两翼，检查题字，导出无声成片。
```

3. 当素材齐备时，打开 `outputs/泉州/film.mp4` 和 `outputs/泉州/contact.jpg`。要另存一版，在请求里指定新目录。

完整配图需要会话能生成并保存图片，也可以自行提供素材。默认不调用 ArcFilm 的付费 OpenAI API。只有明确授权后才使用 `--ai`，新项目通常会请求一次分镜规划和 25 张图。费用、密钥和中断恢复见[自动制作](directing.md#自动制作)。

## 只在终端里先看分镜

无需安装技能。在任意可写目录运行以下两行，第一行建工程，第二行导出无声节奏预演。

```sh
npx --yes github:yijiexie2002/arcfilm#v1.1.0 "泉州宣传片" --plan
npx --yes github:yijiexie2002/arcfilm#v1.1.0 render projects/泉州 --draft
```

只想看现成资兴样片时，运行 `npx --yes github:yijiexie2002/arcfilm#v1.1.0 demo`。程序从包内读取素材，将成片写入当前目录下的 `outputs/zixing/film.mp4`。
