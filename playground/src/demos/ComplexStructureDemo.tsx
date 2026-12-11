import { useRef, useState } from "react";
import { StDag, type StDagHandle, type StDagLayoutStatus } from "st-dag";
import { COMPLEX_GRAPH, Hint, LayoutStatusBadge, Toolbar } from "./shared.tsx";

/** 复杂串并联结构：nodes/edges 自动构建串并联布局分解，使用唯一的主干/分叉/汇合布局 */
export default function ComplexStructureDemo() {
  const canvasRef = useRef<StDagHandle>(null);
  const [status, setStatus] = useState<StDagLayoutStatus | null>(null);

  return (
    <div className="demo-scene">
      <Toolbar>
        <button type="button" onClick={() => canvasRef.current?.fitView()}>
          适配视口
        </button>
        <LayoutStatusBadge status={status} />
      </Toolbar>
      <div className="demo-canvas">
        <StDag
          ref={canvasRef}
          nodes={COMPLEX_GRAPH.nodes}
          edges={COMPLEX_GRAPH.edges}
          fitView
          style={{ height: "100%" }}
          onLayoutStatus={setStatus}
        />
      </div>
      <Hint>
        画布先把 nodes/edges 分解为串并联布局结构，再使用唯一的主干与分叉/汇合布局；
        校验、几何验收和渲染仍然全部走 StDag。
      </Hint>
    </div>
  );
}
