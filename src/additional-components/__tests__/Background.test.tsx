// @vitest-environment jsdom
import { cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vite-plus/test";
import Background from "../Background.tsx";
import { makeContextValue, withContext } from "./context-fixture.tsx";

afterEach(cleanup);

describe("Background", () => {
  it("默认渲染随视口缩放的圆点背景", () => {
    const { container, rerender } = render(withContext(makeContextValue(), <Background />));
    const background = container.querySelector<HTMLElement>(".st-dag__background");

    expect(background?.dataset.variant).toBe("dots");
    expect(background?.style.backgroundImage).toContain("radial-gradient");
    expect(background?.style.backgroundSize).toBe("20px 20px");

    rerender(withContext(makeContextValue({ viewport: { x: 10, y: 5, zoom: 2 } }), <Background />));
    expect(background?.style.backgroundSize).toBe("40px 40px");
    expect(background?.style.backgroundPosition).toBe("10px 5px");
  });

  it("支持网格背景与自定义间距", () => {
    const { container } = render(
      withContext(makeContextValue(), <Background variant="grid" gap={40} size={2} />),
    );
    const background = container.querySelector<HTMLElement>(".st-dag__background");

    expect(background?.dataset.variant).toBe("grid");
    expect(background?.style.backgroundImage).toContain("linear-gradient");
    expect(background?.style.backgroundSize).toBe("40px 40px");
  });
});
