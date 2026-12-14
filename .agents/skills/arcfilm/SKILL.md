---
name: arcfilm
description: 从一句主题制作或修改 ArcFilm 短宣传片，支持选题、分镜、节奏预演、配图和按音乐重新剪辑。适用于“泉州宣传片”“做一支咖啡品牌宣传片”“用我的配乐重新卡点”等请求。
---

在用户选定的工作目录制作，默认 20 秒、27 镜、弧线匹配剪辑。优先遵循用户的片长、镜头、文案、素材和审片节点。只要创意或脚本时直接交付文字。

## 选择运行方式

以下命令使用 Node.js 20+ 和 npm。在当前工作目录执行，工程写入 `projects/`，输出写入 `outputs/`。不要把作品存进技能目录、npm 缓存或样片目录。

```sh
npx --yes github:yijiexie2002/arcfilm#v1.0.0 "泉州宣传片" --plan
```

若当前目录就是 ArcFilm 源码根目录（`package.json` 名为 `arcfilm`，含 `assets/rhythm.json` 和 `src/cli.js`），优先使用本地版本。首次缺依赖时在该根目录运行 `npm ci`。将上面及后续命令的 `npx --yes github:yijiexie2002/arcfilm#v1.0.0` 整段换成 `npm run film --`。其他项目保持原有依赖。只看现成资兴样片时使用子命令 `demo`。

## 按用户要求推进

1. **建项目或续剪。** 新片把示例中的泉州换成实际主题，保留用户的限定词并按单个参数传入。读命令输出定位 `film.json`。续剪直接打开原工程，另起方案用 `--project projects/新目录` 避免沿用旧分镜。
2. **写分镜。** 以 `film.json` 为准，通用草案要改写。真实地点或产品应核实专名、地点归属、食材与纹样，把可信链接放入顶层 `sources` 数组。逐一落实必拍项，由一个轮廓串起远景、日常动作和微距，如山脊、果肩、碗沿。每镜写独立的 `prompt` 和清楚的 3 至 6 字 `caption`，同步更新片名 `title` 和字标 `brand`。
3. **看节奏。** 下方把 `projects/泉州` 换成实际项目目录。只看分镜时加 `--proof`，交付输出目录中的 `storyboard.md` 和 `contact.jpg`。要看节奏时运行原命令，交付 `draft.mp4`。预演会用抽象图形代替缺图。到达用户指定的审片节点就停。

```sh
npx --yes github:yijiexie2002/arcfilm#v1.0.0 render projects/泉州 --draft
```

4. **制作画面。** 优先使用用户指定素材。默认以照片作研究参考，用会话可用的生图能力把 `style` 和每镜的 `prompt` 组合，逐张生成无字写实横幅，保存到工程下 `shots[].image` 指定的路径。弧顶在画幅中心，上方题字区留空。无法配齐时交付预演，说明缺哪些素材。
5. **检查和导出。** 先看 `first.jpg` 和 `contact.jpg`，逐镜检查弧顶跳动、错字缺字、遮挡与失真。自动定位不准时把 `focus` 设为原图弧顶的比例坐标，调 `scale` 裁切。通用动效可用 steam、mist、dust、water。资兴专用遮罩只用于对应原图。详见[逐镜导演指南](https://github.com/yijiexie2002/arcfilm/blob/v1.0.0/docs/directing.md)。

```sh
npx --yes github:yijiexie2002/arcfilm#v1.0.0 render projects/泉州 --proof
npx --yes github:yijiexie2002/arcfilm#v1.0.0 render projects/泉州
```

用户指定可用的本地音乐时，预览与导出均追加 `--music "本地路径"`。保留原切点用 `--sync fixed`，原样复用等长兼容音轨加 `--copy-audio`。否则默认无声。检查 MP4 可解码、字幕从零开始无空隙、片尾回到首镜。给出视频和预览路径，说明缺图、无声及其他未验证之处。

## 可选的付费 API

仅在用户明确授权对应的 API 费用后使用 `--ai`。环境中已有 `OPENAI_API_KEY` 不代表授权。勿在回复或项目中记录密钥。沿用上述运行前缀，按授权范围选择参数。

- `"主题宣传片" --ai --plan` 仅请求分镜规划，模型可按需联网检索。
- `generate projects/泉州 --ai` 按已有分镜补齐缺图并渲染，跳过已有图片。
- `"主题宣传片" --ai` 新工程会请求一次规划和 27 张图。超时后先核对用量，避免重复计费。
