// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vite-plus/test";
import { getRoundedPath } from "../paths.ts";
import {
  extractCanvasGeometry,
  flattenQuadraticBezier,
  normalizeViewportPoint,
  parseEdgeId,
  parseOrthogonalPath,
} from "../dom.ts";
import type { RectLike } from "../dom.ts";
import { validateOrthogonalLayout } from "../geometry.ts";

const VIEWPORT = { x: 40, y: -25, zoom: 2 };
const ORIGIN = { left: 100, top: 50 };

/** 由内容坐标和 viewport 计算 client 矩形，模拟真实浏览器测量 */
function toClientRect(x: number, y: number, width: number, height: number): RectLike {
  return {
    left: ORIGIN.left + VIEWPORT.x + x * VIEWPORT.zoom,
    top: ORIGIN.top + VIEWPORT.y + y * VIEWPORT.zoom,
    width: width * VIEWPORT.zoom,
    height: height * VIEWPORT.zoom,
  };
}

function createRoot(html: string): HTMLElement {
  const root = document.createElement("div");
  root.innerHTML = html;
  document.body.appendChild(root);
  return root;
}

function createMeasurer(
  root: HTMLElement,
  entries: Array<[string, RectLike]>,
): (element: Element) => RectLike {
  const rects = new Map<Element, RectLike>([
    [root, { left: ORIGIN.left, top: ORIGIN.top, width: 1200, height: 800 }],
  ]);
  for (const [selector, rect] of entries) {
    const element = root.querySelector(selector);
    if (!element) throw new Error(`测试 DOM 缺少 ${selector}`);
    rects.set(element, rect);
  }
  return (element) => rects.get(element) ?? { left: 0, top: 0, width: 0, height: 0 };
}

afterEach(() => {
  document.body.innerHTML = "";
});

describe("parseOrthogonalPath", () => {
  it("解析 M/L 直线并容忍空格与逗号", () => {
    expect(parseOrthogonalPath("M0 0L100 0")).toEqual([
      { x: 0, y: 0 },
      { x: 100, y: 0 },
    ]);
    expect(parseOrthogonalPath("M 0,0 L 100 0")).toEqual([
      { x: 0, y: 0 },
      { x: 100, y: 0 },
    ]);
    expect(parseOrthogonalPath("M0,0L100,0")).toEqual([
      { x: 0, y: 0 },
      { x: 100, y: 0 },
    ]);
  });

  it("支持 M 之后的隐式 L 与单点路径", () => {
    expect(parseOrthogonalPath("M0 0 100 50")).toEqual([
      { x: 0, y: 0 },
      { x: 100, y: 50 },
    ]);
    expect(parseOrthogonalPath("M5 5")).toEqual([{ x: 5, y: 5 }]);
  });

  it("默认把 Q 圆角展开为折线", () => {
    const points = parseOrthogonalPath("M0 0L95 0Q 100 0 100 5L100 50");

    expect(points[0]).toEqual({ x: 0, y: 0 });
    expect(points[points.length - 1]).toEqual({ x: 100, y: 50 });
    expect(points.length).toBeGreaterThan(4);
    const hasDiagonal = points.some(
      (point, index) =>
        index > 0 &&
        Math.abs(point.x - points[index - 1].x) > 1e-9 &&
        Math.abs(point.y - points[index - 1].y) > 1e-9,
    );
    expect(hasDiagonal).toBe(true);
  });

  it("sharp 模式用 Q 控制点还原正交拐点", () => {
    expect(parseOrthogonalPath("M0 0L95 0Q 100 0 100 5L100 50", { cornerMode: "sharp" })).toEqual([
      { x: 0, y: 0 },
      { x: 95, y: 0 },
      { x: 100, y: 0 },
      { x: 100, y: 5 },
      { x: 100, y: 50 },
    ]);
  });

  it("更小的展开容差产生更多折点", () => {
    const d = "M0 0L95 0Q 100 0 100 5L100 50";
    const coarse = parseOrthogonalPath(d, { flattenTolerance: 1 });
    const fine = parseOrthogonalPath(d, { flattenTolerance: 0.01 });
    expect(fine.length).toBeGreaterThan(coarse.length);
  });

  it("空路径返回空数组", () => {
    expect(parseOrthogonalPath("")).toEqual([]);
    expect(parseOrthogonalPath("  ,\n\t ")).toEqual([]);
  });

  it("多个子路径明确报错", () => {
    expect(() => parseOrthogonalPath("M0 0L10 0M20 0L30 0")).toThrow(/多个子路径/);
  });

  it("不支持的命令与非法起点明确报错", () => {
    expect(() => parseOrthogonalPath("M0 0C1 1 2 2 3 3")).toThrow(/不支持路径命令 "C"/);
    expect(() => parseOrthogonalPath("M0 0Z")).toThrow(/不支持路径命令 "Z"/);
    expect(() => parseOrthogonalPath("L10 0")).toThrow(/必须以 M 命令开始/);
    expect(() => parseOrthogonalPath("10 20")).toThrow(/必须以 M 命令开始/);
  });

  it("非有限坐标与不完整命令报错", () => {
    expect(() => parseOrthogonalPath("M0 0L1e999 0")).toThrow(RangeError);
    expect(() => parseOrthogonalPath("M0 0L")).toThrow(/不完整/);
    expect(() => parseOrthogonalPath("M0 0Q100 0")).toThrow(/缺少坐标参数/);
  });
});

describe("flattenQuadraticBezier", () => {
  it("展开点落在曲线上且保留端点", () => {
    const p0 = { x: 0, y: 0 };
    const p1 = { x: 50, y: 25 };
    const p2 = { x: 100, y: 0 };
    const points = flattenQuadraticBezier(p0, p1, p2, 0.5);

    expect(points[0]).toEqual(p0);
    expect(points[points.length - 1]).toEqual(p2);
    expect(points.length).toBeGreaterThan(2);
    for (const point of points) {
      // p1.x 恰好在中点，因此 x(t) = 100t、y(t) = 50t(1-t)
      const t = point.x / 100;
      expect(point.y).toBeCloseTo(50 * t * (1 - t), 9);
    }
  });

  it("共线控制点直接退化为两端点", () => {
    expect(flattenQuadraticBezier({ x: 0, y: 0 }, { x: 50, y: 0 }, { x: 100, y: 0 }, 0.1)).toEqual([
      { x: 0, y: 0 },
      { x: 100, y: 0 },
    ]);
    expect(flattenQuadraticBezier({ x: 0, y: 0 }, { x: 50, y: 25 }, { x: 100, y: 0 }, 30)).toEqual([
      { x: 0, y: 0 },
      { x: 100, y: 0 },
    ]);
  });

  it("非法容差与非有限坐标报错", () => {
    expect(() => flattenQuadraticBezier({ x: 0, y: 0 }, { x: 1, y: 1 }, { x: 2, y: 0 }, 0)).toThrow(
      RangeError,
    );
    expect(() =>
      flattenQuadraticBezier({ x: 0, y: 0 }, { x: 1, y: 1 }, { x: 2, y: 0 }, Number.NaN),
    ).toThrow(RangeError);
    expect(() =>
      flattenQuadraticBezier(
        { x: 0, y: 0 },
        { x: Number.POSITIVE_INFINITY, y: 0 },
        { x: 2, y: 0 },
        0.5,
      ),
    ).toThrow(RangeError);
  });
});

describe("normalizeViewportPoint", () => {
  it("反解 viewport 的平移与缩放", () => {
    expect(
      normalizeViewportPoint({ x: 164, y: 85 }, VIEWPORT, { x: ORIGIN.left, y: ORIGIN.top }),
    ).toEqual({ x: 12, y: 30 });
  });

  it("非法 zoom 报错", () => {
    expect(() => normalizeViewportPoint({ x: 0, y: 0 }, { x: 0, y: 0, zoom: 0 })).toThrow(
      RangeError,
    );
  });
});

describe("parseEdgeId", () => {
  it("按约定切分 source->target", () => {
    expect(parseEdgeId("a->b", new Set(["a", "b"]))).toEqual({ source: "a", target: "b" });
  });

  it("节点 id 含分隔符时按已知节点唯一匹配", () => {
    expect(parseEdgeId("a->b->c", new Set(["a", "b->c"]))).toEqual({ source: "a", target: "b->c" });
    expect(parseEdgeId("a->b->c", new Set(["a->b", "c"]))).toEqual({ source: "a->b", target: "c" });
  });

  it("无法唯一反解时明确报错", () => {
    expect(() => parseEdgeId("a->b->c", new Set(["a", "b", "c"]))).toThrow(/无法从边 id/);
    expect(() => parseEdgeId("a->b->c", new Set(["a", "b->c", "a->b", "c"]))).toThrow(/不唯一/);
    expect(() => parseEdgeId("ab", new Set(["a", "b"]))).toThrow(/不含/);
    expect(() => parseEdgeId("->b", new Set(["b"]))).toThrow(/无法从边 id/);
  });
});

describe("extractCanvasGeometry", () => {
  it("按显式 viewport 反解节点 border-box 到内容坐标", () => {
    const root = createRoot(`
      <div class="st-dag__viewport">
        <div data-node-id="a"></div>
        <div data-node-id="b"></div>
      </div>
    `);
    const measure = createMeasurer(root, [
      ['[data-node-id="a"]', toClientRect(12, 30, 100, 40)],
      ['[data-node-id="b"]', toClientRect(300, 200, 100, 40)],
    ]);

    const geometry = extractCanvasGeometry(root, {
      viewport: VIEWPORT,
      getBoundingClientRect: measure,
    });

    expect(geometry.nodes).toEqual([
      { id: "a", x: 12, y: 30, width: 100, height: 40 },
      { id: "b", x: 300, y: 200, width: 100, height: 40 },
    ]);
    expect(geometry.edges).toEqual([]);
    expect(geometry.routes).toEqual([]);
    expect(geometry.strokeWidths).toEqual({});
  });

  it("缺省 viewport 时从 viewport 元素 transform 反解", () => {
    const root = createRoot(`
      <div class="st-dag__viewport" style="transform: matrix(2, 0, 0, 2, 40, -25)">
        <div data-node-id="a"></div>
        <div data-node-id="b"></div>
      </div>
    `);
    const measure = createMeasurer(root, [
      ['[data-node-id="a"]', toClientRect(12, 30, 100, 40)],
      ['[data-node-id="b"]', toClientRect(300, 200, 100, 40)],
    ]);

    const geometry = extractCanvasGeometry(root, { getBoundingClientRect: measure });

    expect(geometry.nodes).toEqual([
      { id: "a", x: 12, y: 30, width: 100, height: 40 },
      { id: "b", x: 300, y: 200, width: 100, height: 40 },
    ]);
  });

  it("提取边路径、端点与计算描边宽度，并支持自定义节点选择器", () => {
    const root = createRoot(`
      <div class="st-dag__viewport">
        <div class="canvas-node" data-node-id="a"></div>
        <div class="canvas-node" data-node-id="b"></div>
        <svg>
          <g data-edge-id="edge-1" data-edge-source="a" data-edge-target="b">
            <path d="M100 20L 300 20" style="stroke-width: 1.5"></path>
          </g>
        </svg>
      </div>
    `);
    const measure = createMeasurer(root, [
      ['[data-node-id="a"]', { left: 0, top: 0, width: 100, height: 40 }],
      ['[data-node-id="b"]', { left: 300, top: 0, width: 100, height: 40 }],
    ]);

    const geometry = extractCanvasGeometry(root, {
      nodeSelector: ".canvas-node",
      viewport: { x: 0, y: 0, zoom: 1 },
      getBoundingClientRect: measure,
    });

    expect(geometry.edges).toEqual([{ id: "edge-1", source: "a", target: "b" }]);
    expect(geometry.routes).toEqual([
      {
        id: "edge-1",
        points: [
          { x: 100, y: 20 },
          { x: 300, y: 20 },
        ],
      },
    ]);
    expect(geometry.strokeWidths).toEqual({ "edge-1": 1.5 });
  });

  it("边 id 无法反解端点时明确报错", () => {
    const root = createRoot(`
      <div class="st-dag__viewport">
        <div data-node-id="a"></div>
        <div data-node-id="b"></div>
        <g data-edge-id="c->d"><path d="M0 0L10 0"></path></g>
      </div>
    `);
    const measure = createMeasurer(root, [
      ['[data-node-id="a"]', { left: 0, top: 0, width: 100, height: 40 }],
      ['[data-node-id="b"]', { left: 300, top: 0, width: 100, height: 40 }],
    ]);

    expect(() =>
      extractCanvasGeometry(root, {
        viewport: { x: 0, y: 0, zoom: 1 },
        getBoundingClientRect: measure,
      }),
    ).toThrow(/无法从边 id/);
  });

  it("提取结果直接接入 validateOrthogonalLayout", () => {
    const route = [
      { x: 100, y: 20 },
      { x: 200, y: 20 },
      { x: 200, y: 220 },
      { x: 300, y: 220 },
    ];
    const d = getRoundedPath(route, 5);
    expect(d).toBe("M100 20L 195,20Q 200,20 200,25L 200,215Q 200,220 205,220L300 220");

    const root = createRoot(`
      <div class="st-dag__viewport">
        <div data-node-id="a"></div>
        <div data-node-id="b"></div>
        <svg>
          <g data-edge-id="a->b"><path d="${d}"></path></g>
        </svg>
      </div>
    `);
    const measure = createMeasurer(root, [
      ['[data-node-id="a"]', toClientRect(0, 0, 100, 40)],
      ['[data-node-id="b"]', toClientRect(300, 200, 100, 40)],
    ]);

    const geometry = extractCanvasGeometry(root, {
      viewport: VIEWPORT,
      getBoundingClientRect: measure,
    });

    expect(geometry.routes[0].points).toEqual([
      { x: 100, y: 20 },
      { x: 195, y: 20 },
      { x: 200, y: 20 },
      { x: 200, y: 25 },
      { x: 200, y: 215 },
      { x: 200, y: 220 },
      { x: 205, y: 220 },
      { x: 300, y: 220 },
    ]);

    const result = validateOrthogonalLayout(geometry.nodes, geometry.edges, geometry.routes, {
      direction: "LR",
    });
    expect(result.violations).toEqual([]);
    expect(result.ok).toBe(true);
    expect(result.metrics.crossings).toBe(0);
    expect(result.metrics.bends).toBe(2);
  });
});
