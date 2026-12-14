# 视界工坊维护说明

- 日常网站源码位于 `docs/`。课程、模型、样式和交互的改动在此维护。两个公开网址使用同一份发布包。不要在原站另建一套应用源码，否则后续修改可能出现分歧。
- 教学界面与文档用简体中文。第一角投影下主视在上、俯视在下、左视在右。重视初学者能观察和验证的例子。保持兼容已有工程、草稿和备份，示例预览不能自动覆盖用户内容。
- 提交前查看 `git status`，保留用户已有改动。不要提交原始课件、私人题图、学习备份、部署凭证、`.openai/` 或构建产物。保留 `docs/vendor/` 中的第三方许可。
- 运行 `node scripts/check-pages.mjs` 与 `node scripts/test.mjs`。功能变更补充回归测试，界面变更检查真实浏览器和窄屏。操作细节见 [贡献指南](./CONTRIBUTING.md)。
- 开展已授权的正式发布时，推送到 `ZaneCalove/Visual-space` 的 `main`，跟进 [Actions](https://github.com/ZaneCalove/Visual-space/actions/workflows/check.yml) 中的检查、发布和双站比对。确认两站 `release.json` 的 `revision` 与目标提交相同，核对受影响的页面。
- 只有原站服务代码、绑定或备用版本发生变化时，才需要按 [同步说明](./bridge/README.md) 在现有 Sites 项目中重新部署服务。保留原网址和受众。普通网站更新由 GitHub 触发即可。
