import { useState } from "react";
import type { ReactNode } from "react";
import { StDagStoreContext } from "../contexts/StDagStoreContext.tsx";
import StDagStore from "../store/StDagStore.ts";

export interface StDagProviderProps {
  children?: ReactNode;
}

/**
 * 画布状态 Provider。
 *
 * 不传 props 也成立：内部 <StDag> 会把图、选中、视口和布局状态同步到 store，
 * 兄弟组件可通过 useNodes/useEdges/useStDag 等 hooks 读取。
 */
export default function StDagProvider({ children }: StDagProviderProps) {
  const [store] = useState(() => new StDagStore());
  return <StDagStoreContext.Provider value={store}>{children}</StDagStoreContext.Provider>;
}
