import useStDagSnapshot from "./useStDagSnapshot.ts";
import type { StDagViewport } from "../types/index.ts";

export default function useViewport(): StDagViewport {
  return useStDagSnapshot().viewport;
}
