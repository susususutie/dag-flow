import type { StDagNodeProps } from "../../types/canvas.ts";
import Handle from "../Handle.tsx";

/** 内置源节点：仅有 output(source) 端口 */
export default function SourceNode({ id, data }: StDagNodeProps) {
  const label = "label" in data ? data.label : undefined;
  const text = typeof label === "string" || typeof label === "number" ? label : id;
  return (
    <>
      <div>{text}</div>
      <Handle type="source" />
    </>
  );
}
