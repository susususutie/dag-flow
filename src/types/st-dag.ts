import type { XYPosition } from "./general.ts";

/** 画布主方向：同时约束布局主轴、端口方向和方向单调性 */
export type StDagDirection = "LR" | "RL" | "TB" | "BT";

/** 正交端口所在边 */
export type OrthogonalSide = "left" | "right" | "top" | "bottom";

/** stDAG 节点：尺寸可由布局输入提供，也可由渲染层测量 */
export interface StDagNode<T = Record<string, unknown>> {
  id: string;
  type?: string;
  data?: T;
  width?: number;
  height?: number;
  /** 默认 true；为 false 时不参与点击、键盘焦点和程序化选择，可用于不可见连接点 */
  interactive?: boolean;
}

/** stDAG 边：默认 id 为 source->target */
export interface StDagEdge<T = Record<string, unknown>> {
  id?: string;
  source: string;
  target: string;
  data?: T;
}

export interface StDagGraph {
  nodes: StDagNode[];
  edges: StDagEdge[];
}

export type GraphValidationCode =
  | "empty-graph"
  | "invalid-node-id"
  | "duplicate-node-id"
  | "invalid-edge-id"
  | "duplicate-edge-id"
  | "missing-endpoint"
  | "self-loop"
  | "parallel-edge"
  | "cycle"
  | "no-source"
  | "no-sink"
  | "multiple-sources"
  | "multiple-sinks"
  | "planarity-unavailable"
  | "non-planar"
  | "not-st-planar"
  | "not-layout-compatible";

export interface GraphViolation {
  code: GraphValidationCode;
  message: string;
  nodeIds?: string[];
  edgeIds?: string[];
}

export interface PlanarityResult {
  planar: boolean;
  /** K5/K3,3 子图、违规边集等诊断信息 */
  witness?: unknown;
}

/** 平面性检查器；实现可以替换，但 validation 契约不随之改变 */
export interface PlanarityChecker {
  test(vertices: string[], edges: Array<{ source: string; target: string }>): PlanarityResult;
}

export interface StDagValidationOptions {
  /** 未提供时使用内置检查器；测试可注入 fake */
  planarity?: PlanarityChecker;
  /** 默认拒绝重复边 */
  allowParallelEdges?: boolean;
}

export interface StDagValidation {
  ok: boolean;
  source?: string;
  sink?: string;
  planar?: boolean;
  stPlanar?: boolean;
  layoutCompatible?: boolean;
  violations: GraphViolation[];
  witness?: unknown;
}

// ---------- 最终渲染几何校验 ----------

export interface OrthogonalBox {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface OrthogonalPort {
  point: XYPosition;
  side: OrthogonalSide;
}

export interface OrthogonalEdge {
  id: string;
  source: string;
  target: string;
}

export interface OrthogonalRoute {
  id: string;
  points: XYPosition[];
}

export type OrthogonalViolationKind =
  | "invalid-box"
  | "duplicate-box-id"
  | "duplicate-route-id"
  | "missing-route"
  | "extra-route"
  | "invalid-route"
  | "non-orthogonal"
  | "bad-port"
  | "bad-port-direction"
  | "backward-edge"
  | "crossing"
  | "overlap"
  | "tjunction"
  | "touching"
  | "self-intersection"
  | "edge-through-node"
  | "node-overlap"
  | "node-gap"
  | "edge-gap"
  | "node-edge-gap"
  | "corner-clearance";

export interface OrthogonalViolation {
  kind: OrthogonalViolationKind;
  message: string;
  edgeIds?: string[];
  nodeIds?: string[];
  point?: XYPosition;
  actual?: number;
  expected?: number;
}

export interface OrthogonalMetrics {
  crossings: number;
  overlaps: number;
  tjunctions: number;
  bends: number;
  minNodeGap: number | null;
  minEdgeGap: number | null;
  minNodeEdgeGap: number | null;
}

export interface OrthogonalValidationOptions {
  direction?: StDagDirection;
  /** 节点框之间的最小间距 */
  nodeGap?: number;
  /** 非相邻边中心线之间的额外间距 */
  edgeGap?: number;
  /** 边与节点框之间的额外间距 */
  nodeEdgeGap?: number;
  strokeWidth?: number;
  cornerRadius?: number;
  epsilon?: number;
  /** 覆盖默认端口推导；用于引擎自定义端口 */
  ports?: Record<string, { source: OrthogonalPort; target: OrthogonalPort }>;
  /** 共线重叠是否作为 violation；默认只统计 metrics.overlaps */
  forbidOverlaps?: boolean;
  /** T 型接触是否作为 violation；默认是；共享分叉可关闭 */
  forbidTjunctions?: boolean;
  /** 非共享端点接触是否作为 violation；默认是；共享分叉可关闭 */
  forbidTouching?: boolean;
  /** 是否接受不对应逻辑边的额外路由（结构段等）；默认拒绝 */
  allowExtraRoutes?: boolean;
  /** 是否检查端口端点/首尾朝向/主轴回退；默认检查 */
  checkPorts?: boolean;
  /** 是否检查端口首尾段朝向；默认检查 */
  checkPortDirection?: boolean;
  /** 是否禁止主轴方向回退；默认禁止 */
  strictDirection?: boolean;
  /** 是否检查额外路由（结构段）与节点的接触；默认检查 */
  checkExtraRouteNodes?: boolean;
  /** 是否检查折点圆角区域的净空；默认检查 */
  checkCornerClearance?: boolean;
}

export interface OrthogonalValidationResult {
  ok: boolean;
  violations: OrthogonalViolation[];
  metrics: OrthogonalMetrics;
}
