# 视界工坊 · Visual Workshop

[![双站发布状态](https://github.com/ZaneCalove/Visual-space/actions/workflows/check.yml/badge.svg?branch=main)](https://github.com/ZaneCalove/Visual-space/actions/workflows/check.yml)　**[打开学习网站](https://zanecalove.github.io/Visual-space/)**　·　[原站入口](https://visual-workshop.supermaple9.chatgpt.site/)　·　[图解上手指南](./handbook/START.md)　·　[反馈与勘误](https://github.com/ZaneCalove/Visual-space/issues/new/choose)

**视界工坊**是一间中文工程制图互动实验室。你可以转动一个立体，观察同一条棱在三幅图里的位置，也可以上传两幅已知视图，反过来推测立体，检查自己画的第三视图。

[![从后向前升高的阶梯体。右侧为第一角投影下的主视图、俯视图和左视图。点击进入投影实验室。](./preview.svg)](https://zanecalove.github.io/Visual-space/#lab)

## 第一次来，试试这个台阶座

先打开[挖槽实验](https://zanecalove.github.io/Visual-space/#home/seat/3)，把槽深从 3 格拖到 4 格，再拖到 5 格。俯视图里的方框一直没变，主视图里却先多出一条虚线，随后又消失了。点「放大看图解」跟着 A 点对齐三幅图，再点「在实验室观察」，用刚才的槽深[继续转动模型](https://zanecalove.github.io/Visual-space/#lab/seat/3)。

### 从左边看，图怎么跑到了右边？

打开[三面投影展开](https://zanecalove.github.io/Visual-space/#unfold)，把右边的侧面想象成一扇门。从物体左侧看，轮廓落在这扇门上。停在[水平面刚放下的一刻](https://zanecalove.github.io/Visual-space/#unfold/100/2.25)，点「打开 W」，看它绕 OZ 向右转。再点「正对图纸」，沿橙色折线看俯视图和左视图怎样共用同一段宽度。想让同学从这里看起，可以点「分享这一步」。

### 同一条斜棱，怎么会量出三个长度？

[实长与倾角](https://zanecalove.github.io/Visual-space/#measure)把期末备考第 2 章的例题放到斜面体上。主视图里量出 5 mm，俯视图里量出 12 mm，左视图里量出 13 mm。点「播放作图」，看怎样把少掉的高度补回来。再[正看作图面](https://zanecalove.github.io/Visual-space/#measure/slope/top/3/aux)，对照立体上的斜棱和图上的绿色斜边。还可以在[投影实验室](https://zanecalove.github.io/Visual-space/#lab)里用自己的模型选点测量。

[![用俯视图投影长 12 mm 和高度差 5 mm 作直角三角形，得到实长 13 mm](./handbook/measure.svg)](https://zanecalove.github.io/Visual-space/#measure)

### 反过来，从两幅图猜立体

**[直接打开两视图示例](https://zanecalove.github.io/Visual-space/#completion/example)**　·　[在原站打开同一示例](https://visual-workshop.supermaple9.chatgpt.site/#completion/example)　·　[下载示例材料](./examples/)

已知主视图和左视图，高台在俯视图的左上角还是左下角？先猜一次，再拖动立体，点「转到这个方向」看俯视图。切换「完整包络」和其他方案，看看哪些棱线跟着变了。

<details>
<summary>展开看图解，弄清高台为什么在左后方</summary>

![主视图限定左右，左视图限定前后，蓝橙区域交叠形成左后角的高台](./handbook/two-views.svg)

主视图确定高台在左侧。采用第一角投影时，左视图的左端和俯视图的上端都代表后方。把这两个条件叠起来，「完整包络」的高台就落在俯视图左上角。想看 45° 辅助线怎么用，可以跟着[图解指南](./handbook/START.md)走一遍。

</details>

再试试[薄底支座，补左视图](https://zanecalove.github.io/Visual-space/#completion/example/left)与[折角支座，补主视图](https://zanecalove.github.io/Visual-space/#completion/example/front)。展开「逐层看还原」，点「哪些能确定」。挑一格可以改变的位置，生成对照体，看看两幅已知轮廓相同的立体怎样投出不同的第三视图。

自己上传题图时，选一张包含两幅视图的 PNG、JPG 或 WebP，尽量正拍、白底、闭合轮廓。用「调整识别区域」排除题号和尺寸线。**两视图的外轮廓通常无法唯一确定立体**，孔槽、虚线和细小曲面还要结合原题核对。结果用于学习和验证空间关系，制造用图纸需独立校核。

## 按学习目标找工具

点顶部搜索，或按 **Ctrl + K**（Mac 用 **⌘ + K**），输入「OX 轴上下」或「图 4-10」直达讲义和课件图解。点击书签，把想复习的段落、专题和实验收进「我的进步」里的「学习收藏」。

| 我想弄清楚 | 可以动手试的操作 | 入口 |
| --- | --- | --- |
| 怎样对齐三幅图 | 对照 OX 轴，跟踪一个点和一条棱，理解长对正、高平齐、宽相等 | [三视图入门](https://zanecalove.github.io/Visual-space/#start) · [投影实验室](https://zanecalove.github.io/Visual-space/#lab) |
| 怎样从投影求实长 | 选定两个端点，把另一幅图里的坐标差补到直角三角形上，正对作图面检查 | [实长与倾角](https://zanecalove.github.io/Visual-space/#measure) · [三面展开](https://zanecalove.github.io/Visual-space/#unfold) |
| 已知两幅图，第三幅怎么画 | 上传或绘制两幅视图，比较候选立体，继续割补 | [两视图补全](https://zanecalove.github.io/Visual-space/#completion) |
| 改变立体后，哪几条线会动 | 增减方块、调整高度、局部切除材料，再检查投影 | [模型定制](https://zanecalove.github.io/Visual-space/#builder) · [制图工具](https://zanecalove.github.io/Visual-space/#workshop) |
| 平面切圆柱和两曲面相交有什么不同 | 移动切平面，再对照两个实体的交线和可见部分 | [截交线](https://zanecalove.github.io/Visual-space/#workshop/contour) · [相贯线](https://zanecalove.github.io/Visual-space/#intersection) |
| 怎么把书上的概念和图形联系起来 | 从知识点跳到演示，按章节复习，观察斜切碰到顶面的变化 | [课程讲义](https://zanecalove.github.io/Visual-space/#course) · [期末备考](https://zanecalove.github.io/Visual-space/#finals) · [圆柱截交线](https://zanecalove.github.io/Visual-space/#finals/ch3/cylinder-section) |
| 怎样接着上次学 | 重新打开工程，查看进度，导出或恢复备份 | [我的工程](https://zanecalove.github.io/Visual-space/#projects) · [我的进步](https://zanecalove.github.io/Visual-space/#progress) |

[对照 FreeCAD 和 Onshape 的设计说明](./handbook/COMPARISON.md)记录了这些演示要解决的读图问题、验证方法和适用范围。

## 两个网址，怎样更新？

本仓库的 `main` 分支维护一份网站源码。推送后，GitHub Actions 检查和打包网站，发布到 GitHub Pages。原站读取并校验同一份发布包，再切换版本。流程最后会从两个真实网址读取文件，逐一对照。

- 在网站底部点「关于与反馈」，可以查看版本、打开同一学习模块的另一个网址或报告问题。发布需要一些时间，已打开的页面保存后刷新即可。
- **个人收藏、学习记录、工程和草稿保存在各自网址的浏览器存储中。** 换站或换设备时，先在「我的进步」导出整站备份，再到目标站恢复。请把个人备份、作业照片和未公开课件留在自己的设备上。
- [查看发布记录](https://github.com/ZaneCalove/Visual-space/actions/workflows/check.yml) · [了解同步、校验与恢复](./bridge/README.md) · [查看更新日志](./CHANGELOG.md)

## 在自己的电脑上运行

推荐 Node.js 24。预览和测试可直接用仓库里的文件运行。

```sh
git clone https://github.com/ZaneCalove/Visual-space.git
cd Visual-space
node scripts/preview.mjs
```

打开 [本地预览](http://127.0.0.1:4173/visual-workshop/)。按 Ctrl+C 停止。请通过本地服务打开页面，以便浏览器加载 JavaScript 模块和后台计算脚本。

```sh
node scripts/check-pages.mjs
node scripts/test.mjs
```

第一条命令检查文件引用、语法和第三方许可。第二条运行投影、图像识别、建模、课程联动、备份与发布测试。需要修改代码或生成独立静态版时，请看[贡献指南](./CONTRIBUTING.md)。

## 仓库导览

| 目录 | 用途 |
| --- | --- |
| [docs/](./docs/) | 可运行的网站源码，包括界面、三维渲染、几何计算和课程内容 |
| [handbook/](./handbook/START.md) · [examples/](./examples/) | 中文图解和可以导入网站的示例文件 |
| [tests/](./tests/) | 面向真实学习操作的回归测试和几何样例 |
| [scripts/](./scripts/) · [.github/workflows/](./.github/workflows/) | 本地预览、检查、打包、部署和线上验证 |
| [bridge/](./bridge/) | 原站读取、验证和缓存公开发布包的服务代码 |

欢迎[报告故障、指出制图错误或提出建议](https://github.com/ZaneCalove/Visual-space/issues/new/choose)。图形有疑问时，说明观察方向和具体哪条线最有帮助。提交前请遮住姓名、学号等个人信息。

## 内容与许可

仓库包含教学讲解、图解、课件名称和页码索引。原始 PPT、个人学习记录与作业附件未收录。前端保留 [Three.js 及相关组件的许可](./docs/vendor/LICENSE-three.txt) 和 [csg.js 的许可](./docs/vendor/LICENSE-csg.txt)。仓库其他代码和教学内容尚未指定统一的开源许可证。
