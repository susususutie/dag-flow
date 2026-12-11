// @vitest-environment jsdom
import { createRef, type Ref } from "react";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import Background from "../../additional-components/Background.tsx";
import Controls from "../../additional-components/Controls.tsx";
import MiniMap from "../../additional-components/MiniMap.tsx";
import { useStDagContext } from "../../contexts/StDagContext.tsx";
import type { StDagHandle } from "../../types/canvas.ts";
import type { StDagLayoutInput, StDagLayoutResult, StDagLayoutStatus } from "../../types/layout.ts";
import type { PlanarityChecker, StDagEdge, StDagNode } from "../../types/st-dag.ts";
import StDag from "../StDag.tsx";

const alwaysPlanar: PlanarityChecker = { test: () => ({ planar: true }) };

const nodes: StDagNode[] = [
  { id: "s", data: { label: "起点" }, width: 100, height: 40 },
  { id: "a", data: { label: "中间" }, width: 100, height: 40 },
  { id: "t", data: { label: "结束" }, width: 100, height: 40 },
];

const edges: StDagEdge[] = [
  { source: "s", target: "a" },
  { source: "a", target: "t" },
];

afterEach(cleanup);

function makeEngine(status: StDagLayoutStatus = { certified: true }) {
  return vi.fn((input: StDagLayoutInput): StDagLayoutResult => {
    const positions = new Map(
      input.nodes.map((node, index) => [node.id, { x: index * 200, y: 0 }]),
    );
    const routes = new Map(
      input.edges.map((edge) => [
        edge.id ?? `${edge.source}->${edge.target}`,
        [
          { x: 0, y: 20 },
          { x: 100, y: 20 },
        ],
      ]),
    );
    return { positions, routes, status };
  });
}

function ContextProbe() {
  const { viewport, getLayoutSnapshot } = useStDagContext();
  return (
    <output data-testid="st-dag-context-probe">
      {viewport.zoom}|{getLayoutSnapshot()?.graph.nodes.length ?? 0}
    </output>
  );
}

function canvas(ref: Ref<StDagHandle>, status?: StDagLayoutStatus) {
  return (
    <StDag
      ref={ref}
      nodes={nodes}
      edges={edges}
      layoutEngine={makeEngine(status)}
      planarity={alwaysPlanar}
      width={800}
      height={400}
    >
      <Background />
      <Controls />
      <MiniMap />
      <ContextProbe />
    </StDag>
  );
}

describe("StDag 附加组件集成", () => {
  it("渲染背景与覆盖层，并向上下文提供认证布局快照", async () => {
    const ref = createRef<StDagHandle>();
    const { container } = render(canvas(ref));

    expect(container.querySelector(".st-dag__background")).toBeTruthy();
    expect(container.querySelector(".st-dag__controls")).toBeTruthy();
    expect(container.querySelector(".st-dag__minimap")).toBeTruthy();

    await waitFor(() => expect(ref.current?.getLayoutSnapshot()?.graph.nodes).toHaveLength(3));
    const snapshot = ref.current?.getLayoutSnapshot();
    expect(snapshot?.positions.get("a")).toEqual({ x: 200, y: 0 });
    expect(snapshot?.dimensions.get("a")).toEqual({ width: 100, height: 40 });

    await waitFor(() => expect(screen.getByTestId("st-dag-context-probe").textContent).toBe("1|3"));
    await waitFor(() =>
      expect(container.querySelectorAll(".st-dag__minimap-node")).toHaveLength(3),
    );
  });

  it("zoomIn/zoomOut 围绕画布中心缩放，Controls 复用同一能力", async () => {
    const ref = createRef<StDagHandle>();
    render(canvas(ref));
    await waitFor(() => expect(ref.current?.getLayoutStatus()?.certified).toBe(true));

    act(() => ref.current?.zoomIn());
    let viewport = ref.current?.getViewport();
    expect(viewport?.zoom).toBeCloseTo(1.2, 5);
    expect(viewport?.x).toBeCloseTo(-80, 5);
    expect(viewport?.y).toBeCloseTo(-40, 5);
    await waitFor(() =>
      expect(screen.getByTestId("st-dag-context-probe").textContent).toBe("1.2|3"),
    );

    fireEvent.click(screen.getByRole("button", { name: "缩小" }));
    await waitFor(() => expect(ref.current?.getViewport().zoom).toBeCloseTo(1, 5));
    viewport = ref.current?.getViewport();
    expect(viewport?.x).toBeCloseTo(0, 5);
    expect(viewport?.y).toBeCloseTo(0, 5);

    fireEvent.click(screen.getByRole("button", { name: "适配视口" }));
    await waitFor(() => expect(ref.current?.getViewport().zoom).toBeCloseTo(1.472, 3));
  });

  it("未认证布局下 getLayoutSnapshot 返回 null", async () => {
    const ref = createRef<StDagHandle>();
    render(canvas(ref, { certified: false, reason: "路由存在交叉" }));

    await screen.findByTestId("st-dag-layout-error");
    expect(ref.current?.getLayoutSnapshot()).toBeNull();
  });
});
