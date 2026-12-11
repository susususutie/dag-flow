import useNodes from "./useNodes.ts";
import type { StDagPositionedNode } from "../types/index.ts";

export default function useSelection(): StDagPositionedNode | null {
  return useNodes().find((node) => node.selected) ?? null;
}
