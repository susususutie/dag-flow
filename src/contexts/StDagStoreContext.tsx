import { createContext, useContext } from "react";
import type StDagStore from "../store/StDagStore.ts";

export const StDagStoreContext = createContext<StDagStore | null>(null);

export function useStDagStore(): StDagStore {
  const store = useContext(StDagStoreContext);
  if (!store) {
    throw new Error("st-dag hooks 必须在 <StDagProvider> 或 <StDag> 内部使用");
  }
  return store;
}
