import { useRef, useState } from "react";
import { StDag, type StDagHandle, type StDagLayoutStatus } from "st-dag";
import { BASIC_GRAPH, Hint, LayoutStatusBadge, Toolbar } from "./shared.tsx";

/** 基础：内置 st-planar 校验 + 内置分层正交布局 */
export default function BasicDemo() {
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
          nodes={BASIC_GRAPH.nodes}
          edges={BASIC_GRAPH.edges}
          fitView
          style={{ height: "100%" }}
          onLayoutStatus={setStatus}
        />
      </div>
      <Hint>
        节点与边进入画布后依次执行结构校验、st-planar
        校验和分层正交布局；只有通过几何认证的结果会被渲染。
      </Hint>
    </div>
  );
}
