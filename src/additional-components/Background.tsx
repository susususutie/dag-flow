import type { CSSProperties } from "react";
import { useStDagContext } from "../contexts/StDagContext.tsx";

export interface BackgroundProps {
  /** 背景纹理，默认 "dots" */
  variant?: "dots" | "grid";
  /** 纹理间距（画布坐标），默认 20 */
  gap?: number;
  /** 点半径或网格线宽（画布坐标），默认 1 */
  size?: number;
}

/** 随视口平移/缩放的背景层，只通过 StDag 的 background prop 使用 */
export default function Background({ variant = "dots", gap = 20, size = 1 }: BackgroundProps) {
  const { viewport } = useStDagContext();
  const zoom = viewport.zoom > 0 ? viewport.zoom : 1;
  const step = Math.max(1, gap * zoom);
  const thickness = Math.max(0.5, size * zoom);
  const offsetX = viewport.x % step;
  const offsetY = viewport.y % step;

  const style: CSSProperties = {
    backgroundSize: `${step}px ${step}px`,
    backgroundPosition: `${offsetX}px ${offsetY}px`,
    backgroundImage:
      variant === "grid"
        ? `linear-gradient(to right, var(--st-dag-background-line) ${thickness}px, transparent ${thickness}px), linear-gradient(to bottom, var(--st-dag-background-line) ${thickness}px, transparent ${thickness}px)`
        : `radial-gradient(circle, var(--st-dag-background-dot) ${thickness}px, transparent ${thickness}px)`,
  };

  return <div className="st-dag__background" data-variant={variant} style={style} aria-hidden />;
}
