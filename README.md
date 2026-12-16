# st-dag

`st-dag` 是一个 React 正交画布，只接受单源单汇、可平面、可分解为串行链与一层并行组的串并联 stDAG。节点与边是唯一数据源；画布默认执行 st-planar 校验和分层正交布局，并只渲染通过几何认证的结果。

- 内置平面性检查与 `G + (s, t)` 可平面校验
- 分层正交布局，输出节点坐标、边路由、端口与几何指标
- 固定正交连线、圆角、平移缩放、fitView、节点选择
- 外部拖入插入、链式节点移动、失败回滚
- 内置串并联布局分解，渲染效果与旧版流程画布的中央主干/分叉汇合一致

## 安装

```bash
pnpm add st-dag
```

```tsx
import { StDag } from "st-dag";
import "st-dag/style.css";
```

## 快速开始

```tsx
import { StDag } from "st-dag";
import "st-dag/style.css";

const nodes = [
  { id: "start", data: { label: "开始" } },
  { id: "a", data: { label: "处理 A" } },
  { id: "b", data: { label: "处理 B" } },
  { id: "end", data: { label: "结束" } },
];

const edges = [
  { source: "start", target: "a" },
  { source: "start", target: "b" },
  { source: "a", target: "end" },
  { source: "b", target: "end" },
];

export default function App() {
  return <StDag nodes={nodes} edges={edges} fitView style={{ height: 560 }} />;
}
```

## 数据模型

```ts
interface StDagNode<T = Record<string, unknown>> {
  id: string;
  type?: string;
  data?: T;
  /** 可选；缺省由渲染层测量 */
  width?: number;
  height?: number;
}

interface StDagEdge<T = Record<string, unknown>> {
  /** 缺省为 `${source}->${target}` */
  id?: string;
  source: string;
  target: string;
  data?: T;
}
```

`StDag` 会在以下阶段拒绝非法输入，并返回结构化诊断：

1. 节点/边 id、端点、自环、重复边等结构约束；
2. 有向无环；
3. 恰好一个源节点和一个汇节点；
4. 底层无向图可平面；
5. 补上 `source -> sink` 后仍可平面（st-planar）；
6. 可分解为串行链与一层并行组（无嵌套并行组/空并行路径）。

非法图不会进入布局，画布显示错误卡片；可通过 `onInvalid` 获取完整 `StDagValidation`。

```tsx
<StDag
  nodes={nodes}
  edges={edges}
  onInvalid={(validation) => {
    console.log(
      validation.planar,
      validation.stPlanar,
      validation.layoutCompatible,
      validation.violations,
    );
  }}
  onLayoutStatus={(status) => {
    // status.certified / status.reason / status.validation?.metrics
  }}
/>
```

## 唯一布局

`stDagLayoutEngine` 是项目唯一布局：它先把 `nodes/edges` 分解为布局专用的串并联结构，再计算中央主干、分叉与汇合路由。布局结果必须通过 `validateOrthogonalLayout` 的最终几何验收才会渲染。

| prop           | 默认值     | 说明                                                                   |
| -------------- | ---------- | ---------------------------------------------------------------------- |
| `direction`    | `"LR"`     | `LR` / `RL` / `TB` / `BT`                                              |
| `rankGap`      | `160`      | 主轴连接段/相邻层间距                                                  |
| `nodeGap`      | `16`       | 并行分支间距                                                           |
| `align`        | `"center"` | 交叉轴（主干）对齐：`start` / `center` / `end`                         |
| `justify`      | `"start"`  | 主轴（并行分支落位）对齐：`start` / `center` / `end` / `space-between` |
| `layoutEngine` | 内置       | 同步或异步布局引擎                                                     |
| `planarity`    | 内置       | 可注入的 `PlanarityChecker`                                            |

`align` / `justify` 类比 flexbox 的 `align-items` / `justify-content`：`align` 以主干为基准，`start` 让首条分支端口落在主干上、`end` 贴末条分支，`center` 让主干穿过中间分支（偶数条分支时为中间两条之间）；`justify` 在组内主轴跨度内移动整条分支，`start` / `center` / `end` 分别对齐分支头、居中、对齐分支尾，`space-between` 则拉大多节点分支的内部间距，使各分支首尾同时对齐。`space-between` 下单节点分支保持在组起点，`rankGap` 成为最小间距。两者只影响位置，不改变节点尺寸。

布局认证失败时不会降级为交叉布局：`onLayoutStatus` 会收到 `certified: false` 与原因，画布显示“布局未通过认证”。

## 画布与实例方法

画布支持滚轮缩放、拖拽平移、节点点击选择与 `fitView`。节点位置完全由布局引擎决定，不提供自由拖动。

```tsx
const ref = useRef<StDagHandle>(null);

<StDag ref={ref} nodes={nodes} edges={edges} fitView />;

ref.current?.fitView({ padding: 48 });
ref.current?.getViewport();
ref.current?.getGraph();
ref.current?.getLayoutStatus();
```

| 方法                             | 说明                                      |
| -------------------------------- | ----------------------------------------- |
| `fitView(options?)`              | 适配当前认证布局                          |
| `zoomIn()` / `zoomOut()`         | 围绕画布中心缩放                          |
| `getViewport()`                  | 读取 `{ x, y, zoom }`                     |
| `getGraph()`                     | 读取当前节点与边                          |
| `getLayoutStatus()`              | 读取最近一次布局认证状态                  |
| `getLayoutSnapshot()`            | 读取认证布局的 graph/positions/dimensions |
| `insertNodeOnEdge(edgeId, node)` | 拆边插入节点，返回编辑事务结果            |
| `moveNodeToEdge(nodeId, edgeId)` | 移动链式节点到目标边                      |

## 编辑事务

所有编辑都走「候选图 → 整图校验 → 布局认证 → 提交」。任一步失败时原图保持不变，返回值包含失败原因。

```tsx
const result = await ref.current?.insertNodeOnEdge("a->b", {
  id: "new-node",
  data: { label: "新节点" },
});

if (!result?.ok) {
  console.error(result?.code, result?.reason);
}
```

`moveNodeToEdge` 只允许入度 = 出度 = 1 的链式节点；源、汇与分支节点会被拒绝。

### 外部拖入

`onExternalDrop` 在 drop 命中边时调用。返回节点后，画布执行插入事务；返回 `null` 取消。

```tsx
<StDag
  nodes={nodes}
  edges={edges}
  onExternalDrop={({ edgeId, dataTransfer }) => {
    if (dataTransfer.getData("text/plain") !== "new-node") return null;
    return { id: `node-${Date.now()}`, data: { label: "拖入节点" } };
  }}
/>
```

只有落在边的透明命中路径上才会触发插入；节点 id 重复、拆边后产生重复边或自环时自动回滚。

## 附加组件

内置 `Background`、`Controls`、`MiniMap`、`NodeToolbar` 等，均以 `children` 形式传入 `<StDag>`：

```tsx
import { Background, Controls, MiniMap, StDag } from "st-dag";

<StDag nodes={nodes} edges={edges} fitView>
  <Background variant="dots" gap={20} />
  <Controls />
  <MiniMap />
</StDag>;
```

- `Background`：`dots` 或 `grid`，随视口平移缩放。
- `Controls`：缩放/适配视口按钮，`position` 可改。
- `MiniMap`：缩略图，绘制节点与当前视口，点击可平移定位。
- `NodeToolbar`：按 `selectedNodeId` 或显式 `nodeId` 定位到节点附近，支持 top/right/bottom/left 与 start/center/end 对齐；内容不随画布缩放。
- `ControlButton`：可放进 `Controls` 的自定义按钮，复用控制按钮样式。
- 自定义覆盖层可通过 `useStDagContext()` 读取 `viewport`、`canvasSize`、`selectedNodeId`、`fitView`、`zoomIn`、`zoomOut`、`getLayoutSnapshot` 等能力。

## 画布层

`ViewportPortal` 与 `OverlayPortal` 把内容挂到画布的两个固定图层，本身不内置具体 UI，不属于附加组件。

`NodeToolbar` 是节点工具栏的成品组件：按节点与视口自动定位，内置方向/对齐与事件处理。只需要“节点旁固定大小的工具条”时优先用它；两个 Portal 用来承载 NodeToolbar 覆盖不了的场景。

- `ViewportPortal`：视口层，使用图坐标（与节点 `position` 一致），随平移/缩放。常用：分组框与区域标签、节点注释、对齐参考线、世界坐标的拖拽落点与操作控件。
- `OverlayPortal`：覆盖层，使用屏幕坐标，不随平移/缩放。常用：图例/HUD、光标跟随提示、底部提示条、拖拽 DragOverlay，以及需要自定义锚定方式（多节点包围盒、边、光标）的浮层。

### ViewportPortal

```tsx
import { StDag, ViewportPortal, useNode } from "st-dag";

function NodeNote() {
  const node = useNode("a");
  if (!node) return null;
  return (
    <div style={{ position: "absolute", left: node.position.x, top: node.position.y - 28 }}>
      节点注释
    </div>
  );
}

<StDag nodes={nodes} edges={edges}>
  <ViewportPortal>
    <NodeNote />
  </ViewportPortal>
</StDag>;
```

分组框同理：用 `useNodes()` 取目标节点的 `position`、`width`、`height`，取包围盒后画绝对定位的边框。

### OverlayPortal

屏幕空间内容直接按画布左上角定位，例如固定在角落的缩放 HUD：

```tsx
import { OverlayPortal, StDag, useViewport } from "st-dag";

function ZoomHud() {
  const { zoom } = useViewport();
  return (
    <div style={{ position: "absolute", right: 16, bottom: 16, zIndex: 2 }}>
      {Math.round(zoom * 100)}%
    </div>
  );
}

<StDag nodes={nodes} edges={edges}>
  <OverlayPortal>
    <ZoomHud />
  </OverlayPortal>
</StDag>;
```

光标跟随提示、通知和拖拽 DragOverlay 也在这一层实现。确实需要跟随节点、但 `NodeToolbar` 的方向/对齐不够用时，再把图坐标投影成屏幕坐标：`left = node.position.x * zoom + viewport.x`，`top = node.position.y * zoom + viewport.y`。

覆盖层默认位于视口层（`z-index: 1`）之下，需要盖住节点时给内容设置 `z-index`；可交互内容要阻止 `pointerdown` / `click` / `wheel` 冒泡，否则会触发画布平移、清空选中或缩放。只读的图例、提示条设置 `pointer-events: none`，避免挡住画布拖拽。

## Provider 与 hooks

`StDag` 可以独立使用，也可以放在 `StDagProvider` 内；兄弟组件或 `children` 中可通过 hooks 读取画布状态和实例方法。

```tsx
import { StDag, StDagProvider, useEdges, useNodes, useStDag } from "st-dag";

function Inspector() {
  const nodes = useNodes();
  const edges = useEdges();
  const dag = useStDag();

  return (
    <div>
      <span>
        {nodes.length} 个节点 / {edges.length} 条边
      </span>
      <button onClick={() => dag.fitView()}>适配视口</button>
    </div>
  );
}

<StDagProvider>
  <StDag nodes={nodes} edges={edges} />
  <Inspector />
</StDagProvider>;
```

也可以直接写在 `StDag` 的 `children` 中，无需外层 Provider：

```tsx
<StDag nodes={nodes} edges={edges}>
  <Inspector />
</StDag>
```

可用 hooks：

- `useStDag()`：实例 facade，含 `fitView`、`zoomIn`、`zoomOut`、`getGraph`、`getNodes`、`getNode`、`getEdges`、`getEdge`、`selectNode`、`clearSelection`、`insertNodeOnEdge`、`moveNodeToEdge` 等。
- `useNodes()` / `useNode(id)`：带 `position`、`selected` 的节点。
- `useEdges()` / `useEdge(id)`：当前边。
- `useViewport()`：当前 `{ x, y, zoom }`。
- `useSelection()`：当前选中节点。
- `useNodesInitialized()`：节点是否已测量/可布局。
- `useLayoutStatus()`：最近一次布局认证状态。

一个 `StDagProvider` 对应一个画布实例；多个画布请分别包裹。

## 受控与非受控

`nodes` / `edges` 引用变化时，画布会用新数组覆盖内部图；引用保持不变时，编辑只更新画布内部状态，并通过 `onGraphChange` 通知外部。

```tsx
const [graph, setGraph] = useState({ nodes, edges });

<StDag
  nodes={graph.nodes}
  edges={graph.edges}
  onGraphChange={setGraph} // 受控：写回
/>;
```

不写回 `onGraphChange` 时即为非受控用法；需要恢复初始数据时，传入新的数组引用即可。

## 自定义节点

```tsx
import type { StDagNodeProps, StDagNodeTypes } from "st-dag";

function CardNode({ id, data, selected }: StDagNodeProps) {
  return <div>{typeof data.label === "string" ? data.label : id}</div>;
}

const nodeTypes: StDagNodeTypes = { card: CardNode };

<StDag nodes={nodes} edges={edges} nodeTypes={nodeTypes} />;
```

未注册 `type` 时使用默认节点，渲染 `data.label`；缺少 `label` 时显示节点 id。节点尺寸由 `ResizeObserver` 测量，也可以直接在节点数据里提供 `width` / `height`。

外层 `NodeWrapper` 统一承载定位与交互状态：class 为 `st-dag__node st-dag__node--<type>`（`type` 缺省为 `default`），并暴露 `data-selected` / `:hover` / `:active` / `:focus-visible`。wrapper 上的状态样式只做不改变盒子尺寸的反馈（如 `outline`、`box-shadow`、`border-color`，不改 `border-width`）。

自定义节点只负责自身内容与盒子样式；需要响应状态时，可用 `selected` prop，或用 `.st-dag__node--<type>[data-selected="true"] > ...` 等选择器。内置节点的默认盒子样式作用于 `.st-dag__node--default|source|target > div:not(.st-dag__handle)`，不引入额外 class。

## 结构要求

`nodes/edges` 必须是 **可布局的两端串并联 stDAG**：单源单汇、可平面、可分解为串行链与一层并行组的组合。两组并行分支之间如果需要在汇合总线处继续接下一组，必须插入一个连接节点；不经过连接节点的全连接并行组会构成非 st-planar 图，被校验拒绝。连接节点可以注册一个不渲染内容的 `nodeTypes` 组件，把 `width` / `height` 设为 `1`，并设置 `interactive: false`；这样它只参与布局，不展示、不可点击、不进入键盘焦点，视觉上就是两条总线之间的一条直线。画布内部构建布局专用的串并联分解，并使用唯一的主干/分叉/汇合布局，不需要额外传入布局结构或布局引擎。

```tsx
const nodes = ["Start", "A", "B1", "B2-1", "B2-2", "B3", "C", "End"].map((id) => ({
  id,
  data: { label: id },
}));

const edges = [
  { source: "Start", target: "A" },
  { source: "A", target: "B1" },
  { source: "A", target: "B2-1" },
  { source: "B2-1", target: "B2-2" },
  { source: "A", target: "B3" },
  { source: "B1", target: "C" },
  { source: "B2-2", target: "C" },
  { source: "B3", target: "C" },
  { source: "C", target: "End" },
];

<StDag nodes={nodes} edges={edges} />;
```

不是串并联结构、包含嵌套并行组或空并行路径的图，即使可平面也会被 `validateStDag` 以 `not-layout-compatible` 拒绝。`LR` / `RL` / `TB` / `BT` 都基于同一套主干布局，通过坐标镜像/转置实现。

## 样式

样式从 `st-dag/style.css` 引入。根类名为 `.st-dag`，颜色、线宽、节点边框等由 CSS 变量驱动：

```css
.st-dag {
  --st-dag-background: #fafafa;
  --st-dag-edge-stroke: #94a3b8;
  --st-dag-edge-stroke-width: 1.5;
  --st-dag-edge-stroke-hover: #475569;
  --st-dag-edge-stroke-drop-target: #2563eb;
  --st-dag-node-border: #d4d4d8;
  --st-dag-node-border-selected: #2563eb;
  --st-dag-node-radius: 6px;
}
```

边状态通过 `edgeStates` 按逻辑边 id 设置，会映射为 `data-edge-state`：

```tsx
<StDag nodes={nodes} edges={edges} edgeStates={{ "a->b": "success" }} />
```

内置状态 `primary` / `success` / `error` / `warning` / `processing` / `default` 对应 `--st-dag-edge-stroke-*` 变量，也可用自定义状态名在 CSS 中覆盖。

常用选择器：

- `.st-dag__viewport`、`.st-dag__edges`、`.st-dag__nodes`
- `.st-dag__edge[data-edge-id="a->b"]`、`.st-dag__edge-path`
- `.st-dag__node.st-dag__node--<type>`、`.st-dag__node[data-node-id="a"][data-selected="true"]`

`extractCanvasGeometry(root)` 可以从最终 DOM/SVG 提取节点框、边路由与描边宽度，再交给 `validateOrthogonalLayout` 做独立几何验收。

## 公共导出

- 组件：`StDag`（默认导出与命名导出同名）、`StDagProvider`
- 布局：`stDagLayoutEngine`、`createStDagLayoutEngine`
- 校验：`validateStDag`、`createPlanarityChecker`、`validateOrthogonalLayout`
- DOM 几何：`extractCanvasGeometry`、`parseOrthogonalPath`、`normalizeViewportPoint`、`parseEdgeId`、`flattenQuadraticBezier`
- Hooks：`useStDag`、`useNodes`、`useNode`、`useEdges`、`useEdge`、`useViewport`、`useSelection`、`useNodesInitialized`、`useLayoutStatus`
- 编辑：`insertNodeOnEdge`、`moveNodeToEdge`
- 附加组件：`Controls`、`ControlButton`、`Background`、`MiniMap`、`NodeToolbar`、`useStDagContext`
- 画布层：`OverlayPortal`、`ViewportPortal`
- 类型：`StDagProps`、`StDagHandle`、`StDagProviderProps`、`StDagNodeProps`、`StDagNodeTypes`、`StDagEdgeStates`、`StDagNode`、`StDagEdge`、`StDagGraph`、`StDagValidation`、`StDagLayoutStatus`、`StDagLayoutSnapshot` 等

## 限制

- 只接受单源单汇、可平面的 stDAG；普通 DAG、多源多汇、非平面图会被拒绝。
- 不提供自由 2D 拖动、任意摆放或增量布局；节点位置由布局引擎与编辑事务决定。
- 只支持可分解为串行链与一层并行组的串并联 stDAG；其他结构会被拒绝，不存在第二套布局 fallback。
- 几何提取不支持 path/SVG 自身的 `transform` 或 `viewBox`。

## 开发

```bash
vp install
vp check
vp test run
vp run playground#build
vp pack
```

playground 覆盖基础布局、复杂串并联结构、方向、间距对齐、自定义节点、外部插入/链式移动、非法图诊断、画布层、附加组件与 Provider + Hooks。
