import type { XYPosition } from "./general.ts";
import type {
  OrthogonalMetrics,
  OrthogonalPort,
  OrthogonalValidationResult,
  StDagDirection,
  StDagEdge,
  StDagNode,
} from "./st-dag.ts";

export interface StDagDimensions {
  width: number;
  height: number;
}

export type StDagAlign = "start" | "center" | "end";

/** 主轴（并行分支落位）对齐；space-between 只拉伸多节点分支的内部间距 */
export type StDagJustify = StDagAlign | "space-between";

export interface StDagLayoutOptions {
  direction: StDagDirection;
  rankGap: number;
  nodeGap: number;
  /** 交叉轴（主干）对齐，类比 flexbox 的 align-items；默认 center */
  align: StDagAlign;
  /** 主轴（并行分支落位）对齐，类比 flexbox 的 justify-content；默认 start */
  justify?: StDagJustify;
}

export interface StDagLayoutInput {
  nodes: StDagNode[];
  edges: StDagEdge[];
  dimensions: Map<string, StDagDimensions>;
  options: StDagLayoutOptions;
}

export interface StDagLayoutStatus {
  /** 是否通过最终几何验收；未验证时必须为 false */
  certified: boolean;
  validation?: OrthogonalValidationResult;
  reason?: string;
}

export interface StDagLayoutPorts {
  source: OrthogonalPort;
  target: OrthogonalPort;
}

export interface StDagLayoutResult {
  positions: Map<string, XYPosition>;
  /** 逻辑边 id -> 正交路由折点 */
  routes: Map<string, XYPosition[]>;
  /** 逻辑边 id -> 实际端口；供最终几何验收与自定义渲染使用 */
  ports?: Record<string, StDagLayoutPorts>;
  /** 不属于任何逻辑边的可见结构段（共享分叉/汇合） */
  structuralRoutes?: XYPosition[][];
  metrics?: OrthogonalMetrics;
  status: StDagLayoutStatus;
}

export type StDagSyncLayoutEngine = (input: StDagLayoutInput) => StDagLayoutResult;

export type StDagLayoutEngine = (
  input: StDagLayoutInput,
) => StDagLayoutResult | Promise<StDagLayoutResult>;
