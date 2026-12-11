import { useStDagStore } from "../contexts/StDagStoreContext.tsx";
import type { StDagHandle } from "../types/index.ts";

export default function useStDag(): StDagHandle {
  return useStDagStore().getFacade();
}
