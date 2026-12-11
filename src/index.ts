import "./styles/style.css";

// stDAG 画布与编辑
export { default, default as StDag } from "./container/StDag.tsx";
export { default as StDagProvider } from "./components/StDagProvider.tsx";
export { default as useStDag } from "./hooks/useStDag.ts";
export { default as useNodes } from "./hooks/useNodes.ts";
export { default as useNode } from "./hooks/useNode.ts";
export { default as useEdges } from "./hooks/useEdges.ts";
export { default as useEdge } from "./hooks/useEdge.ts";
export { default as useViewport } from "./hooks/useViewport.ts";
export { default as useSelection } from "./hooks/useSelection.ts";
export { default as useNodesInitialized } from "./hooks/useNodesInitialized.ts";
export { default as useLayoutStatus } from "./hooks/useLayoutStatus.ts";
export { default as Handle } from "./components/Handle.tsx";
export { default as DefaultNode } from "./components/Nodes/DefaultNode.tsx";
export { default as SourceNode } from "./components/Nodes/SourceNode.tsx";
export { default as TargetNode } from "./components/Nodes/TargetNode.tsx";
export { default as Background } from "./additional-components/Background.tsx";
export { default as Controls } from "./additional-components/Controls.tsx";
export { default as ControlButton } from "./additional-components/ControlButton.tsx";
export { default as MiniMap } from "./additional-components/MiniMap.tsx";
export { default as NodeToolbar } from "./additional-components/NodeToolbar.tsx";
export { default as OverlayPortal } from "./components/OverlayPortal.tsx";
export { default as ViewportPortal } from "./components/ViewportPortal.tsx";
export { useStDagContext } from "./contexts/StDagContext.tsx";
export type { StDagContextValue } from "./contexts/StDagContext.tsx";
export type { StDagProviderProps } from "./components/StDagProvider.tsx";
export type { StDagSnapshot } from "./store/StDagStore.ts";
export type { BackgroundProps } from "./additional-components/Background.tsx";
export type { ControlsProps } from "./additional-components/Controls.tsx";
export type { ControlButtonProps } from "./additional-components/ControlButton.tsx";
export type { MiniMapProps } from "./additional-components/MiniMap.tsx";
export type { OverlayPortalProps } from "./components/OverlayPortal.tsx";
export type { ViewportPortalProps } from "./components/ViewportPortal.tsx";
export type {
  NodeToolbarAlign,
  NodeToolbarPosition,
  NodeToolbarProps,
} from "./additional-components/NodeToolbar.tsx";
export { insertNodeOnEdge, moveNodeToEdge } from "./utils/editing.ts";
export { createStDagLayoutEngine, stDagLayoutEngine } from "./utils/layout/default.ts";

// 校验与几何
export { createPlanarityChecker } from "./utils/planarity.ts";
export { validateStDag } from "./utils/validate.ts";
export { validateOrthogonalLayout } from "./utils/geometry.ts";
export {
  extractCanvasGeometry,
  flattenQuadraticBezier,
  normalizeViewportPoint,
  parseEdgeId,
  parseOrthogonalPath,
} from "./utils/dom.ts";
export type {
  CanvasGeometryOptions,
  ExtractedCanvasGeometry,
  OrthogonalPathParseOptions,
  PathCornerMode,
  RectLike,
} from "./utils/dom.ts";

// 配色工具保留在 utils/color.ts，供自定义节点按需引用，不进入公共 API。

export * from "./types/index.ts";
