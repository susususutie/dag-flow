import useStDagSnapshot from "./useStDagSnapshot.ts";
import type { StDagPositionedNode } from "../types/index.ts";

export default function useNodes(): StDagPositionedNode[] {
  return useStDagSnapshot().nodes;
}
