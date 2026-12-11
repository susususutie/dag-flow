import type { PlanarityChecker, PlanarityResult } from "../types/st-dag.ts";

/**
 * 非平面 witness：DMP 路径嵌入过程中，某个片段的所有附着点无法共面。
 * 块内边集与片段边集都是完整、可读的原始边，便于定位违规子图。
 */
export interface PlanarityWitness {
  reason: "no-admissible-face";
  message: string;
  blockVertices: string[];
  blockEdges: Array<[string, string]>;
  segmentVertices: string[];
  segmentEdges: Array<[string, string]>;
  attachments: string[];
}

interface Edge {
  u: number;
  v: number;
}

interface Face {
  /** 面的环状边界（不重复首尾） */
  boundary: number[];
  memberSet: Set<number>;
}

interface Segment {
  /** 片段包含的全部边（弦只有一条边） */
  edges: number[];
  /** 片段内部顶点（不含附着点）；弦为空 */
  vertices: number[];
  /** 片段在 H 上的附着点 */
  attachments: number[];
  /** 弦是两端都在 H 上、且尚未嵌入的单条边 */
  chord: boolean;
}

function otherEndpoint(edges: Edge[], edgeIndex: number, u: number): number {
  const edge = edges[edgeIndex];
  return edge.u === u ? edge.v : edge.u;
}

/**
 * Tarjan 求双连通分量（块）。
 *
 * 平面性只依赖每个块：图可平面当且仅当所有块可平面，
 * 因此桥、割点、孤立点和不连通图都自然退化到单边/单点块。
 */
function findBlocks(vertexCount: number, edges: Edge[], adjacency: number[][]): number[][] {
  const discovery = Array.from({ length: vertexCount }, () => -1);
  const low = Array.from({ length: vertexCount }, () => 0);
  const used = Array.from({ length: edges.length }, () => false);
  const edgeStack: number[] = [];
  const blocks: number[][] = [];
  let time = 0;

  const visit = (u: number): void => {
    discovery[u] = time;
    low[u] = time;
    time += 1;
    for (const edgeIndex of adjacency[u]) {
      if (used[edgeIndex]) continue;
      used[edgeIndex] = true;
      edgeStack.push(edgeIndex);
      const v = otherEndpoint(edges, edgeIndex, u);
      if (discovery[v] === -1) {
        visit(v);
        low[u] = Math.min(low[u], low[v]);
        if (low[v] >= discovery[u]) {
          const block: number[] = [];
          while (edgeStack.length > 0) {
            const top = edgeStack.pop()!;
            block.push(top);
            if (top === edgeIndex) break;
          }
          blocks.push(block);
        }
      } else {
        low[u] = Math.min(low[u], discovery[v]);
      }
    }
  };

  for (let vertex = 0; vertex < vertexCount; vertex++) {
    if (discovery[vertex] === -1) visit(vertex);
  }
  return blocks;
}

/**
 * 对单个双连通块执行 DMP（Demoucron–Malgrange–Pertuiset）路径嵌入。
 *
 * 从一个环开始维护平面嵌入 H，反复取 H-片段并放入一个包含其全部附着点的面；
 * 若某片段没有任何可容纳它的面，则该块非平面。返回 witness，平面时返回 null。
 */
function testBlock(
  blockEdgeIndices: number[],
  edges: Edge[],
  vertexIds: string[],
): PlanarityWitness | null {
  // 单边块（桥）或不足三条边的块必然是平面块
  if (blockEdgeIndices.length < 3) return null;

  const localAdjacency = new Map<number, number[]>();
  const blockVertices = new Set<number>();
  for (const edgeIndex of blockEdgeIndices) {
    const { u, v } = edges[edgeIndex];
    blockVertices.add(u);
    blockVertices.add(v);
    const uList = localAdjacency.get(u);
    if (uList) uList.push(edgeIndex);
    else localAdjacency.set(u, [edgeIndex]);
    const vList = localAdjacency.get(v);
    if (vList) vList.push(edgeIndex);
    else localAdjacency.set(v, [edgeIndex]);
  }

  const neighbors = (u: number): number[] => localAdjacency.get(u) ?? [];
  const other = (edgeIndex: number, u: number): number => otherEndpoint(edges, edgeIndex, u);

  // ---------- 初始环 ----------
  const parentEdge = new Map<number, number>();
  const depth = new Map<number, number>();
  const root = blockVertices.values().next().value;
  if (root === undefined) return null;
  depth.set(root, 0);
  let cycle: { vertices: number[]; edges: number[] } | null = null;

  const findCycle = (u: number): void => {
    for (const edgeIndex of neighbors(u)) {
      if (cycle !== null) return;
      if (parentEdge.get(u) === edgeIndex) continue;
      const v = other(edgeIndex, u);
      const vDepth = depth.get(v);
      if (vDepth === undefined) {
        parentEdge.set(v, edgeIndex);
        depth.set(v, (depth.get(u) ?? 0) + 1);
        findCycle(v);
      } else if (vDepth < (depth.get(u) ?? 0)) {
        // 反向边 u-v 与树上 v..u 的路径构成一个基本环
        const vertices = [u];
        const cycleEdges = [edgeIndex];
        let x = u;
        while (x !== v) {
          const treeEdge = parentEdge.get(x);
          if (treeEdge === undefined) throw new Error("内部错误：DFS 父边缺失");
          cycleEdges.push(treeEdge);
          x = other(treeEdge, x);
          vertices.push(x);
        }
        vertices.reverse();
        cycle = { vertices, edges: cycleEdges };
      }
    }
  };
  findCycle(root);
  if (cycle === null) throw new Error("内部错误：双连通分量中找不到环");
  const initialCycle = cycle as { vertices: number[]; edges: number[] };

  // H 是已嵌入部分；初始两个面共享同一个环边界（球面的内外两侧）
  const hEdges = new Set(initialCycle.edges);
  const hVertices = new Set(initialCycle.vertices);
  const makeFace = (boundary: number[]): Face => ({ boundary, memberSet: new Set(boundary) });
  const faces: Face[] = [makeFace(initialCycle.vertices), makeFace([...initialCycle.vertices])];

  // ---------- 片段与可容纳面 ----------
  const computeSegments = (): Segment[] => {
    const segments: Segment[] = [];

    // 弦：两端都在 H 上但本身尚未嵌入的边
    for (const edgeIndex of blockEdgeIndices) {
      if (hEdges.has(edgeIndex)) continue;
      const { u, v } = edges[edgeIndex];
      if (hVertices.has(u) && hVertices.has(v)) {
        segments.push({ edges: [edgeIndex], vertices: [], attachments: [u, v], chord: true });
      }
    }

    // G - V(H) 的连通分量，加上它连接回 H 的边
    const visited = new Set<number>();
    for (const start of blockVertices) {
      if (hVertices.has(start) || visited.has(start)) continue;
      const componentVertices: number[] = [];
      const segmentEdges = new Set<number>();
      const queue = [start];
      visited.add(start);
      for (let index = 0; index < queue.length; index++) {
        const u = queue[index];
        componentVertices.push(u);
        for (const edgeIndex of neighbors(u)) {
          const v = other(edgeIndex, u);
          if (hVertices.has(v)) continue;
          segmentEdges.add(edgeIndex);
          if (!visited.has(v)) {
            visited.add(v);
            queue.push(v);
          }
        }
      }

      const attachments = new Set<number>();
      for (const u of componentVertices) {
        for (const edgeIndex of neighbors(u)) {
          const v = other(edgeIndex, u);
          if (!hVertices.has(v)) continue;
          segmentEdges.add(edgeIndex);
          attachments.add(v);
        }
      }

      const attachmentList = [...attachments];
      // 双连通块中 H 是耳分解得到的 2-连通子图，任一分量至少有两个附着点
      if (attachmentList.length < 2) {
        throw new Error("内部错误：双连通分量的片段附着点少于两个");
      }
      segments.push({
        edges: [...segmentEdges],
        vertices: componentVertices,
        attachments: attachmentList,
        chord: false,
      });
    }

    return segments;
  };

  const findSegmentPath = (segment: Segment): { vertices: number[]; edges: number[] } => {
    if (segment.chord) {
      return { vertices: [...segment.attachments], edges: [...segment.edges] };
    }

    const segmentEdgeSet = new Set(segment.edges);
    const start = segment.attachments[0];
    const goals = new Set(segment.attachments);
    const previousVertex = new Map<number, number>();
    const previousEdge = new Map<number, number>();
    const seen = new Set<number>([start]);
    const queue: number[] = [];

    // 从附着点 start 出发，先进入分量内部
    for (const edgeIndex of neighbors(start)) {
      if (!segmentEdgeSet.has(edgeIndex)) continue;
      const v = other(edgeIndex, start);
      if (hVertices.has(v)) continue;
      previousVertex.set(v, start);
      previousEdge.set(v, edgeIndex);
      seen.add(v);
      queue.push(v);
    }

    let target = -1;
    for (let index = 0; index < queue.length && target === -1; index++) {
      const u = queue[index];
      for (const edgeIndex of neighbors(u)) {
        if (!segmentEdgeSet.has(edgeIndex)) continue;
        const v = other(edgeIndex, u);
        if (v !== start && hVertices.has(v) && goals.has(v)) {
          previousVertex.set(v, u);
          previousEdge.set(v, edgeIndex);
          target = v;
          break;
        }
        if (!seen.has(v)) {
          seen.add(v);
          previousVertex.set(v, u);
          previousEdge.set(v, edgeIndex);
          queue.push(v);
        }
      }
    }
    if (target === -1) throw new Error("内部错误：片段内找不到两个附着点之间的路径");

    const vertices = [target];
    const pathEdges: number[] = [];
    let x = target;
    while (x !== start) {
      const edgeIndex = previousEdge.get(x);
      const previous = previousVertex.get(x);
      if (edgeIndex === undefined || previous === undefined) {
        throw new Error("内部错误：片段路径回溯失败");
      }
      pathEdges.push(edgeIndex);
      x = previous;
      vertices.push(x);
    }
    vertices.reverse();
    pathEdges.reverse();
    return { vertices, edges: pathEdges };
  };

  const buildWitness = (segment: Segment): PlanarityWitness => {
    const toId = (vertexIndex: number): string => vertexIds[vertexIndex];
    const toPair = (edgeIndex: number): [string, string] => [
      toId(edges[edgeIndex].u),
      toId(edges[edgeIndex].v),
    ];
    const attachments = segment.attachments.map(toId);
    return {
      reason: "no-admissible-face",
      message: `片段（附着点 ${attachments.join(", ")}）在任何面中都放不下，该双连通分量不可平面`,
      blockVertices: [...blockVertices].map(toId),
      blockEdges: blockEdgeIndices.map(toPair),
      segmentVertices: segment.vertices.map(toId),
      segmentEdges: segment.edges.map(toPair),
      attachments,
    };
  };

  // ---------- 逐片段嵌入 ----------
  while (hEdges.size < blockEdgeIndices.length) {
    const segments = computeSegments();
    if (segments.length === 0) throw new Error("内部错误：仍有未嵌入边但不存在片段");

    // 只有一个可容纳面的片段必须优先放入；若有片段无面可放则直接判定非平面
    let forced: { segment: Segment; faceIndex: number } | null = null;
    let fallback: { segment: Segment; faceIndex: number } | null = null;
    for (const segment of segments) {
      let admissibleCount = 0;
      let firstAdmissible = -1;
      for (let faceIndex = 0; faceIndex < faces.length; faceIndex++) {
        const { memberSet } = faces[faceIndex];
        let containsAll = true;
        for (const attachment of segment.attachments) {
          if (!memberSet.has(attachment)) {
            containsAll = false;
            break;
          }
        }
        if (containsAll) {
          admissibleCount += 1;
          if (firstAdmissible === -1) firstAdmissible = faceIndex;
        }
      }

      if (admissibleCount === 0) return buildWitness(segment);
      if (admissibleCount === 1 && forced === null) {
        forced = { segment, faceIndex: firstAdmissible };
      }
      if (fallback === null) fallback = { segment, faceIndex: firstAdmissible };
    }

    const choice = forced ?? fallback;
    if (choice === null) throw new Error("内部错误：没有可嵌入片段");

    const path = findSegmentPath(choice.segment);
    const face = faces[choice.faceIndex];
    const fromIndex = face.boundary.indexOf(path.vertices[0]);
    const toIndex = face.boundary.indexOf(path.vertices[path.vertices.length - 1]);
    if (fromIndex < 0 || toIndex < 0) {
      throw new Error("内部错误：片段路径端点不在所选面的边界上");
    }

    // 沿面边界的两条弧各与路径合成一个新面
    const forward =
      fromIndex <= toIndex
        ? face.boundary.slice(fromIndex, toIndex + 1)
        : [...face.boundary.slice(fromIndex), ...face.boundary.slice(0, toIndex + 1)];
    const backward =
      toIndex <= fromIndex
        ? face.boundary.slice(toIndex, fromIndex + 1)
        : [...face.boundary.slice(toIndex), ...face.boundary.slice(0, fromIndex + 1)];
    const internal = path.vertices.slice(1, -1);
    const newFaces = [
      makeFace([...forward, ...internal.slice().reverse()]),
      makeFace([...backward, ...internal]),
    ];
    faces.splice(choice.faceIndex, 1, ...newFaces);

    for (const edgeIndex of path.edges) hEdges.add(edgeIndex);
    for (const vertexIndex of path.vertices) hVertices.add(vertexIndex);
  }

  return null;
}

/**
 * 判断底层无向图是否可平面。
 *
 * - 忽略边方向；自环与重复边不影响平面性，会被忽略。
 * - 先按双连通分量分解，再用 DMP 路径嵌入逐块判定，支持不连通图、桥与割点。
 * - 输入端点缺失、顶点 id 重复等无法定义图的情况抛出 Error，
 *   由 validateStDag 转为 planarity-unavailable，绝不假装给出结论。
 */
function testPlanarity(
  vertices: string[],
  edges: Array<{ source: string; target: string }>,
): PlanarityResult {
  const indexOf = new Map<string, number>();
  for (let index = 0; index < vertices.length; index++) {
    const vertex = vertices[index];
    if (indexOf.has(vertex)) {
      throw new Error(`顶点 id "${vertex}" 重复，无法执行平面性检查`);
    }
    indexOf.set(vertex, index);
  }

  const adjacency: number[][] = vertices.map(() => []);
  const edgeList: Edge[] = [];
  const pairKeys = new Set<string>();

  for (const edge of edges) {
    const u = indexOf.get(edge.source);
    const v = indexOf.get(edge.target);
    if (u === undefined || v === undefined) {
      throw new Error(`边的端点不在顶点集合中：${edge.source} -> ${edge.target}`);
    }
    if (u === v) continue; // 自环不影响平面性
    const pairKey = u < v ? `${u}:${v}` : `${v}:${u}`;
    if (pairKeys.has(pairKey)) continue; // 重复边不影响平面性
    pairKeys.add(pairKey);
    const edgeIndex = edgeList.length;
    edgeList.push({ u, v });
    adjacency[u].push(edgeIndex);
    adjacency[v].push(edgeIndex);
  }

  const blocks = findBlocks(vertices.length, edgeList, adjacency);
  for (const block of blocks) {
    const witness = testBlock(block, edgeList, vertices);
    if (witness !== null) return { planar: false, witness };
  }
  return { planar: true };
}

/** 创建默认的平面性检查器（DMP 完整判定，无近似分支） */
export function createPlanarityChecker(): PlanarityChecker {
  return { test: testPlanarity };
}
