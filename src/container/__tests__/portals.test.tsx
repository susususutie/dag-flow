// @vitest-environment jsdom
import { render, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vite-plus/test";
import StDag from "../StDag.tsx";
import OverlayPortal from "../../components/OverlayPortal.tsx";
import ViewportPortal from "../../components/ViewportPortal.tsx";
import type { StDagEdge, StDagNode } from "../../types/st-dag.ts";

const nodes: StDagNode[] = [
  { id: "s", width: 100, height: 40 },
  { id: "t", width: 100, height: 40 },
];
const edges: StDagEdge[] = [{ source: "s", target: "t" }];

afterEach(() => {
  document.body.innerHTML = "";
});

describe("OverlayPortal / ViewportPortal", () => {
  it("分别挂到覆盖层和视口层", async () => {
    const { container } = render(
      <StDag nodes={nodes} edges={edges} width={800} height={400}>
        <OverlayPortal>
          <span data-testid="overlay-content">overlay</span>
        </OverlayPortal>
        <ViewportPortal>
          <span data-testid="viewport-content">viewport</span>
        </ViewportPortal>
      </StDag>,
    );

    await waitFor(() => expect(container.querySelector('[data-node-id="s"]')).toBeTruthy());

    const overlay = document.querySelector('[data-testid="overlay-content"]');
    const viewport = document.querySelector('[data-testid="viewport-content"]');
    expect(overlay).toBeTruthy();
    expect(viewport).toBeTruthy();
    expect(overlay?.closest("[data-st-dag-overlay-portal]")).toBeTruthy();
    expect(viewport?.closest("[data-st-dag-viewport-portal]")).toBeTruthy();
  });
});
