// @vitest-environment jsdom
import { createRef } from "react";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import type { StDagLayoutInput, StDagLayoutResult, StDagLayoutStatus } from "../../types/layout.ts";
import type { PlanarityChecker, StDagEdge, StDagNode } from "../../types/st-dag.ts";
import { findEdgeIdAt } from "../../utils/edge-hit.ts";
import StDag from "../StDag.tsx";
import type { StDagHandle, StDagEditResult, StDagExternalDropParams } from "../../types/canvas.ts";

const alwaysPlanar: PlanarityChecker = { test: () => ({ planar: true }) };

afterEach(cleanup);

function makeEngine(status: StDagLayoutStatus = { certified: true }) {
  return vi.fn((input: StDagLayoutInput): StDagLayoutResult => {
    const positions = new Map(
      input.nodes.map((node, index) => [node.id, { x: index * 200, y: 0 }]),
    );
    const routes = new Map(
      input.edges.map((edge) => [
        edge.id ?? `${edge.source}->${edge.target}`,
        [
          { x: 0, y: 20 },
          { x: 100, y: 20 },
        ],
      ]),
    );
    return { positions, routes, status };
  });
}

const nodes: StDagNode[] = [
  { id: "s", type: "start", data: { label: "起点" }, width: 100, height: 40 },
  { id: "a", data: { label: "中间" }, width: 100, height: 40 },
  { id: "t", data: {}, width: 100, height: 40 },
];

const edges: StDagEdge[] = [
  { id: "s->a", source: "s", target: "a" },
  { source: "a", target: "t" },
];

describe("StDag 渲染", () => {
  it("渲染注册/兜底节点与正交边，并上报认证状态", async () => {
    const engine = makeEngine();
    const onLayoutStatus = vi.fn();
    const { container } = render(
      <StDag
        nodes={nodes}
        edges={edges}
        nodeTypes={{ start: ({ data }) => <span>自定义 {String(data.label)}</span> }}
        edgeStates={{ "a->t": "success" }}
        layoutEngine={engine}
        planarity={alwaysPlanar}
        width={800}
        height={400}
        onLayoutStatus={onLayoutStatus}
      />,
    );

    await waitFor(() => expect(container.querySelector('[data-edge-id="a->t"]')).toBeTruthy());

    expect(container.querySelector('[data-edge-id="s->a"]')).toBeTruthy();
    expect(screen.getByText("自定义 起点")).toBeTruthy();
    expect(screen.getByText("中间")).toBeTruthy();
    expect(container.querySelector('[data-edge-id="s->a"] path')?.getAttribute("d")).toBeTruthy();
    expect(container.querySelector('[data-edge-id="a->t"]')?.getAttribute("data-edge-state")).toBe(
      "success",
    );
    await waitFor(() => expect(onLayoutStatus).toHaveBeenCalledWith({ certified: true }));
  });

  it("align / justify 传入布局引擎，配置变化时重新布局", async () => {
    const engine = makeEngine();
    const { rerender } = render(
      <StDag
        nodes={nodes}
        edges={edges}
        layoutEngine={engine}
        planarity={alwaysPlanar}
        width={800}
        height={400}
        align="start"
        justify="end"
      />,
    );

    await waitFor(() =>
      expect(engine.mock.calls.at(-1)?.[0].options).toMatchObject({
        align: "start",
        justify: "end",
      }),
    );
    const calls = engine.mock.calls.length;

    rerender(
      <StDag
        nodes={nodes}
        edges={edges}
        layoutEngine={engine}
        planarity={alwaysPlanar}
        width={800}
        height={400}
        align="center"
        justify="start"
      />,
    );

    await waitFor(() => expect(engine.mock.calls.length).toBeGreaterThan(calls));
    expect(engine.mock.calls.at(-1)?.[0].options).toMatchObject({
      align: "center",
      justify: "start",
    });
  });

  it("interactive:false 节点不可点击、不可聚焦、不可选择", async () => {
    const ref = createRef<StDagHandle>();
    const onSelectionChange = vi.fn();
    const junctionNodes: StDagNode[] = [
      { id: "s", data: {}, width: 100, height: 40 },
      { id: "j", data: {}, width: 1, height: 1, interactive: false },
      { id: "t", data: {}, width: 100, height: 40 },
    ];
    const { container } = render(
      <StDag
        ref={ref}
        nodes={junctionNodes}
        edges={[
          { source: "s", target: "j" },
          { source: "j", target: "t" },
        ]}
        layoutEngine={makeEngine()}
        planarity={alwaysPlanar}
        width={800}
        height={400}
        onSelectionChange={onSelectionChange}
      />,
    );

    await waitFor(() => expect(ref.current?.getLayoutStatus()?.certified).toBe(true));
    const junction = container.querySelector<HTMLElement>('[data-node-id="j"]');
    if (!junction) throw new Error("缺少节点 j");

    expect(junction.getAttribute("role")).toBeNull();
    expect(junction.getAttribute("tabindex")).toBeNull();
    expect(junction.getAttribute("aria-hidden")).toBe("true");
    expect(junction.getAttribute("data-interactive")).toBe("false");
    expect(junction.style.pointerEvents).toBe("none");

    fireEvent.click(junction);
    expect(onSelectionChange).not.toHaveBeenCalled();
    expect(ref.current?.selectNode("j")).toBe(false);
    expect(ref.current?.getNode("j")?.selected).toBe(false);
  });

  it("悬停边临时置顶，离开后恢复原绘制顺序", async () => {
    const { container } = render(
      <StDag
        nodes={nodes}
        edges={edges}
        layoutEngine={makeEngine()}
        planarity={alwaysPlanar}
        width={800}
        height={400}
      />,
    );

    await waitFor(() => expect(container.querySelector('[data-edge-id="s->a"]')).toBeTruthy());
    const edgeOrder = () =>
      Array.from(container.querySelectorAll("[data-edge-id]")).map((element) =>
        element.getAttribute("data-edge-id"),
      );
    const group = container.querySelector<SVGGElement>('[data-edge-id="s->a"]');
    const hit = group?.querySelector(".st-dag__edge-interaction");
    if (!group || !hit) throw new Error("缺少 s->a 命中路径");

    expect(edgeOrder()).toEqual(["s->a", "a->t"]);

    fireEvent.pointerOver(hit);
    await waitFor(() => expect(edgeOrder()).toEqual(["a->t", "s->a"]));
    // 重排只移动 DOM 节点，不能重新挂载。
    expect(container.querySelector('[data-edge-id="s->a"]')).toBe(group);

    fireEvent.pointerOut(hit, { relatedTarget: screen.getByTestId("st-dag") });
    await waitFor(() => expect(edgeOrder()).toEqual(["s->a", "a->t"]));
  });

  it("点击节点切换选中状态，点击空白清除", async () => {
    const engine = makeEngine();
    const { container } = render(
      <StDag
        nodes={nodes}
        edges={edges}
        layoutEngine={engine}
        planarity={alwaysPlanar}
        width={800}
        height={400}
      />,
    );

    await waitFor(() => expect(container.querySelector('[data-edge-id="a->t"]')).toBeTruthy());
    const node = container.querySelector<HTMLElement>('[data-node-id="s"]');
    if (!node) throw new Error("缺少节点 s");

    fireEvent.click(node);
    await waitFor(() => expect(node.getAttribute("data-selected")).toBe("true"));

    fireEvent.click(screen.getByTestId("st-dag"));
    await waitFor(() => expect(node.getAttribute("data-selected")).toBe("false"));
  });

  it("fitView 按节点包围盒更新视口", async () => {
    const ref = createRef<StDagHandle>();
    render(
      <StDag
        ref={ref}
        nodes={nodes}
        edges={edges}
        layoutEngine={makeEngine()}
        planarity={alwaysPlanar}
        width={800}
        height={400}
      />,
    );

    await waitFor(() => expect(ref.current?.getLayoutStatus()?.certified).toBe(true));
    act(() => ref.current?.fitView());

    const viewport = ref.current?.getViewport();
    expect(viewport?.zoom).toBeCloseTo(1.472, 3);
    expect(viewport?.x).toBeCloseTo(32, 3);
    expect(viewport?.y).toBeCloseTo(170.56, 2);
  });
});

describe("StDag 校验与错误态", () => {
  it("缺省使用内置平面性检查器与布局引擎", async () => {
    const { container } = render(<StDag nodes={nodes} edges={edges} width={800} height={400} />);

    await waitFor(() => expect(container.querySelector('[data-edge-id="a->t"]')).toBeTruthy());
    expect(container.querySelector('[data-node-id="s"]')).toBeTruthy();
  });

  it("非平面图上报 onInvalid 且不执行布局", async () => {
    const engine = makeEngine();
    const onInvalid = vi.fn();
    const nonPlanar: PlanarityChecker = { test: () => ({ planar: false }) };
    render(
      <StDag
        nodes={nodes}
        edges={edges}
        layoutEngine={engine}
        planarity={nonPlanar}
        width={800}
        height={400}
        onInvalid={onInvalid}
      />,
    );

    const error = await screen.findByTestId("st-dag-error");
    expect(error.textContent).toContain("底层无向图不可平面");
    expect(onInvalid).toHaveBeenCalled();
    expect(engine).not.toHaveBeenCalled();
  });

  it("多源图在结构校验阶段被拒绝", async () => {
    const engine = makeEngine();
    const onInvalid = vi.fn();
    render(
      <StDag
        nodes={[
          { id: "a", width: 100, height: 40 },
          { id: "b", width: 100, height: 40 },
        ]}
        edges={[]}
        layoutEngine={engine}
        planarity={alwaysPlanar}
        width={800}
        height={400}
        onInvalid={onInvalid}
      />,
    );

    const error = await screen.findByTestId("st-dag-error");
    expect(error.textContent).toContain("存在多个源节点");
    expect(onInvalid).toHaveBeenCalled();
    expect(engine).not.toHaveBeenCalled();
  });

  it("未认证布局渲染错误态并上报状态", async () => {
    const engine = makeEngine({ certified: false, reason: "路由存在交叉" });
    const onLayoutStatus = vi.fn();
    const { container } = render(
      <StDag
        nodes={nodes}
        edges={edges}
        layoutEngine={engine}
        planarity={alwaysPlanar}
        width={800}
        height={400}
        onLayoutStatus={onLayoutStatus}
      />,
    );

    const error = await screen.findByTestId("st-dag-layout-error");
    expect(error.textContent).toContain("路由存在交叉");
    expect(container.querySelector("[data-edge-id]")).toBeNull();
    await waitFor(() =>
      expect(onLayoutStatus).toHaveBeenCalledWith({ certified: false, reason: "路由存在交叉" }),
    );
  });

  it("布局引擎抛错时渲染错误态并上报状态", async () => {
    const engine = vi.fn(() => {
      throw new Error("boom");
    });
    const onLayoutStatus = vi.fn();
    render(
      <StDag
        nodes={nodes}
        edges={edges}
        layoutEngine={engine}
        planarity={alwaysPlanar}
        width={800}
        height={400}
        onLayoutStatus={onLayoutStatus}
      />,
    );

    const error = await screen.findByTestId("st-dag-layout-error");
    expect(error.textContent).toContain("boom");
    await waitFor(() =>
      expect(onLayoutStatus).toHaveBeenCalledWith(expect.objectContaining({ certified: false })),
    );
  });
});

describe("StDag 编辑事务", () => {
  it("提交插入/移动，并在候选图非法时回滚", async () => {
    const ref = createRef<StDagHandle>();
    const engine = makeEngine();
    const { container } = render(
      <StDag
        ref={ref}
        nodes={nodes}
        edges={edges}
        layoutEngine={engine}
        planarity={alwaysPlanar}
        width={800}
        height={400}
      />,
    );
    await waitFor(() => expect(container.querySelector('[data-edge-id="a->t"]')).toBeTruthy());

    let inserted: StDagEditResult | undefined;
    await act(async () => {
      inserted = await ref.current?.insertNodeOnEdge("a->t", {
        id: "x",
        data: { label: "新节点" },
        width: 100,
        height: 40,
      });
    });
    expect(inserted?.ok).toBe(true);
    await waitFor(() => expect(container.querySelector('[data-node-id="x"]')).toBeTruthy());
    expect(ref.current?.getGraph().edges.map((edge) => `${edge.source}->${edge.target}`)).toEqual([
      "s->a",
      "a->x",
      "x->t",
    ]);

    let moved: StDagEditResult | undefined;
    await act(async () => {
      moved = await ref.current?.moveNodeToEdge("x", "s->a");
    });
    expect(moved?.ok).toBe(true);
    expect(ref.current?.getGraph().edges.map((edge) => `${edge.source}->${edge.target}`)).toEqual([
      "a->t",
      "s->x",
      "x->a",
    ]);

    const strictPlanarity: PlanarityChecker = {
      test: (vertices) => ({ planar: vertices.length <= 3 }),
    };
    const rejectedRef = createRef<StDagHandle>();
    const rejected = render(
      <StDag
        ref={rejectedRef}
        nodes={nodes}
        edges={edges}
        layoutEngine={makeEngine()}
        planarity={strictPlanarity}
        width={800}
        height={400}
      />,
    );
    await waitFor(() =>
      expect(rejected.container.querySelector('[data-edge-id="a->t"]')).toBeTruthy(),
    );

    let rollback: StDagEditResult | undefined;
    await act(async () => {
      rollback = await rejectedRef.current?.insertNodeOnEdge("a->t", {
        id: "y",
        width: 100,
        height: 40,
      });
    });
    expect(rollback?.ok).toBe(false);
    if (rollback && !rollback.ok) expect(rollback.code).toBe("invalid-graph");
    expect(rejectedRef.current?.getGraph().nodes.map((node) => node.id)).toEqual(["s", "a", "t"]);
    expect(rejected.container.querySelector('[data-node-id="y"]')).toBeNull();
  });
});

describe("StDag 外部拖入", () => {
  it("dragOver 高亮目标边，drop 后调用 onExternalDrop 并插入节点", async () => {
    const ref = createRef<StDagHandle>();
    const engine = makeEngine();
    const dataTransfer = { dropEffect: "none" } as unknown as DataTransfer;
    const droppedNode: StDagNode = {
      id: "x",
      data: { label: "拖入" },
      width: 100,
      height: 40,
    };
    const onExternalDrop = vi.fn(
      async (_params: StDagExternalDropParams): Promise<StDagNode | null> => droppedNode,
    );
    const { container } = render(
      <StDag
        ref={ref}
        nodes={nodes}
        edges={edges}
        layoutEngine={engine}
        planarity={alwaysPlanar}
        width={800}
        height={400}
        onExternalDrop={onExternalDrop}
      />,
    );

    await waitFor(() => expect(container.querySelector('[data-edge-id="a->t"]')).toBeTruthy());
    const edge = container.querySelector<SVGGElement>('[data-edge-id="a->t"]');
    const hit = edge?.querySelector(".st-dag__edge-interaction");
    if (!edge || !hit) throw new Error("缺少目标边命中路径");

    fireEvent.dragOver(hit, { dataTransfer });
    await waitFor(() => expect(edge.getAttribute("data-drop-target")).toBe("true"));

    fireEvent.dragLeave(hit);
    await waitFor(() => expect(edge.getAttribute("data-drop-target")).toBeNull());

    fireEvent.drop(hit, { dataTransfer });
    await waitFor(() => expect(onExternalDrop).toHaveBeenCalledTimes(1));
    const params = onExternalDrop.mock.calls[0][0];
    expect(params.edgeId).toBe("a->t");
    expect(params.dataTransfer).toBe(dataTransfer);
    expect(params.event).toBeInstanceOf(Event);

    await waitFor(() =>
      expect(ref.current?.getGraph().nodes.some((node) => node.id === "x")).toBe(true),
    );
    expect(ref.current?.getGraph().edges.map((edge) => `${edge.source}->${edge.target}`)).toEqual([
      "s->a",
      "a->x",
      "x->t",
    ]);
    expect(engine).toHaveBeenCalledTimes(2);
  });

  it("onExternalDrop 返回 null 取消编辑，非边目标被忽略", async () => {
    const ref = createRef<StDagHandle>();
    const engine = makeEngine();
    const dataTransfer = { dropEffect: "none" } as unknown as DataTransfer;
    const onExternalDrop = vi.fn((_params: StDagExternalDropParams) => null);
    const { container } = render(
      <StDag
        ref={ref}
        nodes={nodes}
        edges={edges}
        layoutEngine={engine}
        planarity={alwaysPlanar}
        width={800}
        height={400}
        onExternalDrop={onExternalDrop}
      />,
    );

    await waitFor(() => expect(container.querySelector('[data-edge-id="a->t"]')).toBeTruthy());
    const hit = container.querySelector('[data-edge-id="a->t"] .st-dag__edge-interaction');
    if (!hit) throw new Error("缺少目标边命中路径");

    fireEvent.drop(hit, { dataTransfer });
    await waitFor(() => expect(onExternalDrop).toHaveBeenCalledTimes(1));
    expect(ref.current?.getGraph().nodes.map((node) => node.id)).toEqual(["s", "a", "t"]);
    expect(engine).toHaveBeenCalledTimes(1);

    fireEvent.drop(screen.getByTestId("st-dag"), { dataTransfer });
    expect(onExternalDrop).toHaveBeenCalledTimes(1);
  });

  it("拖入节点导致候选图非法时回滚", async () => {
    const ref = createRef<StDagHandle>();
    const engine = makeEngine();
    const dataTransfer = { dropEffect: "none" } as unknown as DataTransfer;
    const onInvalid = vi.fn();
    const strictPlanarity: PlanarityChecker = {
      test: (vertices) => ({ planar: vertices.length <= 3 }),
    };
    const onExternalDrop = vi.fn((_params: StDagExternalDropParams): StDagNode => ({
      id: "x",
      width: 100,
      height: 40,
    }));
    const { container } = render(
      <StDag
        ref={ref}
        nodes={nodes}
        edges={edges}
        layoutEngine={engine}
        planarity={strictPlanarity}
        width={800}
        height={400}
        onInvalid={onInvalid}
        onExternalDrop={onExternalDrop}
      />,
    );

    await waitFor(() => expect(container.querySelector('[data-edge-id="a->t"]')).toBeTruthy());
    const hit = container.querySelector('[data-edge-id="a->t"] .st-dag__edge-interaction');
    if (!hit) throw new Error("缺少目标边命中路径");

    fireEvent.drop(hit, { dataTransfer });
    await waitFor(() => expect(onInvalid).toHaveBeenCalled());
    expect(ref.current?.getGraph().nodes.map((node) => node.id)).toEqual(["s", "a", "t"]);
    expect(container.querySelector('[data-node-id="x"]')).toBeNull();
    expect(engine).toHaveBeenCalledTimes(1);
  });
});

describe("findEdgeIdAt", () => {
  it("从子元素向上查找边 id，无命中返回 null", () => {
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    const group = document.createElementNS("http://www.w3.org/2000/svg", "g");
    const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
    group.setAttribute("data-edge-id", "a->t");
    group.appendChild(path);
    svg.appendChild(group);
    document.body.appendChild(svg);

    expect(findEdgeIdAt(path)).toBe("a->t");
    expect(findEdgeIdAt(svg)).toBeNull();
    expect(findEdgeIdAt(document.body)).toBeNull();
    expect(findEdgeIdAt(null)).toBeNull();

    svg.remove();
  });
});
