# 视界工坊 · Visual Workshop

中文工程制图互动实验室。给出两幅视图，尝试还原空间形体，再用投影验证自己的推断。

**[打开视界工坊](https://zanecalove.github.io/Visual-space/)**　·　[两视图生成立体](https://zanecalove.github.io/Visual-space/#completion)　·　[投影实验室](https://zanecalove.github.io/Visual-space/#lab)　·　[期末备考](https://zanecalove.github.io/Visual-space/#finals)

![阶梯体和第一角投影三视图](./preview.svg)

## 从一张图开始

打开「两视图补全」，点击「试用示例图」。先根据两张图猜一猜俯视轮廓，再拖动模型看高低台阶，点击「转到这个方向」核对。切换不同方案，观察同一组外轮廓为什么可能产生不同的第三视图。

上传自己的题图时，尽量使用正拍、白底、闭合轮廓的 PNG、JPG 或 WebP。用「调整识别区域」避开文字和尺寸线。程序按外形估计比例并用网格近似曲面，内部孔槽、细线和不可见棱线仍需对照原图判断。适用于学习与图形验证，制造用图纸需独立校核。

| 想做什么 | 打开哪个模块 | 网址末尾 |
| --- | --- | --- |
| 弄清长对正、高平齐、宽相等和 OX 轴 | 三视图入门、投影实验室 | `#start`、`#lab` |
| 从一张题图生成候选立体并补第三视图 | 两视图补全 | `#completion` |
| 调整方块高度、进行不规则割补 | 模型定制 | `#builder` |
| 观察切平面、曲面交线及可见性 | 截交线、相贯线 | `#workshop/contour`、`#intersection` |
| 读知识点、按课件章节看图解 | 课程讲义、期末备考 | `#course`、`#finals` |
| 恢复工程、导出学习数据 | 我的工程、我的进步 | `#projects`、`#progress` |

## 发布到 GitHub Pages

本项目的 `docs/` 已经是可运行的静态网站。部署无需构建、密钥或专用后端。前端的三维库、计算脚本和课件图解均随项目提供。课程资料中的外部参考链接需要联网。

1. 本仓库已使用 `main` 分支的 `/docs` 目录发布网站。若要部署自己的副本，请先将完整源码上传到自己的仓库，并更新本文开头的链接。
2. 登录 GitHub 后确认仓库根目录能看到 `docs/index.html`。进入 **Settings → Pages**，选择 **Deploy from a branch**，分支选 `main`，文件夹选 `/docs`，点击 **Save**。如果分支名不同，选择实际提交的分支。GitHub Free 账户使用 Pages 时需要公开仓库，其他计划参见 [官方说明](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site)。
3. 等待发布完成，访问 Pages 显示的网址。当前项目的网址为 [https://zanecalove.github.io/Visual-space/](https://zanecalove.github.io/Visual-space/)，请保留路径中的大写 V。在末尾加 `#completion` 即可直达两视图补全。
4. 后续将修改推送到同一分支，Pages 会根据所选目录重新发布。其他站点和这个仓库独立维护。

**只有源代码 ZIP 时**，先解压并进入含 `docs` 和 `package.json` 的目录。创建同名空仓库后，把下面的 `YOUR_ACCOUNT` 换成自己的账号。已有本地 Git 仓库及首次提交时，仅需最后两行。若已有名为 `origin` 的远程仓库，先用 `git remote -v` 核对地址。

```sh
git init -b main
git add .
git commit -m "导入视界工坊"
git remote add origin https://github.com/YOUR_ACCOUNT/visual-workshop.git
git push -u origin main
```

## 本地运行与测试

推荐 Node.js 24。预览、检查和测试只使用 Node.js 内置模块与仓库自带文件，不需要安装依赖。

```sh
node scripts/preview.mjs
```

访问 [本地演示站](http://127.0.0.1:4173/visual-workshop/)。这个预览路径模拟仓库子目录。按 Ctrl+C 停止服务。直接双击 HTML 可能使浏览器拦截 ES 模块和 Worker。如果电脑只有 Python 3，可运行 `python -m http.server 4173 --bind 127.0.0.1 --directory docs`，访问 [本地根目录](http://127.0.0.1:4173/)。

```sh
node scripts/check-pages.mjs
node scripts/test.mjs
```

第一条检查脚本语法、文件名大小写、子目录引用和第三方许可。第二条逐组运行测试，覆盖投影几何、单图识别、割补、曲线、制图、课程和数据恢复。GitHub Actions 的 `check.yml` 在主分支推送或拉取请求时运行检查，Pages 使用上面设置的分支发布。

### 可选的网页上传版

[GitHub 网页单次上传有文件数量限制](https://docs.github.com/en/repositories/working-with-files/managing-files/adding-a-file-to-a-repository)。若希望把网站打包成少量文件再上传，可用 pnpm 安装锁定的 esbuild，然后执行以下命令。这一步只在重新生成网页上传版时需要。

```sh
pnpm install --frozen-lockfile --ignore-scripts
node scripts/package-web.mjs
node scripts/preview.mjs --web
```

预览地址为 [本地网页上传版](http://127.0.0.1:4174/visual-workshop/)。用浏览器上传 `web-upload` 里的 `docs` 文件夹、`README.md` 和 `preview.svg`，保留文件夹结构。若需要重新打包，先将上次生成的 `web-upload` 移出项目。源代码版与网页上传版选择其一即可。

## 项目与数据

- `docs/` 里是可直接阅读和修改的 HTML、CSS、JavaScript 模块。页面采用哈希路由，浏览器按相对路径加载模块。编辑时保留大小写和相对路径，Worker 用 `new URL(..., import.meta.url)` 定位。
- `tests/` 包含自动化测试和演示输入。这里没有个人学习记录、原始 PPT 或作业附件。站点保留备考讲解、案例、原课件名称和页码索引，公开发布后访客可以阅读。
- 学习记录、草稿与工程主要保存在浏览器本地。换网址前，先到旧站「我的进步」点击「导出整站备份」。在新站同一位置点「恢复整站备份」，预览后选择恢复内容。重要工程可单独导出。请勿把个人备份提交到仓库。
- `docs/vendor/` 保留 [Three.js 和相关加载器、控制器](./docs/vendor/LICENSE-three.txt) 及 [csg.js](./docs/vendor/LICENSE-csg.txt) 的 MIT 许可。项目其他内容未在本次打包时额外指定开源许可证。
