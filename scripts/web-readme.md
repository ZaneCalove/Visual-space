# 视界工坊 · Visual Workshop

中文工程制图学习网站。转动立体，比较主视图、俯视图和左视图，再亲手修改模型，验证投影规律。

![阶梯体和对应的三视图](./preview.svg)

## 先试一张图

打开网站，进入「两视图补全」，点「试用示例图」。拖动立体，选择「转到这个方向」，把立体上每一级台阶和第三视图里的轮廓对应起来。也可以换成自己的两视图截图。两幅轮廓可能对应多个立体，内部孔槽和虚线要结合题图核对。

## 将这个独立副本发布到 GitHub Pages

以下步骤用于自己的静态副本。原项目使用 [GitHub Actions 双站发布](https://github.com/ZaneCalove/Visual-space/blob/main/bridge/README.md)。独立上传的副本需要自行更新。

1. 在空仓库的根目录上传 `docs` 文件夹、`README.md` 和 `preview.svg`，保持 `docs/index.html` 这个路径。如果拿到的是 ZIP，请先解压。
2. 在仓库的 **Settings → Pages** 中选择 **Deploy from a branch**，分支选 `main`，目录选 `/docs`，保存。如果仓库默认分支名不同，选择实际上传的分支。
3. 发布完成后用 Pages 给出的地址打开。若页面空白，检查 `docs` 的层次和文件是否齐全。详见 [GitHub Pages 发布指南](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site)。

这是预先打包的静态版，无需构建。需要本机预览时，在仓库目录用 Python 3 执行 `python -m http.server 4173 --bind 127.0.0.1 --directory docs`，访问 [本地站点](http://127.0.0.1:4173/)。请使用 HTTP 服务，直接双击 HTML 会影响模块和后台计算加载。

## 学习记录和材料

- 记录、模型和草稿保存在浏览器中。换网址前，在旧站「我的进步」导出整站备份，到新站同一位置恢复，核对后再清理旧数据。备份可能含个人题图，请保存在仓库之外。
- 包含课程讲义、备考讲解和课件页码索引。原始 PPT 和个人作业并未打包。
- 适合学习与验证空间关系，复杂曲面和遮挡可能存在近似。制造加工需另行校核。
- 保留了 [Three.js](./docs/vendor/LICENSE-three.txt) 和 [csg.js](./docs/vendor/LICENSE-csg.txt) 的第三方许可。
