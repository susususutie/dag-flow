import type { StDagValidation } from "../types/st-dag.ts";

export default function ValidationErrorCard({ validation }: { validation: StDagValidation }) {
  return (
    <div className="st-dag__error" role="alert" data-testid="st-dag-error">
      <div className="st-dag__error-title">无法渲染 stDAG</div>
      <ul>
        {validation.violations.map((violation, index) => (
          <li key={`${violation.code}-${index}`}>
            <code>{violation.code}</code> {violation.message}
          </li>
        ))}
      </ul>
    </div>
  );
}
