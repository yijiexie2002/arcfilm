# ArcFilm

用户提出「某某宣传片」、修改分镜、换配乐卡点等制作需求时，使用[仓库内的 arcfilm 技能](.agents/skills/arcfilm/SKILL.md)。遵循当前用户的主题、素材偏好和审片节点。只看节奏就导出带标记的预演。仅在用户明确授权对应费用后使用 `--ai`。

本仓库优先运行 `npm run film --` 加相应参数，新片写入 `projects/`，导出到 `outputs/`。新工程默认 23 组题字、25 张画面、27 个节奏点。检查 guide.jpg 和质量报告。保持 `examples/zixing/` 为可复现的无声基准。跨目录使用见[在 Codex 里制作宣传片](docs/agent.md)。

修改仓库代码后运行 `npm test`，涉及渲染再跑 `npm run demo -- --proof` 检查预览。
