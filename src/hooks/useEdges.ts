import useStDagSnapshot from "./useStDagSnapshot.ts";
import type { StDagEdge } from "../types/index.ts";

export default function useEdges(): StDagEdge[] {
  return useStDagSnapshot().edges;
}
