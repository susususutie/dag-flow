import type { XYPosition } from "../types/general.ts";
import type {
  OrthogonalBox,
  OrthogonalEdge,
  OrthogonalMetrics,
  OrthogonalPort,
  OrthogonalRoute,
  OrthogonalSide,
  OrthogonalValidationOptions,
  OrthogonalValidationResult,
  OrthogonalViolation,
  StDagDirection,
} from "../types/st-dag.ts";

const DEFAULT_EPSILON = 1e-6;

interface Segment {
  a: XYPosition;
  b: XYPosition;
  horizontal: boolean;
  vertical: boolean;
}

interface Rect {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

interface RouteEntry {
  id: string;
  edge?: OrthogonalEdge;
  points: XYPosition[];
  segments: Segment[];
  sourcePort?: OrthogonalPort;
  targetPort?: OrthogonalPort;
  invalid: boolean;
}

type IntersectionKind = "none" | "cross" | "overlap" | "touch" | "tjunction";

interface Intersection {
  kind: IntersectionKind;
  point?: XYPosition;
  overlapLength?: number;
}

function nearlyEqual(a: number, b: number, epsilon: number): boolean {
  return Math.abs(a - b) <= epsilon;
}

function samePoint(a: XYPosition, b: XYPosition, epsilon: number): boolean {
  return nearlyEqual(a.x, b.x, epsilon) && nearlyEqual(a.y, b.y, epsilon);
}

function toRect(box: OrthogonalBox): Rect {
  return {
    left: box.x,
    top: box.y,
    right: box.x + box.width,
    bottom: box.y + box.height,
  };
}

function pointKey(point: XYPosition, epsilon: number): string {
  const scale = 1 / epsilon;
  return `${Math.round(point.x * scale)}:${Math.round(point.y * scale)}`;
}

function normalizeRoute(
  points: XYPosition[],
  epsilon: number,
): { points: XYPosition[]; invalid: boolean } {
  const normalized: XYPosition[] = [];
  let invalid = false;
  for (const point of points) {
    if (!Number.isFinite(point.x) || !Number.isFinite(point.y)) {
      invalid = true;
      continue;
    }
    const previous = normalized[normalized.length - 1];
    if (previous && samePoint(previous, point, epsilon)) continue;
    normalized.push({ x: point.x, y: point.y });
  }
  return { points: normalized, invalid };
}

function getSegments(points: XYPosition[], epsilon: number): Segment[] {
  const segments: Segment[] = [];
  for (let index = 1; index < points.length; index++) {
    const a = points[index - 1];
    const b = points[index];
    const horizontal = nearlyEqual(a.y, b.y, epsilon);
    const vertical = nearlyEqual(a.x, b.x, epsilon);
    segments.push({ a, b, horizontal, vertical });
  }
  return segments;
}

function getSidePoint(box: OrthogonalBox, side: OrthogonalSide): XYPosition {
  switch (side) {
    case "left":
      return { x: box.x, y: box.y + box.height / 2 };
    case "right":
      return { x: box.x + box.width, y: box.y + box.height / 2 };
    case "top":
      return { x: box.x + box.width / 2, y: box.y };
    case "bottom":
      return { x: box.x + box.width / 2, y: box.y + box.height };
  }
}

function defaultPorts(
  edge: OrthogonalEdge,
  nodeMap: Map<string, OrthogonalBox>,
  direction: StDagDirection,
): { source: OrthogonalPort; target: OrthogonalPort } | null {
  const sourceBox = nodeMap.get(edge.source);
  const targetBox = nodeMap.get(edge.target);
  if (!sourceBox || !targetBox) return null;

  const [sourceSide, targetSide] =
    direction === "LR"
      ? (["right", "left"] as const)
      : direction === "RL"
        ? (["left", "right"] as const)
        : direction === "TB"
          ? (["bottom", "top"] as const)
          : (["top", "bottom"] as const);

  return {
    source: { point: getSidePoint(sourceBox, sourceSide), side: sourceSide },
    target: { point: getSidePoint(targetBox, targetSide), side: targetSide },
  };
}

function isOutward(
  from: XYPosition,
  to: XYPosition,
  side: OrthogonalSide,
  epsilon: number,
): boolean {
  switch (side) {
    case "left":
      return to.x < from.x - epsilon;
    case "right":
      return to.x > from.x + epsilon;
    case "top":
      return to.y < from.y - epsilon;
    case "bottom":
      return to.y > from.y + epsilon;
  }
}

function isInward(
  from: XYPosition,
  target: XYPosition,
  side: OrthogonalSide,
  epsilon: number,
): boolean {
  switch (side) {
    case "left":
      return from.x < target.x - epsilon;
    case "right":
      return from.x > target.x + epsilon;
    case "top":
      return from.y < target.y - epsilon;
    case "bottom":
      return from.y > target.y + epsilon;
  }
}

function isForwardEdge(
  direction: StDagDirection,
  source: XYPosition,
  target: XYPosition,
  epsilon: number,
): boolean {
  switch (direction) {
    case "LR":
      return target.x > source.x + epsilon;
    case "RL":
      return target.x < source.x - epsilon;
    case "TB":
      return target.y > source.y + epsilon;
    case "BT":
      return target.y < source.y - epsilon;
  }
}

function isBackwardSegment(direction: StDagDirection, segment: Segment, epsilon: number): boolean {
  if (direction === "LR") {
    return segment.horizontal && segment.b.x < segment.a.x - epsilon;
  }
  if (direction === "RL") {
    return segment.horizontal && segment.b.x > segment.a.x + epsilon;
  }
  if (direction === "TB") {
    return segment.vertical && segment.b.y < segment.a.y - epsilon;
  }
  return segment.vertical && segment.b.y > segment.a.y + epsilon;
}

function rectsOverlap(a: Rect, b: Rect, epsilon: number): boolean {
  return (
    a.left < b.right - epsilon &&
    a.right > b.left + epsilon &&
    a.top < b.bottom - epsilon &&
    a.bottom > b.top + epsilon
  );
}

function rectDistance(a: Rect, b: Rect): number {
  const dx = Math.max(0, a.left - b.right, b.left - a.right);
  const dy = Math.max(0, a.top - b.bottom, b.top - a.bottom);
  return Math.hypot(dx, dy);
}

function pointRectDistance(point: XYPosition, rect: Rect): number {
  const dx = Math.max(rect.left - point.x, 0, point.x - rect.right);
  const dy = Math.max(rect.top - point.y, 0, point.y - rect.bottom);
  return Math.hypot(dx, dy);
}

function distancePointSegment(point: XYPosition, a: XYPosition, b: XYPosition): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  if (dx === 0 && dy === 0) return Math.hypot(point.x - a.x, point.y - a.y);
  const t = Math.max(
    0,
    Math.min(1, ((point.x - a.x) * dx + (point.y - a.y) * dy) / (dx * dx + dy * dy)),
  );
  return Math.hypot(point.x - (a.x + t * dx), point.y - (a.y + t * dy));
}

function segmentDistance(a: Segment, b: Segment): number {
  return Math.min(
    distancePointSegment(a.a, b.a, b.b),
    distancePointSegment(a.b, b.a, b.b),
    distancePointSegment(b.a, a.a, a.b),
    distancePointSegment(b.b, a.a, a.b),
  );
}

function classifyIntersection(a: Segment, b: Segment, epsilon: number): Intersection {
  if (a.horizontal && b.horizontal) {
    if (!nearlyEqual(a.a.y, b.a.y, epsilon)) return { kind: "none" };
    const left = Math.max(Math.min(a.a.x, a.b.x), Math.min(b.a.x, b.b.x));
    const right = Math.min(Math.max(a.a.x, a.b.x), Math.max(b.a.x, b.b.x));
    const overlapLength = right - left;
    if (overlapLength > epsilon) {
      return { kind: "overlap", overlapLength };
    }
    if (nearlyEqual(overlapLength, 0, epsilon)) {
      return { kind: "touch", point: { x: left, y: a.a.y } };
    }
    return { kind: "none" };
  }

  if (a.vertical && b.vertical) {
    if (!nearlyEqual(a.a.x, b.a.x, epsilon)) return { kind: "none" };
    const top = Math.max(Math.min(a.a.y, a.b.y), Math.min(b.a.y, b.b.y));
    const bottom = Math.min(Math.max(a.a.y, a.b.y), Math.max(b.a.y, b.b.y));
    const overlapLength = bottom - top;
    if (overlapLength > epsilon) {
      return { kind: "overlap", overlapLength };
    }
    if (nearlyEqual(overlapLength, 0, epsilon)) {
      return { kind: "touch", point: { x: a.a.x, y: top } };
    }
    return { kind: "none" };
  }

  if (!((a.horizontal && b.vertical) || (a.vertical && b.horizontal))) {
    return { kind: "none" };
  }

  const horizontal = a.horizontal ? a : b;
  const vertical = a.vertical ? a : b;
  const x = vertical.a.x;
  const y = horizontal.a.y;
  const horizontalMin = Math.min(horizontal.a.x, horizontal.b.x);
  const horizontalMax = Math.max(horizontal.a.x, horizontal.b.x);
  const verticalMin = Math.min(vertical.a.y, vertical.b.y);
  const verticalMax = Math.max(vertical.a.y, vertical.b.y);
  if (
    x < horizontalMin - epsilon ||
    x > horizontalMax + epsilon ||
    y < verticalMin - epsilon ||
    y > verticalMax + epsilon
  ) {
    return { kind: "none" };
  }

  const hAtEndpoint =
    nearlyEqual(x, horizontal.a.x, epsilon) || nearlyEqual(x, horizontal.b.x, epsilon);
  const vAtEndpoint =
    nearlyEqual(y, vertical.a.y, epsilon) || nearlyEqual(y, vertical.b.y, epsilon);
  const point = { x, y };
  if (hAtEndpoint && vAtEndpoint) return { kind: "touch", point };
  if (hAtEndpoint || vAtEndpoint) return { kind: "tjunction", point };
  return { kind: "cross", point };
}

interface SegmentRectContact {
  interior: boolean;
  boundary: boolean;
  boundaryLength: number;
  point?: XYPosition;
}

function segmentRectContact(segment: Segment, rect: Rect, epsilon: number): SegmentRectContact {
  if (segment.horizontal) {
    const y = segment.a.y;
    if (y < rect.top - epsilon || y > rect.bottom + epsilon) {
      return { interior: false, boundary: false, boundaryLength: 0 };
    }
    const left = Math.max(Math.min(segment.a.x, segment.b.x), rect.left);
    const right = Math.min(Math.max(segment.a.x, segment.b.x), rect.right);
    const overlapLength = right - left;
    const insideX = right > rect.left + epsilon && left < rect.right - epsilon;
    const interior = y > rect.top + epsilon && y < rect.bottom - epsilon && overlapLength > epsilon;
    const boundary =
      (nearlyEqual(y, rect.top, epsilon) || nearlyEqual(y, rect.bottom, epsilon)) &&
      overlapLength > epsilon;
    if (!insideX && overlapLength <= epsilon) {
      return { interior: false, boundary: false, boundaryLength: 0 };
    }
    if (interior || boundary) {
      return { interior, boundary, boundaryLength: boundary ? overlapLength : 0 };
    }
    return {
      interior: false,
      boundary: false,
      boundaryLength: 0,
      point: { x: left, y },
    };
  }

  if (segment.vertical) {
    const x = segment.a.x;
    if (x < rect.left - epsilon || x > rect.right + epsilon) {
      return { interior: false, boundary: false, boundaryLength: 0 };
    }
    const top = Math.max(Math.min(segment.a.y, segment.b.y), rect.top);
    const bottom = Math.min(Math.max(segment.a.y, segment.b.y), rect.bottom);
    const overlapLength = bottom - top;
    const insideY = bottom > rect.top + epsilon && top < rect.bottom - epsilon;
    const interior = x > rect.left + epsilon && x < rect.right - epsilon && overlapLength > epsilon;
    const boundary =
      (nearlyEqual(x, rect.left, epsilon) || nearlyEqual(x, rect.right, epsilon)) &&
      overlapLength > epsilon;
    if (!insideY && overlapLength <= epsilon) {
      return { interior: false, boundary: false, boundaryLength: 0 };
    }
    if (interior || boundary) {
      return { interior, boundary, boundaryLength: boundary ? overlapLength : 0 };
    }
    return {
      interior: false,
      boundary: false,
      boundaryLength: 0,
      point: { x, y: top },
    };
  }

  return { interior: false, boundary: false, boundaryLength: 0 };
}

function segmentRectDistance(segment: Segment, rect: Rect, epsilon = DEFAULT_EPSILON): number {
  const contact = segmentRectContact(segment, rect, epsilon);
  if (contact.interior || contact.boundary || contact.point) return 0;
  return Math.min(
    pointRectDistance(segment.a, rect),
    pointRectDistance(segment.b, rect),
    distancePointSegment({ x: rect.left, y: rect.top }, segment.a, segment.b),
    distancePointSegment({ x: rect.right, y: rect.top }, segment.a, segment.b),
    distancePointSegment({ x: rect.right, y: rect.bottom }, segment.a, segment.b),
    distancePointSegment({ x: rect.left, y: rect.bottom }, segment.a, segment.b),
  );
}

function routeEndpointKeys(entry: RouteEntry, epsilon: number): Set<string> {
  const keys = new Set<string>();
  if (entry.points.length === 0) return keys;
  keys.add(pointKey(entry.points[0], epsilon));
  keys.add(pointKey(entry.points[entry.points.length - 1], epsilon));
  return keys;
}

function isRouteEndpoint(entry: RouteEntry, point: XYPosition, epsilon: number): boolean {
  return (
    (entry.points.length > 0 && samePoint(entry.points[0], point, epsilon)) ||
    (entry.points.length > 0 && samePoint(entry.points[entry.points.length - 1], point, epsilon))
  );
}

function createMetrics(): OrthogonalMetrics {
  return {
    crossings: 0,
    overlaps: 0,
    tjunctions: 0,
    bends: 0,
    minNodeGap: null,
    minEdgeGap: null,
    minNodeEdgeGap: null,
  };
}

function normalizeRoutes(
  routes: OrthogonalRoute[] | ReadonlyMap<string, XYPosition[]>,
): Array<{ id: string; points: XYPosition[] }> {
  if (Array.isArray(routes)) {
    return routes.map((route) => ({ id: route.id, points: route.points }));
  }
  return Array.from(routes, ([id, points]) => ({ id, points }));
}

function edgeIdOf(edge: OrthogonalEdge): string {
  return edge.id;
}

/**
 * 正交布局几何验收。
 *
 * 判定基于最终节点框与最终路由折点，不读取布局引擎的 crossings 统计。
 * 输入与 DOM/SVG 解耦，单元测试和 E2E 可共用同一实现。
 */
export function validateOrthogonalLayout(
  nodes: OrthogonalBox[],
  edges: OrthogonalEdge[],
  routes: OrthogonalRoute[] | ReadonlyMap<string, XYPosition[]>,
  options: OrthogonalValidationOptions = {},
): OrthogonalValidationResult {
  const epsilon = options.epsilon ?? DEFAULT_EPSILON;
  const direction = options.direction ?? "LR";
  const violations: OrthogonalViolation[] = [];
  const metrics = createMetrics();
  const nodeMap = new Map<string, OrthogonalBox>();
  const nodeRects = new Map<string, Rect>();

  for (const node of nodes) {
    if (nodeMap.has(node.id)) {
      violations.push({
        kind: "duplicate-box-id",
        message: `重复的节点框 id "${node.id}"`,
        nodeIds: [node.id],
      });
      continue;
    }
    if (
      !Number.isFinite(node.x) ||
      !Number.isFinite(node.y) ||
      !Number.isFinite(node.width) ||
      !Number.isFinite(node.height) ||
      node.width < 0 ||
      node.height < 0
    ) {
      violations.push({
        kind: "invalid-box",
        message: `节点框 "${node.id}" 的坐标或尺寸无效`,
        nodeIds: [node.id],
      });
      continue;
    }
    nodeMap.set(node.id, node);
    nodeRects.set(node.id, toRect(node));
  }

  const edgeMap = new Map<string, OrthogonalEdge>();
  for (const edge of edges) {
    if (!edgeMap.has(edgeIdOf(edge))) {
      edgeMap.set(edgeIdOf(edge), edge);
    }
  }

  const routeEntries: RouteEntry[] = [];
  const routeIds = new Set<string>();
  for (const route of normalizeRoutes(routes)) {
    if (routeIds.has(route.id)) {
      violations.push({
        kind: "duplicate-route-id",
        message: `重复的路由 id "${route.id}"`,
        edgeIds: [route.id],
      });
      continue;
    }
    routeIds.add(route.id);
    const normalized = normalizeRoute(route.points, epsilon);
    const entry: RouteEntry = {
      id: route.id,
      edge: edgeMap.get(route.id),
      points: normalized.points,
      segments: getSegments(normalized.points, epsilon),
      invalid: normalized.invalid || normalized.points.length < 2,
    };
    if (entry.invalid) {
      violations.push({
        kind: "invalid-route",
        message: `路由 "${route.id}" 至少需要两个有效折点`,
        edgeIds: [route.id],
      });
    }
    for (const segment of entry.segments) {
      if (!segment.horizontal && !segment.vertical) {
        violations.push({
          kind: "non-orthogonal",
          message: `路由 "${route.id}" 包含非水平/垂直段`,
          edgeIds: [route.id],
          point: segment.a,
        });
      }
    }
    routeEntries.push(entry);
  }

  for (const edge of edges) {
    if (!routeIds.has(edgeIdOf(edge))) {
      violations.push({
        kind: "missing-route",
        message: `边 "${edgeIdOf(edge)}" 缺少路由`,
        edgeIds: [edgeIdOf(edge)],
      });
    }
  }

  for (const entry of routeEntries) {
    if (!entry.edge) {
      if (!options.allowExtraRoutes) {
        violations.push({
          kind: "extra-route",
          message: `路由 "${entry.id}" 不对应任何逻辑边`,
          edgeIds: [entry.id],
        });
      }
      continue;
    }

    const ports =
      options.ports?.[entry.id] ?? defaultPorts(entry.edge, nodeMap, direction) ?? undefined;
    if (ports) {
      entry.sourcePort = ports.source;
      entry.targetPort = ports.target;
      if (
        options.checkPorts !== false &&
        !samePoint(entry.points[0], ports.source.point, epsilon)
      ) {
        violations.push({
          kind: "bad-port",
          message: `边 "${entry.id}" 的起点不在源端口`,
          edgeIds: [entry.id],
          nodeIds: [entry.edge.source],
          point: entry.points[0],
        });
      }
      if (
        options.checkPorts !== false &&
        !samePoint(entry.points[entry.points.length - 1], ports.target.point, epsilon)
      ) {
        violations.push({
          kind: "bad-port",
          message: `边 "${entry.id}" 的终点不在目标端口`,
          edgeIds: [entry.id],
          nodeIds: [entry.edge.target],
          point: entry.points[entry.points.length - 1],
        });
      }
      if (
        options.checkPorts !== false &&
        options.checkPortDirection !== false &&
        entry.segments.length > 0
      ) {
        const first = entry.segments[0];
        if (!isOutward(first.a, first.b, ports.source.side, epsilon)) {
          violations.push({
            kind: "bad-port-direction",
            message: `边 "${entry.id}" 的首段没有从源端口向外`,
            edgeIds: [entry.id],
            nodeIds: [entry.edge.source],
            point: ports.source.point,
          });
        }
        const last = entry.segments[entry.segments.length - 1];
        if (!isInward(last.a, last.b, ports.target.side, epsilon)) {
          violations.push({
            kind: "bad-port-direction",
            message: `边 "${entry.id}" 的末段没有从外侧进入目标端口`,
            edgeIds: [entry.id],
            nodeIds: [entry.edge.target],
            point: ports.target.point,
          });
        }
      }
      if (
        options.checkPorts !== false &&
        !isForwardEdge(direction, ports.source.point, ports.target.point, epsilon)
      ) {
        violations.push({
          kind: "backward-edge",
          message: `边 "${entry.id}" 的主轴方向与 ${direction} 不一致`,
          edgeIds: [entry.id],
        });
      }
    }

    if (options.strictDirection !== false) {
      for (const segment of entry.segments) {
        if (isBackwardSegment(direction, segment, epsilon)) {
          violations.push({
            kind: "backward-edge",
            message: `边 "${entry.id}" 包含主轴回退段`,
            edgeIds: [entry.id],
            point: segment.a,
          });
          break;
        }
      }
    }

    let previousDirection: "horizontal" | "vertical" | null = null;
    for (const segment of entry.segments) {
      if (!segment.horizontal && !segment.vertical) continue;
      const segmentDirection = segment.horizontal ? "horizontal" : "vertical";
      if (previousDirection && previousDirection !== segmentDirection) metrics.bends += 1;
      previousDirection = segmentDirection;
    }
  }

  // 自交：相邻段共享折点允许；相邻段共线反向重叠、非相邻段任何接触都算自交
  for (const entry of routeEntries) {
    for (let first = 0; first < entry.segments.length; first++) {
      for (let second = first + 1; second < entry.segments.length; second++) {
        const a = entry.segments[first];
        const b = entry.segments[second];
        const intersection = classifyIntersection(a, b, epsilon);
        if (intersection.kind === "none") continue;
        const adjacent = second === first + 1;
        if (adjacent && intersection.kind === "touch") continue;
        if (adjacent && intersection.kind === "overlap") {
          violations.push({
            kind: "self-intersection",
            message: `路由 "${entry.id}" 在折点处反向重叠`,
            edgeIds: [entry.id],
            point: intersection.point,
          });
          continue;
        }
        if (!adjacent) {
          violations.push({
            kind: "self-intersection",
            message: `路由 "${entry.id}" 自交`,
            edgeIds: [entry.id],
            point: intersection.point,
          });
        }
      }
    }
  }

  // 边-节点：内部穿越、边界贴行、非端口接触
  let minNodeEdgeGap = Infinity;
  for (const entry of routeEntries) {
    if (!entry.edge && options.checkExtraRouteNodes === false) continue;
    const sourceId = entry.edge?.source;
    const targetId = entry.edge?.target;
    for (const nodeId of nodeMap.keys()) {
      const rect = nodeRects.get(nodeId)!;
      const isEndpointNode = nodeId === sourceId || nodeId === targetId;
      for (const segment of entry.segments) {
        if (!segment.horizontal && !segment.vertical) continue;
        const contact = segmentRectContact(segment, rect, epsilon);

        if (contact.interior) {
          violations.push({
            kind: "edge-through-node",
            message: `边 "${entry.id}" 穿过节点 "${nodeId}"`,
            edgeIds: [entry.id],
            nodeIds: [nodeId],
            point: segment.a,
          });
          continue;
        }
        if (contact.boundaryLength > epsilon) {
          violations.push({
            kind: "edge-through-node",
            message: `边 "${entry.id}" 沿节点 "${nodeId}" 边界行驶`,
            edgeIds: [entry.id],
            nodeIds: [nodeId],
            point: segment.a,
          });
          continue;
        }
        if (contact.point) {
          const portPoint =
            nodeId === sourceId
              ? entry.sourcePort?.point
              : nodeId === targetId
                ? entry.targetPort?.point
                : undefined;
          const allowed =
            isEndpointNode &&
            portPoint !== undefined &&
            samePoint(contact.point, portPoint, epsilon);
          if (!allowed) {
            violations.push({
              kind: "edge-through-node",
              message: `边 "${entry.id}" 接触节点 "${nodeId}" 边界`,
              edgeIds: [entry.id],
              nodeIds: [nodeId],
              point: contact.point,
            });
          }
        }

        if (!isEndpointNode) {
          const distance = segmentRectDistance(segment, rect, epsilon);
          minNodeEdgeGap = Math.min(minNodeEdgeGap, distance);
          const required =
            (options.nodeEdgeGap ?? 0) +
            (options.strokeWidth ?? 0) / 2 +
            (options.cornerRadius ?? 0);
          if (distance + epsilon < required) {
            violations.push({
              kind: "node-edge-gap",
              message: `边 "${entry.id}" 与节点 "${nodeId}" 的距离不足`,
              edgeIds: [entry.id],
              nodeIds: [nodeId],
              actual: distance,
              expected: required,
            });
          }
        }
      }
    }
  }

  // 节点-节点：重叠与间距
  let minNodeGap = Infinity;
  const nodeList = Array.from(nodeMap.values());
  for (let first = 0; first < nodeList.length; first++) {
    for (let second = first + 1; second < nodeList.length; second++) {
      const a = nodeList[first];
      const b = nodeList[second];
      const ra = nodeRects.get(a.id)!;
      const rb = nodeRects.get(b.id)!;
      if (rectsOverlap(ra, rb, epsilon)) {
        violations.push({
          kind: "node-overlap",
          message: `节点 "${a.id}" 与 "${b.id}" 重叠`,
          nodeIds: [a.id, b.id],
        });
        continue;
      }
      const distance = rectDistance(ra, rb);
      minNodeGap = Math.min(minNodeGap, distance);
      const required = options.nodeGap ?? 0;
      if (distance + epsilon < required) {
        violations.push({
          kind: "node-gap",
          message: `节点 "${a.id}" 与 "${b.id}" 的间距不足`,
          nodeIds: [a.id, b.id],
          actual: distance,
          expected: required,
        });
      }
    }
  }

  // 边-边：交叉、重叠、T 型、共享端口、视觉净空
  let minEdgeGap = Infinity;
  // shortcut: 圆角只在折点处内缩，边-边净空先按描边宽度计算；
  // 若需要严格圆角净空，应在折点区域单独检查或展开实际 Q 路径。
  const requiredEdgeGap = (options.edgeGap ?? 0) + (options.strokeWidth ?? 0);
  for (let first = 0; first < routeEntries.length; first++) {
    for (let second = first + 1; second < routeEntries.length; second++) {
      const a = routeEntries[first];
      const b = routeEntries[second];
      const sharedEndpoint =
        a.points.length > 0 &&
        b.points.length > 0 &&
        (isRouteEndpoint(b, a.points[0], epsilon) ||
          isRouteEndpoint(b, a.points[a.points.length - 1], epsilon) ||
          isRouteEndpoint(a, b.points[0], epsilon) ||
          isRouteEndpoint(a, b.points[b.points.length - 1], epsilon));
      const aEndpoints = routeEndpointKeys(a, epsilon);
      const bEndpoints = routeEndpointKeys(b, epsilon);
      let pairHasContact = false;

      for (const segmentA of a.segments) {
        if (!segmentA.horizontal && !segmentA.vertical) continue;
        for (const segmentB of b.segments) {
          if (!segmentB.horizontal && !segmentB.vertical) continue;
          const intersection = classifyIntersection(segmentA, segmentB, epsilon);
          if (intersection.kind === "none") continue;
          pairHasContact = true;
          const point = intersection.point;
          const sharedPoint =
            point !== undefined &&
            aEndpoints.has(pointKey(point, epsilon)) &&
            bEndpoints.has(pointKey(point, epsilon));

          if (intersection.kind === "cross") {
            metrics.crossings += 1;
            violations.push({
              kind: "crossing",
              message: `边 "${a.id}" 与 "${b.id}" 交叉`,
              edgeIds: [a.id, b.id],
              point,
            });
            continue;
          }

          if (intersection.kind === "overlap") {
            metrics.overlaps += 1;
            if (options.forbidOverlaps) {
              violations.push({
                kind: "overlap",
                message: `边 "${a.id}" 与 "${b.id}" 共线重叠`,
                edgeIds: [a.id, b.id],
                point,
                actual: intersection.overlapLength,
              });
            }
            continue;
          }

          if (intersection.kind === "tjunction") {
            metrics.tjunctions += 1;
            if (options.forbidTjunctions !== false) {
              violations.push({
                kind: "tjunction",
                message: `边 "${a.id}" 与 "${b.id}" 形成 T 型接触`,
                edgeIds: [a.id, b.id],
                point,
              });
            }
            continue;
          }

          if (intersection.kind === "touch") {
            if (!sharedPoint && options.forbidTouching !== false) {
              violations.push({
                kind: "touching",
                message: `边 "${a.id}" 与 "${b.id}" 在非共享端点接触`,
                edgeIds: [a.id, b.id],
                point,
              });
            }
          }
        }
      }

      if (!sharedEndpoint && !pairHasContact) {
        for (const segmentA of a.segments) {
          if (!segmentA.horizontal && !segmentA.vertical) continue;
          for (const segmentB of b.segments) {
            if (!segmentB.horizontal && !segmentB.vertical) continue;
            const distance = segmentDistance(segmentA, segmentB);
            minEdgeGap = Math.min(minEdgeGap, distance);
            if (distance + epsilon < requiredEdgeGap) {
              violations.push({
                kind: "edge-gap",
                message: `边 "${a.id}" 与 "${b.id}" 的视觉净空不足`,
                edgeIds: [a.id, b.id],
                actual: distance,
                expected: requiredEdgeGap,
              });
            }
          }
        }
      }
    }
  }

  metrics.minNodeGap = Number.isFinite(minNodeGap) ? minNodeGap : null;
  metrics.minEdgeGap = Number.isFinite(minEdgeGap) ? minEdgeGap : null;
  metrics.minNodeEdgeGap = Number.isFinite(minNodeEdgeGap) ? minNodeEdgeGap : null;

  return {
    ok: violations.length === 0,
    violations,
    metrics,
  };
}
