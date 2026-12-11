import { useState } from "react";
import {
  Background,
  NodeToolbar,
  StDag,
  type NodeToolbarAlign,
  type NodeToolbarPosition,
} from "st-dag";
import { BASIC_GRAPH, Hint, Toolbar } from "./shared.tsx";

const POSITIONS: NodeToolbarPosition[] = ["top", "right", "bottom", "left"];
const ALIGNS: NodeToolbarAlign[] = ["start", "center", "end"];
const NODE_IDS = BASIC_GRAPH.nodes.map((n) => n.id);

/** NodeToolbar：节点附近的工具栏 */
export default function NodeToolbarDemo() {
  const [nodeId, setNodeId] = useState<string>("");
  const [isVisible, setIsVisible] = useState<"auto" | "true" | "false">("auto");
  const [position, setPosition] = useState<NodeToolbarPosition>("top");
  const [align, setAlign] = useState<NodeToolbarAlign>("center");
  const [offset, setOffset] = useState(10);

  const visibleProp = isVisible === "auto" ? undefined : isVisible === "true";

  return (
    <div className="demo-scene">
      <Toolbar>
        <label className="demo-toolbar-label">
          nodeId
          <select value={nodeId} onChange={(e) => setNodeId(e.target.value)}>
            <option value="">(选中节点)</option>
            {NODE_IDS.map((id) => (
              <option key={id} value={id}>
                {id}
              </option>
            ))}
          </select>
        </label>
        <label className="demo-toolbar-label">
          isVisible
          <select
            value={isVisible}
            onChange={(e) => setIsVisible(e.target.value as "auto" | "true" | "false")}
          >
            <option value="auto">auto</option>
            <option value="true">true</option>
            <option value="false">false</option>
          </select>
        </label>
        <label className="demo-toolbar-label">
          position
          <select
            value={position}
            onChange={(e) => setPosition(e.target.value as NodeToolbarPosition)}
          >
            {POSITIONS.map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </select>
        </label>
        <label className="demo-toolbar-label">
          align
          <select value={align} onChange={(e) => setAlign(e.target.value as NodeToolbarAlign)}>
            {ALIGNS.map((a) => (
              <option key={a} value={a}>
                {a}
              </option>
            ))}
          </select>
        </label>
        <label className="demo-toolbar-label">
          offset
          <input
            type="range"
            min={0}
            max={40}
            value={offset}
            onChange={(e) => setOffset(Number(e.target.value))}
          />
          {offset}
        </label>
      </Toolbar>
      <div className="demo-canvas">
        <StDag
          nodes={BASIC_GRAPH.nodes}
          edges={BASIC_GRAPH.edges}
          fitView
          style={{ height: "100%" }}
        >
          <Background variant="dots" />
          <NodeToolbar
            nodeId={nodeId || undefined}
            isVisible={visibleProp}
            position={position}
            align={align}
            offset={offset}
          >
            <div className="demo-node-toolbar">
              <button type="button" className="demo-node-toolbar-btn">
                编辑
              </button>
              <button type="button" className="demo-node-toolbar-btn">
                删除
              </button>
            </div>
          </NodeToolbar>
        </StDag>
      </div>
      <Hint>
        <code>nodeId</code> 指定目标节点（不传则跟随选中节点）；<code>isVisible</code>{" "}
        强制显示/隐藏；<code>position</code>/<code>align</code>/<code>offset</code>{" "}
        控制位置与间距。点击画布节点可切换选中。
      </Hint>
    </div>
  );
}
