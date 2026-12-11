import { useEffect, useRef, useState } from "react";
import { StDag, type StDagAlign, type StDagHandle, type StDagLayoutStatus } from "st-dag";
import {
  Hint,
  LayoutStatusBadge,
  Toolbar,
  edge,
  graph,
  node,
  sourceNode,
  targetNode,
} from "./shared.tsx";

/** 三条长度不同的并行路径，便于观察层内对齐与间距 */
const SPACING_GRAPH = graph(
  [
    sourceNode("s", "开始"),
    node("a1", "A1"),
    node("a2", "A2"),
    node("b1", "B1"),
    node("c1", "C1"),
    node("c2", "C2"),
    node("c3", "C3"),
    targetNode("t", "结束"),
  ],
  [
    edge("s", "a1"),
    edge("a1", "a2"),
    edge("a2", "t"),
    edge("s", "b1"),
    edge("b1", "t"),
    edge("s", "c1"),
    edge("c1", "c2"),
    edge("c2", "c3"),
    edge("c3", "t"),
  ],
);

const ALIGNS: Array<{ value: StDagAlign; label: string }> = [
  { value: "start", label: "起始对齐" },
  { value: "center", label: "居中" },
  { value: "end", label: "末尾对齐" },
];

/** 间距与对齐：rankGap / nodeGap / align */
export default function SpacingDemo() {
  const canvasRef = useRef<StDagHandle>(null);
  const [rankGap, setRankGap] = useState(80);
  const [nodeGap, setNodeGap] = useState(24);
  const [align, setAlign] = useState<StDagAlign>("start");
  const [status, setStatus] = useState<StDagLayoutStatus | null>(null);

  useEffect(() => {
    if (status?.certified) canvasRef.current?.fitView();
  }, [status]);

  const metrics = status?.validation?.metrics;

  return (
    <div className="demo-scene">
      <Toolbar>
        <label>
          rankGap
          <input
            type="range"
            min={40}
            max={200}
            step={10}
            value={rankGap}
            onChange={(event) => setRankGap(Number(event.target.value))}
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
            onChange={(event) => setNodeGap(Number(event.target.value))}
          />
          <span className="demo-value">{nodeGap}px</span>
        </label>
        {ALIGNS.map((item) => (
          <button
            key={item.value}
            type="button"
            className={item.value === align ? "demo-chip demo-chip--active" : "demo-chip"}
            onClick={() => setAlign(item.value)}
          >
            {item.label}
          </button>
        ))}
        <LayoutStatusBadge status={status} />
      </Toolbar>
      <div className="demo-canvas">
        <StDag
          ref={canvasRef}
          nodes={SPACING_GRAPH.nodes}
          edges={SPACING_GRAPH.edges}
          rankGap={rankGap}
          nodeGap={nodeGap}
          align={align}
          fitView
          style={{ height: "100%" }}
          onLayoutStatus={setStatus}
        />
      </div>
      <Hint>
        rankGap 控制相邻层间距，nodeGap 控制同层节点间距，align 控制各层在交叉轴上的对齐。
        {metrics && (
          <span className="demo-metrics">
            交叉 {metrics.crossings} · 折点 {metrics.bends} · 节点最小间距{" "}
            {metrics.minNodeGap === null ? "—" : Math.round(metrics.minNodeGap)}
          </span>
        )}
      </Hint>
    </div>
  );
}
