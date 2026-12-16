import { useEffect, useRef, useState } from "react";
import { StDag, type StDagDirection, type StDagHandle, type StDagLayoutStatus } from "st-dag";
import { BASIC_GRAPH, Toolbar } from "./shared.tsx";

const DIRECTIONS: Array<{ value: StDagDirection; label: string }> = [
  { value: "LR", label: "从左到右" },
  { value: "TB", label: "从上到下" },
  { value: "RL", label: "从右到左" },
  { value: "BT", label: "从下到上" },
];

/** 方向：同一个 DAG 在四种主轴方向下重新布局 */
export default function DirectionDemo() {
  const canvasRef = useRef<StDagHandle>(null);
  const [direction, setDirection] = useState<StDagDirection>("LR");
  const [status, setStatus] = useState<StDagLayoutStatus | null>(null);

  useEffect(() => {
    if (status?.certified) canvasRef.current?.fitView();
  }, [direction, status]);

  return (
    <div className="demo-scene">
      <Toolbar>
        {DIRECTIONS.map((item) => (
          <button
            key={item.value}
            type="button"
            className={item.value === direction ? "demo-chip demo-chip--active" : "demo-chip"}
            onClick={() => setDirection(item.value)}
          >
            {item.value} · {item.label}
          </button>
        ))}
      </Toolbar>
      <div className="demo-canvas">
        <StDag
          ref={canvasRef}
          nodes={BASIC_GRAPH.nodes}
          edges={BASIC_GRAPH.edges}
          direction={direction}
          fitView
          style={{ height: "100%" }}
          onLayoutStatus={setStatus}
        />
      </div>
    </div>
  );
}
