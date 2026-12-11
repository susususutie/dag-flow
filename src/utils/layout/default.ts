import type { StDagLayoutResult, StDagSyncLayoutEngine } from "../../types/layout.ts";
import { buildLayoutStructure } from "./structure.ts";
import { createTrunkLayoutEngine } from "./trunk-engine.ts";

function failed(reason: string): StDagLayoutResult {
  return {
    positions: new Map(),
    routes: new Map(),
    status: { certified: false, reason },
  };
}

/**
 * 唯一布局入口：先把 nodes/edges 分解为布局专用串并联结构，
 * 再计算旧版流程画布视觉的主干/分叉/汇合布局。
 */
export function createStDagLayoutEngine(): StDagSyncLayoutEngine {
  return (input) => {
    const built = buildLayoutStructure({ nodes: input.nodes, edges: input.edges });
    if (!built.ok) return failed(built.reason);
    return createTrunkLayoutEngine(built.structure)(input);
  };
}

export const stDagLayoutEngine: StDagSyncLayoutEngine = createStDagLayoutEngine();
