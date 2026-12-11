import { useState } from "react";
import { Background, ControlButton, Controls, StDag, type StDagPanelPosition } from "st-dag";
import { BASIC_GRAPH, Hint, Toolbar } from "./shared.tsx";

const POSITIONS: StDagPanelPosition[] = [
  "top-left",
  "top-right",
  "bottom-left",
  "bottom-right",
  "none",
];

/** Controls：缩放/适配按钮组 */
export default function ControlsDemo() {
  const [position, setPosition] = useState<StDagPanelPosition>("bottom-left");
  const [showZoom, setShowZoom] = useState(true);
  const [zoomStep, setZoomStep] = useState(10);
  const [showFitView, setShowFitView] = useState(true);
  const [orientation, setOrientation] = useState<"horizontal" | "vertical">("vertical");

  return (
    <div className="demo-scene">
      <Toolbar>
        <label className="demo-toolbar-label">
          position
          <select
            value={position}
            onChange={(e) => setPosition(e.target.value as StDagPanelPosition)}
          >
            {POSITIONS.map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </select>
        </label>
        <label className="demo-toolbar-label">
          <input
            type="checkbox"
            checked={showZoom}
            onChange={(e) => setShowZoom(e.target.checked)}
          />
          showZoom
        </label>
        <label className="demo-toolbar-label">
          zoomStep
          <input
            type="range"
            min={5}
            max={50}
            step={5}
            value={zoomStep}
            onChange={(e) => setZoomStep(Number(e.target.value))}
          />
          {zoomStep}%
        </label>
        <label className="demo-toolbar-label">
          <input
            type="checkbox"
            checked={showFitView}
            onChange={(e) => setShowFitView(e.target.checked)}
          />
          showFitView
        </label>
        <label className="demo-toolbar-label">
          orientation
          <select
            value={orientation}
            onChange={(e) => setOrientation(e.target.value as "horizontal" | "vertical")}
          >
            <option value="vertical">vertical</option>
            <option value="horizontal">horizontal</option>
          </select>
        </label>
      </Toolbar>
      <div className="demo-canvas">
        <StDag
          nodes={BASIC_GRAPH.nodes}
          edges={BASIC_GRAPH.edges}
          fitView
          style={{ height: "100%" }}
        >
          <Background variant="dots" />
          <Controls
            position={position}
            showZoom={showZoom}
            zoomStep={zoomStep}
            showFitView={showFitView}
            orientation={orientation}
          >
            <ControlButton title="自定义按钮" onClick={() => {}}>
              <svg viewBox="0 0 16 16" aria-hidden="true" focusable="false">
                <circle cx="8" cy="8" r="2.5" fill="currentColor" />
              </svg>
            </ControlButton>
          </Controls>
        </StDag>
      </div>
      <Hint>
        <code>position</code>/<code>showZoom</code>/<code>zoomStep</code>/<code>showFitView</code>/
        <code>orientation</code> 控制内置按钮；<code>children</code> 可放入{" "}
        <code>ControlButton</code> 添加自定义按钮。
      </Hint>
    </div>
  );
}
