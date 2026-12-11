import { useEffect, useState } from "react";
import type { ReactNode } from "react";
import { createPortal } from "react-dom";
import { useStDagContext } from "../contexts/StDagContext.tsx";

export interface OverlayPortalProps {
  children?: ReactNode;
}

/** 把内容挂到画布覆盖层：不随画布平移/缩放。 */
export default function OverlayPortal({ children }: OverlayPortalProps) {
  const { uid } = useStDagContext();
  const [target, setTarget] = useState<HTMLElement | null>(null);

  useEffect(() => {
    const root = document.getElementById(uid);
    setTarget(root?.querySelector<HTMLElement>("[data-st-dag-overlay-portal]") ?? null);
  }, [uid]);

  return target ? createPortal(children, target) : null;
}
