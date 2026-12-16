import type { XYPosition } from "../../types/general.ts";
import type { StDagJustify } from "../../types/layout.ts";
import type { LayoutPath, LayoutStep } from "./structure.ts";

export interface TrunkLayoutOptions {
  /** 单个主轴连线段长度；并行边界会按拓扑占用多个段 */
  hGap?: number;
  /** 并行路径在交叉轴上的间距 */
  vGap?: number;
  /** 主轴方向，horizontal 从左到右，vertical 从上到下 */
  direction?: "horizontal" | "vertical";
  /** 交叉轴（主干）对齐，类比 flexbox 的 align-items；默认 center */
  align?: "start" | "center" | "end";
  /** 主轴（并行分支落位）对齐，类比 flexbox 的 justify-content；默认 start */
  justify?: StDagJustify;
  /** 未测量节点默认宽度 */
  defaultNodeWidth?: number;
  /** 未测量节点默认高度 */
  defaultNodeHeight?: number;
}

interface Dim {
  width: number;
  height: number;
}

/**
 * 自动布局引擎：将布局分解换算为节点坐标（仅输出未拖动节点）。
 *
 * 布局语义（与既有可视化一致）：
 * - hGap 表示主轴上的一个可见连线段：并行组入口、出口各占一段
 * - 连续并行组之间额外保留一段主干，因此节点间共三个 hGap
 * - horizontal 时路径从左到右、分支上下堆叠；vertical 时路径从上到下、分支左右堆叠
 * - 主干的交叉轴坐标固定为 0，分支增删只会向主干两侧扩展
 * - pinned（已拖动/用户给 position）节点焊死：不输出、不参与计算，
 *   但占用所在步骤的主轴范围，且其中心定义主干的交叉轴锚点
 */
export function layoutTrunk(
  steps: LayoutStep[],
  dims: Map<string, Dim>,
  pinned: Map<string, XYPosition>,
  opts: TrunkLayoutOptions,
): Map<string, XYPosition> {
  const {
    hGap = 160,
    vGap = 16,
    direction = "horizontal",
    align = "center",
    justify = "start",
    defaultNodeWidth = 150,
    defaultNodeHeight = 40,
  } = opts;
  const normalized = steps;

  const result = new Map<string, XYPosition>();
  const dim = (id: string): Dim =>
    dims.get(id) ?? { width: defaultNodeWidth, height: defaultNodeHeight };

  const mainSize = (size: Dim) => (direction === "horizontal" ? size.width : size.height);
  const crossSize = (size: Dim) => (direction === "horizontal" ? size.height : size.width);
  const mainPosition = (position: XYPosition) =>
    direction === "horizontal" ? position.x : position.y;
  const crossPosition = (position: XYPosition) =>
    direction === "horizontal" ? position.y : position.x;
  const position = (main: number, cross: number): XYPosition =>
    direction === "horizontal" ? { x: main, y: cross } : { x: cross, y: main };

  let previousExit: number | null = null;
  let centerCross = 0;

  for (const step of normalized) {
    const isParallel = typeof step !== "string";
    const paths: LayoutPath[] = typeof step === "string" ? [[step]] : step;

    const pinnedInStep = paths.flat().filter((id) => pinned.has(id));

    // 有 pinned 时由 pinned 中心定义主干；否则固定为 0，不随分支数量变化。
    if (pinnedInStep.length > 0) {
      const pinsCenter = pinnedInStep.reduce(
        (sum, id) => sum + crossPosition(pinned.get(id)!) + crossSize(dim(id)) / 2,
        0,
      );
      centerCross = pinsCenter / pinnedInStep.length;
    }

    // 每条并行路径沿主轴串联，路径间沿交叉轴堆叠。
    const rowGeom = paths.map((path) => {
      let mainLength = 0;
      let widthSum = 0;
      let maxCrossSize = 0;
      for (const id of path) {
        const d = dim(id);
        widthSum += mainSize(d);
        mainLength += mainSize(d) + (mainLength === 0 ? 0 : hGap);
        maxCrossSize = Math.max(maxCrossSize, crossSize(d));
      }
      return { path, mainLength, widthSum, crossSize: maxCrossSize };
    });

    // 并行组节点前预留分叉段；前一步的 exit 已包含其汇合段。
    const defaultStepMain =
      previousExit === null
        ? isParallel
          ? hGap
          : 0
        : previousExit + (isParallel ? 2 * hGap : hGap);

    // 若存在 pinned 节点则以其主轴坐标为步骤锚，否则按拓扑段递进。
    const pinnedMaxEnd = pinnedInStep.reduce(
      (acc, id) => Math.max(acc, mainPosition(pinned.get(id)!) + mainSize(dim(id))),
      -Infinity,
    );
    const stepMain =
      pinnedInStep.length > 0 ? mainPosition(pinned.get(pinnedInStep[0])!) : defaultStepMain;
    const stepMainLength = rowGeom.reduce((acc, row) => Math.max(acc, row.mainLength), 0);

    // 行中心即该分支节点的端口中心；交叉轴按行中心对齐，主轴在组跨度内移动整条分支。
    let rowOffset = 0;
    const rowCenters = rowGeom.map((row) => {
      const center = rowOffset + row.crossSize / 2;
      rowOffset += row.crossSize + vGap;
      return center;
    });
    const firstRowCenter = rowCenters[0] ?? 0;
    const lastRowCenter = rowCenters[rowCenters.length - 1] ?? firstRowCenter;
    // center 取中间分支（偶数条为中间两条之间），保证主干穿过中间分支。
    const middle = rowCenters.length;
    const centerRowAnchor =
      middle === 0
        ? 0
        : middle % 2 === 1
          ? rowCenters[(middle - 1) / 2]
          : (rowCenters[middle / 2 - 1] + rowCenters[middle / 2]) / 2;
    const groupCrossAnchor =
      align === "start" ? firstRowCenter : align === "end" ? lastRowCenter : centerRowAnchor;
    const groupCrossStart = centerCross - groupCrossAnchor;

    let rowCross = groupCrossStart;
    for (const row of rowGeom) {
      const spaceBetween = justify === "space-between" && row.path.length > 1;
      const mainShift =
        justify === "start" || justify === "space-between"
          ? 0
          : justify === "end"
            ? stepMainLength - row.mainLength
            : (stepMainLength - row.mainLength) / 2;
      const gap = spaceBetween ? (stepMainLength - row.widthSum) / (row.path.length - 1) : hGap;
      let nodeMain = stepMain + mainShift;
      for (const id of row.path) {
        const d = dim(id);
        if (!pinned.has(id)) {
          result.set(id, position(nodeMain, rowCross + (row.crossSize - crossSize(d)) / 2));
        }
        nodeMain += mainSize(d) + gap;
      }
      if (row.path.length > 0) {
        rowCross += row.crossSize + vGap;
      }
    }

    // 并行组出口为最长路径右侧的汇合总线，短路径由边网络延伸至此。
    const stepEnd = Math.max(pinnedMaxEnd, stepMain + stepMainLength);
    previousExit = stepEnd + (isParallel ? hGap : 0);
  }

  return result;
}

/** 节点边界：position + 尺寸合并（对齐 React Flow getNodesBounds） */
export function getNodesBounds(
  positions: Map<string, XYPosition>,
  dims: Map<string, Dim>,
  defaultNodeWidth = 150,
  defaultNodeHeight = 40,
): { x: number; y: number; width: number; height: number } | null {
  if (positions.size === 0) return null;
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const [id, pos] of positions) {
    const d = dims.get(id) ?? { width: defaultNodeWidth, height: defaultNodeHeight };
    minX = Math.min(minX, pos.x);
    minY = Math.min(minY, pos.y);
    maxX = Math.max(maxX, pos.x + d.width);
    maxY = Math.max(maxY, pos.y + d.height);
  }
  return { x: minX, y: minY, width: maxX - minX, height: maxY - minY };
}
