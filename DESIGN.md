# stDAG Canvas 设计约束

> 状态：已按本文完成 st-dag 重构；当前实现是专注 stDAG 的 `StDag` 正交画布。本文继续作为后续功能的设计约束。

## 0. 一句话定位

一个专注“单源单汇、可平面 stDAG”的 React 正交画布：输入 `nodes/edges`，严格校验数据，内置零交叉正交布局，固定正交连线，支持把节点插入到边上的图编辑。

### 0.1 关键决策

1. **专用而非通用**：只做 stDAG，避免通用布局与零交叉承诺冲突。
2. **planarity-first**：正交布局以平面嵌入为基础，不追求 Sugiyama rank。
3. **固定正交**：渲染器只画引擎路由，不做多套连线风格。
4. **编辑即图编辑**：拖动只用于插入/移动节点到边，不做自由摆放。
5. **验收即几何**：以最终渲染数据的独立几何校验为主判据，截图只做辅助。

---

## 1. 产品边界

### 1.1 目标

- 只服务 stDAG（st-planar DAG），不定位为通用 DAG 画布。
- 合法输入必须得到零交叉正交布局。
- 严格校验输入；非法数据明确拒绝，不静默降级。
- 固定正交连线；间距、对齐可配置。
- 保留 React 原生、节点即组件、SVG 连线、开箱即用的交互与 UI 套件。
- 支持外部拖入新节点到边、移动链式节点到其他边；提交结果仍为完美布局。

### 1.2 非目标

- 任意 DAG、非平面图、多源多汇图的展示与布局。
- “尽量少交叉”的启发式布局作为正式能力。
- 自由 2D 拖动、任意摆放。
- Sugiyama rank 对齐语义。
- 以截图或人眼作为验收主判据。
- 在布局失败时静默回退到允许交叉的布局。

### 1.3 通用与专用的分层

- **输入结构通用**：`nodes/edges/nodeTypes`。
- **渲染与交互壳**：`StDag` 容器、SVG 边层、viewport、节点容器、选择与平移缩放。
- **内置基础叠加组件**：Controls、ControlButton、Background、MiniMap、NodeToolbar、OverlayPortal、ViewportPortal。
- NodeToolbar 是节点锚定的成品工具栏；OverlayPortal / ViewportPortal 是屏幕坐标/图坐标的底层挂载点，内容自行定位，不承担节点工具栏职责。
- **布局与公共契约专用**：只接受 stDAG，只承诺正交零交叉。
- 如果未来需要通用 DAG，另做组件或包，不在本组件增加通用 fallback。

---

## 2. 术语与合法输入

- **DAG**：有向无环图。
- **source / sink**：唯一入度为 0、唯一出度为 0 的节点。
- **planar**：底层无向图可平面。planarity 是无向性质；有向性由 acyclic、单源单汇、st 检查承担。
- **st-planar**：DAG、单源 `s`、单汇 `t`、底层 `G` 可平面，且 `G + (s,t)` 可平面（`s`、`t` 共面）。补边方向为 `s→t`；planarity 检查作用于底层无向图。
- **bimodal**：某个嵌入中，每个节点的入边、出边分别连续。它是必要条件，不是充分条件。
- **合法输入（默认）**：简单图（无自环、无重复边）、单源单汇、st-planar。

双模态是嵌入属性，不作为用户 prop 暴露；由校验器内部计算并断言。

### 2.1 必须拒绝的反例

4-cycle 反例：

- 顶点 `a,b,c,d`；
- 边 `a→c, a→d, b→c, b→d`；
- 加 `s→a, s→b`、`c→t, d→t`。

它满足 DAG、单源单汇、可平面，并且在该平面嵌入中每个点的入/出边连续；但 `s`、`t` 不在同一面，`G + (s,t)` 不可平面，因此不是 st-planar，必须拒绝。

其他必测非法输入：

- 有环；
- 双源、双汇；
- 自环、重复边；
- K5、K3,3；
- 边端点缺失；
- 可平面但非 st-planar。

---

## 3. 领域不变量（MUST）

### 3.1 数据校验

- MUST 在初始数据、受控同步、每次图编辑后执行完整校验。
- MUST 拒绝不合法输入并返回结构化诊断；不得静默过滤或自动修复。
- MUST 区分“非平面”和“可平面但非 st-planar（s/t 不同面）”。
- SHOULD 对非平面输入返回 witness（K5/K3,3 子图）或最小违规边集。
- 默认只接受简单图；若未来支持多重边，必须单独定义路由、校验和零交叉语义。
- 布局分解不得假定视觉零交叉等于逻辑边可平面：连续多路并行组生成 K3,3 过渡边，必须经过真实平面性校验后才能作为 golden fixture。

### 3.2 布局

- MUST 只对合法 stDAG 执行布局。
- MUST 输出 `positions + edgeRoutes + metrics/status`，不能只输出节点坐标。
- MUST 在最终渲染几何上测得零交叉；布局引擎自报的 `crossings` 不可作为验收依据。
- MUST 使用正交折线；不得把 bezier/smoothstep 作为正式连线。
- MUST 尊重节点尺寸、端口方向/位置、间距与对齐配置。
- MUST 确定性：同一输入与配置得到同一布局。
- MUST 在节点尺寸变化后重排，或明确标记布局失效。
- MUST NOT 在生产路径降级到启发式布局或允许交叉的布局。

### 3.3 渲染

- MUST 使用布局引擎给出的路由；渲染器不得自行发明路由。
- MUST 固定正交折线加圆角；描边宽度纳入净空计算，圆角折点净空单独检查或作为渲染契约验证。
- MUST 保留节点即组件、`nodeTypes`、SVG 连线、`edgeStates`、CSS 变量。
- MUST 把可见的共享/结构路径纳入几何校验；透明命中路径不纳入。
- SHOULD 复用现有 React/SVG 渲染壳，不重写视口与交互基础设施。

### 3.4 编辑

- MUST 把拖动定义为图编辑，不是自由布局拖动。
- MUST 支持：外部拖入新节点到边；链式节点（入度=出度=1）移动到另一条边。
- MUST NOT 在 v1 支持源节点、汇节点、分支节点的移动；必须明确拒绝。
- MUST 在 drop 时执行：构造候选图 → 校验 → 布局 → 几何验收 → 提交/回滚。
- MUST 在编辑后重新校验；失败必须回滚到编辑前状态。
- MUST NOT 允许会产生自环、重复边、多源/多汇、非 st-planar 的编辑。
- 不要求拖动过程中保持完美；只要求提交结果完美。

---

## 4. 布局契约

### 4.1 技术路线

- 唯一布局：把 nodes/edges 分解为布局专用的串并联结构（串行链 + 一层并行组），复用旧版流程画布的主干/分叉/汇合几何计算。
- 不保留旧 flow 数据模型：没有 `FlowModel`、`compileFlow` 或 flow 输入；分解结构只存在于布局内部。
- 平面性检查使用内置纯 JS DMP 检查器；校验通过后再做串并联可布局性检查。复杂或不可布局的图如实返回 `certified=false`，不得伪装通过。
- 不使用 dagre/d3-dag/ELK/TopoLoom；没有第二套通用布局 fallback。

### 4.2 配置语义

- `direction`：主方向，同时控制端口方向；默认从左到右。
- `rankGap`：主轴连接段/相邻层间距，映射到旧版流程布局的 hGap。
- `nodeGap`：并行分支之间的间距，映射到旧版流程布局的 vGap。
- `align`：并行组在交叉轴（主干方向）上的对齐方式：start/center/end；默认 center。center 让主干穿过中间分支（偶数条分支为中间两条之间），两条分支时与旧版视觉一致。
- `justify`：并行分支在组内主轴跨度上的落位：start/center/end/space-between；默认 start，保持旧版视觉；space-between 只拉伸多节点分支的内部间距，单节点分支保持在组起点。
- 如果引擎不原生支持这些参数，适配或后处理 MUST 在验收中证明参数生效。

### 4.3 布局结果

- 节点坐标、边路由、端口、bend 数、面积、crossings、overlaps、mode、warnings。
- 布局状态：`valid | stale | error`；编辑后标记 `stale`，直到重新布局。
- 交叉/重叠统计必须可以独立复算。

### 4.4 性能与 Worker

- 目标规模是工作流画布（几十到几百节点）；具体上限由 spike 决定。
- 大图 MUST 仍保证零交叉，或明确拒绝；不得用“大图降级”破坏承诺。
- Worker 可选；不得改变几何结果；必须有主线程回退与可用的打包方案。
- 布局接口异步、可取消；过期结果丢弃。

---

## 5. 渲染契约

- 节点：React 组件，通过 `nodeTypes` 注册；外层 `NodeWrapper`（`.st-dag__node.st-dag__node--<type>`）负责定位、测量（ResizeObserver）、选中/焦点等交互状态暴露；状态样式仅做不改盒子尺寸的反馈（outline/box-shadow/border-color，不改 border-width）。内置节点盒子样式作用于类型选择器下的内容 `div`，不额外引入节点内容 class；自定义节点负责自身盒子，可通过 wrapper 状态（`data-selected`/`:hover`/`:active`/`:focus-visible`）或 `selected` prop 实现状态样式。测量完成前隐藏。
- 边：每条逻辑边独立路由；正交折线；圆角；边样式由 CSS 变量与 `data-edge-id` 定制。
- 固定视觉：不在 bezier/smoothstep/正交之间切换；圆角与描边由 CSS 变量控制。
- 重叠策略：共线 overlap 单独统计；当前串并联数据的共享主干属于允许 overlap；crossing 必须为零。
- 边叠压：SVG 无 z-index，绘制顺序 = `edges` 数组顺序；结构段固定最底层，悬停边临时置顶。
- 结构路径与命中路径：可见结构段纳入校验；透明命中路径排除。
- 叠加层：Controls、Background、MiniMap、NodeToolbar、OverlayPortal、ViewportPortal 由本包提供；NodeToolbar 按目标节点自动定位，两个 Portal 只提供图层挂载、内容自行定位；它们读取视口/布局快照，不参与布局几何。

---

## 6. 编辑契约

### 6.1 外部插入

- 从 palette 拖入节点到边 `u→v`：拆为 `u→new→v`。
- 新节点生成唯一 id，携带 type/data；挂载测量后重排。
- 默认所有边都可作为目标；排除会产生自环、重复边或非法图的目标。

### 6.2 链式节点移动

- 仅允许入度=出度=1 的节点。
- 先从原位置摘除并修复 predecessor→successor，再插入目标边。
- 源节点、汇节点、分支节点拒绝；目标边过滤自环和重复边。
- 这些操作在理论上保持 DAG、单源单汇、平面性，但仍 MUST 重新校验。

### 6.3 事务模型

- dragStart：记录当前图快照。
- dragMove：只做命中、高亮、ghost 预览，不修改最终坐标。
- drop：候选图校验、布局、几何验收、提交或回滚。
- 不要求拖动过程实时布局；不得在拖动中直接改最终节点坐标。
- 撤销/重做覆盖图编辑；视口变化不进入几何历史。

---

## 7. 测试方案与验收契约

### 7.1 方案选择

| 方案             | 角色       | 是否主判据 | 说明                                                              |
| ---------------- | ---------- | ---------- | ----------------------------------------------------------------- |
| 最终渲染几何校验 | 正确性验收 | 是         | 从 DOM/SVG 提取真实节点框与路径，独立计算交叉、穿节点、间距、端口 |
| 语义黄金快照     | 回归       | 辅助       | positions/routes 四舍五入后的 JSON；diff 可读，不依赖像素         |
| 属性/变形测试    | 覆盖扩展   | 补充       | 随机合法 stDAG、插入/移动、gap/方向变换                           |
| DOM/E2E 交互     | 交互验收   | 是         | 外部拖入、链式移动、fitView、实际 SVG                             |
| 像素截图         | 回归报警   | 否         | 字体、抗锯齿、浏览器版本不稳定；只做辅助                          |
| 人工目检         | 无         | 否         | 不进入 CI，不作为验收依据                                         |

选择原则：

- 能用几何判定的，不用像素；
- 能用最终渲染数据的，不用布局引擎自报数据；
- 能用结构化 violations 的，不用 boolean；
- 能用负向控制证明校验器有效的，不假设它有效；
- 截图只在几何无法覆盖的样式回归中使用，且不阻塞主流程。

选择理由：

- 布局正确性最终体现为“用户看到的线有没有交叉/穿节点”，所以以最终渲染数据为准；
- 几何不变量确定、可解释、可自动判定，不依赖字体/抗锯齿/浏览器版本；
- 引擎的 `crossings` 是自报值，只能作为一致性检查，不能作为验收；
- 截图基线更新仍需人判断，不能作为“零交叉”的证明。

### 7.2 验收链路

```text
nodes/edges
  -> 领域校验（st-planar）
  -> 布局（positions + edgeRoutes + metrics）
  -> 渲染
  -> 从最终 DOM/SVG 提取几何
  -> 坐标归一化
  -> 几何校验器
  -> PASS / violations
```

| Gate           | 内容                                        | 失败处理                     |
| -------------- | ------------------------------------------- | ---------------------------- |
| A 领域校验     | acyclic、单源单汇、简单图、`G+(s,t)` 可平面 | 拒绝输入，返回结构化诊断     |
| B 布局契约     | routes 完整、正交、端口正确、配置生效       | 视为引擎错误，不渲染正式结果 |
| C 最终几何     | 零交叉、无穿节点、净空、方向、无自交        | 测试失败；编辑场景回滚       |
| D 编辑事务     | 候选图合法、重排成功、提交/回滚正确         | 回滚，保持原图               |
| E 确定性与性能 | 同输入同结果；性能在目标内                  | 测试失败或告警               |
| F 截图回归     | 样式/颜色/圆角视觉回归                      | 只告警，不阻塞正确性         |

### 7.3 主判据：独立几何校验器

- MUST 独立于布局引擎；从最终节点矩形与最终路由重算。
- MUST 返回结构化 violations（edge/node id、坐标、类型），不能只返回 boolean。
- MUST 在单元测试和 E2E 共用同一判定逻辑。
- MUST 有负向控制：人为制造交叉、斜线、穿节点、间距不足、端口错误，校验器必须失败。
- MUST 有自己的单元测试与属性测试；不得是“永远通过”的实现。
- MUST 区分 proper crossing、共线 overlap、共享端点、T 型接触、边穿节点。
- MUST 输出可用于定位的 metrics：crossings、overlaps、bends、minGap、违规坐标。

验收判定：

- PASS：所有 MUST gate 通过；`violations.length === 0`；crossings 为 0；无穿节点；端口/间距/方向正确。
- WARN：风格指标偏离、overlap 策略命中、性能低于目标、截图差异；不改变正确性结论。
- FAIL：任一 MUST 不变量失败；非法输入未被拒绝；引擎 stats 与独立复算不一致；布局不确定。

### 7.4 底层逻辑

1. **坐标归一化**
   - 统一到画布内容坐标；反解 viewport 的 translate/zoom。
   - 主几何测试使用 zoom=1、pan=0；另加 zoom/pan 不改变内容几何的测试。
   - 节点用 border-box；`getBoundingClientRect` 除以 zoom 或用 `offsetWidth/height`。
   - 边 `d` 使用 SVG user units；若存在 viewBox/transform，用 CTM 映射。
2. **节点轮廓**
   - 使用节点框架的 border-box；不包含 shadow、toolbar、选中光晕。
   - 圆角/描边/端口 handle 占用单独定义，纳入净空。
   - 叠加层若可能压边，作为独立 overlay 测试，不混入布局几何。
3. **路径提取**
   - 主判据使用实际渲染的 `d`，不是只读布局 routes。
   - 解析已知命令（当前为 `M/L/Q`）；`Q/A` 按容差展开或精确求交。
   - 同时比对实际 `d` 与引擎 routes；不一致视为渲染契约失败。
   - 可见结构/共享路径纳入；透明命中路径排除。
4. **几何判定**
   - 矩形-矩形：区间重叠；间距用轴对齐距离。
   - 线段-矩形：水平段看 y 区间与 x 区间；垂直段同理；区分端点落边界与进入内部。
   - 线段-线段：H-V 求交；H-H/V-V 判共线重叠；共享端点、T 型接触单独分类。
   - 自交：同一路由段两两检查。
   - 净空：边-边为 `strokeWidth + edgeGap`；边-节点为 `strokeWidth/2 + 圆角半径 + nodeEdgeGap`；圆角折点由折点检查或渲染契约覆盖。
   - 所有判定使用 epsilon；先做 bbox 剪枝再精确计算。
5. **容差与保守性**
   - 校验器应比视觉更严格或等价，不能更松。
   - 展开容差必须小于最小净空；否则视为不可靠。
   - 圆角要么精确展开，要么要求中心线净空不小于半径。
6. **报告**
   - 每个违规包含类型、edge id、node id、坐标、相关配置。
   - 失败信息可直接复现到 fixture，不依赖截图说明。

### 7.5 校验器自身的可信度

- 表驱动单元测试：交叉、共线重叠、共享端点、T 型、端点落边界、矩形角、epsilon 临界。
- 属性测试：对称性、平移不变性、矩形/线段判定一致性。
- 负向控制：合法布局人为制造交叉/斜线/穿节点/间距不足/端口错误，必须失败并报出正确 id。
- 变异测试：故意改坏布局或渲染，测试必须变红。
- 没有负向控制的校验器不算验收工具。

### 7.6 测试分层与 CI

| 层               | 工具            | 内容                                   | 阻塞         |
| ---------------- | --------------- | -------------------------------------- | ------------ |
| 纯几何/属性/黄金 | Vitest（Vite+） | 判定函数、随机合法图、语义快照、确定性 | 是           |
| E2E DOM/SVG/交互 | Playwright      | 实际渲染几何、拖入/移动、fitView、回滚 | 是           |
| 截图             | Playwright      | 少量 canonical 样式回归                | 否，单独 job |
| 性能             | benchmark       | 布局/校验耗时、Worker 路径             | 视目标       |

- CI 必须串行执行测试与 E2E，避免并发启动多个 dev server。
- E2E 固定浏览器、viewport、DPR、字体，禁用动画，等待布局完成。
- `vp check` 负责格式、lint、类型；测试不能替代类型检查。
- 截图失败不改变正确性结论；需要人工确认基线时，不与几何 gate 混在一起。

### 7.7 Fixtures

- 合法：当前串并联数据全量变体、通用 stDAG 交叉边、长跨层边、fan-in/out、单节点/两节点、密集平面图。
- 非法：有环、多源、多汇、K5、K3,3、4-cycle 反例、自环、重复边、缺失端点。
- 编辑：插入到每类边、链式节点前后移动/跨分支移动、源/汇/分支移动拒绝、回滚。
- 变形：`rankGap/nodeGap` 加倍后间距单调；方向转置后几何转置；输入顺序打乱后确定性或同构。
- 当前串并联数据是 golden fixture，必须零交叉。

### 7.8 视觉风格与截图的定位

- 目标风格是“正交 + 间距可控”，当前串并联数据作为零交叉和回归参考。
- 可测试风格指标：正交、零交叉、间距、方向单调、bend 数、面积、宽高比、对齐模式。
- 无法量化的“好看”不是验收项；要么定义指标，要么明确为非目标。
- 截图只做辅助回归，不作为验收主判据；若使用，必须固定浏览器、viewport、DPR、字体并禁用动画。

---

## 8. 架构与 API 约束

- 公共 API 以 `nodes/edges/nodeTypes/edgeStates/direction/rankGap/nodeGap/align/justify/layoutEngine/planarity/onInvalid/onLayoutStatus/onGraphChange/onExternalDrop` 为核心。
- 图状态由画布内部状态管理，并同步到 `StDagProvider` 的可订阅 store；edges 是一等数据；编辑失败保持原图。
- 实例方法包括：`fitView`、`zoomIn`、`zoomOut`、`getViewport`、`getGraph`、`getNodes`、`getNode`、`getEdges`、`getEdge`、`selectNode`、`clearSelection`、`getLayoutStatus`、`getLayoutSnapshot`、`insertNodeOnEdge`、`moveNodeToEdge`。
- Provider/hooks：`StDagProvider`、`useStDag`、`useNodes`、`useNode`、`useEdges`、`useEdge`、`useViewport`、`useSelection`、`useNodesInitialized`、`useLayoutStatus`；一个 Provider 对应一个画布实例。
- 不保留旧 flow 数据模型；输入始终是 nodes/edges，内部只构建布局专用的串并联分解。
- 布局引擎接口：`StDagLayoutInput → StDagLayoutResult`；允许同步或异步。
- 运行时零额外依赖，仅 peer `react` / `react-dom`。
- 包名与组件名体现 stDAG：包为 `st-dag`，主组件为 `StDag`；不保留通用 DAG 入口。
- 破坏性变更可接受于 0.x；需要在文档中写明迁移路径。

---

## 9. 明确不做

- 任意 DAG、非平面图、多源多汇图的布局。
- 启发式“尽量减少交叉”作为正式能力。
- 自由 2D 拖动、任意摆放、Sugiyama rank 对齐。
- 用截图或人眼作为验收主判据。
- 信任布局引擎自报的 crossings。
- 在布局失败时静默降级为交叉布局。

---

## 10. 待决策

- 内置分层正交布局在复杂 stDAG 上的认证覆盖率与性能上限。
- `direction` 的取值联合（当前为 `LR` / `RL` / `TB` / `BT`）。
- Worker 默认开关与打包方式。
- 共享边 overlap 的正式策略。

---

## 11. 变更规则

- 任何新功能必须说明它保持或改变了哪些不变量。
- 放宽任何 MUST 视为产品决策，需要明确记录。
- 测试必须覆盖：合法输入、非法输入、编辑事务、负向控制、确定性。
- 本文与 README 冲突时，以本文作为后续方向；迁移完成后同步更新 README。

## 12. 功能准入清单

新增或修改功能前逐项确认：

- [ ] 输入仍限定在合法 stDAG；非法数据有结构化诊断。
- [ ] 布局仍输出 positions + edgeRoutes + metrics，且 crossings 可独立复算。
- [ ] 渲染仍只使用引擎路由，固定正交；圆角与描边纳入净空。
- [ ] 编辑仍是图编辑事务，有校验、提交/回滚；未引入自由拖动。
- [ ] 几何校验器覆盖新场景，并有负向控制。
- [ ] 当前串并联 golden fixture 仍为零交叉。
- [ ] 未违反第 9 节“明确不做”。

## 13. 实施进度

已完成：

- 领域类型、结构校验、st-planar 编排与 `validateStDag`。
- 纯 JS DMP 平面性检查器，默认接入 `validateStDag`。
- 独立正交几何校验器 `validateOrthogonalLayout`。
- nodes/edges → 布局专用串并联分解。
- 初始分层正交布局引擎 `stDagLayoutEngine`，输出 positions/routes/ports，并自认证。
- `StDag` 骨架：nodes/edges 渲染、校验、默认/注入布局引擎、pan/zoom/fitView、编辑事务。
- 外部拖入新节点到边：边命中、drop 高亮、拆边插入、校验/布局/回滚；链式节点移动 API。
- 最终 DOM/SVG 几何提取 `extractCanvasGeometry` 与 `M/L/Q` 解析；jsdom 集成测试把实际渲染路径送入独立几何校验器。
- 当前串并联 golden fixture 通过默认校验与内置布局认证；三路连续并行组生成 K3,3 的输入被拒绝。
- 主干布局已复现旧版流程画布的中央主干/分叉汇合视觉；编辑后重新构建串并联分解，支持 LR/RL/TB/BT，不存在通用分层回退。
- 全项目重构完成：旧 DagFlow/store/hooks/additional-components 已删除，新实现按 types/utils/container/components/hooks/styles 分层；包名统一为 `st-dag`，主组件 `StDag`。
- 内置 Controls、ControlButton、Background、MiniMap、NodeToolbar、OverlayPortal、ViewportPortal 与 `StDagContext`；`StDagProvider` + hooks 提供外部状态读取。
- playground 覆盖基础布局、可布局的串并联、方向、间距对齐、自定义节点、外部插入/链式移动、非法图诊断、画布层与附加组件；真实浏览器 smoke 验证了渲染、附加组件与外部拖入插入。
- 当前全量 19 个测试文件、153 个测试通过。

待完成：

- Playwright/真实浏览器 E2E 纳入 CI（当前仅 smoke + jsdom）。
- 圆角折点净空的严格校验（当前边-边按描边宽度，折点使用 shortcut 注释）。
- Worker 适配与打包验证。
- 更复杂 stDAG 的布局认证覆盖率、性能与端口表消费。
