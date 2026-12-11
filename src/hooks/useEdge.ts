import useEdges from "./useEdges.ts";
import type { StDagEdge } from "../types/index.ts";

export default function useEdge(id: string): StDagEdge | undefined {
  return useEdges().find((edge) => (edge.id ?? `${edge.source}->${edge.target}`) === id);
}
