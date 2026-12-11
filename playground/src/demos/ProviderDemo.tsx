import {
  StDag,
  StDagProvider,
  useEdges,
  useLayoutStatus,
  useNodes,
  useNodesInitialized,
  useSelection,
  useStDag,
} from "st-dag";
import { BASIC_GRAPH, Hint } from "./shared.tsx";

function Inspector() {
  const nodes = useNodes();
  const edges = useEdges();
  const selection = useSelection();
  const initialized = useNodesInitialized();
  const status = useLayoutStatus();
  const dag = useStDag();
  const selectedLabel = typeof selection?.data?.label === "string" ? selection?.data?.label : null;

  return (
    <div className="demo-panel">
      <div className="demo-panel-row">
        <span>节点 {nodes.length}</span>
        <span>边 {edges.length}</span>
        <span>{initialized ? "已测量" : "测量中"}</span>
        <span>{status?.certified ? "认证通过" : "未认证"}</span>
      </div>
      <div className="demo-panel-row">
        <span>选中：{selectedLabel ?? "无"}</span>
        <button type="button" onClick={() => dag.fitView()}>
          从 useStDag().fitView()
        </button>
      </div>
    </div>
  );
}

/** Provider + hooks：画布与外层检查器共享同一份状态 */
export default function ProviderDemo() {
  return (
    <div className="demo-scene">
      <StDagProvider>
        <div className="demo-canvas">
          <StDag
            nodes={BASIC_GRAPH.nodes}
            edges={BASIC_GRAPH.edges}
            fitView
            style={{ height: "100%" }}
          />
        </div>
        <Inspector />
      </StDagProvider>
      <Hint>
        外层 Inspector 通过 useNodes/useEdges/useSelection/useStDag 读取同一画布状态； 直接使用
        StDag 时也会自动创建内部 Provider，hooks 可写在 children 中。
      </Hint>
    </div>
  );
}
