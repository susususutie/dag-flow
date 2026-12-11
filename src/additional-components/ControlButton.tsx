import type { ButtonHTMLAttributes } from "react";

export interface ControlButtonProps extends Omit<
  ButtonHTMLAttributes<HTMLButtonElement>,
  "className"
> {
  /** 按钮标题；未传 aria-label 时作为 aria-label */
  title?: string;
}

/** Controls 内的按钮，样式与内置控制按钮一致 */
export default function ControlButton({
  type = "button",
  title,
  "aria-label": ariaLabel,
  ...props
}: ControlButtonProps) {
  return (
    <button
      type={type}
      className="st-dag__controls-button"
      title={title}
      aria-label={ariaLabel ?? title}
      {...props}
    />
  );
}
