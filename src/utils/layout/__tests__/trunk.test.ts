import { describe, expect, it } from "vite-plus/test";
import { getNodesBounds, layoutTrunk } from "../trunk.ts";
import type { LayoutStep } from "../structure.ts";
import type { XYPosition } from "../../../types/general.ts";

const DIMS = new Map<string, { width: number; height: number }>([
  ["a", { width: 100, height: 40 }],
  ["b", { width: 100, height: 40 }],
  ["c", { width: 100, height: 40 }],
  ["p1", { width: 100, height: 40 }],
  ["p2", { width: 100, height: 40 }],
  ["p3", { width: 100, height: 40 }],
  ["b1", { width: 100, height: 40 }],
  ["b2", { width: 100, height: 40 }],
]);

const OPTS = { hGap: 160, vGap: 16 };

describe("layoutTrunk 串行", () => {
  it("同层串行节点同行水平排布", () => {
    const out = layoutTrunk(["a", "b", "c"], DIMS, new Map(), OPTS);
    expect(out.get("a")).toEqual({ x: 0, y: -20 });
    expect(out.get("b")).toEqual({ x: 260, y: -20 });
    expect(out.get("c")).toEqual({ x: 520, y: -20 });
  });
});

describe("layoutTrunk 并行", () => {
  it("并行组垂直聚中：首列 centerY=0", () => {
    const out = layoutTrunk(["a", [["p1"], ["p2"], ["p3"]], "c"], DIMS, new Map(), OPTS);
    // a 在列 0，中心 y=0
    expect(out.get("a")).toEqual({ x: 0, y: -20 });
    // 并行组高度 40*3+16*2=152，top = -76
    expect(out.get("p1")).toEqual({ x: 420, y: -76 });
    expect(out.get("p2")).toEqual({ x: 420, y: -20 });
    expect(out.get("p3")).toEqual({ x: 420, y: 36 });
    // c 与并行组中心对齐
    expect(out.get("c")).toEqual({ x: 840, y: -20 });
  });

  it("组内路径横向串联", () => {
    const out = layoutTrunk([[["b1", "b2"], ["p2"]]], DIMS, new Map(), OPTS);
    const b1 = out.get("b1")!;
    const b2 = out.get("b2")!;
    expect(b1.x).toBe(OPTS.hGap);
    expect(b2.x).toBe(b1.x + 100 + OPTS.hGap);
    expect(b1.y).toBe(b2.y);
  });

  it("连续并行组为汇合总线、主干和分叉总线各保留一段", () => {
    const out = layoutTrunk(
      [
        [["p1"], ["p2"]],
        [["b1"], ["b2"]],
      ],
      DIMS,
      new Map(),
      OPTS,
    );

    expect(out.get("p1")?.x).toBe(160);
    expect(out.get("b1")?.x).toBe(740);
    expect(out.get("b1")!.x - (out.get("p1")!.x + 100)).toBe(OPTS.hGap * 3);
  });

  it("不同高度的串行节点与偶数分支并行组按中心对齐", () => {
    const dimensions = new Map(DIMS);
    dimensions.set("a", { width: 100, height: 52 });
    dimensions.set("c", { width: 100, height: 28 });
    const out = layoutTrunk(
      ["a", [["p1"], ["p2"], ["p3"], ["b1"]], "c"],
      dimensions,
      new Map(),
      OPTS,
    );

    expect(out.get("a")?.y).toBe(-26);
    expect(out.get("c")?.y).toBe(-14);
    expect(out.get("a")!.y + 52 / 2).toBe(0);
    expect(out.get("c")!.y + 28 / 2).toBe(0);
  });

  it("增减并行分支不会改变水平主干线", () => {
    const twoBranches = layoutTrunk(["a", [["p1"], ["p2"]], "c"], DIMS, new Map(), OPTS);
    const fourBranches = layoutTrunk(
      ["a", [["p1"], ["p2"], ["p3"], ["b1"]], "c"],
      DIMS,
      new Map(),
      OPTS,
    );

    expect(twoBranches.get("a")!.y + 20).toBe(0);
    expect(twoBranches.get("c")!.y + 20).toBe(0);
    expect(fourBranches.get("a")!.y + 20).toBe(0);
    expect(fourBranches.get("c")!.y + 20).toBe(0);
    expect(twoBranches.get("p1")!.y).toBe(-48);
    expect(fourBranches.get("p1")!.y).toBe(-104);
  });
});

describe("layoutTrunk 交叉轴对齐", () => {
  const mixedHeights = new Map<string, { width: number; height: number }>([
    ["s", { width: 100, height: 40 }],
    ["m1", { width: 100, height: 220 }],
    ["m2", { width: 100, height: 56 }],
    ["t", { width: 100, height: 40 }],
  ]);
  const flow: LayoutStep[] = ["s", [["m1"], ["m2"]], "t"];

  it("center 按中间行中心对齐主干（两行时为中点）", () => {
    const out = layoutTrunk(flow, mixedHeights, new Map(), { ...OPTS, align: "center" });

    expect(out.get("s")!.y + 20).toBe(0);
    expect(out.get("t")!.y + 20).toBe(0);
    expect(out.get("m1")!.y + 110).toBe(-77);
    expect(out.get("m2")!.y + 28).toBe(77);
  });

  it("奇数分支时 center 让中间分支落在主干上", () => {
    const dimensions = new Map<string, { width: number; height: number }>([
      ["s", { width: 100, height: 40 }],
      ["m1", { width: 100, height: 200 }],
      ["m2", { width: 100, height: 56 }],
      ["m3", { width: 100, height: 64 }],
      ["t", { width: 100, height: 40 }],
    ]);
    const out = layoutTrunk(["s", [["m1"], ["m2"], ["m3"]], "t"], dimensions, new Map(), {
      ...OPTS,
      align: "center",
    });

    expect(out.get("m2")!.y + 28).toBe(0);
    expect(out.get("m1")!.y + 100).toBeLessThan(0);
    expect(out.get("m3")!.y + 32).toBeGreaterThan(0);
  });

  it("start / end 把首末行中心落在主干上", () => {
    const start = layoutTrunk(flow, mixedHeights, new Map(), { ...OPTS, align: "start" });
    expect(start.get("m1")!.y + 110).toBe(0);
    expect(start.get("m2")!.y + 28).toBe(154);

    const end = layoutTrunk(flow, mixedHeights, new Map(), { ...OPTS, align: "end" });
    expect(end.get("m1")!.y + 110).toBe(-154);
    expect(end.get("m2")!.y + 28).toBe(0);
  });

  it("串行节点在所有对齐模式下都居中于主干", () => {
    for (const align of ["start", "center", "end"] as const) {
      const out = layoutTrunk(["s", "a", "t"], DIMS, new Map(), { ...OPTS, align });
      expect(out.get("s")!.y + 20).toBe(0);
      expect(out.get("a")!.y + 20).toBe(0);
      expect(out.get("t")!.y + 20).toBe(0);
    }
  });
});

describe("layoutTrunk 主轴对齐", () => {
  const flow: LayoutStep[] = ["s", [["p1", "p2"], ["b1"]], "t"];

  it("start / center / end 只在组跨度内移动分支", () => {
    const start = layoutTrunk(flow, DIMS, new Map(), { ...OPTS, justify: "start" });
    const center = layoutTrunk(flow, DIMS, new Map(), { ...OPTS, justify: "center" });
    const end = layoutTrunk(flow, DIMS, new Map(), { ...OPTS, justify: "end" });
    const a1 = start.get("p1")!;

    expect(start.get("b1")!.x - a1.x).toBe(0);
    expect(center.get("b1")!.x - a1.x).toBe(130);
    expect(end.get("b1")!.x - a1.x).toBe(260);
    expect(center.get("p1")!.x).toBe(a1.x);
    expect(end.get("p2")!.x).toBe(start.get("p2")!.x);
    expect(start.get("s")!.x).toBe(end.get("s")!.x);
  });

  it("垂直布局在 y 轴应用同一规则", () => {
    const start = layoutTrunk(flow, DIMS, new Map(), {
      ...OPTS,
      direction: "vertical",
      justify: "start",
    });
    const end = layoutTrunk(flow, DIMS, new Map(), {
      ...OPTS,
      direction: "vertical",
      justify: "end",
    });

    expect(end.get("b1")!.y - start.get("b1")!.y).toBe(200);
  });

  it("space-between 拉伸多节点分支间距，让两端对齐", () => {
    const flow: LayoutStep[] = [
      "s",
      [
        ["p1", "p2"],
        ["b1", "b2", "p3"],
      ],
      "t",
    ];
    const out = layoutTrunk(flow, DIMS, new Map(), { ...OPTS, justify: "space-between" });
    const p1 = out.get("p1")!;
    const p2 = out.get("p2")!;
    const b1 = out.get("b1")!;
    const b2 = out.get("b2")!;
    const p3 = out.get("p3")!;

    expect(p1.x).toBe(b1.x);
    expect(p2.x + 100).toBe(p3.x + 100);
    expect(p2.x - (p1.x + 100)).toBe(420);
    expect(b2.x - (b1.x + 100)).toBe(160);
  });

  it("space-between 下单节点分支保持在组起点", () => {
    const flow: LayoutStep[] = ["s", [["p1", "p2"], ["b1"]], "t"];
    const out = layoutTrunk(flow, DIMS, new Map(), { ...OPTS, justify: "space-between" });

    expect(out.get("b1")!.x).toBe(out.get("p1")!.x);
  });
});

describe("layoutTrunk 垂直布局", () => {
  it("增减并行分支不会改变垂直主干线", () => {
    const options = { ...OPTS, direction: "vertical" as const };
    const twoBranches = layoutTrunk(["a", [["p1"], ["p2"]], "c"], DIMS, new Map(), options);
    const fourBranches = layoutTrunk(
      ["a", [["p1"], ["p2"], ["p3"], ["b1"]], "c"],
      DIMS,
      new Map(),
      options,
    );

    expect(twoBranches.get("a")).toEqual({ x: -50, y: 0 });
    expect(twoBranches.get("c")).toEqual({ x: -50, y: 720 });
    expect(fourBranches.get("a")).toEqual({ x: -50, y: 0 });
    expect(fourBranches.get("c")).toEqual({ x: -50, y: 720 });
    expect(twoBranches.get("p1")?.x).toBe(-108);
    expect(fourBranches.get("p1")?.x).toBe(-224);
  });
});

describe("layoutTrunk pinned 焊死与避让", () => {
  it("pinned 节点不参与计算，后续列从 pinned 右缘避让", () => {
    const pinned = new Map<string, XYPosition>([["b", { x: 400, y: 100 }]]);
    const out = layoutTrunk(["a", "b", "c"], DIMS, pinned, OPTS);
    expect(out.has("b")).toBe(false);
    // a 正常排布
    expect(out.get("a")).toEqual({ x: 0, y: -20 });
    // c 列 x = max(a右=100, pinned右=500) + hGap = 660
    expect(out.get("c")!.x).toBe(660);
  });

  it("并行组内 pinned 影响组外后续列锚", () => {
    const pinned = new Map<string, XYPosition>([["p2", { x: 260, y: 5 }]]);
    const out = layoutTrunk(["a", [["p1"], ["p2"], ["p3"]], "c"], DIMS, pinned, OPTS);
    expect(out.has("p2")).toBe(false);
    // p1/p3 仍在组内排布（取 pinned.x=260 为列锚）
    expect(out.get("p1")!.x).toBe(260);
    // 组列右缘后保留汇合总线，再以一段间距放置 c
    expect(out.get("c")!.x).toBe(680);
    // 组列中心跟随 pinned 中心 y（pinned 中心 = 5 + 20 = 25）
    expect(out.get("p1")!.y).toBe(25 - 152 / 2);
  });
});

describe("getNodesBounds", () => {
  it("合并 position 与尺寸计算边界", () => {
    const positions = new Map<string, XYPosition>([
      ["a", { x: 0, y: 0 }],
      ["b", { x: 200, y: 50 }],
    ]);
    const dims = new Map([
      ["a", { width: 100, height: 40 }],
      ["b", { width: 80, height: 60 }],
    ]);
    expect(getNodesBounds(positions, dims)).toEqual({ x: 0, y: 0, width: 280, height: 110 });
  });

  it("空位置返回 null", () => {
    expect(getNodesBounds(new Map(), new Map())).toBeNull();
  });
});
