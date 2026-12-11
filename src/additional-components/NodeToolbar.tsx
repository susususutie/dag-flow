import type { CSSProperties, ReactNode } from "react";
import { useStDagContext } from "../contexts/StDagContext.tsx";

export type NodeToolbarPosition = "top" | "right" | "bottom" | "left";
export type NodeToolbarAlign = "start" | "center" | "end";

export interface NodeToolbarProps {
  /** 目标节点 id；不传时使用当前选中节点 */
  nodeId?: string;
  /** 是否可见；不传时在目标节点存在时显示 */
  isVisible?: boolean;
  /** 相对节点的位置，默认 "top" */
  position?: NodeToolbarPosition;
  /** 沿节点边的对齐方式，默认 "center" */
  align?: NodeToolbarAlign;
  /** 与节点的间距（px），默认 10 */
  offset?: number;
  children?: ReactNode;
}

/** 节点工具栏：定位到目标节点附近，随视口平移/缩放 */
export default function NodeToolbar({
  nodeId,
  isVisible,
  position = "top",
  align = "center",
  offset = 10,
  children,
}: NodeToolbarProps) {
  const { viewport, getLayoutSnapshot, selectedNodeId } = useStDagContext();
  const targetId = nodeId ?? selectedNodeId;
  const snapshot = getLayoutSnapshot();
  const nodePos = targetId ? snapshot?.positions.get(targetId) : undefined;
  const nodeDim = targetId ? snapshot?.dimensions.get(targetId) : undefined;

  const visible = isVisible ?? Boolean(targetId);
  if (!visible || !targetId || !nodePos || !nodeDim) return null;

  const zoom = viewport.zoom > 0 ? viewport.zoom : 1;
  const x = viewport.x + nodePos.x * zoom;
  const y = viewport.y + nodePos.y * zoom;
  const w = nodeDim.width * zoom;
  const h = nodeDim.height * zoom;

  let left = x + w / 2;
  let top = y - offset;
  let translateX = "-50%";
  let translateY = "-100%";

  if (position === "bottom") {
    top = y + h + offset;
    translateY = "0";
  } else if (position === "left") {
    left = x - offset;
    top = y + h / 2;
    translateX = "-100%";
    translateY = "-50%";
  } else if (position === "right") {
    left = x + w + offset;
    top = y + h / 2;
    translateX = "0";
    translateY = "-50%";
  }

  if (position === "top" || position === "bottom") {
    if (align === "start") {
      left = x;
      translateX = "0";
    } else if (align === "end") {
      left = x + w;
      translateX = "-100%";
    }
  } else {
    if (align === "start") {
      top = y;
      translateY = "0";
    } else if (align === "end") {
      top = y + h;
      translateY = "-100%";
    }
  }

  const style: CSSProperties = {
    position: "absolute",
    left,
    top,
    transform: `translate(${translateX}, ${translateY})`,
    pointerEvents: "auto",
  };

  return (
    <div
      className="st-dag__node-toolbar"
      data-testid="st-dag-node-toolbar"
      data-node-id={targetId}
      data-position={position}
      data-align={align}
      style={style}
      onPointerDown={(event) => event.stopPropagation()}
      onClick={(event) => event.stopPropagation()}
    >
      {children}
    </div>
  );
}
