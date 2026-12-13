/**
 * 从事件目标向上查找逻辑边 id，供悬停与拖放命中共用。
 *
 * 独立成纯函数，避免组件测试依赖 jsdom 的事件实现；命中规则与
 * 渲染层的 data-edge-id 保持同一事实源。
 */
export function findEdgeIdAt(target: EventTarget | null): string | null {
  if (!target || typeof (target as Element).closest !== "function") return null;
  const edge = (target as Element).closest("[data-edge-id]");
  const edgeId = edge?.getAttribute("data-edge-id");
  return edgeId ? edgeId : null;
}
