import { useRef } from "react";
import { StDag, type StDagHandle } from "st-dag";
import { BASIC_GRAPH, Toolbar } from "./shared.tsx";

/** 基础：内置 st-planar 校验 + 内置分层正交布局 */
export default function BasicDemo() {
  const canvasRef = useRef<StDagHandle>(null);

  return (
    <div className="demo-scene">
      <Toolbar>
        <button type="button" onClick={() => canvasRef.current?.fitView()}>
          适配视口
        </button>
      </Toolbar>
      <div className="demo-canvas">
        <StDag
          ref={canvasRef}
          nodes={BASIC_GRAPH.nodes}
          edges={BASIC_GRAPH.edges}
          fitView
          style={{ height: "100%" }}
        />
      </div>
    </div>
  );
}
