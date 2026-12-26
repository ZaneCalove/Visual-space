# 视界工坊更新记录

此处记录会影响学习者和维护者的变化。网站底部的「关于与反馈」显示当前提交编号，可与[发布历史](https://github.com/ZaneCalove/Visual-space/actions/workflows/check.yml)对照。

## 2026-12-27 · 三面展开、辅助视向与步骤分享

- [三面投影展开](https://zanecalove.github.io/Visual-space/#unfold)可拖动、慢放、合起并追踪 A 点。支持从投影实验室打开当前模型，也能把开槽体上的同一点带到 OX 读数。
- [正看作图面](https://zanecalove.github.io/Visual-space/#measure/slope/top/3/aux)让立体上的 AB 直接显出实长，一键回到原来的视角。三视图和导出的 SVG 改用小写投影标记，重影时给较远的点加括号。修复切换观察方向后部分设备上实体偶尔消失的问题。
- 两个公开示例可收藏或分享当前步骤。私有模型、工程和文件名不写入链接。新增投影面旋转、辅助视向、书签恢复和非法参数的回归测试。

## 2026-12-27 · 实长与倾角、立体分层和 OX 读数

- [实长与倾角](https://zanecalove.github.io/Visual-space/#measure)用课件中的侧平线演示直角三角形法。可以在立体和三视图上选点，拆开重影，输入坐标，播放作图并下载 SVG。投影实验室可用当前模型测量或直接选一条实体棱。
- [立体分层](https://zanecalove.github.io/Visual-space/#completion/example/left)把选中的网格、切层与投射线连起来，支持旋转、正对缺失视图、放大和逐层查看。对照体与画板保留当前观察位置。
- [OX 读数](https://zanecalove.github.io/Visual-space/#lab/intro/ox)去掉视图之间的留白，直接显示上方的高度和下方的前后距离。台阶座增加俯看，修正贯穿孔从高处看仍有底色的问题。
- 全站搜索、首页和第 2 至 4 章的相关课件增加实验入口。[图解上手指南](./handbook/START.md)补充操作与精度边界。

## 2026-12-21 · 台阶座实验、逐层还原与学习收藏

- [首页台阶座](https://zanecalove.github.io/Visual-space/#home/seat/3)可旋转、挖盲槽、打通孔。放大三视图，跟随同一个角点理解三等关系、OX 轴和虚实线，再带着当前槽深进入实验室。
- 投影实验室新增「专注看图」和手机「对照」。在普通模型上移动自由点 A，观察三个方向上的投影和坐标。
- 两视图补全新增[薄底支座](https://zanecalove.github.io/Visual-space/#completion/example/left)与[折角支座](https://zanecalove.github.io/Visual-space/#completion/example/front)，覆盖三种已知视图组合。上传或绘制后可逐层核对外轮廓、生成对照体，带到画板时保留当前观察位置。
- 全站搜索支持知识点、讲义段落、课件图号和工具。收藏可随整站备份迁移，旧备份继续可用。
- [图解上手指南](./handbook/START.md)补充槽底虚线、逐层读图和对照体操作。测试覆盖全部三种方向的小型网格、公开题图、示例、投影关系和讲义定位。

## 2026-12-14 · 双站发布与示例材料

- 保留原站和 GitHub Pages 两个入口。主分支通过检查后生成同一份发布包，原站验证后切换，发布流程再从两个网址读取文件进行核对。
- 首页可[直接打开台阶座](https://zanecalove.github.io/Visual-space/#completion/example)。在「关于与反馈」里可以查看版本、换站、打开图解和下载材料。演示载入时保留已有画板。
- 修正台阶座示例左视图上共面区域的多余横线。新增[图解上手指南](./handbook/START.md)、[三种视图组合与两个对照模型](./examples/)和工程制图勘误表单。
- 为已打开的页面保留近期发布资源。原站暂时取不到新包时能继续使用已经通过校验的版本。

## 2026-12-14 · 首次导入 GitHub

- 将[视界工坊 V33](https://github.com/ZaneCalove/Visual-space/commit/da19b76) 的网站源码、测试和预览工具放入本仓库。
- 包含投影实验室、单图两视图识别与候选立体、模型定制、截交线、相贯线、课程讲义、期末备考和学习数据备份。
- 保留站点已有的中文课程、图解、课件名称和页码索引。未收录原始 PPT 或个人学习备份。

[全部提交](https://github.com/ZaneCalove/Visual-space/commits/main/) · [回到首页](./README.md)
