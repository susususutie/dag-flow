import { useState } from "react";
import { Background, MiniMap, StDag, type StDagPanelPosition } from "st-dag";
import { BASIC_GRAPH, Hint, Toolbar } from "./shared.tsx";

const POSITIONS: StDagPanelPosition[] = [
  "top-left",
  "top-right",
  "bottom-left",
  "bottom-right",
  "none",
];

/** MiniMap：缩略图视口导航 */
export default function MiniMapDemo() {
  const [position, setPosition] = useState<StDagPanelPosition>("bottom-right");
  const [width, setWidth] = useState(180);
  const [height, setHeight] = useState(120);
  const [padding, setPadding] = useState(8);
  const [pannable, setPannable] = useState(true);
  const [zoomable, setZoomable] = useState(true);
  const [autoShow, setAutoShow] = useState(false);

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
          width
          <input
            type="range"
            min={100}
            max={320}
            value={width}
            onChange={(e) => setWidth(Number(e.target.value))}
          />
          {width}
        </label>
        <label className="demo-toolbar-label">
          height
          <input
            type="range"
            min={80}
            max={240}
            value={height}
            onChange={(e) => setHeight(Number(e.target.value))}
          />
          {height}
        </label>
        <label className="demo-toolbar-label">
          padding
          <input
            type="range"
            min={0}
            max={24}
            value={padding}
            onChange={(e) => setPadding(Number(e.target.value))}
          />
          {padding}
        </label>
        <label className="demo-toolbar-label">
          <input
            type="checkbox"
            checked={pannable}
            onChange={(e) => setPannable(e.target.checked)}
          />
          pannable
        </label>
        <label className="demo-toolbar-label">
          <input
            type="checkbox"
            checked={zoomable}
            onChange={(e) => setZoomable(e.target.checked)}
          />
          zoomable
        </label>
        <label className="demo-toolbar-label">
          <input
            type="checkbox"
            checked={autoShow}
            onChange={(e) => setAutoShow(e.target.checked)}
          />
          autoShow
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
          <MiniMap
            position={position}
            width={width}
            height={height}
            padding={padding}
            pannable={pannable}
            zoomable={zoomable}
            autoShow={autoShow}
          />
        </StDag>
      </div>
      <Hint>
        <code>pannable</code> 开启后可拖拽视口框；<code>zoomable</code> 开启后滚轮缩放；
        <code>autoShow</code> 在图完全可见时隐藏；<code>width/height/padding</code>{" "}
        控制尺寸与内边距。
      </Hint>
    </div>
  );
}
