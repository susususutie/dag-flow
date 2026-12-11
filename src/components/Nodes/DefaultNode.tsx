import type { StDagNodeProps } from "../../types/canvas.ts";
import Handle from "../Handle.tsx";

/** 未注册节点类型的兜底：显示 data.label，缺省显示节点 id */
export default function DefaultNode({ id, data }: StDagNodeProps) {
  const label = "label" in data ? data.label : undefined;
  const text = typeof label === "string" || typeof label === "number" ? label : id;
  return (
    <>
      <Handle type="target" />
      <div>{text}</div>
      <Handle type="source" />
    </>
  );
}
