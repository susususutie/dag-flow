import { useEffect, useRef, useState } from "react";
import type { RefObject } from "react";
import { Background, OverlayPortal, StDag, useStDagContext, useViewport } from "st-dag";
import { Hint, PORTAL_GRAPH, Toolbar } from "./shared.tsx";

interface HoverInfo {
  x: number;
  y: number;
  nodeId: string | null;
}

function StatusLegend() {
  const { zoom } = useViewport();

  return (
    <div className="demo-portal-legend">
      <strong>OverlayPortal</strong>
      <span>屏幕坐标，不随平移缩放</span>
      <ul>
        <li>
          <span className="demo-portal-swatch demo-portal-swatch--primary" aria-hidden="true" />
          主流程
        </li>
        <li>
          <span className="demo-portal-swatch demo-portal-swatch--success" aria-hidden="true" />
          成功
        </li>
        <li>
          <span className="demo-portal-swatch demo-portal-swatch--warning" aria-hidden="true" />
          警告
        </li>
        <li>
          <span className="demo-portal-swatch demo-portal-swatch--error" aria-hidden="true" />
          错误
        </li>
      </ul>
      <span className="demo-value">zoom {Math.round(zoom * 100)}%</span>
    </div>
  );
}

function CursorTooltip({ container }: { container: RefObject<HTMLDivElement | null> }) {
  const { canvasSize } = useStDagContext();
  const [hover, setHover] = useState<HoverInfo | null>(null);

  useEffect(() => {
    const element = container.current;
    if (!element) return;

    const handleMove = (event: PointerEvent) => {
      const rect = element.getBoundingClientRect();
      const target =
        event.target instanceof Element ? event.target.closest("[data-st-dag-node]") : null;
      setHover({
        x: event.clientX - rect.left,
        y: event.clientY - rect.top,
        nodeId: target?.getAttribute("data-node-id") ?? null,
      });
    };
    const handleLeave = () => setHover(null);

    element.addEventListener("pointermove", handleMove);
    element.addEventListener("pointerleave", handleLeave);
    return () => {
      element.removeEventListener("pointermove", handleMove);
      element.removeEventListener("pointerleave", handleLeave);
    };
  }, [container]);

  if (!hover) return null;

  const flipX = hover.x > canvasSize.width - 160;
  const flipY = hover.y > canvasSize.height - 60;

  return (
    <div
      className="demo-portal-cursor"
      aria-hidden="true"
      style={{
        left: hover.x + (flipX ? -16 : 16),
        top: hover.y + (flipY ? -16 : 16),
        transform: `translate(${flipX ? "-100%" : "0"}, ${flipY ? "-100%" : "0"})`,
      }}
    >
      <span>
        屏幕坐标 {Math.round(hover.x)}, {Math.round(hover.y)}
      </span>
      <span>{hover.nodeId ? `节点 ${hover.nodeId}` : "空白区域"}</span>
    </div>
  );
}

function CanvasHint() {
  return <div className="demo-portal-hintbar">拖拽空白平移 · 滚轮缩放 · 点击节点选中</div>;
}

/** OverlayPortal：屏幕坐标层，内容不随画布平移缩放 */
export default function OverlayPortalDemo() {
  const [showLegend, setShowLegend] = useState(true);
  const [showCursor, setShowCursor] = useState(true);
  const [showHint, setShowHint] = useState(true);
  const canvasRef = useRef<HTMLDivElement>(null);

  return (
    <div className="demo-scene">
      <Toolbar>
        <label className="demo-toolbar-label">
          <input
            type="checkbox"
            checked={showLegend}
            onChange={(event) => setShowLegend(event.target.checked)}
          />
          图例
        </label>
        <label className="demo-toolbar-label">
          <input
            type="checkbox"
            checked={showCursor}
            onChange={(event) => setShowCursor(event.target.checked)}
          />
          光标提示
        </label>
        <label className="demo-toolbar-label">
          <input
            type="checkbox"
            checked={showHint}
            onChange={(event) => setShowHint(event.target.checked)}
          />
          底部提示
        </label>
      </Toolbar>
      <div className="demo-canvas" ref={canvasRef}>
        <StDag
          nodes={PORTAL_GRAPH.nodes}
          edges={PORTAL_GRAPH.edges}
          fitView
          style={{ height: "100%" }}
        >
          <Background variant="dots" />
          <OverlayPortal>
            {showLegend && <StatusLegend />}
            {showCursor && <CursorTooltip container={canvasRef} />}
            {showHint && <CanvasHint />}
          </OverlayPortal>
        </StDag>
      </div>
      <Hint>
        三个示例都是屏幕空间内容：图例
        HUD、光标跟随提示、底部提示条。只需要“节点旁固定大小的工具条”时直接用{" "}
        <code>NodeToolbar</code>；这里演示 NodeToolbar 覆盖不了的场景。图例和提示条设置{" "}
        <code>pointer-events: none</code>，避免挡住画布拖拽。
      </Hint>
    </div>
  );
}
