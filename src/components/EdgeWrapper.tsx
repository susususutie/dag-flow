import type { StDagEdge } from "../types/st-dag.ts";
import type { XYPosition } from "../types/general.ts";
import { getRoundedPath } from "../utils/paths.ts";

export interface EdgeWrapperProps {
  id: string;
  edge: StDagEdge;
  points: XYPosition[];
  state: string;
  dropTarget: boolean;
}

/** 单条边：可见路径 + 透明加宽命中区。 */
export default function EdgeWrapper({ id, edge, points, state, dropTarget }: EdgeWrapperProps) {
  const path = getRoundedPath(points);
  return (
    <g
      className="st-dag__edge"
      data-edge-id={id}
      data-edge-source={edge.source}
      data-edge-target={edge.target}
      data-edge-state={state}
      data-drop-target={dropTarget ? "true" : undefined}
    >
      <path className="st-dag__edge-path" d={path} />
      <path className="st-dag__edge-interaction" d={path} />
    </g>
  );
}
