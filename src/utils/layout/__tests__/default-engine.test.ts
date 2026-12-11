import { describe, expect, it } from "vite-plus/test";
import type { StDagDimensions } from "../../../types/layout.ts";
import type { StDagEdge, StDagNode } from "../../../types/st-dag.ts";
import { stDagLayoutEngine } from "../default.ts";

const NODES: StDagNode[] = ["Start", "A", "B1", "B2-1", "B2-2", "B3", "C", "End"].map((id) => ({
  id,
  width: 160,
  height: 40,
}));

const EDGES: StDagEdge[] = [
  { source: "Start", target: "A" },
  { source: "A", target: "B1" },
  { source: "A", target: "B2-1" },
  { source: "B2-1", target: "B2-2" },
  { source: "A", target: "B3" },
  { source: "B1", target: "C" },
  { source: "B2-2", target: "C" },
  { source: "B3", target: "C" },
  { source: "C", target: "End" },
];

function dimensions(nodes: StDagNode[]): Map<string, StDagDimensions> {
  return new Map(nodes.map((node) => [node.id, { width: node.width ?? 160, height: 40 }]));
}

function run(nodes: StDagNode[], edges: StDagEdge[], direction: "LR" | "RL" | "TB" | "BT" = "LR") {
  return stDagLayoutEngine({
    nodes,
    edges,
    dimensions: dimensions(nodes),
    options: { direction, rankGap: 160, nodeGap: 16, align: "center" },
  });
}

describe("默认布局：直接消费 nodes/edges", () => {
  it("复杂串并联结构输出认证的主干布局", () => {
    const result = run(NODES, EDGES);
    expect(result.positions.size).toBe(8);
    expect(result.routes.size).toBe(9);
    expect(result.status.certified).toBe(true);
    expect(result.status.validation?.metrics.crossings).toBe(0);
  });

  it("四种方向都使用同一套布局", () => {
    for (const direction of ["LR", "RL", "TB", "BT"] as const) {
      const result = run(NODES, EDGES, direction);
      expect(result.status.certified).toBe(true);
      expect(result.status.validation?.metrics.crossings).toBe(0);
    }
  });

  it("插入节点后重新分解仍可认证", () => {
    const edges = EDGES.filter((edge) => !(edge.source === "A" && edge.target === "B1")).concat([
      { id: "A->x", source: "A", target: "x" },
      { id: "x->B1", source: "x", target: "B1" },
    ]);
    const nodes = [...NODES, { id: "x", width: 160, height: 40 }];
    const result = run(nodes, edges);
    expect(result.positions.has("x")).toBe(true);
    expect(result.status.certified).toBe(true);
  });

  it("非串并联可平面图返回未认证", () => {
    const nodes = ["s", "a", "b", "t"].map((id) => ({ id, width: 160, height: 40 }));
    const edges = [
      ["s", "a"],
      ["s", "b"],
      ["s", "t"],
      ["a", "b"],
      ["a", "t"],
      ["b", "t"],
    ].map(([source, target]) => ({ source, target }));
    const result = run(nodes, edges);
    expect(result.status.certified).toBe(false);
    expect(result.status.reason).toBeTruthy();
  });
});
