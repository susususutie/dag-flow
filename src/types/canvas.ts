import type { ComponentType, CSSProperties, ReactNode, Ref } from "react";
import type { XYPosition } from "./general.ts";
import type {
  StDagAlign,
  StDagDimensions,
  StDagJustify,
  StDagLayoutEngine,
  StDagLayoutStatus,
} from "./layout.ts";
import type {
  PlanarityChecker,
  StDagDirection,
  StDagEdge,
  StDagGraph,
  StDagNode,
  StDagValidation,
} from "./st-dag.ts";

/** Handle 沿所在边的交叉轴位置：数字为 px，百分比/关键字相对边起点 */
export type HandleOffset = number | `${number}%` | "start" | "center" | "end";

/** Handle 组件参数：边由画布 direction + type 决定，offset 仅调节交叉轴位置 */
export interface HandleProps {
  id?: string;
  type: "source" | "target";
  /** 沿所在边的交叉轴偏移（锚点居中对齐）；默认 center */
  offset?: HandleOffset;
  className?: string;
  style?: CSSProperties;
}

/** 自定义节点组件收到的 props */
export interface StDagNodeProps<T = Record<string, unknown>> {
  id: string;
  type?: string;
  data: T;
  selected: boolean;
}

export type StDagNodeTypes = Record<string, ComponentType<StDagNodeProps>>;

/** 逻辑边 id -> 状态名（success/error/warning/processing/primary 或自定义） */
export type StDagEdgeStates = Record<string, string>;

export interface StDagViewport {
  x: number;
  y: number;
  zoom: number;
}

/** 供 hooks 读取的已定位节点：position 与 selected 由画布同步 */
export interface StDagPositionedNode extends StDagNode {
  position: XYPosition;
  selected: boolean;
}

/** 附加组件的停靠位置；none 表示交由外部容器定位 */
export type StDagPanelPosition = "top-left" | "top-right" | "bottom-left" | "bottom-right" | "none";

/** 当前认证布局的只读快照，供 MiniMap 等附加组件读取 */
export interface StDagLayoutSnapshot {
  graph: StDagGraph;
  positions: ReadonlyMap<string, XYPosition>;
  dimensions: ReadonlyMap<string, StDagDimensions>;
}

export interface StDagFitViewOptions {
  padding?: number;
}

/** 外部拖入节点时传给 onExternalDrop 的上下文 */
export interface StDagExternalDropParams {
  /** 命中的逻辑边 id；由事件目标的 [data-edge-id] 祖先推导 */
  edgeId: string;
  dataTransfer: DataTransfer;
  event: DragEvent;
}

/**
 * 画布公开 props。
 *
 * nodes/edges 引用变化会覆盖画布内部的编辑结果（受控用法）；引用保持不变时，
 * 编辑只更新画布内部状态（非受控用法），并通过 onGraphChange 通知外部。
 */
export interface StDagProps {
  nodes: StDagNode[];
  edges: StDagEdge[];
  nodeTypes?: StDagNodeTypes;
  /** 逻辑边 id -> 状态名；通过 data-edge-state 暴露给 CSS */
  edgeStates?: StDagEdgeStates;
  direction?: StDagDirection;
  /** 主轴相邻层的最小间距 */
  rankGap?: number;
  /** 节点框之间的最小间距 */
  nodeGap?: number;
  /** 交叉轴（主干）对齐，类比 flexbox 的 align-items；默认 center */
  align?: StDagAlign;
  /** 主轴（并行分支落位）对齐，类比 flexbox 的 justify-content；默认 start */
  justify?: StDagJustify;
  /** 缺省使用内置 stDAG 正交布局引擎 */
  layoutEngine?: StDagLayoutEngine;
  /** 缺省使用内置平面性检查器 */
  planarity?: PlanarityChecker;
  /** 画布宽度；缺省时由 ResizeObserver 测量容器 */
  width?: number;
  /** 画布高度；缺省时由 ResizeObserver 测量容器 */
  height?: number;
  minZoom?: number;
  maxZoom?: number;
  /** 首次拿到认证布局后自动 fitView */
  fitView?: boolean;
  /** 附加组件（Background/Controls/MiniMap/NodeToolbar 等），以子节点形式渲染 */
  children?: ReactNode;
  style?: CSSProperties;
  className?: string;
  onInvalid?: (validation: StDagValidation) => void;
  onLayoutStatus?: (status: StDagLayoutStatus) => void;
  onSelectionChange?: (nodeId: string | null) => void;
  onGraphChange?: (graph: StDagGraph) => void;
  /** 外部拖入节点；返回 null 取消，返回节点后走插入边事务（校验/布局/回滚） */
  onExternalDrop?: (
    params: StDagExternalDropParams,
  ) => StDagNode | null | Promise<StDagNode | null>;
  ref?: Ref<StDagHandle>;
}

export type StDagEditFailureCode =
  | "node-not-found"
  | "edge-not-found"
  | "duplicate-node-id"
  | "self-loop"
  | "duplicate-edge"
  | "not-chain-node"
  | "incident-edge";

export interface StDagEditSuccess {
  ok: true;
  nodes: StDagNode[];
  edges: StDagEdge[];
}

export interface StDagEditFailure {
  ok: false;
  code: StDagEditFailureCode;
  message: string;
}

/** 纯编辑函数的结果；不执行布局 */
export type StDagEditOutcome = StDagEditSuccess | StDagEditFailure;

export type StDagEditResultCode =
  | StDagEditFailureCode
  | "planarity-unavailable"
  | "invalid-graph"
  | "layout-failed"
  | "graph-changed";

/** 画布编辑事务结果；失败时原图保持不变 */
export type StDagEditResult =
  | { ok: true; graph: StDagGraph }
  | {
      ok: false;
      code: StDagEditResultCode;
      reason: string;
      validation?: StDagValidation;
      layoutStatus?: StDagLayoutStatus;
    };

export interface StDagHandle {
  fitView: (options?: StDagFitViewOptions) => void;
  /** 围绕画布中心放大 */
  zoomIn: () => void;
  /** 围绕画布中心缩小 */
  zoomOut: () => void;
  getViewport: () => StDagViewport;
  getGraph: () => StDagGraph;
  getNodes: () => StDagPositionedNode[];
  getNode: (id: string) => StDagPositionedNode | undefined;
  getEdges: () => StDagEdge[];
  getEdge: (id: string) => StDagEdge | undefined;
  selectNode: (id: string) => boolean;
  clearSelection: () => void;
  getLayoutStatus: () => StDagLayoutStatus | null;
  /** 当前认证布局的 graph、positions、dimensions；未认证时返回 null */
  getLayoutSnapshot: () => StDagLayoutSnapshot | null;
  /** 将节点插入到指定边；候选图校验或布局失败时回滚 */
  insertNodeOnEdge: (edgeId: string, node: StDagNode) => Promise<StDagEditResult>;
  /** 将链式节点移动到指定边；候选图校验或布局失败时回滚 */
  moveNodeToEdge: (nodeId: string, edgeId: string) => Promise<StDagEditResult>;
}
