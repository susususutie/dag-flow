import type { ComponentType } from "react";
import NodeWrapper from "../components/NodeWrapper.tsx";
import DefaultNode from "../components/Nodes/DefaultNode.tsx";
import SourceNode from "../components/Nodes/SourceNode.tsx";
import TargetNode from "../components/Nodes/TargetNode.tsx";
import type { StDagNodeProps, StDagNodeTypes } from "../types/canvas.ts";
import type { XYPosition } from "../types/general.ts";
import type { StDagDimensions } from "../types/layout.ts";
import type { StDagNode } from "../types/st-dag.ts";

interface NodeRendererProps {
  nodes: StDagNode[];
  positions: ReadonlyMap<string, XYPosition> | undefined;
  nodeTypes?: StDagNodeTypes;
  selectedId: string | null;
  onSelect: (id: string) => void;
  onMeasure: (id: string, dimensions: StDagDimensions) => void;
}

const BUILT_IN_NODE_TYPES: Record<string, ComponentType<StDagNodeProps>> = {
  default: DefaultNode,
  source: SourceNode,
  input: SourceNode,
  target: TargetNode,
  output: TargetNode,
};

/** 节点渲染器：选择 nodeTypes 组件后交给 NodeWrapper 定位与测量。 */
export default function NodeRenderer({
  nodes,
  positions,
  nodeTypes,
  selectedId,
  onSelect,
  onMeasure,
}: NodeRendererProps) {
  return (
    <div className="st-dag__nodes">
      {nodes.map((node) => {
        const nodeType = node.type ?? "default";
        const NodeComponent: ComponentType<StDagNodeProps> =
          nodeTypes?.[nodeType] ?? BUILT_IN_NODE_TYPES[nodeType] ?? DefaultNode;
        return (
          <NodeWrapper
            key={node.id}
            node={node}
            NodeComponent={NodeComponent}
            position={positions?.get(node.id)}
            selected={selectedId === node.id}
            onSelect={onSelect}
            onMeasure={onMeasure}
          />
        );
      })}
    </div>
  );
}
