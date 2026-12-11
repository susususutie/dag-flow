import type { ReactNode } from "react";
import type { StDagPanelPosition } from "../types/canvas.ts";
import { useStDagContext } from "../contexts/StDagContext.tsx";
import ControlButton from "./ControlButton.tsx";

export interface ControlsProps {
  /** 画布内停靠位置，默认 "bottom-left" */
  position?: StDagPanelPosition;
  /** 是否显示缩放按钮，默认 true */
  showZoom?: boolean;
  /** 缩放步进百分比；传入时按固定百分比步进，不传时复用 context 的 zoomIn/zoomOut */
  zoomStep?: number;
  /** 是否显示适配视口按钮，默认 true */
  showFitView?: boolean;
  /** 按钮布局方向，默认 "vertical" */
  orientation?: "horizontal" | "vertical";
  /** 额外按钮（如 ControlButton） */
  children?: ReactNode;
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

/** 缩放控制按钮组：围绕画布中心放大/缩小，或适配当前认证布局 */
export default function Controls({
  position = "bottom-left",
  showZoom = true,
  zoomStep,
  showFitView = true,
  orientation = "vertical",
  children,
}: ControlsProps) {
  const { viewport, canvasSize, minZoom, maxZoom, setViewport, fitView, zoomIn, zoomOut } =
    useStDagContext();

  const scalePercent = Math.round(viewport.zoom * 100);
  const minPercent = Math.round(minZoom * 100);
  const maxPercent = Math.round(maxZoom * 100);

  const zoomTo = (percent: number) => {
    const nextZoom = clamp(percent / 100, minZoom, maxZoom);
    if (nextZoom === viewport.zoom) return;
    const centerX = canvasSize.width / 2;
    const centerY = canvasSize.height / 2;
    const scale = nextZoom / viewport.zoom;
    setViewport({
      zoom: nextZoom,
      x: centerX - (centerX - viewport.x) * scale,
      y: centerY - (centerY - viewport.y) * scale,
    });
  };

  const atMin = scalePercent <= minPercent;
  const atMax = scalePercent >= maxPercent;

  return (
    <div
      className="st-dag__controls"
      data-position={position}
      data-orientation={orientation}
      onPointerDown={(event) => event.stopPropagation()}
      onClick={(event) => event.stopPropagation()}
    >
      {showZoom && (
        <>
          <ControlButton
            title="放大"
            disabled={atMax}
            onClick={() => (zoomStep === undefined ? zoomIn() : zoomTo(scalePercent + zoomStep))}
          >
            <svg viewBox="0 0 16 16" aria-hidden="true" focusable="false">
              <path
                d="M8 3v10M3 8h10"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.5"
                strokeLinecap="round"
              />
            </svg>
          </ControlButton>
          <ControlButton
            title="缩小"
            disabled={atMin}
            onClick={() => (zoomStep === undefined ? zoomOut() : zoomTo(scalePercent - zoomStep))}
          >
            <svg viewBox="0 0 16 16" aria-hidden="true" focusable="false">
              <path
                d="M3 8h10"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.5"
                strokeLinecap="round"
              />
            </svg>
          </ControlButton>
        </>
      )}
      {showFitView && (
        <ControlButton title="适配视口" onClick={() => fitView()}>
          <svg viewBox="0 0 16 16" aria-hidden="true" focusable="false">
            <path
              d="M2 6V2h4M10 2h4v4M14 10v4h-4M6 14H2v-4"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </ControlButton>
      )}
      {children}
    </div>
  );
}
