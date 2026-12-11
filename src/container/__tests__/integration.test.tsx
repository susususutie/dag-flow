// @vitest-environment jsdom
import { render, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import StDag from "../StDag.tsx";
import { COMPLEX_EDGES, COMPLEX_NODES } from "./fixtures.ts";

const GRAPH = { nodes: COMPLEX_NODES, edges: COMPLEX_EDGES };

afterEach(() => {
  document.body.innerHTML = "";
});

describe("StDag 真实引擎集成", () => {
  it("当前 FlowEditorDemo 形状由内置引擎认证并渲染全部节点/边", async () => {
    const graph = GRAPH;
    const onLayoutStatus = vi.fn();
    const { container } = render(
      <StDag
        nodes={graph.nodes}
        edges={graph.edges}
        width={1200}
        height={800}
        onLayoutStatus={onLayoutStatus}
      />,
    );

    await waitFor(() => expect(onLayoutStatus).toHaveBeenCalled(), { timeout: 5000 });
    expect(onLayoutStatus).toHaveBeenCalledWith(expect.objectContaining({ certified: true }));

    for (const node of graph.nodes) {
      expect(container.querySelector(`[data-node-id="${node.id}"]`)).toBeTruthy();
    }
    for (const edge of graph.edges) {
      const id = edge.id ?? `${edge.source}->${edge.target}`;
      expect(container.querySelector(`[data-edge-id="${id}"]`)).toBeTruthy();
    }
  });

  it("TB 方向使用原节点尺寸渲染", async () => {
    const graph = GRAPH;
    const onLayoutStatus = vi.fn();
    const { container } = render(
      <StDag
        nodes={graph.nodes}
        edges={graph.edges}
        direction="TB"
        width={1200}
        height={800}
        onLayoutStatus={onLayoutStatus}
      />,
    );

    await waitFor(() => expect(onLayoutStatus).toHaveBeenCalled(), { timeout: 5000 });
    expect(onLayoutStatus).toHaveBeenCalledWith(expect.objectContaining({ certified: true }));

    const start = container.querySelector<HTMLElement>('[data-node-id="Start"]');
    const end = container.querySelector<HTMLElement>('[data-node-id="End"]');
    expect(start?.style.width).toBe("160px");
    expect(start?.style.height).toBe("40px");
    expect(end?.style.width).toBe("160px");
    expect(end?.style.height).toBe("40px");
  });
});
