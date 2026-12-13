import { useState } from "react";
import {
  Background,
  StDag,
  ViewportPortal,
  useLayoutStatus,
  useNode,
  useNodes,
  useStDag,
} from "st-dag";
import { Hint, PORTAL_GRAPH, Toolbar } from "./shared.tsx";

function BranchRegion() {
  const status = useLayoutStatus();
  const nodes = useNodes().filter((node) => node.id === "a" || node.id === "b");
  if (!status?.certified || nodes.length === 0) return null;

  const padding = 16;
  const left = Math.min(...nodes.map((node) => node.position.x)) - padding;
  const top = Math.min(...nodes.map((node) => node.position.y)) - padding;
  const right = Math.max(...nodes.map((node) => node.position.x + (node.width ?? 0))) + padding;
  const bottom = Math.max(...nodes.map((node) => node.position.y + (node.height ?? 0))) + padding;

  return (
    <div
      className="demo-portal-region"
      style={{ left, top, width: right - left, height: bottom - top }}
    >
      <span className="demo-portal-region-label">并行分支</span>
    </div>
  );
}

function NodeNote() {
  const status = useLayoutStatus();
  const node = useNode("a");
  if (!status?.certified || !node) return null;

  return (
    <div className="demo-portal-note" style={{ left: node.position.x, top: node.position.y - 46 }}>
      审批 A · 节点注释
    </div>
  );
}

function WorldAction() {
  const status = useLayoutStatus();
  const node = useNode("c");
  const dag = useStDag();
  if (!status?.certified || !node) return null;

  return (
    <button
      type="button"
      className="demo-portal-world-btn"
      style={{
        left: node.position.x + (node.width ?? 0) / 2,
        top: node.position.y + (node.height ?? 0) + 14,
      }}
      onPointerDown={(event) => event.stopPropagation()}
      onClick={(event) => {
        event.stopPropagation();
        dag.selectNode(node.id);
      }}
    >
      选中汇合节点
    </button>
  );
}

/** ViewportPortal：图坐标层，内容随画布平移缩放 */
export default function ViewportPortalDemo() {
  const [showRegion, setShowRegion] = useState(true);
  const [showNote, setShowNote] = useState(true);
  const [showAction, setShowAction] = useState(true);

  return (
    <div className="demo-scene">
      <Toolbar>
        <label className="demo-toolbar-label">
          <input
            type="checkbox"
            checked={showRegion}
            onChange={(event) => setShowRegion(event.target.checked)}
          />
          分组框
        </label>
        <label className="demo-toolbar-label">
          <input
            type="checkbox"
            checked={showNote}
            onChange={(event) => setShowNote(event.target.checked)}
          />
          节点注释
        </label>
        <label className="demo-toolbar-label">
          <input
            type="checkbox"
            checked={showAction}
            onChange={(event) => setShowAction(event.target.checked)}
          />
          交互按钮
        </label>
      </Toolbar>
      <div className="demo-canvas">
        <StDag
          nodes={PORTAL_GRAPH.nodes}
          edges={PORTAL_GRAPH.edges}
          fitView
          style={{ height: "100%" }}
        >
          <Background variant="dots" />
          <ViewportPortal>
            {showRegion && <BranchRegion />}
            {showNote && <NodeNote />}
            {showAction && <WorldAction />}
          </ViewportPortal>
        </StDag>
      </div>
      <Hint>
        三个示例都在 <code>ViewportPortal</code>{" "}
        中，使用图坐标：分组框圈住并行分支、注释跟随节点、按钮随缩放变小。图坐标交互控件要阻止{" "}
        <code>pointerdown</code>/<code>click</code> 冒泡，否则会触发画布平移或清空选中。
      </Hint>
    </div>
  );
}
