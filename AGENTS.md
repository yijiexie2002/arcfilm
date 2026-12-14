# ArcFilm

用户提出「某某宣传片」、基于现有分镜修改、换配乐卡点等制作需求时，使用仓库内的 [arcfilm 技能](.agents/skills/arcfilm/SKILL.md)。以当前用户的主题、素材偏好和交付阶段为准。要改仓库代码时运行 `npm test`，涉及渲染再跑 `npm run demo -- --proof` 检查预览。

新片放在 `projects/`，导出到 `outputs/`。保持 `examples/zixing/` 为可复现的无声基准。付费 API 仅在用户选择后调用。
