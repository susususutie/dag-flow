// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import ControlButton from "../ControlButton.tsx";
import Controls from "../Controls.tsx";
import { makeContextValue, withContext } from "./context-fixture.tsx";

afterEach(cleanup);

describe("Controls", () => {
  it("点击按钮调用 context 的 zoom 与 fitView", () => {
    const zoomIn = vi.fn();
    const zoomOut = vi.fn();
    const fitView = vi.fn();
    render(withContext(makeContextValue({ zoomIn, zoomOut, fitView }), <Controls />));

    fireEvent.click(screen.getByRole("button", { name: "放大" }));
    fireEvent.click(screen.getByRole("button", { name: "缩小" }));
    fireEvent.click(screen.getByRole("button", { name: "适配视口" }));

    expect(zoomIn).toHaveBeenCalledTimes(1);
    expect(zoomOut).toHaveBeenCalledTimes(1);
    expect(fitView).toHaveBeenCalledTimes(1);
  });

  it("默认停靠在左下角，可切换位置", () => {
    const { container, rerender } = render(withContext(makeContextValue(), <Controls />));
    const controls = container.querySelector<HTMLElement>(".st-dag__controls");
    expect(controls?.dataset.position).toBe("bottom-left");

    rerender(withContext(makeContextValue(), <Controls position="top-right" />));
    expect(controls?.dataset.position).toBe("top-right");
  });

  it("支持隐藏适配按钮和切换横向布局", () => {
    const { container } = render(
      withContext(makeContextValue(), <Controls showFitView={false} orientation="horizontal" />),
    );
    const controls = container.querySelector<HTMLElement>(".st-dag__controls");
    expect(controls?.dataset.orientation).toBe("horizontal");
    expect(screen.queryByRole("button", { name: "适配视口" })).toBeNull();
  });

  it("showZoom 控制缩放按钮显示", () => {
    render(withContext(makeContextValue(), <Controls showZoom={false} />));
    expect(screen.queryByRole("button", { name: "放大" })).toBeNull();
    expect(screen.queryByRole("button", { name: "缩小" })).toBeNull();
    expect(screen.getByRole("button", { name: "适配视口" })).toBeTruthy();
  });

  it("支持通过 ControlButton 渲染自定义按钮", () => {
    const onClick = vi.fn();
    render(
      withContext(
        makeContextValue(),
        <Controls>
          <ControlButton aria-label="自定义" onClick={onClick}>
            *
          </ControlButton>
        </Controls>,
      ),
    );
    fireEvent.click(screen.getByRole("button", { name: "自定义" }));
    expect(onClick).toHaveBeenCalledTimes(1);
  });
});
