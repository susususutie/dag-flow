/**
 * 从 dragover/drop 的事件目标向上查找逻辑边 id。
 *
 * 独立成纯函数，避免组件测试依赖 jsdom 的 DragEvent 实现；命中规则与
 * 渲染层的 data-edge-id 保持同一事实源。
 */
export function findDropEdgeId(target: EventTarget | null): string | null {
  if (!target || typeof (target as Element).closest !== "function") return null;
  const edge = (target as Element).closest("[data-edge-id]");
  const edgeId = edge?.getAttribute("data-edge-id");
  return edgeId ? edgeId : null;
}
