import { useEffect, useRef, useState } from "react";
import {
  Handle,
  StDag,
  type StDagAlign,
  type StDagHandle,
  type StDagJustify,
  type StDagLayoutStatus,
  type StDagNode,
  type StDagNodeProps,
  type StDagNodeTypes,
} from "st-dag";
import { Toolbar, edge } from "./shared.tsx";

type SizeMode = "same" | "mixed";

/** 尺寸由节点自身决定：固定 wrapper 宽高，内容填满节点盒 */
function SpacingNode({ id, data, selected }: StDagNodeProps) {
  const label = typeof data.label === "string" ? data.label : id;
  const note = typeof data.note === "string" ? data.note : null;
  return (
    <>
      <Handle type="target" />
      <div
        className={["demo-spacing-node", selected ? "demo-spacing-node--selected" : ""]
          .filter(Boolean)
          .join(" ")}
      >
        <span className="demo-spacing-label">{label}</span>
        {note && <span className="demo-spacing-note">{note}</span>}
      </div>
      <Handle type="source" />
    </>
  );
}

/** 连接点：拓扑上必须是节点，视觉上不渲染内容 */
function JunctionNode() {
  return null;
}

const NODE_TYPES: StDagNodeTypes = { spacing: SpacingNode, junction: JunctionNode };

const EDGES = [
  edge("s", "a1"),
  edge("a1", "a2"),
  edge("s", "b1"),
  edge("b1", "b2"),
  edge("s", "c1"),
  edge("c1", "c2"),
  edge("c2", "c3"),
  edge("a2", "j"),
  edge("b2", "j"),
  edge("c3", "j"),
  edge("j", "d1"),
  edge("j", "e1"),
  edge("d1", "d2"),
  edge("d2", "t"),
  edge("e1", "e2"),
  edge("e2", "t"),
];

function spacingNode(
  id: string,
  label: string,
  width: number,
  height: number,
  note?: string,
): StDagNode {
  return { id, type: "spacing", data: { label, note }, width, height };
}

/** 1×1 连接点：满足 st-planar 拓扑，但不显示卡片 */
function junctionNode(id: string): StDagNode {
  return { id, type: "junction", data: {}, width: 1, height: 1, interactive: false };
}

/** 全部节点同尺寸，作为对齐基线：3 条奇数分支 + 2 条偶数分支 */
const SAME_SIZE_NODES: StDagNode[] = [
  { id: "s", type: "source", data: { label: "开始" }, width: 120, height: 40 },
  spacingNode("a1", "A1", 120, 40),
  spacingNode("a2", "A2", 120, 40),
  spacingNode("b1", "B1", 120, 40),
  spacingNode("b2", "B2", 120, 40),
  spacingNode("c1", "C1", 120, 40),
  spacingNode("c2", "C2", 120, 40),
  spacingNode("c3", "C3", 120, 40),
  junctionNode("j"),
  spacingNode("d1", "D1", 120, 40),
  spacingNode("d2", "D2", 120, 40),
  spacingNode("e1", "E1", 120, 40),
  spacingNode("e2", "E2", 120, 40),
  { id: "t", type: "target", data: { label: "结束" }, width: 120, height: 40 },
];

/** 分支长度与节点宽高都不同，用于观察两种对齐的差异 */
const MIXED_SIZE_NODES: StDagNode[] = [
  { id: "s", type: "source", data: { label: "开始" }, width: 120, height: 40 },
  spacingNode("a1", "A1", 120, 40),
  spacingNode("a2", "A2", 150, 200, "高节点"),
  spacingNode("b1", "B1", 120, 40),
  spacingNode("b2", "B2", 220, 56, "宽节点"),
  spacingNode("c1", "C1", 120, 40),
  spacingNode("c2", "C2", 120, 64, "略高"),
  spacingNode("c3", "C3", 120, 40),
  junctionNode("j"),
  spacingNode("d1", "D1", 180, 48, "宽分支"),
  spacingNode("d2", "D2", 120, 40),
  spacingNode("e1", "E1", 140, 72, "高分支"),
  spacingNode("e2", "E2", 120, 56),
  { id: "t", type: "target", data: { label: "结束" }, width: 120, height: 40 },
];

const ALIGNS: Array<{ value: StDagAlign; label: string }> = [
  { value: "start", label: "起始" },
  { value: "center", label: "居中" },
  { value: "end", label: "末尾" },
];

const JUSTIFIES: Array<{ value: StDagJustify; label: string }> = [
  { value: "start", label: "起始" },
  { value: "center", label: "居中" },
  { value: "end", label: "末尾" },
  { value: "space-between", label: "两端" },
];

/** 间距与对齐：rankGap / nodeGap / align（交叉轴）/ justify（主轴） */
export default function SpacingDemo() {
  const canvasRef = useRef<StDagHandle>(null);
  const [sizeMode, setSizeMode] = useState<SizeMode>("same");
  const [rankGap, setRankGap] = useState(80);
  const [nodeGap, setNodeGap] = useState(24);
  const [align, setAlign] = useState<StDagAlign>("center");
  const [justify, setJustify] = useState<StDagJustify>("start");
  const [status, setStatus] = useState<StDagLayoutStatus | null>(null);
  const fitPendingRef = useRef(true);

  useEffect(() => {
    if (!status?.certified || !fitPendingRef.current) return;
    // 只在图/间距变化后适配；align/justify 切换不重新 fitView，避免包围盒变化导致视口跳动。
    fitPendingRef.current = false;
    canvasRef.current?.fitView();
  }, [status]);

  const nodes = sizeMode === "same" ? SAME_SIZE_NODES : MIXED_SIZE_NODES;
  const metrics = status?.validation?.metrics;

  return (
    <div className="demo-scene">
      <Toolbar>
        <div className="demo-switch" role="group" aria-label="节点尺寸">
          <span className="demo-toolbar-label">节点尺寸</span>
          <span
            className={
              sizeMode === "same"
                ? "demo-switch__text demo-switch__text--active"
                : "demo-switch__text"
            }
          >
            相同
          </span>
          <button
            type="button"
            role="switch"
            aria-checked={sizeMode === "mixed"}
            aria-label={sizeMode === "mixed" ? "切换为相同尺寸节点" : "切换为不同尺寸节点"}
            className="demo-switch__control"
            onClick={() => {
              fitPendingRef.current = true;
              setSizeMode(sizeMode === "same" ? "mixed" : "same");
            }}
          >
            <span className="demo-switch__thumb" aria-hidden="true" />
          </button>
          <span
            className={
              sizeMode === "mixed"
                ? "demo-switch__text demo-switch__text--active"
                : "demo-switch__text"
            }
          >
            不同
          </span>
        </div>
        <label>
          rankGap
          <input
            type="range"
            min={40}
            max={200}
            step={10}
            value={rankGap}
            onChange={(event) => {
              fitPendingRef.current = true;
              setRankGap(Number(event.target.value));
            }}
          />
          <span className="demo-value">{rankGap}px</span>
        </label>
        <label>
          nodeGap
          <input
            type="range"
            min={8}
            max={72}
            step={4}
            value={nodeGap}
            onChange={(event) => {
              fitPendingRef.current = true;
              setNodeGap(Number(event.target.value));
            }}
          />
          <span className="demo-value">{nodeGap}px</span>
        </label>
        <div className="demo-chip-group" role="group" aria-label="主干对齐">
          <span className="demo-toolbar-label">主干对齐</span>
          {ALIGNS.map((item) => (
            <button
              key={item.value}
              type="button"
              aria-pressed={item.value === align}
              className={item.value === align ? "demo-chip demo-chip--active" : "demo-chip"}
              onClick={() => setAlign(item.value)}
            >
              {item.label}
            </button>
          ))}
        </div>
        <div className="demo-chip-group" role="group" aria-label="分支对齐">
          <span className="demo-toolbar-label">分支对齐</span>
          {JUSTIFIES.map((item) => (
            <button
              key={item.value}
              type="button"
              aria-pressed={item.value === justify}
              className={item.value === justify ? "demo-chip demo-chip--active" : "demo-chip"}
              onClick={() => setJustify(item.value)}
            >
              {item.label}
            </button>
          ))}
        </div>
        {metrics && (
          <span className="demo-metrics">
            交叉 {metrics.crossings} · 折点 {metrics.bends} · 节点最小间距{" "}
            {metrics.minNodeGap === null ? "—" : Math.round(metrics.minNodeGap)}
          </span>
        )}
      </Toolbar>
      <div className="demo-canvas">
        <StDag
          ref={canvasRef}
          nodes={nodes}
          edges={EDGES}
          nodeTypes={NODE_TYPES}
          rankGap={rankGap}
          nodeGap={nodeGap}
          align={align}
          justify={justify}
          fitView
          style={{ height: "100%" }}
          onLayoutStatus={setStatus}
        />
      </div>
    </div>
  );
}
