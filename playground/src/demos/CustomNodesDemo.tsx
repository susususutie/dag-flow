import { useState } from "react";
import { Handle, StDag, type StDagNodeProps, type StDagNodeTypes, type StDagNode } from "st-dag";
import {
  Hint,
  STATUS_NODE_TYPES,
  Toolbar,
  edge,
  graph,
  sourceNode,
  targetNode,
} from "./shared.tsx";

/** 指标节点：从 data 读取数值并渲染自定义结构 */
function MetricNode({ id, data, selected }: StDagNodeProps) {
  const label = typeof data.label === "string" ? data.label : id;
  const value = typeof data.value === "number" ? data.value : 0;
  const unit = typeof data.unit === "string" ? data.unit : "";
  return (
    <>
      <Handle type="target" />
      <div
        className={["demo-metric-node", selected ? "demo-metric-node--selected" : ""]
          .filter(Boolean)
          .join(" ")}
      >
        <span className="demo-metric-label">{label}</span>
        <span className="demo-metric-value">
          {value}
          <small>{unit}</small>
        </span>
      </div>
      <Handle type="source" />
    </>
  );
}

const NODE_TYPES: StDagNodeTypes = {
  ...STATUS_NODE_TYPES,
  metric: MetricNode,
};

const GRAPH = graph(
  [
    sourceNode("s", "采集"),
    { id: "m1", type: "metric", data: { label: "成功率", value: 99.2, unit: "%" } },
    { id: "m2", type: "metric", data: { label: "平均耗时", value: 128, unit: "ms" } },
    targetNode("t", "汇总"),
  ] satisfies StDagNode[],
  [edge("s", "m1"), edge("s", "m2"), edge("m1", "t"), edge("m2", "t")],
);

/** 自定义节点：nodeTypes 注册 + 节点 data 驱动渲染 */
export default function CustomNodesDemo() {
  const [selected, setSelected] = useState<string | null>(null);

  return (
    <div className="demo-scene">
      <Toolbar>
        <span className="demo-toolbar-label">自定义 metric + 内置 source/target</span>
        <span className="demo-badge demo-badge--muted">当前选中：{selected ?? "无"}</span>
      </Toolbar>
      <div className="demo-canvas">
        <StDag
          nodes={GRAPH.nodes}
          edges={GRAPH.edges}
          nodeTypes={NODE_TYPES}
          fitView
          style={{ height: "100%" }}
          onSelectionChange={setSelected}
        />
      </div>
      <Hint>
        未注册类型回退到默认节点；自定义节点通过 Handle 声明 target/source 端口（方向跟随画布）。
      </Hint>
    </div>
  );
}
