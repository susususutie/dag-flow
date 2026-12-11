import { useRef } from "react";

/** 始终指向最新值的 ref；用于把回调放进不重复执行的 effect。 */
export default function useLatestRef<T>(value: T) {
  const ref = useRef(value);
  ref.current = value;
  return ref;
}
