# 一起改进视界工坊

可以从修正图里的一条线、补一幅示意图或解释一次容易看反的投影开始。先在[已有反馈](https://github.com/ZaneCalove/Visual-space/issues)里搜索相同问题。单纯提出建议或勘误，直接[选择中文表单](https://github.com/ZaneCalove/Visual-space/issues/new/choose)即可。

## 怎样描述制图问题

能说明观察条件的简图最有用。举例来说，「台阶座左视图画错了」可以进一步写成「选完整包络，从左侧看，高台左壁与底座左壁共面，台阶高度处应只有外轮廓，图中却多了一条内部横线」。附上网页底部「关于与反馈」里的版本和对应模块，方便定位。

请优先用[公开示例](./examples/README.md)复现。不要上传姓名、学号、学校内部资料、个人作业、整站备份、凭证或可以直接利用的安全问题细节。

## 在本地运行

推荐使用 Node.js 24。在项目根目录打开终端。

```sh
node scripts/preview.mjs
```

打开 [本地示例](http://127.0.0.1:4173/visual-workshop/#completion/example)。服务只监听本机，按 Ctrl+C 停止。如果要检查两站地址中的子路径，请保留本地地址里的 `/visual-workshop/`。只阅读和运行源码时，无需安装打包依赖。

## 从哪些文件开始

| 想改进的地方 | 建议先读 |
| --- | --- |
| 入口、路由、对话框和模块切换 | [index.html](./docs/index.html)、[app.js](./docs/app.js) |
| 三视图、遮挡和可见性 | [engine.js](./docs/engine.js)、[projection-geometry.js](./docs/projection-geometry.js) |
| 单图识别、视图还原与模型生成 | [completion-sheet-core.js](./docs/completion-sheet-core.js)、[completion-sheet-project.js](./docs/completion-sheet-project.js)、[completion-core.js](./docs/completion-core.js) |
| 割补、截交线和相贯线 | [builder-core.js](./docs/builder-core.js)、[section-curve-plane.js](./docs/section-curve-plane.js)、[intersection-core.js](./docs/intersection-core.js) |
| 课程、实验室联动与备考 | [course.js](./docs/course.js)、[course-links.js](./docs/course-links.js)、[finals.js](./docs/finals.js) |
| 我的工程、个人备份 | [project-library.js](./docs/project-library.js)、[site-backup.js](./docs/site-backup.js) |
| 双站构建与发布 | [原站同步说明](./bridge/README.md)、[发布流程](./.github/workflows/check.yml) |

### 修改时的约定

- 第一角投影默认主视图在上、俯视图在下、左视图在右。用不对称模型检查前后、左右和可见性。区分真实棱线、曲面转向轮廓、遮挡虚线和教学辅助线。
- 两幅已知外轮廓可能对应多个物体。把推断条件和近似范围讲清楚，优先用一幅图或一次可操作的观察验证结论。
- 通过相对路径引用资源。Worker 用 `new URL('./…-worker.js', import.meta.url)` 定位。保留第三方许可、哈希路由、已有项目格式和历史学习记录。
- 如果改动了界面，检查桌面、窄屏、键盘操作、弹窗关闭和返回原模块。导入材料、演示与实际草稿分开，避免浏览演示时覆盖用户输入。

## 提交前验证

```sh
node scripts/check-pages.mjs
node scripts/test.mjs
```

可以先单独运行 `node --import ./tests/register-loader.mjs tests/public-examples.mjs`。新增的回归测试放在 `tests/` 下，使用独立的 `.mjs` 文件，测试运行器会自动发现。提交说明写明复现步骤、改动后的效果和仍存在的限制。

拉取请求会运行检查、测试与构建。合并到本仓库的 `main` 后，发布流程自动更新两个网址。部署结果可在 [Actions](https://github.com/ZaneCalove/Visual-space/actions/workflows/check.yml) 查看。普通的课程与功能更新只需维护 `docs/` 下的源文件。

## 可选的独立静态版

如果需要检查压缩打包后的模块，或另建一个独立部署，使用 pnpm 和仓库锁定的 esbuild。

```sh
pnpm install --frozen-lockfile --ignore-scripts
node scripts/package-web.mjs
node scripts/preview.mjs --web
```

打开 [打包结果](http://127.0.0.1:4174/visual-workshop/)。生成的 `web-upload/docs/` 可作为独立静态站点使用，另附[单独上传说明](./scripts/web-readme.md)。重新打包前，先把自己上次生成的 `web-upload/` 移到工作区外。请勿把本地生成物或个人数据提交到仓库。自行上传的独立副本需要自行维护。

[返回仓库首页](./README.md)
