import type { StDagEdge, StDagNode } from "../../types/st-dag.ts";

export const COMPLEX_NODES: StDagNode[] = [
  "Start",
  "A",
  "B1",
  "B2-1",
  "B2-2",
  "B3",
  "C",
  "End",
].map((id) => ({ id, width: 160, height: 40 }));

export const COMPLEX_EDGES: StDagEdge[] = [
  { source: "Start", target: "A" },
  { source: "A", target: "B1" },
  { source: "A", target: "B2-1" },
  { source: "B2-1", target: "B2-2" },
  { source: "A", target: "B3" },
  { source: "B1", target: "C" },
  { source: "B2-2", target: "C" },
  { source: "B3", target: "C" },
  { source: "C", target: "End" },
];
