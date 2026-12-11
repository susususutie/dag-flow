import { describe, expect, it } from "vite-plus/test";
import type { StDagEdge, StDagNode } from "../../../types/st-dag.ts";
import { buildLayoutStructure } from "../structure.ts";

function graph(
  nodeIds: string[],
  pairs: Array<[string, string]>,
): { nodes: StDagNode[]; edges: StDagEdge[] } {
  return {
    nodes: nodeIds.map((id) => ({ id })),
    edges: pairs.map(([source, target]) => ({ source, target })),
  };
}

function expectSteps(
  result: ReturnType<typeof buildLayoutStructure>,
): Extract<ReturnType<typeof buildLayoutStructure>, { ok: true }>["structure"]["steps"] {
  if (!result.ok) throw new Error(result.reason);
  return result.structure.steps;
}

describe("buildLayoutStructure", () => {
  it("串行链分解为串行步骤", () => {
    const result = buildLayoutStructure(
      graph(
        ["s", "a", "b", "t"],
        [
          ["s", "a"],
          ["a", "b"],
          ["b", "t"],
        ],
      ),
    );
    expect(expectSteps(result)).toEqual(["s", "a", "b", "t"]);
  });

  it("diamond 分解为并行组", () => {
    const result = buildLayoutStructure(
      graph(
        ["s", "a", "b", "t"],
        [
          ["s", "a"],
          ["s", "b"],
          ["a", "t"],
          ["b", "t"],
        ],
      ),
    );
    expect(expectSteps(result)).toEqual(["s", [["a"], ["b"]], "t"]);
  });

  it("三路并行、其中一路组内串行", () => {
    const result = buildLayoutStructure(
      graph(
        ["s", "a", "b1", "b2-1", "b2-2", "b3", "t"],
        [
          ["s", "a"],
          ["a", "b1"],
          ["a", "b2-1"],
          ["b2-1", "b2-2"],
          ["a", "b3"],
          ["b1", "t"],
          ["b2-2", "t"],
          ["b3", "t"],
        ],
      ),
    );
    expect(expectSteps(result)).toEqual(["s", "a", [["b1"], ["b2-1", "b2-2"], ["b3"]], "t"]);
  });

  it("连续两个并行组", () => {
    const result = buildLayoutStructure(
      graph(
        ["s", "a1", "a2", "m", "b1", "b2", "t"],
        [
          ["s", "a1"],
          ["s", "a2"],
          ["a1", "m"],
          ["a2", "m"],
          ["m", "b1"],
          ["m", "b2"],
          ["b1", "t"],
          ["b2", "t"],
        ],
      ),
    );
    expect(expectSteps(result)).toEqual(["s", [["a1"], ["a2"]], "m", [["b1"], ["b2"]], "t"]);
  });

  it("K4 单源单汇平面图不是两端串并联，拒绝", () => {
    const result = buildLayoutStructure(
      graph(
        ["s", "a", "b", "t"],
        [
          ["s", "a"],
          ["s", "b"],
          ["s", "t"],
          ["a", "b"],
          ["a", "t"],
          ["b", "t"],
        ],
      ),
    );
    expect(result.ok).toBe(false);
  });

  it("直接 s->t 与并行分支共存时拒绝空并行路径", () => {
    const result = buildLayoutStructure(
      graph(
        ["s", "a", "t"],
        [
          ["s", "a"],
          ["a", "t"],
          ["s", "t"],
        ],
      ),
    );
    expect(result.ok).toBe(false);
  });
});
