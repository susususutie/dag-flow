// @vitest-environment jsdom
import { act, cleanup, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vite-plus/test";
import StDag from "../StDag.tsx";
import StDagProvider from "../../components/StDagProvider.tsx";
import useEdge from "../../hooks/useEdge.ts";
import useEdges from "../../hooks/useEdges.ts";
import useLayoutStatus from "../../hooks/useLayoutStatus.ts";
import useNode from "../../hooks/useNode.ts";
import useNodes from "../../hooks/useNodes.ts";
import useNodesInitialized from "../../hooks/useNodesInitialized.ts";
import useSelection from "../../hooks/useSelection.ts";
import useStDag from "../../hooks/useStDag.ts";
import useViewport from "../../hooks/useViewport.ts";
import type { StDagEdge, StDagNode } from "../../types/st-dag.ts";

const nodes: StDagNode[] = [
  { id: "s", width: 100, height: 40, data: { label: "开始" } },
  { id: "t", width: 100, height: 40, data: { label: "结束" } },
];
const edges: StDagEdge[] = [{ source: "s", target: "t" }];

function Probe() {
  const allNodes = useNodes();
  const allEdges = useEdges();
  const first = useNode("s");
  const edge = useEdge("s->t");
  const instance = useStDag();
  const initialized = useNodesInitialized();
  const viewport = useViewport();
  const selection = useSelection();
  const status = useLayoutStatus();

  return (
    <div>
      <span data-testid="nodes">{allNodes.length}</span>
      <span data-testid="edges">{allEdges.length}</span>
      <span data-testid="first">{first?.position.x ?? "none"}</span>
      <span data-testid="edge">{edge?.target ?? "none"}</span>
      <span data-testid="initialized">{String(initialized)}</span>
      <span data-testid="zoom">{viewport.zoom}</span>
      <span data-testid="selection">{selection?.id ?? "none"}</span>
      <span data-testid="status">{String(status?.certified ?? false)}</span>
      <button
        type="button"
        onClick={() => {
          instance.selectNode("s");
        }}
      >
        select
      </button>
    </div>
  );
}

afterEach(cleanup);

describe("StDagProvider 与 hooks", () => {
  it("Provider 包裹画布时，兄弟组件可读取节点/边/选中/视口", async () => {
    render(
      <StDagProvider>
        <StDag nodes={nodes} edges={edges} width={800} height={400} />
        <Probe />
      </StDagProvider>,
    );

    await waitFor(() => expect(screen.getByTestId("nodes").textContent).toBe("2"));
    await waitFor(() => expect(screen.getByTestId("initialized").textContent).toBe("true"));
    expect(screen.getByTestId("edges").textContent).toBe("1");
    expect(screen.getByTestId("first").textContent).not.toBe("none");
    expect(screen.getByTestId("edge").textContent).toBe("t");
    await waitFor(() => expect(screen.getByTestId("status").textContent).toBe("true"));

    act(() => {
      screen.getByText("select").click();
    });
    await waitFor(() => expect(screen.getByTestId("selection").textContent).toBe("s"));
  });

  it("直接在 StDag 内部使用 hooks 也可用", async () => {
    render(
      <StDag nodes={nodes} edges={edges} width={800} height={400}>
        <Probe />
      </StDag>,
    );

    await waitFor(() => expect(screen.getByTestId("nodes").textContent).toBe("2"));
    await waitFor(() => expect(screen.getByTestId("initialized").textContent).toBe("true"));
    expect(screen.getByTestId("zoom").textContent).toBe("1");
  });
});
