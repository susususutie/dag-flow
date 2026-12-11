import EdgeWrapper from "../components/EdgeWrapper.tsx";
import type { StDagEdge } from "../types/st-dag.ts";
import type { XYPosition } from "../types/general.ts";
import { getRoundedPath } from "../utils/paths.ts";

interface EdgeRendererProps {
  edges: StDagEdge[];
  routes: ReadonlyMap<string, XYPosition[]>;
  edgeStates?: Record<string, string>;
  structuralRoutes?: XYPosition[][];
  dropTargetEdgeId: string | null;
}

function edgeIdOf(edge: StDagEdge): string {
  return edge.id ?? `${edge.source}->${edge.target}`;
}

/** 边渲染器：结构段 + 每条逻辑边的 EdgeWrapper。 */
export default function EdgeRenderer({
  edges,
  routes,
  edgeStates,
  structuralRoutes,
  dropTargetEdgeId,
}: EdgeRendererProps) {
  return (
    <svg className="st-dag__edges" aria-hidden="true">
      {structuralRoutes?.map((points, index) => (
        <path
          key={`structural-${index}`}
          className="st-dag__edge-path"
          d={getRoundedPath(points)}
        />
      ))}
      {edges.map((edge) => {
        const id = edgeIdOf(edge);
        const points = routes.get(id);
        if (!points || points.length < 2) return null;
        return (
          <EdgeWrapper
            key={id}
            id={id}
            edge={edge}
            points={points}
            state={edgeStates?.[id] ?? "default"}
            dropTarget={dropTargetEdgeId === id}
          />
        );
      })}
    </svg>
  );
}
