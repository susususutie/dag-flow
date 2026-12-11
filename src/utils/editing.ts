import type { StDagEdge, StDagNode } from "../types/st-dag.ts";
import type { StDagEditFailureCode, StDagEditOutcome } from "../types/canvas.ts";

/** 边 id 与 validateStDag 的默认规则保持一致 */
export function getEdgeId(edge: StDagEdge): string {
  return edge.id ?? `${edge.source}->${edge.target}`;
}

function failure(code: StDagEditFailureCode, message: string): StDagEditOutcome {
  return { ok: false, code, message };
}

function pairKey(source: string, target: string): string {
  return `${source}->${target}`;
}

function collectPairs(edges: StDagEdge[]): Set<string> {
  return new Set(edges.map((edge) => pairKey(edge.source, edge.target)));
}

/**
 * 把边 u->v 拆成 u->new->v。
 *
 * 不做整图校验与布局；自环、重复边、重复节点等局部冲突在此拒绝。
 * shortcut: 拆分出的两条边使用默认 id，不继承原边 data，接入边编辑 UI 时再约定归属。
 */
export function insertNodeOnEdge(
  nodes: StDagNode[],
  edges: StDagEdge[],
  edgeId: string,
  node: StDagNode,
): StDagEditOutcome {
  if (nodes.some((item) => item.id === node.id)) {
    return failure("duplicate-node-id", `节点 id "${node.id}" 已存在`);
  }

  const targetIndex = edges.findIndex((edge) => getEdgeId(edge) === edgeId);
  if (targetIndex < 0) {
    return failure("edge-not-found", `找不到边 "${edgeId}"`);
  }

  const target = edges[targetIndex];
  if (target.source === target.target) {
    return failure("self-loop", `边 "${edgeId}" 是自环，不能插入节点`);
  }
  if (target.source === node.id || target.target === node.id) {
    return failure("self-loop", `节点 id "${node.id}" 与目标边端点冲突`);
  }

  const pairs = collectPairs(edges);
  const nextPairs = [
    [target.source, node.id],
    [node.id, target.target],
  ] as const;
  for (const [source, nextTarget] of nextPairs) {
    if (source === nextTarget) {
      return failure("self-loop", "插入节点会产生自环");
    }
    if (pairs.has(pairKey(source, nextTarget))) {
      return failure("duplicate-edge", `插入节点会产生重复边 "${pairKey(source, nextTarget)}"`);
    }
  }

  const remaining = edges.filter((_, index) => index !== targetIndex);
  return {
    ok: true,
    nodes: [...nodes, node],
    edges: [
      ...remaining,
      { source: target.source, target: node.id },
      { source: node.id, target: target.target },
    ],
  };
}

function chainFailureMessage(indegree: number, outdegree: number): string {
  if (indegree === 0 && outdegree === 0) return "孤立节点没有可修复的原位置";
  if (indegree === 0) return "不能移动源节点";
  if (outdegree === 0) return "不能移动汇节点";
  return "不能移动分支节点，仅允许入度=出度=1 的链式节点";
}

/**
 * 把链式节点从原位置摘下并插入到目标边。
 *
 * 仅允许入度=出度=1 的节点：先修复 predecessor->successor，再拆目标边。
 * 不做整图校验与布局；失败时返回原因，调用方保持原图。
 */
export function moveNodeToEdge(
  nodes: StDagNode[],
  edges: StDagEdge[],
  nodeId: string,
  edgeId: string,
): StDagEditOutcome {
  if (!nodes.some((node) => node.id === nodeId)) {
    return failure("node-not-found", `找不到节点 "${nodeId}"`);
  }

  const incoming = edges.filter((edge) => edge.target === nodeId);
  const outgoing = edges.filter((edge) => edge.source === nodeId);
  if (incoming.length !== 1 || outgoing.length !== 1) {
    return failure("not-chain-node", chainFailureMessage(incoming.length, outgoing.length));
  }

  const targetIndex = edges.findIndex((edge) => getEdgeId(edge) === edgeId);
  if (targetIndex < 0) {
    return failure("edge-not-found", `找不到目标边 "${edgeId}"`);
  }

  const target = edges[targetIndex];
  if (target.source === target.target) {
    return failure("self-loop", `目标边 "${edgeId}" 是自环`);
  }
  if (target.source === nodeId || target.target === nodeId) {
    return failure("incident-edge", `目标边 "${edgeId}" 与待移动节点相邻`);
  }

  const incomingEdge = incoming[0];
  const outgoingEdge = outgoing[0];
  const incomingIndex = edges.indexOf(incomingEdge);
  const outgoingIndex = edges.indexOf(outgoingEdge);
  const base = edges.filter(
    (_, index) => index !== incomingIndex && index !== outgoingIndex && index !== targetIndex,
  );

  const repaired: StDagEdge = { source: incomingEdge.source, target: outgoingEdge.target };
  if (repaired.source === repaired.target) {
    return failure("self-loop", "修复原位置会产生自环");
  }

  const pairs = collectPairs(base);
  if (pairs.has(pairKey(repaired.source, repaired.target))) {
    return failure(
      "duplicate-edge",
      `修复原位置会产生重复边 "${pairKey(repaired.source, repaired.target)}"`,
    );
  }
  pairs.add(pairKey(repaired.source, repaired.target));

  const splitEdges: StDagEdge[] = [
    { source: target.source, target: nodeId },
    { source: nodeId, target: target.target },
  ];
  for (const edge of splitEdges) {
    if (edge.source === edge.target) {
      return failure("self-loop", "移动节点会产生自环");
    }
    const pair = pairKey(edge.source, edge.target);
    if (pairs.has(pair)) {
      return failure("duplicate-edge", `移动节点会产生重复边 "${pair}"`);
    }
    pairs.add(pair);
  }

  return {
    ok: true,
    nodes,
    edges: [...base, repaired, ...splitEdges],
  };
}
