import { describe, expect, it } from "vite-plus/test";
import { orderEdgesForPaint } from "../edge-order.ts";

const edges = [{ id: "a" }, { id: "b" }, { id: "c" }];

describe("orderEdgesForPaint", () => {
  it("没有悬停边时保持输入顺序", () => {
    expect(orderEdgesForPaint(edges, null).map((edge) => edge.id)).toEqual(["a", "b", "c"]);
  });

  it("把悬停边移到最后，其余边保持相对顺序", () => {
    expect(orderEdgesForPaint(edges, "b").map((edge) => edge.id)).toEqual(["a", "c", "b"]);
  });

  it("悬停边已在末尾或不存在时顺序不变", () => {
    expect(orderEdgesForPaint(edges, "c").map((edge) => edge.id)).toEqual(["a", "b", "c"]);
    expect(orderEdgesForPaint(edges, "missing").map((edge) => edge.id)).toEqual(["a", "b", "c"]);
  });
});
