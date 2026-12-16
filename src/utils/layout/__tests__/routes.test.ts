import { describe, expect, it } from "vite-plus/test";
import { getLayoutEdgeGeometries, getLayoutEdgeRoutes } from "../routes.ts";
import { layoutTrunk } from "../trunk.ts";
import { stepsToEdges } from "../structure.ts";
import type { LayoutStep } from "../structure.ts";

function createGeometry(flow: LayoutStep[], ids: string[]) {
  const dimensions = new Map(ids.map((id) => [id, { width: 100, height: 40 }]));
  const positions = layoutTrunk(flow, dimensions, new Map(), { hGap: 160, vGap: 16 });
  const nodeMap = new Map<string, { id: string; position: { x: number; y: number } }>(
    ids.map((id) => [id, { id, position: positions.get(id) ?? { x: 0, y: 0 } }]),
  );
  return { dimensions, nodeMap };
}

describe("默认边网络", () => {
  it("连续并行组共享汇合点、主干和分叉点", () => {
    const flow: LayoutStep[] = [
      [["a"], ["b"]],
      [["c"], ["d"]],
    ];
    const { dimensions, nodeMap } = createGeometry(flow, ["a", "b", "c", "d"]);
    const routes = getLayoutEdgeRoutes(flow, nodeMap, dimensions, "horizontal");

    expect(routes.find((route) => route.id === "merge:0:a")?.points.at(-1)).toEqual({
      x: 420,
      y: 0,
    });
    expect(routes.find((route) => route.id === "merge:0:b")?.points.at(-1)).toEqual({
      x: 420,
      y: 0,
    });
    expect(routes.find((route) => route.id === "transition:0->1")?.points).toEqual([
      { x: 420, y: 0 },
      { x: 580, y: 0 },
    ]);
    expect(routes.find((route) => route.id === "split:1:c")?.points[0]).toEqual({
      x: 580,
      y: 0,
    });
    expect(routes.find((route) => route.id === "split:1:d")?.points[0]).toEqual({
      x: 580,
      y: 0,
    });
  });

  it("不等长路径在最长路径之后汇合", () => {
    const flow: LayoutStep[] = [[["short"], ["long1", "long2"]]];
    const { dimensions, nodeMap } = createGeometry(flow, ["short", "long1", "long2"]);
    const routes = getLayoutEdgeRoutes(flow, nodeMap, dimensions, "horizontal");
    const shortMerge = routes.find((route) => route.id === "merge:0:short")?.points;
    const longMerge = routes.find((route) => route.id === "merge:0:long2")?.points;

    expect(shortMerge).toEqual([
      { x: 260, y: -28 },
      { x: 680, y: -28 },
      { x: 680, y: 0 },
    ]);
    expect(longMerge?.at(-1)).toEqual({ x: 680, y: 0 });
  });

  it("串行节点仍使用一条直接连线", () => {
    const flow: LayoutStep[] = ["a", "b"];
    const { dimensions, nodeMap } = createGeometry(flow, ["a", "b"]);

    expect(getLayoutEdgeRoutes(flow, nodeMap, dimensions, "horizontal")).toEqual([
      {
        id: "transition:0->1",
        points: [
          { x: 100, y: 0 },
          { x: 260, y: 0 },
        ],
      },
    ]);
  });

  it("串行节点与偶数分支并行组共用水平中心线", () => {
    const flow: LayoutStep[] = ["start", [["a"], ["b"], ["c"], ["d"]], "done"];
    const { dimensions, nodeMap } = createGeometry(flow, ["start", "a", "b", "c", "d", "done"]);
    const routes = getLayoutEdgeRoutes(flow, nodeMap, dimensions, "horizontal");

    expect(routes.find((route) => route.id === "transition:0->1")?.points).toEqual([
      { x: 100, y: 0 },
      { x: 260, y: 0 },
    ]);
    expect(routes.find((route) => route.id === "transition:1->2")?.points).toEqual([
      { x: 680, y: 0 },
      { x: 840, y: 0 },
    ]);
  });

  it("删除分支后重新布局前主干仍使用串行节点中心线", () => {
    const initialFlow: LayoutStep[] = ["start", [["a"], ["b"], ["c"], ["d"]], "done"];
    const changedFlow: LayoutStep[] = ["start", [["a"], ["b"], ["c"]], "done"];
    const { dimensions, nodeMap } = createGeometry(initialFlow, [
      "start",
      "a",
      "b",
      "c",
      "d",
      "done",
    ]);
    const routes = getLayoutEdgeRoutes(changedFlow, nodeMap, dimensions, "horizontal");

    expect(routes.find((route) => route.id === "split:1:a")?.points[0].y).toBe(0);
    expect(routes.find((route) => route.id === "merge:1:c")?.points.at(-1)?.y).toBe(0);
    expect(routes.find((route) => route.id === "transition:0->1")?.points).toEqual([
      { x: 100, y: 0 },
      { x: 260, y: 0 },
    ]);
  });

  it("垂直布局的主干保持在同一条垂直线上", () => {
    const flow: LayoutStep[] = ["start", [["a"], ["b"], ["c"], ["d"]], "done"];
    const ids = ["start", "a", "b", "c", "d", "done"];
    const dimensions = new Map(ids.map((id) => [id, { width: 100, height: 40 }]));
    const positions = layoutTrunk(flow, dimensions, new Map(), {
      hGap: 160,
      vGap: 16,
      direction: "vertical",
    });
    const nodeMap = new Map<string, { id: string; position: { x: number; y: number } }>(
      ids.map((id) => [id, { id, position: positions.get(id) ?? { x: 0, y: 0 } }]),
    );
    const routes = getLayoutEdgeRoutes(flow, nodeMap, dimensions, "vertical");

    expect(routes.find((route) => route.id === "transition:0->1")?.points).toEqual([
      { x: 0, y: 40 },
      { x: 0, y: 200 },
    ]);
    expect(routes.find((route) => route.id === "transition:1->2")?.points).toEqual([
      { x: 0, y: 560 },
      { x: 0, y: 720 },
    ]);
  });

  it("按逻辑边聚合分叉、主干与汇合分段", () => {
    const flow: LayoutStep[] = ["start", [["a"], ["b"]], "done"];
    const { dimensions, nodeMap } = createGeometry(flow, ["start", "a", "b", "done"]);
    const geometry = getLayoutEdgeGeometries(flow, nodeMap, dimensions, "horizontal");

    expect(geometry.edges.map((edge) => edge.id)).toEqual([
      "start->a",
      "start->b",
      "a->done",
      "b->done",
    ]);
    expect(geometry.structural).toEqual([]);
    expect(geometry.edges.find((edge) => edge.id === "start->a")?.points).toEqual([
      { x: 100, y: 0 },
      { x: 260, y: 0 },
      { x: 260, y: -28 },
      { x: 420, y: -28 },
    ]);
    expect(geometry.edges.find((edge) => edge.id === "a->done")?.points).toEqual([
      { x: 520, y: -28 },
      { x: 680, y: -28 },
      { x: 680, y: 0 },
      { x: 840, y: 0 },
    ]);
  });

  it("首尾并行组的分叉与汇合段作为中性结构段", () => {
    const flow: LayoutStep[] = [[["a"], ["b"]]];
    const { dimensions, nodeMap } = createGeometry(flow, ["a", "b"]);
    const geometry = getLayoutEdgeGeometries(flow, nodeMap, dimensions, "horizontal");

    expect(geometry.edges).toEqual([]);
    expect(geometry.structural).toHaveLength(4);
  });

  it("computeDagEdges 与渲染几何使用同一组逻辑边 id", () => {
    const flow: LayoutStep[] = ["a", [["b", "c"], ["d"]], "e"];
    const { dimensions, nodeMap } = createGeometry(flow, ["a", "b", "c", "d", "e"]);
    const geometry = getLayoutEdgeGeometries(flow, nodeMap, dimensions, "horizontal");

    expect(geometry.edges.map((edge) => edge.id).sort()).toEqual(
      stepsToEdges(flow)
        .map((edge) => `${edge.source}->${edge.target}`)
        .sort((a, b) => a.localeCompare(b)),
    );
  });
});

describe("对齐与总线", () => {
  it("center 交叉轴对齐让分叉/汇合总线关于主干对称", () => {
    const flow: LayoutStep[] = ["s", [["m1"], ["m2"]], "t"];
    const dimensions = new Map([
      ["s", { width: 100, height: 40 }],
      ["m1", { width: 100, height: 220 }],
      ["m2", { width: 100, height: 56 }],
      ["t", { width: 100, height: 40 }],
    ]);
    const positions = layoutTrunk(flow, dimensions, new Map(), {
      hGap: 160,
      vGap: 16,
      align: "center",
    });
    const nodeMap = new Map(
      [...dimensions.keys()].map((id) => [id, { id, position: positions.get(id)! }]),
    );
    const routes = getLayoutEdgeRoutes(flow, nodeMap, dimensions, "horizontal");
    const route = (id: string) => routes.find((item) => item.id === id)!.points;

    expect(route("split:1:m1")[0].y).toBe(0);
    expect(route("split:1:m2")[0].y).toBe(0);
    expect(route("split:1:m1").at(-1)!.y).toBe(-77);
    expect(route("split:1:m2").at(-1)!.y).toBe(77);
    expect(route("merge:1:m1").at(-1)!.y).toBe(0);
    expect(route("merge:1:m2").at(-1)!.y).toBe(0);
    expect(route("merge:1:m1")[0].y).toBe(-77);
    expect(route("merge:1:m2")[0].y).toBe(77);
  });

  it("justify 只移动分支，不改变分叉/汇合总线坐标", () => {
    const flow: LayoutStep[] = ["s", [["a1", "a2"], ["b1"]], "t"];
    const dimensions = new Map(
      ["s", "a1", "a2", "b1", "t"].map((id) => [id, { width: 100, height: 40 }]),
    );
    const routesFor = (justify: "start" | "center" | "end") => {
      const positions = layoutTrunk(flow, dimensions, new Map(), {
        hGap: 160,
        vGap: 16,
        justify,
      });
      const nodeMap = new Map(
        [...dimensions.keys()].map((id) => [id, { id, position: positions.get(id)! }]),
      );
      return getLayoutEdgeRoutes(flow, nodeMap, dimensions, "horizontal");
    };
    const start = routesFor("start");
    const center = routesFor("center");
    const end = routesFor("end");
    const route = (routes: typeof start, id: string) =>
      routes.find((item) => item.id === id)!.points;

    for (const routes of [start, center, end]) {
      expect(route(routes, "split:1:a1")[0]).toEqual({ x: 260, y: 0 });
      expect(route(routes, "merge:1:a2").at(-1)).toEqual({ x: 940, y: 0 });
      expect(route(routes, "transition:0->1")).toEqual([
        { x: 100, y: 0 },
        { x: 260, y: 0 },
      ]);
    }

    expect(route(start, "split:1:b1").at(-1)!.x).toBe(420);
    expect(route(center, "split:1:b1").at(-1)!.x).toBe(550);
    expect(route(end, "split:1:b1").at(-1)!.x).toBe(680);
  });
});
