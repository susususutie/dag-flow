import type { XYPosition } from "../../types/general.ts";
import { validateOrthogonalLayout } from "../geometry.ts";
import { getLayoutEdgeGeometries } from "./routes.ts";
import type { LayoutStructure } from "./structure.ts";
import { layoutTrunk } from "./trunk.ts";
import type {
  StDagDimensions,
  StDagLayoutInput,
  StDagLayoutOptions,
  StDagLayoutPorts,
  StDagLayoutResult,
  StDagSyncLayoutEngine,
} from "../../types/layout.ts";
import type {
  OrthogonalBox,
  OrthogonalEdge,
  OrthogonalRoute,
  OrthogonalSide,
} from "../../types/st-dag.ts";

export interface TrunkEngineOptions {
  /** 主轴连接段长度；缺省使用画布 rankGap */
  hGap?: number;
  /** 并行分支间距；缺省使用画布 nodeGap */
  vGap?: number;
}

function edgeIdOf(edge: { id?: string; source: string; target: string }): string {
  return edge.id ?? `${edge.source}->${edge.target}`;
}

function failed(reason: string): StDagLayoutResult {
  return {
    positions: new Map(),
    routes: new Map(),
    status: { certified: false, reason },
  };
}

interface PositionedNode {
  id: string;
  position: XYPosition;
}

function dimensionsOf(input: StDagLayoutInput): Map<string, StDagDimensions> {
  const dimensions = new Map<string, StDagDimensions>();
  for (const node of input.nodes) {
    const measured = input.dimensions.get(node.id);
    dimensions.set(node.id, {
      width: measured?.width ?? node.width ?? 150,
      height: measured?.height ?? node.height ?? 40,
    });
  }
  return dimensions;
}

function sidesFor(direction: StDagLayoutOptions["direction"]): {
  source: OrthogonalSide;
  target: OrthogonalSide;
} {
  switch (direction) {
    case "LR":
      return { source: "right", target: "left" };
    case "RL":
      return { source: "left", target: "right" };
    case "TB":
      return { source: "bottom", target: "top" };
    case "BT":
      return { source: "top", target: "bottom" };
  }
}

function transformRoutes(
  routes: Map<string, XYPosition[]>,
  structural: XYPosition[][],
  direction: StDagLayoutOptions["direction"],
  positions: Map<string, XYPosition>,
  dimensions: Map<string, StDagDimensions>,
): {
  positions: Map<string, XYPosition>;
  routes: Map<string, XYPosition[]>;
  structural: XYPosition[][];
} {
  if (direction === "LR" || direction === "TB") {
    return { positions, routes, structural };
  }

  const transformPoint = (point: XYPosition, axisValue: number): XYPosition =>
    direction === "RL"
      ? { x: axisValue - point.x, y: point.y }
      : { x: point.x, y: axisValue - point.y };

  let axisValue = -Infinity;
  for (const [id, position] of positions) {
    const size = dimensions.get(id)!;
    axisValue = Math.max(
      axisValue,
      direction === "RL" ? position.x + size.width : position.y + size.height,
    );
  }

  const nextPositions = new Map<string, XYPosition>();
  for (const [id, position] of positions) {
    const size = dimensions.get(id)!;
    nextPositions.set(
      id,
      direction === "RL"
        ? { x: axisValue - (position.x + size.width), y: position.y }
        : { x: position.x, y: axisValue - (position.y + size.height) },
    );
  }

  return {
    positions: nextPositions,
    routes: new Map(
      Array.from(routes, ([id, points]) => [
        id,
        points.map((point) => transformPoint(point, axisValue)),
      ]),
    ),
    structural: structural.map((points) => points.map((point) => transformPoint(point, axisValue))),
  };
}

/**
 * 由布局分解生成与旧版流程画布视觉一致的正交结果。
 *
 * 这是唯一布局算法的内部实现：位置和共享分叉/汇合路由复用旧版布局数学，
 * 但输入/输出始终是 stDAG nodes/edges，不经过旧数据模型。
 */
export function createTrunkLayoutEngine(
  structure: LayoutStructure,
  defaults: TrunkEngineOptions = {},
): StDagSyncLayoutEngine {
  return (input) => {
    const options: StDagLayoutOptions = input.options;
    const direction = options.direction;
    const trunkDirection = direction === "TB" || direction === "BT" ? "vertical" : "horizontal";
    const dimensions = dimensionsOf(input);
    const rawPositions = layoutTrunk(structure.steps, dimensions, new Map(), {
      hGap: options.rankGap ?? defaults.hGap ?? 160,
      vGap: options.nodeGap ?? defaults.vGap ?? 16,
      direction: trunkDirection,
      align: options.align,
      justify: options.justify,
      defaultNodeWidth: 150,
      defaultNodeHeight: 40,
    });

    const nodeMap = new Map<string, PositionedNode>();
    for (const node of input.nodes) {
      nodeMap.set(node.id, {
        id: node.id,
        position: rawPositions.get(node.id) ?? { x: 0, y: 0 },
      });
    }

    const geometry = getLayoutEdgeGeometries(structure.steps, nodeMap, dimensions, trunkDirection);
    const rawRoutes = new Map<string, XYPosition[]>();
    for (const edge of input.edges) {
      const legacyId = `${edge.source}->${edge.target}`;
      const route = geometry.edges.find((item) => item.id === legacyId);
      if (!route) {
        return failed(`布局缺少边 "${legacyId}" 的路由`);
      }
      rawRoutes.set(edgeIdOf(edge), route.points);
    }

    const transformed = transformRoutes(
      rawRoutes,
      geometry.structural,
      direction,
      rawPositions,
      dimensions,
    );

    const boxes: OrthogonalBox[] = input.nodes.map((node) => {
      const position = transformed.positions.get(node.id) ?? { x: 0, y: 0 };
      const size = dimensions.get(node.id)!;
      return {
        id: node.id,
        x: position.x,
        y: position.y,
        width: size.width,
        height: size.height,
      };
    });
    const edges: OrthogonalEdge[] = input.edges.map((edge) => ({
      id: edgeIdOf(edge),
      source: edge.source,
      target: edge.target,
    }));

    const sides = sidesFor(direction);
    const ports: Record<string, StDagLayoutPorts> = {};
    for (const edge of input.edges) {
      const id = edgeIdOf(edge);
      const points = transformed.routes.get(id)!;
      ports[id] = {
        source: { point: points[0], side: sides.source },
        target: { point: points[points.length - 1], side: sides.target },
      };
    }

    const validationRoutes: Array<OrthogonalRoute & { id: string }> = [
      ...Array.from(transformed.routes, ([id, points]) => ({ id, points })),
      ...transformed.structural.map((points, index) => ({
        id: `__structural_${index}`,
        points,
      })),
    ];

    const validation = validateOrthogonalLayout(boxes, edges, validationRoutes, {
      direction,
      allowExtraRoutes: true,
      checkPorts: false,
      checkPortDirection: false,
      strictDirection: false,
      forbidTjunctions: false,
      forbidTouching: false,
      forbidOverlaps: false,
      checkExtraRouteNodes: false,
      checkCornerClearance: false,
      nodeGap: 0,
    });

    return {
      positions: transformed.positions,
      routes: transformed.routes,
      structuralRoutes: transformed.structural,
      ports,
      metrics: validation.metrics,
      status: validation.ok
        ? { certified: true, validation }
        : {
            certified: false,
            validation,
            reason: `布局几何验收未通过：${validation.violations.length} 项违规`,
          },
    };
  };
}
