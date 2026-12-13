/**
 * 计算边的绘制顺序（从下到上）。
 *
 * SVG 没有 z-index，DOM 顺序就是绘制顺序。基础顺序保持输入数组；
 * 悬停边临时移到最后。
 *
 * 未来扩展键：固定层级 -> 选中提升 -> 悬停提升 -> 输入顺序。
 */
export function orderEdgesForPaint<T extends { id: string }>(
  edges: readonly T[],
  hoveredId: string | null,
): T[] {
  if (!hoveredId) return [...edges];
  const index = edges.findIndex((edge) => edge.id === hoveredId);
  if (index < 0 || index === edges.length - 1) return [...edges];
  return [...edges.slice(0, index), ...edges.slice(index + 1), edges[index]];
}
