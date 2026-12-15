<div align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/arcfilm-dark.png">
    <img src="docs/arcfilm-light.png" width="274" alt="ArcFilm">
  </picture>
  <p><strong>一句话，做一支宣传片。</strong></p>
  <p>23 组题字，25 张画面，27 个节奏点。一道浅拱串起整座城。</p>
  <p>
    <a href="#一句话开拍">一句话开拍</a>　·　
    <a href="docs/actions.md">免安装试跑</a>　·　
    <a href="docs/directing.md">导演指南</a>　·　
    <a href="docs/en.md">English</a>
  </p>
  <a href="https://github.com/yijiexie2002/arcfilm/releases/download/v1.1.0/ArcFilm-Zixing-1080p.mp4">
    <img src="docs/preview.webp" width="768" alt="湖南资兴。江湾山脊切到望日台，再切到枇杷筐，20 秒无声循环预览">
  </a>
  <p><b>湖南 · 资兴</b>　 /　 20 秒　 /　 25 fps　 /　 <a href="https://github.com/yijiexie2002/arcfilm/releases/download/v1.1.0/ArcFilm-Zixing-1080p.mp4">下载 1080p 无声样片</a></p>
</div>

白廊的路弯切到寿佛寺的树冠，再切到一碗砍肉粉。小东江的金雾变成渔网，下一拍接住大王寨的红岩。每次切镜，眼睛留在同一个位置，眼前的东西却完全变了。这就是 ArcFilm 的剪辑方法。

[逐镜看《一湖水》](docs/contact.jpg)　·　[叠上青线看构图](docs/guide.jpg)　·　[第五版复现记录](docs/validation.md)

这支样片的 [25 张 AI 底图](examples/zixing/images)、[完整分镜和构图参数](examples/zixing/film.json)、[手绘片名字形](src/lettering.js)和[时间轴](assets/rhythm.json)都在仓库里。

## 一句话开拍

**用 Codex**　把这句发给能访问 GitHub、执行命令和生成图片的 Codex。把「泉州」换成你的主题就可以。

```text
请用 https://github.com/yijiexie2002/arcfilm 做一支泉州宣传片。先核对当地题材，用会话生图逐镜配图，按资兴样片校准弧线和节奏，导出无声 MP4 和审片页。
```

想经常使用，可以[安装 ArcFilm 技能](docs/agent.md)。此后只需说 `$arcfilm 泉州宣传片`。没有生图工具时，可以先看分镜和节奏。

**用浏览器**　[在自己的 GitHub 仓库运行](docs/actions.md)，选资兴看完整样片，或填一个新主题看分镜预演。无需在电脑上安装软件，也不用交出密钥。

**用终端**　在想保存作品的目录运行一条命令。需要 Node.js 20+、Git 和中文字体。第一次运行会从 GitHub 和 npm 下载程序及依赖。

```sh
npx --yes github:yijiexie2002/arcfilm#v1.1.0 demo
```

打开 `outputs/zixing/film.mp4`。要先看新主题的节奏，试试下面这句。

```sh
npx --yes github:yijiexie2002/arcfilm#v1.1.0 "泉州宣传片"
```

### 给自己的主题生成画面

在环境中配置 `OPENAI_API_KEY` 后，加上 `--ai` 自动规划、生成画面并导出。新项目通常发起一次分镜规划和 25 次图片生成，**会按 API 用量计费**。先加 `--plan` 可以只规划、审稿后再生图。

```sh
npx --yes github:yijiexie2002/arcfilm#v1.1.0 "做一支泉州宣传片，拍渔港、蟳埔和南音" --ai
```

| 运行方式 | 你会得到什么 |
| --- | --- |
| `demo` | 使用已打包的资兴画面，直接渲染完整无声短片 |
| `"泉州宣传片"` | 带出处的泉州分镜，以及用抽象图形占位的节奏预演 |
| `"你的主题宣传片" --plan` | 可改写的选题任务清单。离线模板不会自动核实陌生地点 |
| `"你的主题宣传片" --ai` | 联网规划、生成 AI 静帧并合成短片。发布前请核实地名与画面细节 |
| `doctor` | 检查字体、编码器与内置样片，便于排查环境问题 |

## 把片子改成你想要的样子

在 `projects/` 里打开对应工程的 `film.json`。修改 `caption` 改字，调整 `curve` 对齐中心和两翼，替换 `image` 指向的图片即可换镜头。正式渲染会检查缺图和缺字。重新生图时保留满意的文件，移走要重做的图，程序会跳过已存在的图片。

```sh
# 改完先看 25 张画面和弧线校对图
npx --yes github:yijiexie2002/arcfilm#v1.1.0 render projects/泉州-ai --proof

# 用自己有权使用的配乐重新卡点
npx --yes github:yijiexie2002/arcfilm#v1.1.0 render projects/泉州-ai --music ./track.wav
```

产物在 `outputs/`，包含视频、首帧、逐镜图、弧线校对、分镜稿、SRT 和切点表。打开同目录的 `review.html`，按 A 切换弧线，方向键逐帧看。默认无声。已有等长 AAC 混音时，用 `--sync fixed --copy-audio` 保持切点并校验音频数据。仓库不附第三方录音和系统字体。

画面由静帧、运镜、光影、遮罩等合成，人物可能保持定格。资兴的骑手、花瓣、瀑布与摩天轮按选定底图单独校准。换图后这些专属动效自动停用。换主题后先查看预览，再调整真实地貌、字体和局部动效。[查看逐镜示例与全部参数 →](docs/directing.md)

## 本地开发

```sh
git clone https://github.com/yijiexie2002/arcfilm.git
cd arcfilm
npm ci
npm test
npm run demo
```

Linux 建议安装 `ffmpeg` 和 `fonts-noto-cjk`。详见[环境设置](docs/directing.md#环境设置)。愿意贡献一座城市的专属分镜、动效或工具改进，欢迎看[贡献指南](CONTRIBUTING.md)。

[测试状态](https://github.com/yijiexie2002/arcfilm/actions/workflows/test.yml)　·　[版本发布](https://github.com/yijiexie2002/arcfilm/releases)　·　[反馈问题](https://github.com/yijiexie2002/arcfilm/issues/new/choose)　·　[MIT License](LICENSE)
