import useStDagSnapshot from "./useStDagSnapshot.ts";

export default function useNodesInitialized(): boolean {
  return useStDagSnapshot().nodesInitialized;
}
