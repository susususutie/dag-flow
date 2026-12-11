import useNodes from "./useNodes.ts";
import type { StDagPositionedNode } from "../types/index.ts";

export default function useNode(id: string): StDagPositionedNode | undefined {
  return useNodes().find((node) => node.id === id);
}
