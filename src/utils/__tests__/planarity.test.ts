import { describe, expect, it } from "vite-plus/test";
import { validateStDag } from "../validate.ts";
import { createPlanarityChecker, type PlanarityWitness } from "../planarity.ts";
import type { StDagEdge, StDagNode } from "../../types/st-dag.ts";

const checker = createPlanarityChecker();

function test(vertices: string[], edges: Array<[string, string]>): ReturnType<typeof checker.test> {
  return checker.test(
    vertices,
    edges.map(([source, target]) => ({ source, target })),
  );
}

function completeGraph(prefixes: string[]): { vertices: string[]; edges: Array<[string, string]> } {
  const edges: Array<[string, string]> = [];
  for (let first = 0; first < prefixes.length; first++) {
    for (let second = first + 1; second < prefixes.length; second++) {
      edges.push([prefixes[first], prefixes[second]]);
    }
  }
  return { vertices: [...prefixes], edges };
}

function completeBipartite(
  left: string[],
  right: string[],
): { vertices: string[]; edges: Array<[string, string]> } {
  const edges: Array<[string, string]> = [];
  for (const u of left) {
    for (const v of right) edges.push([u, v]);
  }
  return { vertices: [...left, ...right], edges };
}

function grid(
  rows: number,
  columns: number,
): { vertices: string[]; edges: Array<[string, string]> } {
  const vertices: string[] = [];
  const edges: Array<[string, string]> = [];
  for (let row = 0; row < rows; row++) {
    for (let column = 0; column < columns; column++) vertices.push(`v${row}-${column}`);
  }
  for (let row = 0; row < rows; row++) {
    for (let column = 0; column < columns; column++) {
      if (column + 1 < columns) edges.push([`v${row}-${column}`, `v${row}-${column + 1}`]);
      if (row + 1 < rows) edges.push([`v${row}-${column}`, `v${row + 1}-${column}`]);
    }
  }
  return { vertices, edges };
}

function toGraph(
  vertices: string[],
  edges: Array<[string, string]>,
): { nodes: StDagNode[]; edges: StDagEdge[] } {
  return {
    nodes: vertices.map((id) => ({ id })),
    edges: edges.map(([source, target]) => ({ source, target })),
  };
}

describe("平面性检查：非平面图", () => {
  it("K5 非平面，并给出可读 witness", () => {
    const k5 = completeGraph(["a", "b", "c", "d", "e"]);
    const result = test(k5.vertices, k5.edges);
    expect(result.planar).toBe(false);

    const witness = result.witness as PlanarityWitness;
    expect(witness.reason).toBe("no-admissible-face");
    expect(witness.blockEdges).toHaveLength(10);
    expect(witness.attachments.length).toBeGreaterThanOrEqual(2);
    expect(witness.message).toContain("不可平面");
  });

  it("K3,3 非平面", () => {
    const k33 = completeBipartite(["l0", "l1", "l2"], ["r0", "r1", "r2"]);
    expect(test(k33.vertices, k33.edges).planar).toBe(false);
  });

  it("K3,3 细分一条边后仍非平面", () => {
    const k33 = completeBipartite(["l0", "l1", "l2"], ["r0", "r1", "r2"]);
    const edges: Array<[string, string]> = [];
    for (const [source, target] of k33.edges) {
      if (source === "l0" && target === "r0") {
        edges.push(["l0", "x"], ["x", "r0"]);
      } else {
        edges.push([source, target]);
      }
    }
    expect(test([...k33.vertices, "x"], edges).planar).toBe(false);
  });

  it("Petersen 图非平面（满足欧拉上界，不能靠计数判定）", () => {
    const vertices = ["0", "1", "2", "3", "4", "5", "6", "7", "8", "9"];
    const edges: Array<[string, string]> = [
      ["0", "1"],
      ["1", "2"],
      ["2", "3"],
      ["3", "4"],
      ["4", "0"],
      ["0", "5"],
      ["1", "6"],
      ["2", "7"],
      ["3", "8"],
      ["4", "9"],
      ["5", "7"],
      ["7", "9"],
      ["9", "6"],
      ["6", "8"],
      ["8", "5"],
    ];
    expect(vertices.length).toBe(10);
    expect(edges.length).toBe(15);
    expect(test(vertices, edges).planar).toBe(false);
  });

  it("不连通图只含一个 K5 也非平面，witness 只指向该块", () => {
    const k5 = completeGraph(["a", "b", "c", "d", "e"]);
    const result = test(
      [...k5.vertices, "x", "y", "z"],
      [...k5.edges, ["x", "y"], ["y", "z"], ["z", "x"]],
    );
    expect(result.planar).toBe(false);
    const witness = result.witness as PlanarityWitness;
    expect(witness.blockVertices).toHaveLength(5);
    expect(witness.blockEdges).toHaveLength(10);
  });

  it("两个 K5 共用割点仍非平面（块分解生效）", () => {
    const first = completeGraph(["s", "a", "b", "c", "d"]);
    const shared = "s";
    const secondVertices = ["e", "f", "g", "h"];
    const edges: Array<[string, string]> = [...first.edges];
    const members = [shared, ...secondVertices];
    for (let i = 0; i < members.length; i++) {
      for (let j = i + 1; j < members.length; j++) edges.push([members[i], members[j]]);
    }
    expect(test([...first.vertices, ...secondVertices], edges).planar).toBe(false);
  });
});

describe("平面性检查：平面图", () => {
  it("K4 平面", () => {
    const k4 = completeGraph(["a", "b", "c", "d"]);
    expect(test(k4.vertices, k4.edges).planar).toBe(true);
  });

  it("diamond 平面", () => {
    expect(
      test(
        ["s", "a", "b", "t"],
        [
          ["s", "a"],
          ["s", "b"],
          ["a", "b"],
          ["a", "t"],
          ["b", "t"],
        ],
      ).planar,
    ).toBe(true);
  });

  it("树平面（含桥与叶子）", () => {
    expect(
      test(
        ["a", "b", "c", "d", "e", "f", "g", "h"],
        [
          ["a", "b"],
          ["a", "c"],
          ["b", "d"],
          ["b", "e"],
          ["c", "f"],
          ["c", "g"],
          ["e", "h"],
        ],
      ).planar,
    ).toBe(true);
  });

  it("3x3 网格平面", () => {
    const g = grid(3, 3);
    expect(test(g.vertices, g.edges).planar).toBe(true);
  });

  it("带桥的两个三角形平面（割点 + 桥）", () => {
    expect(
      test(
        ["a", "b", "c", "d", "e", "f"],
        [
          ["a", "b"],
          ["b", "c"],
          ["c", "a"],
          ["c", "d"],
          ["d", "e"],
          ["e", "f"],
          ["f", "d"],
        ],
      ).planar,
    ).toBe(true);
  });

  it("不连通图：三角形 + 四边形 + 孤立点平面", () => {
    expect(
      test(
        ["a", "b", "c", "p", "q", "r", "s", "z"],
        [
          ["a", "b"],
          ["b", "c"],
          ["c", "a"],
          ["p", "q"],
          ["q", "r"],
          ["r", "s"],
          ["s", "p"],
        ],
      ).planar,
    ).toBe(true);
  });

  it("八面体（K2,2,2，12 条边的极大平面图）平面", () => {
    const left = ["a", "b"];
    const middle = ["c", "d"];
    const right = ["e", "f"];
    const edges: Array<[string, string]> = [];
    for (const u of left) for (const v of middle) edges.push([u, v]);
    for (const u of middle) for (const v of right) edges.push([u, v]);
    for (const u of left) for (const v of right) edges.push([u, v]);
    const result = test([...left, ...middle, ...right], edges);
    expect(edges.length).toBe(12);
    expect(result.planar).toBe(true);
  });

  it("5x5 网格（25 点 40 边）平面", () => {
    const g = grid(5, 5);
    expect(g.vertices.length).toBe(25);
    expect(g.edges.length).toBe(40);
    expect(test(g.vertices, g.edges).planar).toBe(true);
  });
});

describe("平面性检查：输入处理", () => {
  it("空图与单点图平面", () => {
    expect(test([], []).planar).toBe(true);
    expect(test(["only"], []).planar).toBe(true);
  });

  it("忽略边方向", () => {
    expect(
      test(
        ["a", "b", "c", "d"],
        [
          ["a", "b"],
          ["c", "b"],
          ["c", "d"],
          ["a", "d"],
        ],
      ).planar,
    ).toBe(true);

    const k33 = completeBipartite(["l0", "l1", "l2"], ["r0", "r1", "r2"]);
    const reversed = k33.edges.map(([source, target]) => [target, source] as [string, string]);
    expect(test(k33.vertices, reversed).planar).toBe(false);
  });

  it("自环与重复边不影响平面性", () => {
    expect(
      test(
        ["a", "b"],
        [
          ["a", "a"],
          ["a", "b"],
          ["b", "a"],
        ],
      ).planar,
    ).toBe(true);
  });

  it("顶点 id 重复时抛出带说明的 Error", () => {
    expect(() => test(["a", "a"], [])).toThrow(/顶点 id "a" 重复/);
  });

  it("边端点缺失时抛出带说明的 Error", () => {
    expect(() => test(["a"], [["a", "missing"]])).toThrow(/端点不在顶点集合中/);
  });
});

describe("平面性检查：接入 validateStDag", () => {
  it("diamond 是合法 st-planar", () => {
    const result = validateStDag(
      toGraph(
        ["s", "a", "b", "t"],
        [
          ["s", "a"],
          ["s", "b"],
          ["a", "t"],
          ["b", "t"],
        ],
      ),
      { planarity: checker },
    );
    expect(result.ok).toBe(true);
    expect(result.planar).toBe(true);
    expect(result.stPlanar).toBe(true);
  });

  it("4-cycle 反例：G 可平面，但补 s->t 后不可平面", () => {
    const result = validateStDag(
      toGraph(
        ["s", "a", "b", "c", "d", "t"],
        [
          ["s", "a"],
          ["s", "b"],
          ["a", "c"],
          ["a", "d"],
          ["b", "c"],
          ["b", "d"],
          ["c", "t"],
          ["d", "t"],
        ],
      ),
      { planarity: checker },
    );

    expect(result.ok).toBe(false);
    expect(result.planar).toBe(true);
    expect(result.stPlanar).toBe(false);
    expect(result.violations.map((violation) => violation.code)).toContain("not-st-planar");
    expect(result.witness).toBeDefined();
  });

  it("K5 定向为 DAG 后由 validateStDag 判为非平面", () => {
    const k5 = completeGraph(["a", "b", "c", "d", "e"]);
    const result = validateStDag(toGraph(k5.vertices, k5.edges), { planarity: checker });
    expect(result.ok).toBe(false);
    expect(result.planar).toBe(false);
    expect(result.violations.map((violation) => violation.code)).toContain("non-planar");
    expect(result.witness).toBeDefined();
  });

  it("K3,3 加唯一源汇后由 validateStDag 判为非平面", () => {
    const k33 = completeBipartite(["a", "b", "c"], ["d", "e", "f"]);
    const edges: Array<[string, string]> = [["s", "a"], ["s", "b"], ["s", "c"], ...k33.edges];
    for (const right of ["d", "e", "f"]) edges.push([right, "t"]);

    const result = validateStDag(toGraph(["s", ...k33.vertices, "t"], edges), {
      planarity: checker,
    });
    expect(result.ok).toBe(false);
    expect(result.planar).toBe(false);
    expect(result.violations.map((violation) => violation.code)).toContain("non-planar");
  });
});
