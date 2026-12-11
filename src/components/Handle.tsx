import type { CSSProperties } from "react";
import { useStDagContext } from "../contexts/StDagContext.tsx";
import type { HandleOffset, HandleProps } from "../types/canvas.ts";
import type { StDagDirection } from "../types/st-dag.ts";

type HandleSide = "left" | "right" | "top" | "bottom";

/** 由画布方向和端口类型推导 Handle 所在边 */
function handleSide(direction: StDagDirection, type: "source" | "target"): HandleSide {
  switch (direction) {
    case "RL":
      return type === "source" ? "left" : "right";
    case "TB":
      return type === "source" ? "bottom" : "top";
    case "BT":
      return type === "source" ? "top" : "bottom";
    default:
      return type === "source" ? "right" : "left";
  }
}

function resolveOffset(offset: HandleOffset): string {
  if (offset === "start") return "0%";
  if (offset === "center") return "50%";
  if (offset === "end") return "100%";
  if (typeof offset === "number") return `${offset}px`;
  return offset;
}

/** 连线端口标记：所在边固定跟随画布 direction + type，offset 仅调节交叉轴位置（锚点为 Handle 中心） */
export default function Handle({ id, type, offset }: HandleProps) {
  const { direction } = useStDagContext();
  const side = handleSide(direction, type);

  let offsetStyle: CSSProperties | undefined;
  if (offset !== undefined && offset !== "center") {
    const pos = resolveOffset(offset);
    offsetStyle =
      side === "left" || side === "right"
        ? { top: pos, transform: "translateY(-50%)" }
        : { left: pos, transform: "translateX(-50%)" };
  }

  return (
    <div
      className="st-dag__handle"
      data-handle-id={id}
      data-handle-type={type}
      data-handle-position={side}
      style={offsetStyle}
    />
  );
}
