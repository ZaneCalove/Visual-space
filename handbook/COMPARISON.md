# 学习工具为什么这样设计

初学者经常在三个地方卡住。立体旋转后说不清三幅图的位置，拿着投影长当作实长，或者以为两幅轮廓一定对应唯一立体。下面把每个问题和一个可重复观察的例子放在一起。

## 从观察方向到图纸位置

[清华大学出版社的投影法教材示例](https://www.tup.tsinghua.edu.cn/upload/books/yz/098522-01.pdf#page=9)说明如何把三个正投影排在同一个平面上。以前能转动模型、对照排好的图，中间的翻转过程还得自己想象。

打开[三面投影展开](https://zanecalove.github.io/Visual-space/#unfold)。按「放下 H」「打开 W」「正对图纸」逐步看。侧面绕 OZ 转动时只看 a″，它始终与 a′ 等高。等到正对图纸，两点才能直接用一条水平线连接。想弄清俯视上下对应什么，可以把同一个点带到 [OX 读数](https://zanecalove.github.io/Visual-space/#lab/intro/ox?y=2.25)。

## 从一个距离到三幅投影

[Onshape 测量工具](https://cad.onshape.com/help/Content/View/measure_tool.htm)可以在模型中选择几何对象，查看距离和轴向变化。[FreeCAD 的 TechDraw 示例](https://github.com/FreeCAD/FreeCAD-documentation/blob/main/wiki/TechDraw_General_Examples.md#auxiliary-view)展示了如何另选观察方向来读出真实长度。课程还要求会在纸上作图，[湖南大学《工程图学》教学大纲](https://ce.hnu.edu.cn/info/1025/1767.htm)把直角三角形法求实长与倾角列为教学重点。

过去转动模型能发现斜线变短了，却很难回答「少掉的那一段从哪张图取」。现在可做三次对照。

| 试一试 | 先看哪里 | 用什么核对 |
| --- | --- | --- |
| [课件斜棱](https://zanecalove.github.io/Visual-space/#measure) | 俯视图的 12 mm 和主视图的 5 mm 高差 | 两段互相垂直，得到 13 mm 斜边。左视图恰好也显实长。 |
| [斜面对角线](https://zanecalove.github.io/Visual-space/#measure/diagonal/front/2) | 主视看不到前后差，从俯视图读出这段差值 | 改用另一幅图作底边，倾角会变，实长保持不变。 |
| [竖棱](https://zanecalove.github.io/Visual-space/#measure/vertical/top/3) | 俯视图只有一个重影点 | 从主视图读高度差。两点的俯视投影相同，空间位置仍然不同。 |

正看作图面是一次视角调整。它把 AB 放到与屏幕平行的位置，便于核对实长。持续拖动前点「返回立体」。自选两点量的是空间直线距离。模型没有标定比例时只显示模型单位。网格上的弦不能用来代替曲线长度。

## 从平面切层到立体里的材料

[Onshape 剖切视图](https://cad.onshape.com/help/Content/View/section_view.htm)允许拖动切面观察内部。两视图补全的难点更具体。学生在纸上挑了一格，还需要知道沿着这条视线，哪些位置可能有材料。

在[薄底支座](https://zanecalove.github.io/Visual-space/#completion/example/left)中打开「逐层看还原」和「立体分层」。选中一格，先正对左视图，再旋转立体，沿投射线检查各层。换一个同样符合已知轮廓的候选，比较这一格是否还有材料。

这里查看的是网格候选的离散切层。只有两幅外轮廓时，背后的凹槽和孔可能有多种解释。需要核对曲面或切平面时，请使用[截交线实验](https://zanecalove.github.io/Visual-space/#workshop/contour)，并结合原题的尺寸和虚线。

[返回项目首页](../README.md) · [按步骤操作](./START.md)
