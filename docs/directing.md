# 逐镜导演指南

## 先挑一条能反复出现的线

在资兴，日出的弧顶接上枇杷表皮，随后是花瓣、露珠和米粉碗沿。观众在同一个位置读字，在下半幅看到材质变化。挑新题材时，先写出五六个可以接起来的真实轮廓，再补足远景、手上动作、当地吃食与人的日常。每一镜要回答「这里有什么」。

对城市片，先核对地名、物产和工艺。把公开网页存入 `sources`，把看得见的物体、机位和光写入 `prompt`。例如「清江蜜橘」先写果皮的细小油胞、侧光下的果肩和背景的暗绿叶片。避免把多个景点放进同一画面。字交给渲染器统一排，底图保留干净的题字空间。

## 工程和交付

1. 运行 `npm run film -- "泉州宣传片" --plan`，打开 `projects/泉州/film.json`。`storyboard.md` 是供人阅读的副本。随后的编辑都以 JSON 为准。
2. 填入每镜对应的图。可以让具备生图能力的助手逐张制作，按 JSON 所列路径存放。图片只从工程目录的 `images/` 加载，支持 PNG、JPEG 和 WebP。每张用独立文件名，如 `images/01.png`。
3. 运行 `npm run film -- render projects/泉州 --draft --proof` 检查未完成的工程。缺图会用抽象图形代替。去掉 `--proof` 会输出带「分镜预演」字样的节奏样片。
4. 图齐后，运行 `npm run film -- render projects/泉州 --proof`。按 `contact.jpg` 修改最突兀的两三镜。确认素材合适后去掉 `--proof`，导出正式视频。

输出目录下的分镜表会随渲染重新生成。若希望留下多个版本，每版传入不同的 `--out`。检查静态预览时，旧的 MP4 不会改写。

## 一个镜头怎么调

下面是资兴砍肉粉镜头的简化写法。完整数值参见[资兴工程](../examples/zixing/film.json)，新项目也可以直接沿用自动值。

```json
{
  "frame": 137,
  "caption": "资兴砍肉粉",
  "image": "images/noodles.jpg",
  "prompt": "清汤圆米粉上覆薄切鲜肉和葱花。白瓷碗远侧的边沿拱过画面中央，晨光从早餐铺侧窗照进来。",
  "focus": [0.479, 0.31],
  "targetY": 0.506,
  "scale": [1.603, 1.636],
  "travel": [0, 0],
  "ink": "light",
  "shade": 0.17,
  "effect": "steam"
}
```

| 参数 | 调法 |
| --- | --- |
| `frame` | 镜头起始帧，从 0 计。第 137 帧在 25 fps 下是 5.48 秒 |
| `focus` | 默认 `"auto"`，在中央区域寻找有连续色差的浅拱。手工填原图顶点的比例坐标 `[x/原图宽, y/原图高]` 可以锁定轮廓 |
| `targetY` | 弧顶裁切后的目标高度。默认 0.505，题字光学中心固定在 x=0.5、y≈0.423 |
| `scale` | 开始与结束放大倍数，在等比例铺满后应用。镜头无法移到指定位置时，先提高两端放大倍数 |
| `travel` | 横纵移动量，按画幅比例计算。`[0.01, 0]` 代表水平移动约 1% 画宽，抵达边缘时会被限制 |
| `ink` | `auto` 在切入时测光并锁定。明亮天空可用 `dark`，深色背景可用 `light` |
| `shade`、`exposure` | 前者在标题后压暗，范围 0 到 1。后者调整整幅明暗，1 为原值 |
| `effect` | `none`、`steam`、`mist`、`dust`、`water`。后四项是局部蒸汽、雾、浮尘和水光。样片的 `sunrise`、`lake`、`sunset` 等专用遮罩只适合原图 |

自动找弧顶容易被第二条高反差边缘干扰。比如碗里有一条亮肉边时，定位应以远端碗沿为准。手工设置 `focus` 会关闭自动找弧和自动补偿放大。暗纹过密时可换图或调整构图。

## 时间轴和片尾

[节奏模板](../assets/rhythm.json)控制新项目的 27 个起点。已有项目直接改自己的 `film.json`。工程允许 1 至 100 个主体镜头，切点严格递增，每段至少 2 帧。`end` 包含三个额外切点，`totalFrames` 是不含在内的结束边界。

| 帧区间 | 资兴版内容 |
| --- | --- |
| 0–400 | 逐镜介绍，无黑场，文字随画面硬切 |
| 401–431 | `title`，湖南·资兴 |
| 432–481 | 日出与水纹标志搭配 `brand`，Zixing |
| 482–499 | 回到首镜和首句 |

修改时长时，同时调整 `fps`、各起始帧、`end` 与 `totalFrames` 的关系。中文片名能用[内置路径字形](../src/lettering.js)覆盖时使用手绘版，否则使用系统或指定字体。新主题不会自动创造一套手写字库。标志路径在 [closing.js](../src/closing.js) 的 `emblemPaths`。

## 配乐对点

样片的 [rhythm.json](../assets/rhythm.json) 只保存帧号、已校准的起音秒数和音轨数据摘要，不含录音。输入的音频包 SHA-256、帧率、片长和全部切点都吻合时，自动复用原先的 29 处人工标记。文件名不影响识别。音乐重新编码或修改过时间轴后，程序按所选模式处理。音轨要保持原样仍须加 `--copy-audio`。

`--music` 从本地文件选第一条音轨。默认截取片长所需的开头、编码 AAC，音乐过短会停止。也可以把自己的混音视频作为输入文件。先用 `--proof` 查看 `cuts.tsv`，再带相同参数渲染。

- `--sync auto` 比较高低频段能量，检测短促起音。每个切点在原计划前后最多移动 160 毫秒。算法同时考虑相邻镜头长度，缺乏清晰起音时允许保留原位。它不推断整首曲子的 BPM。对点表留空表示该点未匹配。
- `--sync fixed` 保持所有指定帧。用同一份已剪好的音乐复现手工卡点时选它。
- `--copy-audio` 适合可直接封装进 MP4 的等长音轨，推荐 AAC。允许多出 0.1 秒编码尾音。程序比较输入与输出音频数据流的 SHA-256，匹配后才替换文件。该检查只覆盖音频包数据。

## 自动制作

`npm run film -- "主题宣传片" --ai` 使用 [Responses API 的结构化输出](https://developers.openai.com/api/docs/guides/structured-outputs)和[网页搜索](https://developers.openai.com/api/docs/guides/tools-web-search)，再经[图片生成接口](https://developers.openai.com/api/docs/guides/image-generation)逐张生成无字画面。请求设置见 [providers.js](../src/providers.js)。默认分镜模型为 [gpt-6.3-astra](https://developers.openai.com/api/docs/models/gpt-6.3-astra)，图片模型为 [gpt-image-2.5-flare](https://developers.openai.com/api/docs/models/gpt-image-2.5-flare)。请先核对账户权限和用量。

- `OPENAI_API_KEY` 从进程环境读取。项目不会自动加载 `.env`。不要在公开主题中写入敏感信息。
- `ARCFILM_TEXT_MODEL` 和 `ARCFILM_IMAGE_MODEL` 可分别覆盖模型名。更换时检查新模型是否支持相同工具、格式与尺寸。默认图片请求为 1536 × 864、高质量、PNG。
- 规划允许最多 4 次内置工具调用。`sources` 只记录接口返回的链接。没有返回来源或细节互相矛盾时，请在配图前复查。
- 单次请求超时后不会自动重试。先核对服务端用量。已有 `film.json` 时用 `generate 项目目录 --ai` 接续，程序根据文件是否存在决定跳过哪些图。不要同时对同一个目录发起多次生图。
- 如果你自己使用其他生图服务，只要把图放到 `image` 指定的位置，`render` 就能独立在本地完成后期。

## 环境设置

| 变量 | 作用 |
| --- | --- |
| `FFMPEG_PATH` | FFmpeg 可执行文件路径。默认先看系统 PATH，再尝试 npm 的平台可选包。需要支持 libx264，配乐用 AAC |
| `ARCFILM_FONT` | 指向支持简体中文的单字重 OTF 或 TTF，例如思源宋体。导出时检查字形，缺字会报告 |
| `ARCFILM_ROMAN_FONT` | 片尾英文字标字体文件 |

在 Debian 或 Ubuntu 上可运行 `sudo apt-get install ffmpeg fonts-noto-cjk`。其他系统可安装自己的中文字体。不同平台的字体和编码器可能有小幅差异。仓库为了体积使用高质量 JPEG 示例图，保留原始尺寸和人工构图参数。

## 复核

- 看首帧和逐镜预览。确认每镜名物准确，轮廓和文字不冲突，专名无缺字。
- 检查 `cuts.tsv` 与 `captions.srt` 的起点、片尾时间、配乐和首尾回环。
- 用 `npm test` 检查关键逻辑。可用 `ffmpeg -v error -i outputs/zixing/film.mp4 -f null -` 完整解码一次。
