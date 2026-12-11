import type { ReactNode } from "react";
import { StDagContext, type StDagContextValue } from "../../contexts/StDagContext.tsx";

export function makeContextValue(overrides: Partial<StDagContextValue> = {}): StDagContextValue {
  return {
    uid: "st-dag-test",
    viewport: { x: 0, y: 0, zoom: 1 },
    canvasSize: { width: 800, height: 400 },
    minZoom: 0.2,
    maxZoom: 2,
    selectedNodeId: null,
    direction: "LR",
    setViewport: () => {},
    fitView: () => {},
    zoomIn: () => {},
    zoomOut: () => {},
    getViewport: () => ({ x: 0, y: 0, zoom: 1 }),
    getGraph: () => ({ nodes: [], edges: [] }),
    getLayoutSnapshot: () => null,
    ...overrides,
  };
}

export function withContext(value: StDagContextValue, children: ReactNode) {
  return <StDagContext.Provider value={value}>{children}</StDagContext.Provider>;
}
