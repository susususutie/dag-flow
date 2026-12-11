import { useEffect, useState } from "react";
import type { ReactNode } from "react";
import { createPortal } from "react-dom";
import { useStDagContext } from "../contexts/StDagContext.tsx";

export interface ViewportPortalProps {
  children?: ReactNode;
}

/** 把内容挂到画布视口层：随画布平移/缩放。 */
export default function ViewportPortal({ children }: ViewportPortalProps) {
  const { uid } = useStDagContext();
  const [target, setTarget] = useState<HTMLElement | null>(null);

  useEffect(() => {
    const root = document.getElementById(uid);
    setTarget(root?.querySelector<HTMLElement>("[data-st-dag-viewport-portal]") ?? null);
  }, [uid]);

  return target ? createPortal(children, target) : null;
}
