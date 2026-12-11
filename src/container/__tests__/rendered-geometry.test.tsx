// @vitest-environment jsdom
import { render, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { validateOrthogonalLayout } from "../../utils/geometry.ts";
import { extractCanvasGeometry, type RectLike } from "../../utils/dom.ts";
import type { OrthogonalPort } from "../../types/st-dag.ts";
import StDag from "../StDag.tsx";
import { COMPLEX_EDGES, COMPLEX_NODES } from "./fixtures.ts";

function nodeRect(element: Element): RectLike | null {
  if (!element.hasAttribute("data-node-id")) return null;
  const style = (element as HTMLElement).style;
  const match = /translate\(([-\d.]+)px(?:,\s*([-\d.]+)px)?\)/.exec(style.transform);
  if (!match) return null;
  const width = Number.parseFloat(style.width);
  const height = Number.parseFloat(style.height);
  if (!Number.isFinite(width) || !Number.isFinite(height)) return null;
  return { left: Number(match[1]), top: Number(match[2] ?? 0), width, height };
}

afterEach(() => {
  document.body.innerHTML = "";
});

describe("StDag 最终渲染几何验收", () => {
  it("实际 DOM/SVG 几何通过独立几何校验器", async () => {
    const sized = { nodes: COMPLEX_NODES, edges: COMPLEX_EDGES };
    const onLayoutStatus = vi.fn();
    const { container } = render(
      <StDag
        nodes={sized.nodes}
        edges={sized.edges}
        width={1200}
        height={800}
        onLayoutStatus={onLayoutStatus}
      />,
    );

    await waitFor(() => expect(onLayoutStatus).toHaveBeenCalled(), { timeout: 5000 });
    expect(onLayoutStatus).toHaveBeenCalledWith(expect.objectContaining({ certified: true }));

    const root = container.querySelector<HTMLElement>('[data-testid="st-dag"]');
    if (!root) throw new Error("缺少画布根元素");

    const extracted = extractCanvasGeometry(root, {
      viewport: { x: 0, y: 0, zoom: 1 },
      getBoundingClientRect: (element) => {
        const rect = nodeRect(element);
        if (rect) return rect;
        if (element === root) return { left: 0, top: 0, width: 1200, height: 800 };
        return { left: 0, top: 0, width: 0, height: 0 };
      },
    });

    expect(extracted.nodes).toHaveLength(8);
    expect(extracted.edges).toHaveLength(9);
    expect(extracted.routes).toHaveLength(9);

    const ports: Record<string, { source: OrthogonalPort; target: OrthogonalPort }> = {};
    for (const edge of extracted.edges) {
      const route = extracted.routes.find((item) => item.id === edge.id);
      if (!route) throw new Error(`缺少路由 ${edge.id}`);
      ports[edge.id] = {
        source: { point: route.points[0], side: "right" },
        target: { point: route.points[route.points.length - 1], side: "left" },
      };
    }

    const result = validateOrthogonalLayout(extracted.nodes, extracted.edges, extracted.routes, {
      direction: "LR",
      nodeGap: 16,
      cornerRadius: 5,
      strokeWidth: 1.5,
      forbidTjunctions: false,
      forbidTouching: false,
      forbidOverlaps: false,
      ports,
    });

    expect(result.violations).toEqual([]);
    expect(result.ok).toBe(true);
    expect(result.metrics.crossings).toBe(0);
  });
});
