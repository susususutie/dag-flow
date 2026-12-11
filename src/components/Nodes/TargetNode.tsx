import type { StDagNodeProps } from "../../types/canvas.ts";
import Handle from "../Handle.tsx";

/** 内置汇节点：仅有 input(target) 端口 */
export default function TargetNode({ id, data }: StDagNodeProps) {
  const label = "label" in data ? data.label : undefined;
  const text = typeof label === "string" || typeof label === "number" ? label : id;
  return (
    <>
      <Handle type="target" />
      <div>{text}</div>
    </>
  );
}
