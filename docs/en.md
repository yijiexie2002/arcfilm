# ArcFilm

**Turn a short brief into a 20-second match-cut film.** [中文首页](../README.md)

[![A ridge, a sunrise and a loquat share the same curve in this silent loop](preview.webp)](https://github.com/yijiexie2002/arcfilm/releases/download/v1.0.0/ArcFilm-Zixing-1080p.mp4)

The [Zixing example](../examples/zixing/film.json) cuts between 27 AI-generated stills, from a mountain ridge to a fruit skin and a bowl of rice noodles. Each cut holds the same curve near the center of the frame. Captions begin on frame zero. The last shot returns to the first.

## Start here

With Node.js 20+, Git and a Chinese font installed, run this in the folder where you want your film.

```sh
npx --yes github:yijiexie2002/arcfilm#v1.0.0 demo
```

Open `outputs/zixing/film.mp4`. The demo uses bundled assets, runs locally and needs no API key. The first run downloads code and dependencies. On Debian or Ubuntu install `ffmpeg` and `fonts-noto-cjk`. Use `doctor` in place of `demo` to check your environment.

To work with Codex, open the repository and ask `$arcfilm Make a short film about Quanzhou.` Use a session with image generation and file access. You can also run the **Make a film** workflow in your own fork to render the sample or see a timing study with placeholders.

## Make your own

```sh
# Offline Quanzhou storyboard with abstract placeholders
npx --yes github:yijiexie2002/arcfilm#v1.0.0 "泉州宣传片"

# Paid planning and image generation, with Chinese captions
npx --yes github:yijiexie2002/arcfilm#v1.0.0 "Kyoto" --ai
```

`--ai` sends the brief and shot prompts to OpenAI and requires `OPENAI_API_KEY`. A typical new film uses one planning request with optional web search and 27 image requests. Add `--plan` to review a plan before paying for images. Rerun without `--plan` to continue. Offline topics without a preset start with a generic editable study.

Adjust the text, framing, motion or timing in `projects/Kyoto-ai/film.json`. Run the following command to render again with local music you have permission to use.

```sh
npx --yes github:yijiexie2002/arcfilm#v1.0.0 render projects/Kyoto-ai --music ./track.wav
```

Exports include an MP4, a contact sheet, a first frame, subtitles, a storyboard and frame-level cut timings. Footage uses stills with camera movement and local effects. Verify place names, architecture and cultural details before publication. The sample is silent. No third-party recording, private key or system font is bundled.

[Source and license](../LICENSE) · [Contributing](../CONTRIBUTING.md) · [Report a problem](https://github.com/yijiexie2002/arcfilm/issues/new/choose)
