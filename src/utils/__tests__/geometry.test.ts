import { describe, expect, it } from "vite-plus/test";
import { validateOrthogonalLayout } from "../geometry.ts";
import type {
  OrthogonalBox,
  OrthogonalEdge,
  OrthogonalRoute,
  OrthogonalValidationOptions,
} from "../../types/st-dag.ts";

function box(id: string, x: number, y: number, width = 100, height = 40): OrthogonalBox {
  return { id, x, y, width, height };
}

function route(id: string, points: Array<[number, number]>): OrthogonalRoute {
  return { id, points: points.map(([x, y]) => ({ x, y })) };
}

function edge(id: string, source: string, target: string): OrthogonalEdge {
  return { id, source, target };
}

function validate(
  nodes: OrthogonalBox[],
  edges: OrthogonalEdge[],
  routes: OrthogonalRoute[],
  options: OrthogonalValidationOptions = {},
) {
  return validateOrthogonalLayout(nodes, edges, routes, options);
}

const simpleNodes = [box("a", 0, 0), box("b", 300, 0)];
const simpleEdges = [edge("a-b", "a", "b")];
const simpleRoutes = [
  route("a-b", [
    [100, 20],
    [300, 20],
  ]),
];

describe("validateOrthogonalLayout 合法布局", () => {
  it("直线连接通过", () => {
    const result = validate(simpleNodes, simpleEdges, simpleRoutes);
    expect(result.violations).toEqual([]);
    expect(result.ok).toBe(true);
    expect(result.metrics.crossings).toBe(0);
    expect(result.metrics.bends).toBe(0);
    expect(result.metrics.minNodeGap).toBe(200);
  });

  it("带折点的正交路由通过", () => {
    const nodes = [box("a", 0, 0), box("b", 300, 200)];
    const edges = [edge("a-b", "a", "b")];
    const routes = [
      route("a-b", [
        [100, 20],
        [200, 20],
        [200, 220],
        [300, 220],
      ]),
    ];
    const result = validate(nodes, edges, routes);
    expect(result.violations).toEqual([]);
    expect(result.ok).toBe(true);
    expect(result.metrics.bends).toBe(2);
  });

  it("TB 方向使用上下端口", () => {
    const nodes = [box("a", 0, 0, 100, 40), box("b", 0, 300, 100, 40)];
    const edges = [edge("a-b", "a", "b")];
    const routes = [
      route("a-b", [
        [50, 40],
        [50, 300],
      ]),
    ];
    const result = validate(nodes, edges, routes, { direction: "TB" });
    expect(result.violations).toEqual([]);
    expect(result.ok).toBe(true);
    expect(result.metrics.bends).toBe(0);
  });

  it("共享端口允许重叠与分叉", () => {
    const nodes = [box("a", 0, 0), box("b", 300, 0), box("c", 300, 100)];
    const edges = [edge("a-b", "a", "b"), edge("a-c", "a", "c")];
    const routes = [
      route("a-b", [
        [100, 20],
        [300, 20],
      ]),
      route("a-c", [
        [100, 20],
        [200, 20],
        [200, 120],
        [300, 120],
      ]),
    ];
    const result = validate(nodes, edges, routes, { forbidTjunctions: false });
    expect(result.ok).toBe(true);
    expect(result.metrics.crossings).toBe(0);
    expect(result.metrics.overlaps).toBe(1);
    expect(result.violations.filter((violation) => violation.kind === "touching")).toEqual([]);
  });
});

describe("validateOrthogonalLayout 负向控制", () => {
  it("交叉被检出", () => {
    const nodes = [box("a", 0, 0), box("b", 0, 300), box("c", 300, 0), box("d", 300, 200)];
    const edges = [edge("ad", "a", "d"), edge("bc", "b", "c")];
    const routes = [
      route("ad", [
        [100, 20],
        [150, 20],
        [150, 220],
        [300, 220],
      ]),
      route("bc", [
        [100, 320],
        [250, 320],
        [250, 20],
        [300, 20],
      ]),
    ];
    const result = validate(nodes, edges, routes);
    expect(result.ok).toBe(false);
    expect(result.metrics.crossings).toBe(1);
    expect(result.violations.map((violation) => violation.kind)).toContain("crossing");
  });

  it("斜线被检出", () => {
    const nodes = [box("a", 0, 0), box("b", 300, 0, 100, 60)];
    const edges = [edge("a-b", "a", "b")];
    const routes = [
      route("a-b", [
        [100, 20],
        [300, 30],
      ]),
    ];
    const result = validate(nodes, edges, routes);
    expect(result.ok).toBe(false);
    expect(result.violations.map((violation) => violation.kind)).toContain("non-orthogonal");
  });

  it("线穿过非端点节点被检出", () => {
    const nodes = [box("a", 0, 0), box("b", 300, 0), box("middle", 150, 0)];
    const edges = [edge("a-b", "a", "b")];
    const routes = [
      route("a-b", [
        [100, 20],
        [300, 20],
      ]),
    ];
    const result = validate(nodes, edges, routes);
    expect(result.ok).toBe(false);
    expect(result.violations.map((violation) => violation.kind)).toContain("edge-through-node");
  });

  it("节点重叠被检出", () => {
    const nodes = [box("a", 0, 0), box("b", 50, 0)];
    const result = validate(nodes, [], []);
    expect(result.ok).toBe(false);
    expect(result.violations.map((violation) => violation.kind)).toContain("node-overlap");
  });

  it("节点间距不足被检出", () => {
    const nodes = [box("a", 0, 0), box("b", 110, 0)];
    const result = validate(nodes, [], [], { nodeGap: 20 });
    expect(result.ok).toBe(false);
    expect(result.violations.map((violation) => violation.kind)).toContain("node-gap");
  });

  it("错误端口被检出", () => {
    const routes = [
      route("a-b", [
        [90, 20],
        [300, 20],
      ]),
    ];
    const result = validate(simpleNodes, simpleEdges, routes);
    expect(result.ok).toBe(false);
    expect(result.violations.map((violation) => violation.kind)).toContain("bad-port");
  });

  it("端口首段方向错误被检出", () => {
    const routes = [
      route("a-b", [
        [100, 20],
        [100, -80],
        [300, -80],
        [300, 20],
      ]),
    ];
    const result = validate(simpleNodes, simpleEdges, routes);
    expect(result.ok).toBe(false);
    expect(result.violations.map((violation) => violation.kind)).toContain("bad-port-direction");
  });

  it("主轴回退被检出", () => {
    const routes = [
      route("a-b", [
        [100, 20],
        [90, 20],
        [300, 20],
      ]),
    ];
    const result = validate(simpleNodes, simpleEdges, routes, { checkPortDirection: false });
    expect(result.ok).toBe(false);
    expect(result.violations.map((violation) => violation.kind)).toContain("backward-edge");
  });

  it("自交被检出", () => {
    const routes = [
      route("a-b", [
        [100, 20],
        [200, 20],
        [200, 100],
        [50, 100],
        [50, 20],
        [300, 20],
      ]),
    ];
    const result = validate(simpleNodes, simpleEdges, routes);
    expect(result.ok).toBe(false);
    expect(result.violations.map((violation) => violation.kind)).toContain("self-intersection");
  });

  it("T 型接触被检出", () => {
    const routes = [
      route("a-b", [
        [100, 20],
        [300, 20],
      ]),
      route("vertical", [
        [250, -80],
        [250, 20],
      ]),
    ];
    const result = validate(simpleNodes, simpleEdges, routes, { allowExtraRoutes: true });
    expect(result.ok).toBe(false);
    expect(result.metrics.tjunctions).toBe(1);
    expect(result.violations.map((violation) => violation.kind)).toContain("tjunction");
  });
});

describe("validateOrthogonalLayout overlap 策略", () => {
  it("默认允许共线重叠并统计 metrics", () => {
    const edges = [edge("ab", "a", "b"), edge("ab-2", "a", "b")];
    const routes = [
      route("ab", [
        [100, 20],
        [300, 20],
      ]),
      route("ab-2", [
        [100, 20],
        [300, 20],
      ]),
    ];
    const result = validate(simpleNodes, edges, routes);
    expect(result.ok).toBe(true);
    expect(result.metrics.overlaps).toBe(1);
  });

  it("forbidOverlaps 时拒绝", () => {
    const edges = [edge("ab", "a", "b"), edge("ab-2", "a", "b")];
    const routes = [
      route("ab", [
        [100, 20],
        [300, 20],
      ]),
      route("ab-2", [
        [100, 20],
        [300, 20],
      ]),
    ];
    const result = validate(simpleNodes, edges, routes, { forbidOverlaps: true });
    expect(result.ok).toBe(false);
    expect(result.violations.map((violation) => violation.kind)).toContain("overlap");
  });
});
