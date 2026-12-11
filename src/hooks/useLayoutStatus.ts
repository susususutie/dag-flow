import useStDagSnapshot from "./useStDagSnapshot.ts";
import type { StDagLayoutStatus } from "../types/index.ts";

export default function useLayoutStatus(): StDagLayoutStatus | null {
  return useStDagSnapshot().layoutStatus;
}
