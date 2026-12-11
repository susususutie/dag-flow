import type {
  StDagEdge,
  StDagHandle,
  StDagLayoutStatus,
  StDagPositionedNode,
  StDagViewport,
} from "../types/index.ts";

export interface StDagSnapshot {
  nodes: StDagPositionedNode[];
  edges: StDagEdge[];
  selectedNodeId: string | null;
  viewport: StDagViewport;
  layoutStatus: StDagLayoutStatus | null;
  nodesInitialized: boolean;
}

const EMPTY_SNAPSHOT: StDagSnapshot = {
  nodes: [],
  edges: [],
  selectedNodeId: null,
  viewport: { x: 0, y: 0, zoom: 1 },
  layoutStatus: null,
  nodesInitialized: false,
};

/** Provider 外部可订阅的画布快照；内部实例方法通过 facade 暴露。 */
export default class StDagStore {
  private snapshot: StDagSnapshot = EMPTY_SNAPSHOT;
  private listeners = new Set<() => void>();
  private instance: StDagHandle | null = null;
  private readonly facade: StDagHandle;

  constructor() {
    const requireInstance = (): StDagHandle => {
      if (!this.instance) throw new Error("StDag 尚未挂载，实例方法不可用");
      return this.instance;
    };
    this.facade = {
      fitView: (options) => requireInstance().fitView(options),
      zoomIn: () => requireInstance().zoomIn(),
      zoomOut: () => requireInstance().zoomOut(),
      getViewport: () => requireInstance().getViewport(),
      getGraph: () => requireInstance().getGraph(),
      getNodes: () => requireInstance().getNodes(),
      getNode: (id) => requireInstance().getNode(id),
      getEdges: () => requireInstance().getEdges(),
      getEdge: (id) => requireInstance().getEdge(id),
      selectNode: (id) => requireInstance().selectNode(id),
      clearSelection: () => requireInstance().clearSelection(),
      getLayoutStatus: () => requireInstance().getLayoutStatus(),
      getLayoutSnapshot: () => requireInstance().getLayoutSnapshot(),
      insertNodeOnEdge: (edgeId, node) => requireInstance().insertNodeOnEdge(edgeId, node),
      moveNodeToEdge: (nodeId, edgeId) => requireInstance().moveNodeToEdge(nodeId, edgeId),
    };
  }

  getSnapshot = (): StDagSnapshot => this.snapshot;

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  getFacade = (): StDagHandle => this.facade;

  setInstance = (instance: StDagHandle | null): void => {
    this.instance = instance;
  };

  update = (patch: Partial<StDagSnapshot>): void => {
    const next = { ...this.snapshot, ...patch };
    const changed = (Object.keys(next) as Array<keyof StDagSnapshot>).some(
      (key) => next[key] !== this.snapshot[key],
    );
    if (!changed) return;
    this.snapshot = next;
    this.listeners.forEach((listener) => listener());
  };
}
