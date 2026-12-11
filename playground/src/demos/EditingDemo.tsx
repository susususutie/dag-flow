import { useRef, useState } from "react";
import {
  StDag,
  type StDagEditResult,
  type StDagExternalDropParams,
  type StDagGraph,
  type StDagHandle,
  type StDagLayoutStatus,
  type StDagNode,
} from "st-dag";
import { EDITING_GRAPH, Hint, LayoutStatusBadge, Toolbar, node } from "./shared.tsx";

function describeResult(result: StDagEditResult | undefined): string {
  if (!result) return "画布尚未就绪";
  if (result.ok) return `成功：${result.graph.nodes.length} 节点 / ${result.graph.edges.length} 边`;
  return `失败（${result.code}）：${result.reason}`;
}

/** 编辑：外部拖入插入、链式移动、失败回滚、受控/非受控切换 */
export default function EditingDemo() {
  const canvasRef = useRef<StDagHandle>(null);
  const [graphState, setGraphState] = useState<StDagGraph>(EDITING_GRAPH);
  const [controlled, setControlled] = useState(true);
  const [status, setStatus] = useState<StDagLayoutStatus | null>(null);
  const [logs, setLogs] = useState<string[]>(["等待操作"]);
  const dropSequence = useRef(0);
  const manualSequence = useRef(0);

  const log = (message: string) => {
    setLogs((previous) => [message, ...previous].slice(0, 7));
  };

  const handleGraphChange = (next: StDagGraph) => {
    log(`onGraphChange：${next.nodes.length} 节点 / ${next.edges.length} 边`);
    if (controlled) setGraphState(next);
  };

  const handleDrop = ({ edgeId, dataTransfer }: StDagExternalDropParams): StDagNode => {
    if (dataTransfer.getData("text/plain") === "duplicate-node") {
      log(`拖入边 ${edgeId}：节点 id "a" 已存在，提交后回滚`);
      return node("a", "重复 id");
    }
    dropSequence.current += 1;
    log(`拖入边 ${edgeId}：插入 drop-${dropSequence.current}`);
    return node(`drop-${dropSequence.current}`, `拖入节点 ${dropSequence.current}`, "processing");
  };

  const insertManual = async () => {
    manualSequence.current += 1;
    const result = await canvasRef.current?.insertNodeOnEdge(
      "s->x",
      node(`manual-${manualSequence.current}`, `手动插入 ${manualSequence.current}`, "success"),
    );
    log(`insertNodeOnEdge：${describeResult(result)}`);
  };

  const insertDuplicate = async () => {
    const result = await canvasRef.current?.insertNodeOnEdge("s->x", node("a", "重复 id"));
    log(`insertNodeOnEdge（重复 id）：${describeResult(result)}`);
  };

  const moveChainNode = async () => {
    const result = await canvasRef.current?.moveNodeToEdge("a", "s->x");
    log(`moveNodeToEdge：${describeResult(result)}`);
  };

  const reset = () => {
    dropSequence.current = 0;
    manualSequence.current = 0;
    setGraphState({ nodes: [...EDITING_GRAPH.nodes], edges: [...EDITING_GRAPH.edges] });
    log("已重置为初始图");
  };

  const toggleControlled = () => {
    const next = !controlled;
    if (next) {
      const current = canvasRef.current?.getGraph();
      if (current) setGraphState(current);
    }
    setControlled(next);
    log(next ? "切换为受控模式" : "切换为非受控模式");
  };

  return (
    <div className="demo-scene">
      <Toolbar>
        <button type="button" onClick={() => void insertManual()}>
          插入新节点到 s-&gt;x
        </button>
        <button type="button" onClick={() => void insertDuplicate()}>
          插入重复 id（回滚）
        </button>
        <button type="button" onClick={() => void moveChainNode()}>
          移动链式节点 A 到 s-&gt;x
        </button>
        <button
          type="button"
          onClick={() => {
            const current = canvasRef.current?.getGraph();
            log(
              current
                ? `当前图：${current.nodes.length} 节点 / ${current.edges.length} 边`
                : "画布尚未就绪",
            );
          }}
        >
          读取当前图
        </button>
        <button type="button" onClick={reset}>
          重置
        </button>
        <button type="button" className="demo-chip demo-chip--active" onClick={toggleControlled}>
          {controlled ? "受控模式" : "非受控模式"}
        </button>
        <LayoutStatusBadge status={status} />
      </Toolbar>
      <div className="demo-editing">
        <aside className="demo-palette">
          <div className="demo-palette-title">拖到任意连线</div>
          <div
            className="demo-palette-card"
            draggable
            onDragStart={(event) => {
              event.dataTransfer.setData("text/plain", "new-node");
              event.dataTransfer.effectAllowed = "copy";
            }}
          >
            新节点
          </div>
          <div
            className="demo-palette-card demo-palette-card--danger"
            draggable
            onDragStart={(event) => {
              event.dataTransfer.setData("text/plain", "duplicate-node");
              event.dataTransfer.effectAllowed = "copy";
            }}
          >
            重复 id "a"（应回滚）
          </div>
          <Hint>
            {controlled
              ? "受控：onGraphChange 写回 props，编辑结果由外部状态驱动。"
              : "非受控：props 引用保持不变，编辑只更新画布内部图。"}
          </Hint>
        </aside>
        <div className="demo-canvas">
          <StDag
            ref={canvasRef}
            nodes={graphState.nodes}
            edges={graphState.edges}
            nodeGap={28}
            fitView
            style={{ height: "100%" }}
            onLayoutStatus={setStatus}
            onGraphChange={handleGraphChange}
            onExternalDrop={handleDrop}
          />
        </div>
        <aside className="demo-panel">
          <h3>编辑日志</h3>
          <ul className="demo-log">
            {logs.map((message, index) => (
              <li key={`${index}-${message}`}>{message}</li>
            ))}
          </ul>
        </aside>
      </div>
      <Hint>
        外部拖入返回节点后走「拆边插入 → 整图校验 → 布局 →
        提交」；任一步失败保持原图。链式移动只允许入度=出度=1 的节点。
      </Hint>
    </div>
  );
}
