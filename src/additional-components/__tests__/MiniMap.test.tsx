// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import type { StDagLayoutSnapshot, StDagViewport } from "../../types/canvas.ts";
import MiniMap from "../MiniMap.tsx";
import { makeContextValue, withContext } from "./context-fixture.tsx";

afterEach(cleanup);

const snapshot: StDagLayoutSnapshot = {
  graph: {
    nodes: [{ id: "a" }, { id: "b" }],
    edges: [],
  },
  positions: new Map([
    ["a", { x: 0, y: 0 }],
    ["b", { x: 200, y: 100 }],
  ]),
  dimensions: new Map([
    ["a", { width: 100, height: 40 }],
    ["b", { width: 100, height: 40 }],
  ]),
};

describe("MiniMap", () => {
  it("绘制认证布局的节点矩形与当前视口矩形", () => {
    const { container } = render(
      withContext(makeContextValue({ getLayoutSnapshot: () => snapshot }), <MiniMap />),
    );

    const nodes = container.querySelectorAll<HTMLElement>(".st-dag__minimap-node");
    expect(nodes).toHaveLength(2);
    expect(nodes[0].dataset.minimapNodeId).toBe("a");
    expect(Number.parseFloat(nodes[0].style.width)).toBeGreaterThan(0);
    expect(Number.parseFloat(nodes[0].style.height)).toBeGreaterThan(0);

    const viewport = screen.getByTestId("st-dag-minimap-viewport");
    expect(Number.parseFloat(viewport.style.width)).toBeGreaterThan(0);
    expect(Number.parseFloat(viewport.style.height)).toBeGreaterThan(0);
  });

  it("空布局显示空状态", () => {
    const { container } = render(withContext(makeContextValue(), <MiniMap />));

    expect(screen.getByTestId("st-dag-minimap-empty").textContent).toContain("暂无布局");
    expect(container.querySelector(".st-dag__minimap-node")).toBeNull();
    expect(screen.queryByTestId("st-dag-minimap-viewport")).toBeNull();
  });

  it("点击缩略图把视口中心移到点击处", () => {
    const setViewport = vi.fn();
    const { container } = render(
      withContext(
        makeContextValue({ getLayoutSnapshot: () => snapshot, setViewport }),
        <MiniMap />,
      ),
    );

    const scene = container.querySelector<HTMLElement>(".st-dag__minimap-scene");
    if (!scene) throw new Error("缺少缩略图内容区");
    vi.spyOn(scene, "getBoundingClientRect").mockReturnValue({
      x: 0,
      y: 0,
      width: 164,
      height: 104,
      top: 0,
      left: 0,
      right: 164,
      bottom: 104,
      toJSON: () => ({}),
    });

    fireEvent.click(scene, { clientX: 82, clientY: 52 });

    expect(setViewport).toHaveBeenCalledTimes(1);
    const next = setViewport.mock.calls[0][0] as StDagViewport;
    expect(next.zoom).toBe(1);
    expect(Number.isFinite(next.x)).toBe(true);
    expect(Number.isFinite(next.y)).toBe(true);
  });
});
