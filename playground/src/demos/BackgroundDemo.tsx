import { useState } from "react";
import { Background, StDag } from "st-dag";
import { BASIC_GRAPH, Hint, Toolbar } from "./shared.tsx";

/** Background：点阵/网格背景，随视口平移缩放 */
export default function BackgroundDemo() {
  const [variant, setVariant] = useState<"dots" | "grid">("dots");
  const [gap, setGap] = useState(20);
  const [size, setSize] = useState(1);

  return (
    <div className="demo-scene">
      <Toolbar>
        <label className="demo-toolbar-label">
          variant
          <select value={variant} onChange={(e) => setVariant(e.target.value as "dots" | "grid")}>
            <option value="dots">dots</option>
            <option value="grid">grid</option>
          </select>
        </label>
        <label className="demo-toolbar-label">
          gap
          <input
            type="range"
            min={8}
            max={48}
            value={gap}
            onChange={(e) => setGap(Number(e.target.value))}
          />
          {gap}
        </label>
        <label className="demo-toolbar-label">
          size
          <input
            type="range"
            min={0.5}
            max={4}
            step={0.5}
            value={size}
            onChange={(e) => setSize(Number(e.target.value))}
          />
          {size}
        </label>
      </Toolbar>
      <div className="demo-canvas">
        <StDag
          nodes={BASIC_GRAPH.nodes}
          edges={BASIC_GRAPH.edges}
          fitView
          style={{ height: "100%" }}
        >
          <Background variant={variant} gap={gap} size={size} />
        </StDag>
      </div>
      <Hint>
        <code>variant</code> 切换 dots/grid；<code>gap</code> 控制纹理间距；<code>size</code>{" "}
        控制点半径或线宽（均为画布坐标，随缩放变化）。
      </Hint>
    </div>
  );
}
