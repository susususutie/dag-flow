import { useState } from "react";
import type { ReactNode } from "react";
import BasicDemo from "./demos/BasicDemo.tsx";
import ComplexStructureDemo from "./demos/ComplexStructureDemo.tsx";
import DirectionDemo from "./demos/DirectionDemo.tsx";
import SpacingDemo from "./demos/SpacingDemo.tsx";
import CustomNodesDemo from "./demos/CustomNodesDemo.tsx";
import EditingDemo from "./demos/EditingDemo.tsx";
import ValidationDemo from "./demos/ValidationDemo.tsx";
import BackgroundDemo from "./demos/BackgroundDemo.tsx";
import ControlsDemo from "./demos/ControlsDemo.tsx";
import MiniMapDemo from "./demos/MiniMapDemo.tsx";
import NodeToolbarDemo from "./demos/NodeToolbarDemo.tsx";
import ViewportPortalDemo from "./demos/ViewportPortalDemo.tsx";
import OverlayPortalDemo from "./demos/OverlayPortalDemo.tsx";

interface Scene {
  key: string;
  label: string;
  render: ReactNode;
}

const SCENES: Array<{ group: string; items: Scene[] }> = [
  {
    group: "基础",
    items: [{ key: "basic", label: "校验 + 分层正交布局", render: <BasicDemo /> }],
  },
  {
    group: "布局",
    items: [
      { key: "complex-structure", label: "复杂串并联结构", render: <ComplexStructureDemo /> },
      { key: "direction", label: "方向 LR / TB / RL / BT", render: <DirectionDemo /> },
      { key: "spacing", label: "间距与对齐", render: <SpacingDemo /> },
    ],
  },
  {
    group: "节点",
    items: [
      { key: "custom-nodes", label: "自定义节点", render: <CustomNodesDemo /> },
      { key: "editing", label: "外部插入与链式移动", render: <EditingDemo /> },
    ],
  },
  {
    group: "画布层",
    items: [
      { key: "viewport-portal", label: "ViewportPortal 视口层", render: <ViewportPortalDemo /> },
      { key: "overlay-portal", label: "OverlayPortal 覆盖层", render: <OverlayPortalDemo /> },
    ],
  },
  {
    group: "校验",
    items: [{ key: "invalid", label: "非法图诊断", render: <ValidationDemo /> }],
  },
  {
    group: "附加组件",
    items: [
      { key: "background", label: "Background 背景", render: <BackgroundDemo /> },
      { key: "controls", label: "Controls 控制器", render: <ControlsDemo /> },
      { key: "minimap", label: "MiniMap 缩略图", render: <MiniMapDemo /> },
      { key: "node-toolbar", label: "NodeToolbar 节点工具栏", render: <NodeToolbarDemo /> },
    ],
  },
];

const FLAT_SCENES = SCENES.flatMap((group) =>
  group.items.map((item) => ({ ...item, group: group.group })),
);

export default function App() {
  const [active, setActive] = useState(FLAT_SCENES[0].key);
  const current = FLAT_SCENES.find((scene) => scene.key === active) ?? FLAT_SCENES[0];

  return (
    <div className="demo-app">
      <header className="demo-header">
        <div className="demo-title">
          <span className="demo-logo">stDAG</span>
          <h1>st-dag Playground</h1>
          <span className="demo-subtitle">单源单汇、可平面 stDAG 的正交画布</span>
        </div>
      </header>
      <div className="demo-layout">
        <nav className="demo-sidebar">
          {SCENES.map((group) => (
            <div key={group.group} className="demo-sidebar-group">
              <div className="demo-sidebar-title">{group.group}</div>
              {group.items.map((item) => (
                <button
                  key={item.key}
                  className={
                    item.key === active
                      ? "demo-sidebar-item demo-sidebar-item--active"
                      : "demo-sidebar-item"
                  }
                  onClick={() => setActive(item.key)}
                >
                  {item.label}
                </button>
              ))}
            </div>
          ))}
        </nav>
        <main className="demo-body">
          <div className="demo-body-scene">{current.render}</div>
        </main>
      </div>
    </div>
  );
}
