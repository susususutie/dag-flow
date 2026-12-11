import type { StDagEdge, StDagGraph } from "../../types/st-dag.ts";

/** 布局专用的串并联分解；不暴露旧 flow 数据模型。 */
export type LayoutPath = string[];
export type LayoutGroup = LayoutPath[];
export type LayoutStep = string | LayoutGroup;

export interface LayoutStructure {
  steps: LayoutStep[];
  source: string;
  sink: string;
}

interface LeafTree {
  kind: "edge";
  u: string;
  v: string;
  /** 原始边顺序，用于并行分支的稳定排序 */
  order: number;
}

interface SeriesTree {
  kind: "series";
  left: Tree;
  right: Tree;
  via: string;
}

interface ParallelTree {
  kind: "parallel";
  u: string;
  v: string;
  branches: Tree[];
}

type Tree = LeafTree | SeriesTree | ParallelTree;

interface WorkingEdge {
  u: string;
  v: string;
  tree: Tree;
}

export type BuildStructureResult =
  | { ok: true; structure: LayoutStructure }
  | { ok: false; reason: string };

type Sequence = LayoutStep[];

function edgeKey(source: string, target: string): string {
  return `${source}->${target}`;
}

function pairKeySet(edges: StDagEdge[]): Set<string> {
  return new Set(edges.map((edge) => edgeKey(edge.source, edge.target)));
}

/** 由布局分解反推逻辑边，用于确认分解没有丢失/增加边。 */
export function stepsToEdges(steps: LayoutStep[]): Array<{ source: string; target: string }> {
  const result: Array<{ source: string; target: string }> = [];
  let previousTails: string[] = [];
  for (const step of steps) {
    if (typeof step === "string") {
      for (const tail of previousTails) result.push({ source: tail, target: step });
      previousTails = [step];
      continue;
    }
    const heads: string[] = [];
    const tails: string[] = [];
    for (const path of step) {
      if (path.length === 0) continue;
      for (let index = 1; index < path.length; index++) {
        result.push({ source: path[index - 1], target: path[index] });
      }
      heads.push(path[0]);
      tails.push(path[path.length - 1]);
    }
    for (const tail of previousTails) {
      for (const head of heads) result.push({ source: tail, target: head });
    }
    previousTails = tails;
  }
  return result;
}

/** 把 series composition 的两段序列合并，去掉共享端点。 */
function mergeSequence(left: Sequence, right: Sequence, via: string): Sequence {
  if (left.length === 0) return [...right];
  if (right.length === 0) return [...left];
  const leftLast = left[left.length - 1];
  const rightFirst = right[0];
  if (leftLast !== via || rightFirst !== via) {
    throw new Error(`内部错误：series 组合在 ${via} 处不连续`);
  }
  if (typeof leftLast !== "string" || typeof rightFirst !== "string") {
    throw new Error("内部错误：series 组合的共享端点不能是 parallel group");
  }
  return [...left, ...right.slice(1)];
}

function minOrder(tree: Tree): number {
  switch (tree.kind) {
    case "edge":
      return tree.order;
    case "series":
      return Math.min(minOrder(tree.left), minOrder(tree.right));
    case "parallel":
      return Math.min(...tree.branches.map(minOrder));
  }
}

function toSequence(tree: Tree): Sequence {
  switch (tree.kind) {
    case "edge":
      return [tree.u, tree.v];
    case "series":
      return mergeSequence(toSequence(tree.left), toSequence(tree.right), tree.via);
    case "parallel": {
      const orderedBranches = [...tree.branches].sort(
        (first, second) => minOrder(first) - minOrder(second),
      );
      const group: LayoutGroup = orderedBranches.map((branch) => {
        const sequence = toSequence(branch);
        if (sequence.some((step) => typeof step !== "string")) {
          throw new Error("不支持嵌套并行组：布局要求 one-level parallel groups");
        }
        if (sequence[0] !== tree.u || sequence[sequence.length - 1] !== tree.v) {
          throw new Error("内部错误：parallel 分支端点与组合端点不一致");
        }
        const path = sequence.slice(1, -1) as LayoutPath;
        if (path.length === 0) {
          throw new Error("不支持空并行路径：并行分支至少需要一个中间节点");
        }
        return path;
      });
      if (group.length < 2) {
        throw new Error("内部错误：parallel 组合少于两个分支");
      }
      return [tree.u, group, tree.v];
    }
    default:
      throw new Error("内部错误：未知 tree 类型");
  }
}

function findSourceAndSink(graph: StDagGraph): { source: string; sink: string } | string {
  const indegree = new Map(graph.nodes.map((node) => [node.id, 0]));
  const outdegree = new Map(graph.nodes.map((node) => [node.id, 0]));
  for (const edge of graph.edges) {
    if (!indegree.has(edge.source) || !indegree.has(edge.target)) {
      return "布局结构构建失败：边端点不在节点集合中";
    }
    outdegree.set(edge.source, (outdegree.get(edge.source) ?? 0) + 1);
    indegree.set(edge.target, (indegree.get(edge.target) ?? 0) + 1);
  }
  const sources = graph.nodes.filter((node) => (indegree.get(node.id) ?? 0) === 0);
  const sinks = graph.nodes.filter((node) => (outdegree.get(node.id) ?? 0) === 0);
  if (sources.length !== 1 || sinks.length !== 1) {
    return "布局结构构建失败：需要恰好一个源节点和一个汇节点";
  }
  return { source: sources[0].id, sink: sinks[0].id };
}

/**
 * 把可布局的两端串并联 stDAG 分解为布局专用结构。
 *
 * 该结构只服务布局计算，不是旧 flow 数据模型：
 * - 串行链；
 * - 串行链之间的 one-level parallel groups；
 * - 不支持嵌套并行组、空并行路径或非串并联结构。
 */
export function buildLayoutStructure(graph: StDagGraph): BuildStructureResult {
  if (graph.nodes.length === 0) return { ok: false, reason: "空图不能构建布局结构" };
  if (graph.nodes.length === 1 && graph.edges.length === 0) {
    return {
      ok: true,
      structure: { steps: [graph.nodes[0].id], source: graph.nodes[0].id, sink: graph.nodes[0].id },
    };
  }

  const endpoints = findSourceAndSink(graph);
  if (typeof endpoints === "string") return { ok: false, reason: endpoints };
  const { source, sink } = endpoints;

  let edges: WorkingEdge[] = graph.edges.map((edge, index) => ({
    u: edge.source,
    v: edge.target,
    tree: { kind: "edge", u: edge.source, v: edge.target, order: index },
  }));

  const nodeIds = graph.nodes.map((node) => node.id).sort();
  let changed = true;
  while (changed) {
    changed = false;

    // 优先 series reduction：入度=出度=1 的中间节点
    for (const nodeId of nodeIds) {
      if (nodeId === source || nodeId === sink) continue;
      const incoming = edges
        .map((edge, index) => ({ edge, index }))
        .filter(({ edge }) => edge.v === nodeId);
      const outgoing = edges
        .map((edge, index) => ({ edge, index }))
        .filter(({ edge }) => edge.u === nodeId);
      if (incoming.length !== 1 || outgoing.length !== 1) continue;

      const incomingEdge = incoming[0].edge;
      const outgoingEdge = outgoing[0].edge;
      const remove = new Set([incoming[0].index, outgoing[0].index]);
      const next = edges.filter((_, index) => !remove.has(index));
      next.push({
        u: incomingEdge.u,
        v: outgoingEdge.v,
        tree: {
          kind: "series",
          left: incomingEdge.tree,
          right: outgoingEdge.tree,
          via: nodeId,
        },
      });
      edges = next;
      changed = true;
      break;
    }
    if (changed) continue;

    // 再尝试 parallel merge：同 u->v 的两条边
    const groups = new Map<string, Array<{ edge: WorkingEdge; index: number }>>();
    for (let index = 0; index < edges.length; index++) {
      const edge = edges[index];
      const key = edgeKey(edge.u, edge.v);
      const group = groups.get(key);
      if (group) group.push({ edge, index });
      else groups.set(key, [{ edge, index }]);
    }
    for (const key of [...groups.keys()].sort()) {
      const group = groups.get(key)!;
      if (group.length < 2) continue;
      const first = group[0];
      const second = group[1];
      const remove = new Set([first.index, second.index]);
      const next = edges.filter((_, index) => !remove.has(index));
      const branches = [
        ...(first.edge.tree.kind === "parallel" ? first.edge.tree.branches : [first.edge.tree]),
        ...(second.edge.tree.kind === "parallel" ? second.edge.tree.branches : [second.edge.tree]),
      ];
      next.push({
        u: first.edge.u,
        v: first.edge.v,
        tree: { kind: "parallel", u: first.edge.u, v: first.edge.v, branches },
      });
      edges = next;
      changed = true;
      break;
    }
  }

  if (edges.length !== 1 || edges[0].u !== source || edges[0].v !== sink) {
    return {
      ok: false,
      reason: "图不是可布局的串并联结构；可能存在桥接、交叉分支或嵌套并行组",
    };
  }

  try {
    const sequence = toSequence(edges[0].tree);
    const steps = sequence as LayoutStep[];
    const expected = pairKeySet(graph.edges);
    const actual = pairKeySet(
      stepsToEdges(steps).map((edge) => ({ ...edge, id: `${edge.source}->${edge.target}` })),
    );
    if (expected.size !== actual.size || [...expected].some((key) => !actual.has(key))) {
      return {
        ok: false,
        reason: "串并联分解无法复现原始边集；该图超出当前布局范围",
      };
    }
    return { ok: true, structure: { steps, source, sink } };
  } catch (error) {
    return {
      ok: false,
      reason: error instanceof Error ? error.message : String(error),
    };
  }
}
