import { useState } from "react";
import { StDag, type StDagGraph, type StDagValidation } from "st-dag";
import { Hint, Toolbar, edge, graph, node, sourceNode, targetNode } from "./shared.tsx";

interface Scenario {
  key: string;
  label: string;
  expect: string;
  graph: StDagGraph;
}

const K5_IDS = ["1", "2", "3", "4", "5"];

const K5_EDGES = K5_IDS.flatMap((source, index) =>
  K5_IDS.slice(index + 1).map((target) => edge(source, target)),
);

const SCENARIOS: Scenario[] = [
  {
    key: "multiple-sources",
    label: "多源",
    expect: "multiple-sources",
    graph: graph(
      [sourceNode("s1", "源 1"), sourceNode("s2", "源 2"), targetNode("t", "汇")],
      [edge("s1", "t"), edge("s2", "t")],
    ),
  },
  {
    key: "cycle",
    label: "有向环",
    expect: "cycle",
    graph: graph(
      [sourceNode("s", "开始"), node("a", "A"), node("b", "B"), targetNode("t", "结束")],
      [edge("s", "a"), edge("a", "b"), edge("b", "a"), edge("b", "t")],
    ),
  },
  {
    key: "non-planar",
    label: "非平面（K5）",
    expect: "non-planar",
    graph: graph(
      K5_IDS.map((id) => node(id, `K5-${id}`)),
      K5_EDGES,
    ),
  },
  {
    key: "not-st-planar",
    label: "非 st-planar",
    expect: "not-st-planar",
    graph: graph(
      ["s", "a", "b", "c", "d", "t"].map((id) =>
        id === "s" ? sourceNode(id, "源") : id === "t" ? targetNode(id, "汇") : node(id, id),
      ),
      [
        edge("s", "a"),
        edge("s", "c"),
        edge("a", "b"),
        edge("b", "c"),
        edge("c", "d"),
        edge("a", "d"),
        edge("b", "t"),
        edge("d", "t"),
      ],
    ),
  },
];

/** 校验：展示多源、环、非平面与不可 st-planar 的结构化诊断 */
export default function ValidationDemo() {
  const [activeKey, setActiveKey] = useState(SCENARIOS[0].key);
  const [validation, setValidation] = useState<StDagValidation | null>(null);
  const scenario = SCENARIOS.find((item) => item.key === activeKey) ?? SCENARIOS[0];

  const codes = validation?.violations.map((violation) => violation.code) ?? [];

  return (
    <div className="demo-scene">
      <Toolbar>
        {SCENARIOS.map((item) => (
          <button
            key={item.key}
            type="button"
            className={item.key === activeKey ? "demo-chip demo-chip--active" : "demo-chip"}
            onClick={() => {
              setActiveKey(item.key);
              setValidation(null);
            }}
          >
            {item.label}
          </button>
        ))}
        <span className="demo-badge demo-badge--error">期望：{scenario.expect}</span>
      </Toolbar>
      <div className="demo-editing">
        <div className="demo-canvas">
          <StDag
            key={scenario.key}
            nodes={scenario.graph.nodes}
            edges={scenario.graph.edges}
            fitView
            style={{ height: "100%" }}
            onInvalid={setValidation}
          />
        </div>
        <aside className="demo-panel">
          <h3>结构化诊断</h3>
          {validation ? (
            <>
              <dl className="demo-diagnostics">
                <div>
                  <dt>planar</dt>
                  <dd>{String(validation.planar ?? "—")}</dd>
                </div>
                <div>
                  <dt>stPlanar</dt>
                  <dd>{String(validation.stPlanar ?? "—")}</dd>
                </div>
                <div>
                  <dt>source</dt>
                  <dd>{validation.source ?? "—"}</dd>
                </div>
                <div>
                  <dt>sink</dt>
                  <dd>{validation.sink ?? "—"}</dd>
                </div>
              </dl>
              <ul className="demo-log">
                {validation.violations.map((violation, index) => (
                  <li key={`${violation.code}-${index}`}>
                    <code>{violation.code}</code> {violation.message}
                  </li>
                ))}
              </ul>
            </>
          ) : (
            <p className="demo-hint">等待校验结果…</p>
          )}
          <h3>当前 violation codes</h3>
          <p className="demo-code-json">{codes.join(", ") || "—"}</p>
        </aside>
      </div>
      <Hint>
        校验顺序：结构/端点/简单图 → 无环 → 单源单汇 → 可平面 → 补 s-&gt;t
        后仍可平面。非法图不会进入布局， 画布只显示结构化错误。
      </Hint>
    </div>
  );
}
