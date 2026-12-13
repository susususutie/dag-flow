import { useState } from "react";
import type { PointerEvent as ReactPointerEvent } from "react";
import EdgeWrapper from "../components/EdgeWrapper.tsx";
import type { StDagEdge } from "../types/st-dag.ts";
import type { XYPosition } from "../types/general.ts";
import { findEdgeIdAt } from "../utils/edge-hit.ts";
import { orderEdgesForPaint } from "../utils/edge-order.ts";
import { getEdgeId } from "../utils/editing.ts";
import { getRoundedPath } from "../utils/paths.ts";

interface EdgeRendererProps {
  edges: StDagEdge[];
  routes: ReadonlyMap<string, XYPosition[]>;
  edgeStates?: Record<string, string>;
  structuralRoutes?: XYPosition[][];
  dropTargetEdgeId: string | null;
}

interface RenderableEdge {
  id: string;
  edge: StDagEdge;
  points: XYPosition[];
}

/** 边渲染器：结构段 + 按绘制顺序排列的每条逻辑边。 */
export default function EdgeRenderer({
  edges,
  routes,
  edgeStates,
  structuralRoutes,
  dropTargetEdgeId,
}: EdgeRendererProps) {
  const [hoveredId, setHoveredId] = useState<string | null>(null);

  const renderable = edges.flatMap((edge): RenderableEdge[] => {
    const id = getEdgeId(edge);
    const points = routes.get(id);
    return points && points.length >= 2 ? [{ id, edge, points }] : [];
  });
  const ordered = orderEdgesForPaint(renderable, hoveredId);

  const handlePointerOver = (event: ReactPointerEvent<SVGSVGElement>) => {
    setHoveredId(findEdgeIdAt(event.target));
  };

  const handlePointerOut = (event: ReactPointerEvent<SVGSVGElement>) => {
    setHoveredId(findEdgeIdAt(event.relatedTarget));
  };

  return (
    <svg
      className="st-dag__edges"
      aria-hidden="true"
      onPointerOver={handlePointerOver}
      onPointerOut={handlePointerOut}
    >
      {structuralRoutes?.map((points, index) => (
        <path
          key={`structural-${index}`}
          className="st-dag__edge-path"
          d={getRoundedPath(points)}
        />
      ))}
      {ordered.map(({ id, edge, points }) => (
        <EdgeWrapper
          key={id}
          id={id}
          edge={edge}
          points={points}
          state={edgeStates?.[id] ?? "default"}
          dropTarget={dropTargetEdgeId === id}
        />
      ))}
    </svg>
  );
}
