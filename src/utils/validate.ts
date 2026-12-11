import { buildLayoutStructure } from "./layout/structure.ts";
import { createPlanarityChecker } from "./planarity.ts";
import type {
  GraphViolation,
  PlanarityChecker,
  StDagEdge,
  StDagGraph,
  StDagValidation,
  StDagValidationOptions,
} from "../types/st-dag.ts";

const defaultPlanarityChecker = createPlanarityChecker();

function checkLayoutCompatibility(graph: StDagGraph): { ok: true } | { ok: false; reason: string } {
  const built = buildLayoutStructure(graph);
  return built.ok ? { ok: true } : { ok: false, reason: built.reason };
}

interface NormalizedEdge {
  id: string;
  source: string;
  target: string;
}

function defaultEdgeId(edge: StDagEdge): string {
  return `${edge.source}->${edge.target}`;
}

function pushViolation(
  violations: GraphViolation[],
  code: GraphViolation["code"],
  message: string,
  detail: Pick<GraphViolation, "nodeIds" | "edgeIds"> = {},
): void {
  violations.push({ code, message, ...detail });
}

function normalizeEdges(
  edges: StDagEdge[],
  violations: GraphViolation[],
  allowParallelEdges: boolean,
): NormalizedEdge[] {
  const normalized: NormalizedEdge[] = [];
  const ids = new Set<string>();
  const pairs = new Set<string>();

  for (const edge of edges) {
    if (edge.id !== undefined && (typeof edge.id !== "string" || edge.id.length === 0)) {
      pushViolation(violations, "invalid-edge-id", "边 id 必须是非空字符串");
      continue;
    }
    const id = edge.id ?? defaultEdgeId(edge);
    const pair = `${edge.source}->${edge.target}`;
    if (!allowParallelEdges && pairs.has(pair)) {
      pushViolation(violations, "parallel-edge", `存在重复边 "${pair}"`, { edgeIds: [id] });
      continue;
    }
    if (ids.has(id)) {
      pushViolation(violations, "duplicate-edge-id", `边 id "${id}" 重复`, { edgeIds: [id] });
      continue;
    }
    ids.add(id);
    pairs.add(pair);
    normalized.push({ id, source: edge.source, target: edge.target });
  }

  return normalized;
}

function findCyclicNodes(nodeIds: string[], edges: NormalizedEdge[]): string[] {
  const indegree = new Map(nodeIds.map((id) => [id, 0]));
  const successors = new Map<string, string[]>();
  for (const edge of edges) {
    indegree.set(edge.target, (indegree.get(edge.target) ?? 0) + 1);
    const list = successors.get(edge.source);
    if (list) list.push(edge.target);
    else successors.set(edge.source, [edge.target]);
  }

  const queue = nodeIds.filter((id) => (indegree.get(id) ?? 0) === 0);
  const visited = new Set<string>();
  for (let index = 0; index < queue.length; index++) {
    const id = queue[index];
    visited.add(id);
    for (const next of successors.get(id) ?? []) {
      const nextIndegree = (indegree.get(next) ?? 1) - 1;
      indegree.set(next, nextIndegree);
      if (nextIndegree === 0) queue.push(next);
    }
  }

  return nodeIds.filter((id) => !visited.has(id));
}

function checkPlanarity(
  checker: PlanarityChecker,
  nodeIds: string[],
  edges: NormalizedEdge[],
): { planar: boolean; witness?: unknown; error?: string } {
  try {
    const result = checker.test(
      nodeIds,
      edges.map((edge) => ({ source: edge.source, target: edge.target })),
    );
    return { planar: result.planar, witness: result.witness };
  } catch (error) {
    return {
      planar: false,
      error: error instanceof Error ? error.message : String(error),
    };
  }
}

/**
 * stDAG 数据校验。
 *
 * 顺序：结构/端点/简单图 -> 无环 -> 单源单汇 -> G 可平面 -> G+(s,t) 可平面。
 * 平面性是无向图性质；方向性由无环与单源单汇承担。st-planar 的补边为 s->t。
 */
export function validateStDag(
  graph: StDagGraph,
  options: StDagValidationOptions = {},
): StDagValidation {
  const violations: GraphViolation[] = [];
  const { nodes, edges } = graph;
  if (nodes.length === 0) {
    pushViolation(violations, "empty-graph", "图不能为空");
    return { ok: false, violations };
  }

  const nodeIds: string[] = [];
  const nodeIdSet = new Set<string>();
  for (const node of nodes) {
    if (typeof node.id !== "string" || node.id.length === 0) {
      pushViolation(violations, "invalid-node-id", "节点 id 必须是非空字符串");
      continue;
    }
    if (nodeIdSet.has(node.id)) {
      pushViolation(violations, "duplicate-node-id", `节点 id "${node.id}" 重复`, {
        nodeIds: [node.id],
      });
      continue;
    }
    nodeIdSet.add(node.id);
    nodeIds.push(node.id);
  }

  const normalizedEdges = normalizeEdges(edges, violations, options.allowParallelEdges ?? false);

  for (const edge of normalizedEdges) {
    if (!nodeIdSet.has(edge.source) || !nodeIdSet.has(edge.target)) {
      pushViolation(violations, "missing-endpoint", `边 "${edge.id}" 的端点不存在`, {
        edgeIds: [edge.id],
      });
      continue;
    }
    if (edge.source === edge.target) {
      pushViolation(violations, "self-loop", `边 "${edge.id}" 是自环`, {
        edgeIds: [edge.id],
        nodeIds: [edge.source],
      });
    }
  }

  if (violations.length > 0) {
    return { ok: false, violations };
  }

  const cyclicNodes = findCyclicNodes(nodeIds, normalizedEdges);
  if (cyclicNodes.length > 0) {
    pushViolation(violations, "cycle", "图包含有向环", { nodeIds: cyclicNodes });
    return { ok: false, violations };
  }

  const indegree = new Map(nodeIds.map((id) => [id, 0]));
  const outdegree = new Map(nodeIds.map((id) => [id, 0]));
  for (const edge of normalizedEdges) {
    outdegree.set(edge.source, (outdegree.get(edge.source) ?? 0) + 1);
    indegree.set(edge.target, (indegree.get(edge.target) ?? 0) + 1);
  }
  const sources = nodeIds.filter((id) => (indegree.get(id) ?? 0) === 0);
  const sinks = nodeIds.filter((id) => (outdegree.get(id) ?? 0) === 0);

  if (sources.length === 0) {
    pushViolation(violations, "no-source", "找不到源节点");
  } else if (sources.length > 1) {
    pushViolation(violations, "multiple-sources", "存在多个源节点", { nodeIds: sources });
  }
  if (sinks.length === 0) {
    pushViolation(violations, "no-sink", "找不到汇节点");
  } else if (sinks.length > 1) {
    pushViolation(violations, "multiple-sinks", "存在多个汇节点", { nodeIds: sinks });
  }

  if (violations.length > 0) {
    return {
      ok: false,
      source: sources.length === 1 ? sources[0] : undefined,
      sink: sinks.length === 1 ? sinks[0] : undefined,
      violations,
    };
  }

  const source = sources[0];
  const sink = sinks[0];

  // 单节点图：source === sink，无自环可补，视为合法
  if (source === sink) {
    return {
      ok: true,
      source,
      sink,
      planar: true,
      stPlanar: true,
      layoutCompatible: true,
      violations,
    };
  }

  const checker = options.planarity ?? defaultPlanarityChecker;
  const planarResult = checkPlanarity(checker, nodeIds, normalizedEdges);
  if (planarResult.error !== undefined) {
    pushViolation(violations, "planarity-unavailable", `平面性检查失败：${planarResult.error}`);
    return { ok: false, source, sink, violations };
  }
  if (!planarResult.planar) {
    pushViolation(violations, "non-planar", "底层无向图不可平面", {
      edgeIds: normalizedEdges.map((edge) => edge.id),
    });
    return {
      ok: false,
      source,
      sink,
      planar: false,
      stPlanar: false,
      violations,
      witness: planarResult.witness,
    };
  }

  const hasSourceToSink = normalizedEdges.some(
    (edge) => edge.source === source && edge.target === sink,
  );
  const stResult = hasSourceToSink
    ? planarResult
    : checkPlanarity(checker, nodeIds, [
        ...normalizedEdges,
        { id: `${source}->${sink}`, source, target: sink },
      ]);

  if (stResult.error !== undefined) {
    pushViolation(violations, "planarity-unavailable", `st-planar 检查失败：${stResult.error}`);
    return { ok: false, source, sink, planar: true, violations };
  }

  if (!stResult.planar) {
    pushViolation(
      violations,
      "not-st-planar",
      "图可平面，但 s 与 t 不在同一面；补 s->t 后不可平面，因此不是 st-planar",
      { nodeIds: [source, sink] },
    );
    return {
      ok: false,
      source,
      sink,
      planar: true,
      stPlanar: false,
      violations,
      witness: stResult.witness,
    };
  }

  const layoutCheck = checkLayoutCompatibility(graph);
  if (!layoutCheck.ok) {
    pushViolation(
      violations,
      "not-layout-compatible",
      `图不是可布局的两端串并联结构：${layoutCheck.reason}`,
      { nodeIds: [source, sink] },
    );
    return {
      ok: false,
      source,
      sink,
      planar: true,
      stPlanar: true,
      layoutCompatible: false,
      violations,
    };
  }

  return {
    ok: true,
    source,
    sink,
    planar: true,
    stPlanar: true,
    layoutCompatible: true,
    violations,
  };
}
