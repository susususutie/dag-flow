import { describe, expect, it } from "vite-plus/test";
import type { StDagEdge, StDagNode } from "../../types/st-dag.ts";
import { insertNodeOnEdge, moveNodeToEdge } from "../editing.ts";
import type { StDagEditOutcome } from "../../types/canvas.ts";

function makeGraph(nodes: string[], edges: Array<[string, string]>) {
  return {
    nodes: nodes.map((id): StDagNode => ({ id })),
    edges: edges.map(([source, target]): StDagEdge => ({ source, target })),
  };
}

function edgePairs(edges: StDagEdge[]): string[] {
  return edges.map((edge) => `${edge.source}->${edge.target}`).sort();
}

function expectFailure(outcome: StDagEditOutcome) {
  if (outcome.ok) throw new Error("预期编辑被拒绝");
  return outcome;
}

describe("insertNodeOnEdge", () => {
  it("把 u->v 拆成 u->new->v", () => {
    const graph = makeGraph(
      ["s", "a", "b", "t"],
      [
        ["s", "a"],
        ["a", "b"],
        ["b", "t"],
      ],
    );

    const outcome = insertNodeOnEdge(graph.nodes, graph.edges, "a->b", { id: "x" });
    if (!outcome.ok) throw new Error(outcome.message);

    expect(outcome.nodes.map((node) => node.id)).toEqual(["s", "a", "b", "t", "x"]);
    expect(edgePairs(outcome.edges)).toEqual(["a->x", "b->t", "s->a", "x->b"]);
  });

  it("拒绝重复节点 id", () => {
    const graph = makeGraph(["a", "b"], [["a", "b"]]);
    const outcome = insertNodeOnEdge(graph.nodes, graph.edges, "a->b", { id: "a" });

    expect(expectFailure(outcome).code).toBe("duplicate-node-id");
  });

  it("拒绝重复边", () => {
    const graph = makeGraph(
      ["a", "b"],
      [
        ["a", "b"],
        ["a", "y"],
      ],
    );
    const outcome = insertNodeOnEdge(graph.nodes, graph.edges, "a->b", { id: "y" });

    expect(expectFailure(outcome).code).toBe("duplicate-edge");
  });

  it("拒绝自环", () => {
    const graph = makeGraph(["a"], [["a", "a"]]);
    const outcome = insertNodeOnEdge(graph.nodes, graph.edges, "a->a", { id: "x" });

    expect(expectFailure(outcome).code).toBe("self-loop");
  });

  it("拒绝不存在的边", () => {
    const graph = makeGraph(["a", "b"], [["a", "b"]]);
    const outcome = insertNodeOnEdge(graph.nodes, graph.edges, "missing", { id: "x" });

    expect(expectFailure(outcome).code).toBe("edge-not-found");
  });
});

describe("moveNodeToEdge", () => {
  const graph = makeGraph(
    ["s", "a", "x", "b", "t", "c", "d"],
    [
      ["s", "a"],
      ["a", "x"],
      ["x", "b"],
      ["b", "t"],
      ["s", "c"],
      ["c", "d"],
      ["d", "t"],
    ],
  );

  it("修复原位置后把链式节点插入目标边", () => {
    const outcome = moveNodeToEdge(graph.nodes, graph.edges, "x", "c->d");
    if (!outcome.ok) throw new Error(outcome.message);

    expect(outcome.nodes).toBe(graph.nodes);
    expect(edgePairs(outcome.edges)).toEqual([
      "a->b",
      "b->t",
      "c->x",
      "d->t",
      "s->a",
      "s->c",
      "x->d",
    ]);
  });

  it("拒绝移动源节点", () => {
    const outcome = moveNodeToEdge(graph.nodes, graph.edges, "s", "c->d");
    const failure = expectFailure(outcome);

    expect(failure.code).toBe("not-chain-node");
    expect(failure.message).toContain("源节点");
  });

  it("拒绝移动汇节点", () => {
    const outcome = moveNodeToEdge(graph.nodes, graph.edges, "t", "c->d");
    const failure = expectFailure(outcome);

    expect(failure.code).toBe("not-chain-node");
    expect(failure.message).toContain("汇节点");
  });

  it("拒绝移动分支节点", () => {
    const branchGraph = makeGraph(
      ["s", "a", "b", "x", "t"],
      [
        ["s", "a"],
        ["a", "x"],
        ["a", "b"],
        ["x", "t"],
        ["b", "t"],
      ],
    );
    const outcome = moveNodeToEdge(branchGraph.nodes, branchGraph.edges, "a", "x->t");
    const failure = expectFailure(outcome);

    expect(failure.code).toBe("not-chain-node");
    expect(failure.message).toContain("分支节点");
  });

  it("拒绝把节点移动到自身相邻边", () => {
    const outcome = moveNodeToEdge(graph.nodes, graph.edges, "x", "a->x");

    expect(expectFailure(outcome).code).toBe("incident-edge");
  });

  it("拒绝修复原位置时产生重复边", () => {
    const duplicateRepair = makeGraph(
      ["s", "a", "x", "b", "t", "c", "d"],
      [
        ["s", "a"],
        ["a", "x"],
        ["x", "b"],
        ["b", "t"],
        ["a", "b"],
        ["s", "c"],
        ["c", "d"],
        ["d", "t"],
      ],
    );
    const outcome = moveNodeToEdge(duplicateRepair.nodes, duplicateRepair.edges, "x", "c->d");

    expect(expectFailure(outcome).code).toBe("duplicate-edge");
  });

  it("拒绝自环目标边", () => {
    const selfLoop = makeGraph(
      ["s", "a", "x", "b", "t", "c"],
      [
        ["s", "a"],
        ["a", "x"],
        ["x", "b"],
        ["b", "t"],
        ["c", "c"],
      ],
    );
    const outcome = moveNodeToEdge(selfLoop.nodes, selfLoop.edges, "x", "c->c");

    expect(expectFailure(outcome).code).toBe("self-loop");
  });

  it("拒绝不存在的节点或目标边", () => {
    expect(expectFailure(moveNodeToEdge(graph.nodes, graph.edges, "missing", "c->d")).code).toBe(
      "node-not-found",
    );
    expect(expectFailure(moveNodeToEdge(graph.nodes, graph.edges, "x", "missing")).code).toBe(
      "edge-not-found",
    );
  });
});
