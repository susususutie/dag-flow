import { describe, expect, it } from "vite-plus/test";
import { validateStDag } from "../validate.ts";
import type { PlanarityChecker, StDagEdge, StDagNode } from "../../types/st-dag.ts";

const alwaysPlanar: PlanarityChecker = {
  test: () => ({ planar: true }),
};

function graph(
  nodes: string[],
  edges: Array<[string, string]>,
): {
  nodes: StDagNode[];
  edges: StDagEdge[];
} {
  return {
    nodes: nodes.map((id) => ({ id })),
    edges: edges.map(([source, target]) => ({ source, target })),
  };
}

const diamond = graph(
  ["s", "a", "b", "t"],
  [
    ["s", "a"],
    ["s", "b"],
    ["a", "t"],
    ["b", "t"],
  ],
);

describe("validateStDag 结构校验", () => {
  it("空图拒绝", () => {
    const result = validateStDag({ nodes: [], edges: [] });
    expect(result.ok).toBe(false);
    expect(result.violations.map((violation) => violation.code)).toContain("empty-graph");
  });

  it("重复节点 id 拒绝", () => {
    const result = validateStDag(graph(["a", "a"], []), { planarity: alwaysPlanar });
    expect(result.violations.map((violation) => violation.code)).toContain("duplicate-node-id");
  });

  it("缺失端点拒绝", () => {
    const result = validateStDag(graph(["a"], [["a", "b"]]), { planarity: alwaysPlanar });
    expect(result.violations.map((violation) => violation.code)).toContain("missing-endpoint");
  });

  it("自环拒绝", () => {
    const result = validateStDag(graph(["a"], [["a", "a"]]), { planarity: alwaysPlanar });
    expect(result.violations.map((violation) => violation.code)).toContain("self-loop");
  });

  it("重复边拒绝", () => {
    const result = validateStDag(
      graph(
        ["a", "b"],
        [
          ["a", "b"],
          ["a", "b"],
        ],
      ),
      { planarity: alwaysPlanar },
    );
    expect(result.violations.map((violation) => violation.code)).toContain("parallel-edge");
  });

  it("有环拒绝", () => {
    const result = validateStDag(
      graph(
        ["a", "b"],
        [
          ["a", "b"],
          ["b", "a"],
        ],
      ),
      { planarity: alwaysPlanar },
    );
    expect(result.violations.map((violation) => violation.code)).toContain("cycle");
  });

  it("多源拒绝", () => {
    const result = validateStDag(
      graph(
        ["s1", "s2", "t"],
        [
          ["s1", "t"],
          ["s2", "t"],
        ],
      ),
      { planarity: alwaysPlanar },
    );
    expect(result.violations.map((violation) => violation.code)).toContain("multiple-sources");
  });

  it("多汇拒绝", () => {
    const result = validateStDag(
      graph(
        ["s", "t1", "t2"],
        [
          ["s", "t1"],
          ["s", "t2"],
        ],
      ),
      { planarity: alwaysPlanar },
    );
    expect(result.violations.map((violation) => violation.code)).toContain("multiple-sinks");
  });
});

describe("validateStDag 合法输入与平面性", () => {
  it("单节点合法", () => {
    const result = validateStDag(graph(["only"], []), { planarity: alwaysPlanar });
    expect(result.ok).toBe(true);
    expect(result.source).toBe("only");
    expect(result.sink).toBe("only");
    expect(result.planar).toBe(true);
    expect(result.stPlanar).toBe(true);
  });

  it("合法 diamond 通过", () => {
    const result = validateStDag(diamond, { planarity: alwaysPlanar });
    expect(result.ok).toBe(true);
    expect(result.source).toBe("s");
    expect(result.sink).toBe("t");
    expect(result.violations).toEqual([]);
  });

  it("非平面输入拒绝", () => {
    const k5 = graph(
      ["1", "2", "3", "4", "5"],
      [
        ["1", "2"],
        ["1", "3"],
        ["1", "4"],
        ["1", "5"],
        ["2", "3"],
        ["2", "4"],
        ["2", "5"],
        ["3", "4"],
        ["3", "5"],
        ["4", "5"],
      ],
    );
    const result = validateStDag(k5, {
      planarity: { test: () => ({ planar: false, witness: "K5" }) },
    });
    expect(result.ok).toBe(false);
    expect(result.violations.map((violation) => violation.code)).toContain("non-planar");
  });

  it("可平面但 s/t 不同面时拒绝", () => {
    // 4-cycle 反例：G 有 8 条边；补 s->t 后 9 条边
    const counterexample = graph(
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
    );
    const result = validateStDag(counterexample, {
      planarity: {
        test: (_vertices, edges) => ({ planar: edges.length <= 8 }),
      },
    });
    expect(result.ok).toBe(false);
    expect(result.planar).toBe(true);
    expect(result.stPlanar).toBe(false);
    expect(result.violations.map((violation) => violation.code)).toContain("not-st-planar");
  });

  it("默认平面性检查器可用", () => {
    const result = validateStDag(diamond);
    expect(result.ok).toBe(true);
    expect(result.planar).toBe(true);
    expect(result.stPlanar).toBe(true);
    expect(result.layoutCompatible).toBe(true);
  });

  it("平面但非 flow-compatible 的 stDAG 被拒绝", () => {
    const k4 = graph(
      ["s", "a", "b", "t"],
      [
        ["s", "a"],
        ["s", "b"],
        ["s", "t"],
        ["a", "b"],
        ["a", "t"],
        ["b", "t"],
      ],
    );
    const result = validateStDag(k4);
    expect(result.ok).toBe(false);
    expect(result.planar).toBe(true);
    expect(result.stPlanar).toBe(true);
    expect(result.layoutCompatible).toBe(false);
    expect(result.violations.map((violation) => violation.code)).toContain("not-layout-compatible");
  });

  it("平面性检查器抛错时返回 planarity-unavailable", () => {
    const result = validateStDag(diamond, {
      planarity: {
        test: () => {
          throw new Error("checker unavailable");
        },
      },
    });
    expect(result.ok).toBe(false);
    expect(result.violations.map((violation) => violation.code)).toContain("planarity-unavailable");
  });
});
