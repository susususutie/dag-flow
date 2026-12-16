import {
  useCallback,
  useContext,
  useEffect,
  useId,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from "react";
import type {
  CSSProperties,
  DragEvent as ReactDragEvent,
  PointerEvent as ReactPointerEvent,
} from "react";
import StDagProvider from "../components/StDagProvider.tsx";
import ValidationErrorCard from "../components/ValidationErrorCard.tsx";
import EdgeRenderer from "./EdgeRenderer.tsx";
import NodeRenderer from "./NodeRenderer.tsx";
import { StDagContext, type StDagContextValue } from "../contexts/StDagContext.tsx";
import { StDagStoreContext, useStDagStore } from "../contexts/StDagStoreContext.tsx";
import useLatestRef from "../hooks/useLatestRef.ts";
import type {
  StDagProps,
  StDagEditOutcome,
  StDagEditResult,
  StDagFitViewOptions,
  StDagHandle,
  StDagLayoutSnapshot,
  StDagPositionedNode,
  StDagViewport,
} from "../types/canvas.ts";
import type {
  StDagDimensions,
  StDagLayoutEngine,
  StDagLayoutResult,
  StDagLayoutStatus,
} from "../types/layout.ts";
import type { StDagGraph, StDagNode, StDagValidation } from "../types/st-dag.ts";
import { stDagLayoutEngine } from "../utils/layout/default.ts";
import { createPlanarityChecker } from "../utils/planarity.ts";
import { validateStDag } from "../utils/validate.ts";
import { findEdgeIdAt } from "../utils/edge-hit.ts";
import {
  insertNodeOnEdge as insertNodeOnEdgeEdit,
  moveNodeToEdge as moveNodeToEdgeEdit,
} from "../utils/editing.ts";

const DEFAULT_RANK_GAP = 160;
const DEFAULT_NODE_GAP = 16;
const DEFAULT_NODE_WIDTH = 160;
const DEFAULT_NODE_HEIGHT = 40;
const DEFAULT_MIN_ZOOM = 0.2;
const DEFAULT_MAX_ZOOM = 2;
const DEFAULT_FIT_PADDING = 32;
const WHEEL_ZOOM_SPEED = 0.0015;
const CENTER_ZOOM_STEP = 1.2;
const defaultPlanarityChecker = createPlanarityChecker();

interface ActiveLayout {
  graph: StDagGraph;
  dimensions: Map<string, StDagDimensions>;
  optionsKey: string;
  engine: StDagLayoutEngine;
  result: StDagLayoutResult;
}

interface PanState {
  pointerId: number;
  startX: number;
  startY: number;
  originX: number;
  originY: number;
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function layoutOptionsKey(
  direction: StDagProps["direction"],
  rankGap: number,
  nodeGap: number,
  align: StDagProps["align"],
  justify: StDagProps["justify"],
): string {
  return `${direction ?? "LR"}|${rankGap}|${nodeGap}|${align ?? "center"}|${justify ?? "start"}`;
}

function sameDimensions(
  first: ReadonlyMap<string, StDagDimensions>,
  second: ReadonlyMap<string, StDagDimensions>,
): boolean {
  if (first.size !== second.size) return false;
  for (const [id, size] of first) {
    const other = second.get(id);
    if (!other || other.width !== size.width || other.height !== size.height) return false;
  }
  return true;
}

function withFallbackDimensions(
  nodes: StDagNode[],
  dimensions: ReadonlyMap<string, StDagDimensions>,
): Map<string, StDagDimensions> {
  const next = new Map<string, StDagDimensions>();
  for (const node of nodes) {
    next.set(
      node.id,
      dimensions.get(node.id) ?? {
        width: node.width ?? DEFAULT_NODE_WIDTH,
        height: node.height ?? DEFAULT_NODE_HEIGHT,
      },
    );
  }
  return next;
}

/**
 * 基于 nodes/edges 的 stDAG 画布骨架。
 *
 * 渲染链路：本地图状态 -> validateStDag -> layoutEngine -> 仅渲染 certified 结果。
 * 不依赖旧 store；节点/边的编辑通过 ref 方法走「候选图 -> 校验 -> 布局 -> 提交」事务。
 */
function StDagInner({
  ref,
  nodes,
  edges,
  nodeTypes,
  edgeStates,
  direction = "LR",
  rankGap = DEFAULT_RANK_GAP,
  nodeGap = DEFAULT_NODE_GAP,
  align = "center",
  justify = "start",
  layoutEngine,
  planarity,
  width,
  height,
  minZoom = DEFAULT_MIN_ZOOM,
  maxZoom = DEFAULT_MAX_ZOOM,
  fitView: fitViewOnInit = false,
  children,
  style,
  className,
  onInvalid,
  onLayoutStatus,
  onSelectionChange,
  onGraphChange,
  onExternalDrop,
}: StDagProps) {
  const store = useStDagStore();
  const uid = useId();
  const engine = layoutEngine ?? stDagLayoutEngine;
  const checker = planarity ?? defaultPlanarityChecker;

  const [graph, setGraph] = useState<StDagGraph>(() => ({ nodes, edges }));
  const graphRef = useRef(graph);
  graphRef.current = graph;

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const selectedIdRef = useRef(selectedId);
  selectedIdRef.current = selectedId;

  const [dimensions, setDimensions] = useState<Map<string, StDagDimensions>>(() => new Map());
  const [containerSize, setContainerSize] = useState({ width: 0, height: 0 });
  const [viewport, setViewport] = useState<StDagViewport>({ x: 0, y: 0, zoom: 1 });
  const viewportRef = useRef(viewport);
  viewportRef.current = viewport;

  const [layout, setLayout] = useState<ActiveLayout | null>(null);
  const layoutRef = useRef(layout);
  layoutRef.current = layout;
  const [layoutError, setLayoutError] = useState<StDagLayoutStatus | null>(null);
  const [pending, setPending] = useState(false);
  const layoutRequestRef = useRef(0);

  const [panning, setPanning] = useState(false);
  const [dropTargetEdgeId, setDropTargetEdgeId] = useState<string | null>(null);
  const panStateRef = useRef<PanState | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const didInitialFitRef = useRef(false);

  const canvasSize = useMemo(
    () => ({ width: width ?? containerSize.width, height: height ?? containerSize.height }),
    [containerSize.height, containerSize.width, height, width],
  );

  const onInvalidRef = useLatestRef(onInvalid);
  const onLayoutStatusRef = useLatestRef(onLayoutStatus);
  const onSelectionChangeRef = useLatestRef(onSelectionChange);
  const onGraphChangeRef = useLatestRef(onGraphChange);
  const onExternalDropRef = useLatestRef(onExternalDrop);

  // 仅当外部 arrays 引用变化时覆盖内部图状态，从而同时支持受控与非受控用法。
  const propsGraphRef = useRef({ nodes, edges });
  useEffect(() => {
    const previous = propsGraphRef.current;
    if (previous.nodes === nodes && previous.edges === edges) return;
    propsGraphRef.current = { nodes, edges };
    const next = { nodes, edges };
    graphRef.current = next;
    setGraph(next);
  }, [nodes, edges]);

  useEffect(() => {
    const element = rootRef.current;
    if (!element || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (!entry) return;
      const borderBox = entry.borderBoxSize?.[0];
      const next = {
        width: borderBox ? borderBox.inlineSize : entry.contentRect.width,
        height: borderBox ? borderBox.blockSize : entry.contentRect.height,
      };
      setContainerSize((previous) =>
        previous.width === next.width && previous.height === next.height ? previous : next,
      );
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  const validation = useMemo<StDagValidation>(
    () => validateStDag(graph, { planarity: checker }),
    [checker, graph],
  );

  // 同一个图与同一组诊断只通知一次，避免父级内联回调/检查器导致重复上报。
  const lastInvalidRef = useRef<{ graph: StDagGraph; signature: string } | null>(null);
  useEffect(() => {
    if (validation.ok) {
      lastInvalidRef.current = null;
      return;
    }
    const signature = validation.violations
      .map((violation) => `${violation.code}:${violation.message}`)
      .join("|");
    const last = lastInvalidRef.current;
    if (last && last.graph === graph && last.signature === signature) return;
    lastInvalidRef.current = { graph, signature };
    onInvalidRef.current?.(validation);
  }, [graph, onInvalidRef, validation]);

  const layoutDimensions = useMemo(
    () => withFallbackDimensions(graph.nodes, dimensions),
    [dimensions, graph.nodes],
  );
  const optionsKey = layoutOptionsKey(direction, rankGap, nodeGap, align, justify);

  useEffect(() => {
    if (!validation.ok) {
      layoutRequestRef.current += 1;
      setLayout(null);
      setLayoutError(null);
      setPending(false);
      return;
    }

    const existing = layoutRef.current;
    if (
      existing &&
      existing.graph === graph &&
      existing.engine === engine &&
      existing.optionsKey === optionsKey &&
      sameDimensions(existing.dimensions, layoutDimensions)
    ) {
      setPending(false);
      return;
    }

    const requestId = ++layoutRequestRef.current;
    setPending(true);
    setLayoutError(null);
    let cancelled = false;

    void (async () => {
      try {
        const result = await engine({
          nodes: graph.nodes,
          edges: graph.edges,
          dimensions: layoutDimensions,
          options: { direction, rankGap, nodeGap, align, justify },
        });
        if (cancelled || requestId !== layoutRequestRef.current) return;

        onLayoutStatusRef.current?.(result.status);
        if (result.status.certified) {
          setLayout({
            graph,
            dimensions: layoutDimensions,
            optionsKey,
            engine,
            result,
          });
          setLayoutError(null);
        } else {
          setLayout(null);
          setLayoutError(result.status);
        }
      } catch (error) {
        if (cancelled || requestId !== layoutRequestRef.current) return;
        const reason = error instanceof Error ? error.message : String(error);
        const status: StDagLayoutStatus = {
          certified: false,
          reason: `布局引擎执行失败：${reason}`,
        };
        onLayoutStatusRef.current?.(status);
        setLayout(null);
        setLayoutError(status);
      } finally {
        if (!cancelled && requestId === layoutRequestRef.current) setPending(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [
    align,
    direction,
    graph,
    layoutDimensions,
    engine,
    justify,
    nodeGap,
    onLayoutStatusRef,
    optionsKey,
    rankGap,
    validation,
  ]);

  const certifiedLayout =
    layout && layout.graph === graph && layout.result.status.certified ? layout.result : null;

  const handleMeasure = useCallback((id: string, size: StDagDimensions) => {
    if (!Number.isFinite(size.width) || !Number.isFinite(size.height)) return;
    if (size.width <= 0 || size.height <= 0) return;
    const measured = { width: Math.round(size.width), height: Math.round(size.height) };
    setDimensions((previous) => {
      const existing = previous.get(id);
      if (existing && existing.width === measured.width && existing.height === measured.height) {
        return previous;
      }
      const next = new Map(previous);
      next.set(id, measured);
      return next;
    });
  }, []);

  const handleSelectNode = useCallback(
    (id: string) => {
      if (selectedIdRef.current === id) return;
      selectedIdRef.current = id;
      setSelectedId(id);
      onSelectionChangeRef.current?.(id);
    },
    [onSelectionChangeRef],
  );

  const clearSelection = useCallback(() => {
    if (selectedIdRef.current === null) return;
    selectedIdRef.current = null;
    setSelectedId(null);
    onSelectionChangeRef.current?.(null);
  }, [onSelectionChangeRef]);

  const getPositionedNodes = useCallback((): StDagPositionedNode[] => {
    const positions = layoutRef.current?.result.positions;
    return graphRef.current.nodes.map((node) => ({
      ...node,
      position: positions?.get(node.id) ?? { x: 0, y: 0 },
      selected: selectedIdRef.current === node.id,
    }));
  }, []);

  const fitViewInternal = useCallback(
    (options: StDagFitViewOptions = {}): boolean => {
      const active = layoutRef.current;
      if (!active || !active.result.status.certified) return false;

      const canvasWidth = canvasSize.width;
      const canvasHeight = canvasSize.height;
      if (canvasWidth <= 0 || canvasHeight <= 0) return false;

      let minX = Infinity;
      let minY = Infinity;
      let maxX = -Infinity;
      let maxY = -Infinity;
      for (const node of active.graph.nodes) {
        const position = active.result.positions.get(node.id);
        if (!position) continue;
        const size = active.dimensions.get(node.id) ?? {
          width: node.width ?? DEFAULT_NODE_WIDTH,
          height: node.height ?? DEFAULT_NODE_HEIGHT,
        };
        minX = Math.min(minX, position.x);
        minY = Math.min(minY, position.y);
        maxX = Math.max(maxX, position.x + size.width);
        maxY = Math.max(maxY, position.y + size.height);
      }
      if (!Number.isFinite(minX) || !Number.isFinite(minY)) return false;

      const padding = Math.max(0, options.padding ?? DEFAULT_FIT_PADDING);
      const contentWidth = Math.max(1, maxX - minX);
      const contentHeight = Math.max(1, maxY - minY);
      const zoom = clamp(
        Math.min(
          Math.max(1, canvasWidth - padding * 2) / contentWidth,
          Math.max(1, canvasHeight - padding * 2) / contentHeight,
        ),
        minZoom,
        maxZoom,
      );
      setViewport({
        zoom,
        x: (canvasWidth - contentWidth * zoom) / 2 - minX * zoom,
        y: (canvasHeight - contentHeight * zoom) / 2 - minY * zoom,
      });
      return true;
    },
    [canvasSize.height, canvasSize.width, maxZoom, minZoom],
  );

  const fitView = useCallback(
    (options?: StDagFitViewOptions) => {
      fitViewInternal(options);
    },
    [fitViewInternal],
  );

  const zoomAtCenter = useCallback(
    (factor: number) => {
      const centerX = canvasSize.width / 2;
      const centerY = canvasSize.height / 2;
      setViewport((previous) => {
        const nextZoom = clamp(previous.zoom * factor, minZoom, maxZoom);
        if (nextZoom === previous.zoom) return previous;
        const scale = nextZoom / previous.zoom;
        return {
          zoom: nextZoom,
          x: centerX - (centerX - previous.x) * scale,
          y: centerY - (centerY - previous.y) * scale,
        };
      });
    },
    [canvasSize.height, canvasSize.width, maxZoom, minZoom],
  );

  const zoomIn = useCallback(() => zoomAtCenter(CENTER_ZOOM_STEP), [zoomAtCenter]);
  const zoomOut = useCallback(() => zoomAtCenter(1 / CENTER_ZOOM_STEP), [zoomAtCenter]);

  const getViewport = useCallback(() => viewportRef.current, []);
  const getGraph = useCallback(() => graphRef.current, []);

  const getLayoutSnapshot = useCallback((): StDagLayoutSnapshot | null => {
    const active = layoutRef.current;
    if (!active || active.graph !== graphRef.current || !active.result.status.certified)
      return null;
    return {
      graph: active.graph,
      positions: active.result.positions,
      dimensions: active.dimensions,
    };
  }, []);

  useEffect(() => {
    if (!fitViewOnInit || didInitialFitRef.current || !certifiedLayout) return;
    if (!fitViewInternal()) return;
    didInitialFitRef.current = true;
  }, [certifiedLayout, fitViewInternal, fitViewOnInit]);

  useEffect(() => {
    const element = rootRef.current;
    if (!element) return;

    const handleWheel = (event: WheelEvent) => {
      event.preventDefault();
      const rect = element.getBoundingClientRect();
      const mouseX = event.clientX - rect.left;
      const mouseY = event.clientY - rect.top;
      setViewport((previous) => {
        const nextZoom = clamp(
          previous.zoom * Math.exp(-event.deltaY * WHEEL_ZOOM_SPEED),
          minZoom,
          maxZoom,
        );
        if (nextZoom === previous.zoom) return previous;
        const scale = nextZoom / previous.zoom;
        return {
          zoom: nextZoom,
          x: mouseX - (mouseX - previous.x) * scale,
          y: mouseY - (mouseY - previous.y) * scale,
        };
      });
    };

    element.addEventListener("wheel", handleWheel, { passive: false });
    return () => element.removeEventListener("wheel", handleWheel);
  }, [maxZoom, minZoom]);

  const handlePointerDown = useCallback((event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) return;
    if ((event.target as Element).closest("[data-st-dag-node]")) return;

    panStateRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      originX: viewportRef.current.x,
      originY: viewportRef.current.y,
    };
    setPanning(true);
    if (typeof event.currentTarget.setPointerCapture === "function") {
      event.currentTarget.setPointerCapture(event.pointerId);
    }
  }, []);

  const handlePointerMove = useCallback((event: ReactPointerEvent<HTMLDivElement>) => {
    const pan = panStateRef.current;
    if (!pan || pan.pointerId !== event.pointerId) return;
    setViewport((previous) => ({
      ...previous,
      x: pan.originX + event.clientX - pan.startX,
      y: pan.originY + event.clientY - pan.startY,
    }));
  }, []);

  const handlePointerEnd = useCallback((event: ReactPointerEvent<HTMLDivElement>) => {
    const pan = panStateRef.current;
    if (!pan || pan.pointerId !== event.pointerId) return;
    panStateRef.current = null;
    setPanning(false);
    if (
      typeof event.currentTarget.hasPointerCapture === "function" &&
      event.currentTarget.hasPointerCapture(event.pointerId)
    ) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
  }, []);

  const performEdit = useCallback(
    async (outcome: StDagEditOutcome): Promise<StDagEditResult> => {
      if (!outcome.ok) {
        return { ok: false, code: outcome.code, reason: outcome.message };
      }

      const startGraph = graphRef.current;
      const candidate: StDagGraph = { nodes: outcome.nodes, edges: outcome.edges };
      const candidateValidation = validateStDag(candidate, { planarity: checker });
      if (!candidateValidation.ok) {
        onInvalidRef.current?.(candidateValidation);
        return {
          ok: false,
          code: "invalid-graph",
          reason: "编辑后的图未通过 stDAG 校验",
          validation: candidateValidation,
        };
      }

      try {
        const candidateDimensions = withFallbackDimensions(candidate.nodes, layoutDimensions);
        const result = await engine({
          nodes: candidate.nodes,
          edges: candidate.edges,
          dimensions: candidateDimensions,
          options: { direction, rankGap, nodeGap, align, justify },
        });

        if (graphRef.current !== startGraph) {
          return { ok: false, code: "graph-changed", reason: "图在布局期间发生变化，编辑已取消" };
        }
        if (!result.status.certified) {
          onLayoutStatusRef.current?.(result.status);
          return {
            ok: false,
            code: "layout-failed",
            reason: result.status.reason ?? "布局结果未通过几何认证",
            validation: candidateValidation,
            layoutStatus: result.status,
          };
        }

        const nextGraph = candidate;
        graphRef.current = nextGraph;
        setGraph(nextGraph);
        setLayout({
          graph: nextGraph,
          dimensions: candidateDimensions,
          optionsKey,
          engine,
          result,
        });
        setLayoutError(null);
        setPending(false);
        onLayoutStatusRef.current?.(result.status);
        onGraphChangeRef.current?.(nextGraph);
        return { ok: true, graph: nextGraph };
      } catch (error) {
        const reason = error instanceof Error ? error.message : String(error);
        const status: StDagLayoutStatus = {
          certified: false,
          reason: `布局引擎执行失败：${reason}`,
        };
        onLayoutStatusRef.current?.(status);
        return {
          ok: false,
          code: "layout-failed",
          reason: status.reason ?? reason,
          validation: candidateValidation,
          layoutStatus: status,
        };
      }
    },
    [
      align,
      direction,
      engine,
      checker,
      layoutDimensions,
      justify,
      nodeGap,
      onGraphChangeRef,
      onInvalidRef,
      onLayoutStatusRef,
      optionsKey,
      rankGap,
    ],
  );

  const handleDragOver = useCallback(
    (event: ReactDragEvent<HTMLDivElement>) => {
      event.preventDefault();
      const edgeId = onExternalDropRef.current ? findEdgeIdAt(event.target) : null;
      setDropTargetEdgeId((current) => (current === edgeId ? current : edgeId));
      if (event.dataTransfer) {
        event.dataTransfer.dropEffect = edgeId ? "copy" : "none";
      }
    },
    [onExternalDropRef],
  );

  const handleDragLeave = useCallback((event: ReactDragEvent<HTMLDivElement>) => {
    const nextTarget = event.relatedTarget;
    if (nextTarget instanceof Node && event.currentTarget.contains(nextTarget)) return;
    setDropTargetEdgeId(null);
  }, []);

  const handleDrop = useCallback(
    (event: ReactDragEvent<HTMLDivElement>) => {
      event.preventDefault();
      setDropTargetEdgeId(null);

      const handler = onExternalDropRef.current;
      if (!handler) return;
      const edgeId = findEdgeIdAt(event.target);
      if (!edgeId) return;

      const { dataTransfer } = event;
      let dropped: StDagNode | null | Promise<StDagNode | null>;
      try {
        // 在 drop 事件同步阶段调用，保证 dataTransfer 仍然有效。
        dropped = handler({ edgeId, dataTransfer, event: event.nativeEvent });
      } catch {
        return;
      }

      void (async () => {
        try {
          const node = await dropped;
          if (!node) return;
          const current = graphRef.current;
          await performEdit(insertNodeOnEdgeEdit(current.nodes, current.edges, edgeId, node));
        } catch {
          // 外部回调失败时不改图；performEdit 已处理校验/布局失败与回滚。
        }
      })();
    },
    [onExternalDropRef, performEdit],
  );

  const handle = useMemo<StDagHandle>(
    () => ({
      fitView,
      zoomIn,
      zoomOut,
      getViewport,
      getGraph,
      getNodes: getPositionedNodes,
      getNode: (id) => getPositionedNodes().find((node) => node.id === id),
      getEdges: () => graphRef.current.edges,
      getEdge: (id) =>
        graphRef.current.edges.find((edge) => (edge.id ?? `${edge.source}->${edge.target}`) === id),
      selectNode: (id) => {
        const node = graphRef.current.nodes.find((item) => item.id === id);
        if (!node || node.interactive === false) return false;
        handleSelectNode(id);
        return true;
      },
      clearSelection,
      getLayoutStatus: () => layoutRef.current?.result.status ?? null,
      getLayoutSnapshot,
      insertNodeOnEdge: (edgeId, node) => {
        const current = graphRef.current;
        return performEdit(insertNodeOnEdgeEdit(current.nodes, current.edges, edgeId, node));
      },
      moveNodeToEdge: (nodeId, edgeId) => {
        const current = graphRef.current;
        return performEdit(moveNodeToEdgeEdit(current.nodes, current.edges, nodeId, edgeId));
      },
    }),
    [
      clearSelection,
      fitView,
      getGraph,
      getLayoutSnapshot,
      getPositionedNodes,
      getViewport,
      handleSelectNode,
      performEdit,
      zoomIn,
      zoomOut,
    ],
  );

  useImperativeHandle(ref, () => handle, [handle]);

  useEffect(() => {
    store.setInstance(handle);
    return () => store.setInstance(null);
  }, [handle, store]);

  useEffect(() => {
    store.update({
      nodes: getPositionedNodes(),
      edges: graph.edges,
      selectedNodeId: selectedId,
      viewport,
      layoutStatus: layout?.result.status ?? layoutError,
      nodesInitialized:
        graph.nodes.length > 0 &&
        graph.nodes.every(
          (node) =>
            dimensions.has(node.id) || (node.width !== undefined && node.height !== undefined),
        ),
    });
  }, [dimensions, getPositionedNodes, graph, layout, layoutError, selectedId, store, viewport]);

  const contextValue: StDagContextValue = {
    uid,
    viewport,
    canvasSize,
    minZoom,
    maxZoom,
    selectedNodeId: selectedId,
    direction,
    setViewport,
    fitView,
    zoomIn,
    zoomOut,
    getViewport,
    getGraph,
    getLayoutSnapshot,
  };

  const rootClassName = className ? `st-dag ${className}` : "st-dag";
  const rootStyle: CSSProperties = { width, height, ...style };

  return (
    <StDagContext.Provider value={contextValue}>
      <div
        ref={rootRef}
        id={uid}
        className={rootClassName}
        style={rootStyle}
        data-testid="st-dag"
        data-panning={panning ? "true" : "false"}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerEnd}
        onPointerCancel={handlePointerEnd}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        onClick={clearSelection}
      >
        {!validation.ok ? (
          <ValidationErrorCard validation={validation} />
        ) : (
          <>
            <div
              className="st-dag__viewport"
              style={{
                transform: `translate(${viewport.x}px, ${viewport.y}px) scale(${viewport.zoom})`,
              }}
            >
              {certifiedLayout && (
                <EdgeRenderer
                  edges={graph.edges}
                  routes={certifiedLayout.routes}
                  edgeStates={edgeStates}
                  structuralRoutes={certifiedLayout.structuralRoutes}
                  dropTargetEdgeId={dropTargetEdgeId}
                />
              )}
              <NodeRenderer
                nodes={graph.nodes}
                positions={certifiedLayout?.positions}
                nodeTypes={nodeTypes}
                selectedId={selectedId}
                onSelect={handleSelectNode}
                onMeasure={handleMeasure}
              />
              <div className="st-dag__viewport-portal" data-st-dag-viewport-portal />
            </div>
            {layoutError && (
              <div className="st-dag__error" role="alert" data-testid="st-dag-layout-error">
                <div className="st-dag__error-title">布局未通过认证</div>
                <p>{layoutError.reason ?? "布局引擎未提供原因"}</p>
              </div>
            )}
            {!certifiedLayout && !layoutError && pending && (
              <div className="st-dag__status" role="status" data-testid="st-dag-pending">
                正在布局…
              </div>
            )}
          </>
        )}
        {children}
        <div className="st-dag__overlay">
          <div className="st-dag__overlay-portal" data-st-dag-overlay-portal />
        </div>
      </div>
    </StDagContext.Provider>
  );
}

/** 公共入口：无外层 Provider 时自动创建内部 Provider，支持 hooks 在 children 中使用。 */
function StDag(props: StDagProps) {
  const store = useContext(StDagStoreContext);
  if (store) return <StDagInner {...props} />;
  return (
    <StDagProvider>
      <StDagInner {...props} />
    </StDagProvider>
  );
}

export default StDag;
