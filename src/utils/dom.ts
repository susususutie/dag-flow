import type { Viewport, XYPosition } from "../types/general.ts";
import type { OrthogonalBox, OrthogonalEdge, OrthogonalRoute } from "../types/st-dag.ts";

/** 与 geometry.ts 的默认 epsilon 保持一致 */
const DEFAULT_EPSILON = 1e-6;
/** Q 圆角展开的默认弦高误差（画布单位） */
const DEFAULT_FLATTEN_TOLERANCE = 0.25;
/** 二次贝塞尔递归展开的最大深度，避免极端容差导致爆栈 */
const MAX_FLATTEN_DEPTH = 20;
/** path 上读不到描边宽度时的回退值，与 CSS 变量默认值一致 */
const DEFAULT_STROKE_WIDTH = 1;
/** 与渲染器 getEdgeId 保持一致的边 id 分隔符 */
const EDGE_SEPARATOR = "->";

export type PathCornerMode = "flatten" | "sharp";

export interface OrthogonalPathParseOptions {
  /** 合并相邻重复点的容差，默认 1e-6 */
  epsilon?: number;
  /** Q 圆角展开的最大弦高误差，默认 0.25；仅 cornerMode 为 flatten 时生效 */
  flattenTolerance?: number;
  /**
   * Q 命令的归一化方式，默认 "flatten"。
   *
   * - flatten：按容差展开为折线，反映实际渲染的曲线中心线；
   * - sharp：取 Q 的控制点作为原始正交拐点，得到 validateOrthogonalLayout 能接受的正交折线。
   *   该模式假设圆角由 getRoundedPath 生成（控制点即原正交拐点）。
   */
  cornerMode?: PathCornerMode;
}

interface NumberToken {
  type: "number";
  value: number;
  raw: string;
}

interface CommandToken {
  type: "command";
  value: string;
}

type PathToken = NumberToken | CommandToken;

const NUMBER_PATTERN = /[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?/y;

function tokenizePath(d: string): PathToken[] {
  const tokens: PathToken[] = [];
  let index = 0;
  while (index < d.length) {
    const char = d[index];
    if (char === "," || /\s/.test(char)) {
      index += 1;
      continue;
    }
    if (/[A-Za-z]/.test(char)) {
      tokens.push({ type: "command", value: char });
      index += 1;
      continue;
    }
    NUMBER_PATTERN.lastIndex = index;
    const match = NUMBER_PATTERN.exec(d);
    if (!match) {
      throw new Error(`路径在位置 ${index} 出现无法识别的字符 "${char}"`);
    }
    tokens.push({ type: "number", value: Number(match[0]), raw: match[0] });
    index += match[0].length;
  }
  return tokens;
}

function nearlyEqual(a: number, b: number, epsilon: number): boolean {
  return Math.abs(a - b) <= epsilon;
}

function pushPoint(points: XYPosition[], point: XYPosition, epsilon: number): void {
  const last = points[points.length - 1];
  if (last && nearlyEqual(last.x, point.x, epsilon) && nearlyEqual(last.y, point.y, epsilon)) {
    return;
  }
  points.push({ x: point.x, y: point.y });
}

function assertFinitePoint(point: XYPosition, name: string): void {
  if (!Number.isFinite(point.x) || !Number.isFinite(point.y)) {
    throw new RangeError(`${name} 的坐标不是有限数值：(${point.x}, ${point.y})`);
  }
}

function midpoint(a: XYPosition, b: XYPosition): XYPosition {
  return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
}

/** 控制点到弦的距离，作为二次贝塞尔实际偏差的保守上界 */
function controlDeviation(p0: XYPosition, p1: XYPosition, p2: XYPosition): number {
  const dx = p2.x - p0.x;
  const dy = p2.y - p0.y;
  const chordLength = Math.hypot(dx, dy);
  if (chordLength === 0) return Math.hypot(p1.x - p0.x, p1.y - p0.y);
  return Math.abs((p1.x - p0.x) * dy - (p1.y - p0.y) * dx) / chordLength;
}

function subdivideQuadratic(
  p0: XYPosition,
  p1: XYPosition,
  p2: XYPosition,
  tolerance: number,
  depth: number,
  points: XYPosition[],
): void {
  if (depth >= MAX_FLATTEN_DEPTH || controlDeviation(p0, p1, p2) <= tolerance) {
    points.push({ x: p2.x, y: p2.y });
    return;
  }
  const p01 = midpoint(p0, p1);
  const p12 = midpoint(p1, p2);
  const p012 = midpoint(p01, p12);
  subdivideQuadratic(p0, p01, p012, tolerance, depth + 1, points);
  subdivideQuadratic(p012, p12, p2, tolerance, depth + 1, points);
}

/**
 * 按弦高容差把二次贝塞尔展开为折线。
 *
 * 返回包含起点与终点的完整折线；容差必须为正有限数，否则抛 RangeError。
 */
export function flattenQuadraticBezier(
  p0: XYPosition,
  p1: XYPosition,
  p2: XYPosition,
  tolerance: number,
): XYPosition[] {
  assertFinitePoint(p0, "p0");
  assertFinitePoint(p1, "p1");
  assertFinitePoint(p2, "p2");
  if (!Number.isFinite(tolerance) || tolerance <= 0) {
    throw new RangeError(`tolerance 必须是正有限数，收到 ${tolerance}`);
  }
  const points: XYPosition[] = [{ x: p0.x, y: p0.y }];
  subdivideQuadratic(p0, p1, p2, tolerance, 0, points);
  return points;
}

function readNumber(
  tokens: PathToken[],
  index: number,
  command: string,
): { value: number; next: number } {
  const token = tokens[index];
  if (!token || token.type !== "number") {
    throw new Error(`路径命令 "${command}" 缺少坐标参数`);
  }
  if (!Number.isFinite(token.value)) {
    throw new RangeError(`路径命令 "${command}" 的坐标 "${token.raw}" 不是有限数值`);
  }
  return { value: token.value, next: index + 1 };
}

/**
 * 解析渲染器实际输出的正交路径（M/L/Q）。
 *
 * - 支持空格、逗号分隔与 M/L/Q 的隐式重复参数；
 * - 仅接受大写 M/L/Q；其他命令（含 Z、A、C、相对命令）明确报错；
 * - 多个子路径无法表示为单条折线，明确报错而不是伪造连接段；
 * - 非有限坐标抛 RangeError；空路径返回空数组。
 */
export function parseOrthogonalPath(
  d: string,
  options: OrthogonalPathParseOptions = {},
): XYPosition[] {
  const epsilon = options.epsilon ?? DEFAULT_EPSILON;
  const tolerance = options.flattenTolerance ?? DEFAULT_FLATTEN_TOLERANCE;
  const cornerMode = options.cornerMode ?? "flatten";
  if (!Number.isFinite(epsilon) || epsilon < 0) {
    throw new RangeError(`epsilon 必须是非负有限数，收到 ${epsilon}`);
  }
  if (!Number.isFinite(tolerance) || tolerance <= 0) {
    throw new RangeError(`flattenTolerance 必须是正有限数，收到 ${tolerance}`);
  }

  const tokens = tokenizePath(d);
  if (tokens.length === 0) return [];

  const points: XYPosition[] = [];
  let current: XYPosition = { x: 0, y: 0 };
  let command: string | null = null;
  let started = false;
  let index = 0;

  while (index < tokens.length) {
    const token = tokens[index];
    if (token.type === "command") {
      if (!"MLQ".includes(token.value)) {
        throw new Error(
          `不支持路径命令 "${token.value}"；当前渲染器只输出 M/L/Q，A/C/Z 等需另行展开`,
        );
      }
      if (!started && token.value !== "M") {
        throw new Error("路径必须以 M 命令开始");
      }
      command = token.value;
      index += 1;
      continue;
    }

    if (!command) {
      throw new Error("路径必须以 M 命令开始");
    }

    if (command === "M") {
      if (started) {
        throw new Error("路径包含多个子路径（M 命令）；单条边必须是连续折线");
      }
      const x = readNumber(tokens, index, command);
      const y = readNumber(tokens, x.next, command);
      current = { x: x.value, y: y.value };
      points.push({ ...current });
      started = true;
      index = y.next;
      // M 之后的连续坐标按 SVG 语义视为隐式 L
      command = "L";
      continue;
    }

    if (command === "L") {
      const x = readNumber(tokens, index, command);
      const y = readNumber(tokens, x.next, command);
      current = { x: x.value, y: y.value };
      pushPoint(points, current, epsilon);
      index = y.next;
      continue;
    }

    // command === "Q"
    const controlX = readNumber(tokens, index, command);
    const controlY = readNumber(tokens, controlX.next, command);
    const endX = readNumber(tokens, controlY.next, command);
    const endY = readNumber(tokens, endX.next, command);
    if (cornerMode === "sharp") {
      pushPoint(points, { x: controlX.value, y: controlY.value }, epsilon);
      pushPoint(points, { x: endX.value, y: endY.value }, epsilon);
    } else {
      const flattened = flattenQuadraticBezier(
        current,
        { x: controlX.value, y: controlY.value },
        { x: endX.value, y: endY.value },
        tolerance,
      );
      for (const point of flattened.slice(1)) pushPoint(points, point, epsilon);
    }
    current = { x: endX.value, y: endY.value };
    index = endY.next;
  }

  const lastToken = tokens[tokens.length - 1];
  if (lastToken.type === "command") {
    throw new Error(`路径以不完整的 "${lastToken.value}" 命令结束`);
  }
  return points;
}

/** 客户端矩形的最小结构，便于 jsdom 注入 */
export interface RectLike {
  left: number;
  top: number;
  width: number;
  height: number;
}

export interface CanvasGeometryOptions {
  /** 节点选择器，默认 "[data-node-id]" */
  nodeSelector?: string;
  /** 边选择器，默认 "[data-edge-id]"；命中元素内部取第一个 path */
  edgeSelector?: string;
  /** 显式视口；缺省时从 viewportSelector 命中元素的 transform 反解 */
  viewport?: Viewport;
  /** viewport 元素选择器，默认 ".st-dag__viewport" */
  viewportSelector?: string;
  /** 矩形测量提供器，默认 element.getBoundingClientRect() */
  getBoundingClientRect?: (element: Element) => RectLike;
}

export interface ExtractedCanvasGeometry {
  nodes: OrthogonalBox[];
  edges: OrthogonalEdge[];
  routes: OrthogonalRoute[];
  /** 边 id -> 计算描边宽度（像素） */
  strokeWidths: Record<string, number>;
}

function assertViewport(viewport: Viewport): void {
  if (
    !Number.isFinite(viewport.x) ||
    !Number.isFinite(viewport.y) ||
    !Number.isFinite(viewport.zoom) ||
    viewport.zoom <= 0
  ) {
    throw new RangeError(`viewport 无效：x=${viewport.x}, y=${viewport.y}, zoom=${viewport.zoom}`);
  }
}

/** 把 client/视口坐标反解到画布内容坐标；origin 为画布根元素左上角 */
export function normalizeViewportPoint(
  point: XYPosition,
  viewport: Viewport,
  origin: XYPosition = { x: 0, y: 0 },
): XYPosition {
  assertViewport(viewport);
  if (!Number.isFinite(point.x) || !Number.isFinite(point.y)) {
    throw new RangeError(`point 的坐标不是有限数值：(${point.x}, ${point.y})`);
  }
  if (!Number.isFinite(origin.x) || !Number.isFinite(origin.y)) {
    throw new RangeError(`origin 的坐标不是有限数值：(${origin.x}, ${origin.y})`);
  }
  return {
    x: (point.x - origin.x - viewport.x) / viewport.zoom,
    y: (point.y - origin.y - viewport.y) / viewport.zoom,
  };
}

function parseViewportTransform(value: string | null | undefined): Viewport {
  if (!value || value === "none") return { x: 0, y: 0, zoom: 1 };
  const match = /^matrix\(([^)]+)\)$/.exec(value.trim());
  if (!match) {
    throw new Error(`无法解析 viewport 的 transform "${value}"，请显式传入 viewport`);
  }
  const values = match[1].split(",").map((part) => Number(part.trim()));
  if (values.length !== 6 || values.some((item) => !Number.isFinite(item))) {
    throw new Error(`viewport 的 transform 矩阵无效："${value}"`);
  }
  const [a, b, c, d, e, f] = values;
  if (b !== 0 || c !== 0 || a !== d || a <= 0) {
    throw new Error(`viewport transform 含旋转、斜切或非正缩放："${value}"`);
  }
  return { x: e, y: f, zoom: a };
}

function readViewport(root: HTMLElement, selector: string): Viewport {
  const element = root.matches(selector) ? root : root.querySelector<HTMLElement>(selector);
  if (!element) return { x: 0, y: 0, zoom: 1 };
  const computed = element.ownerDocument.defaultView?.getComputedStyle(element).transform;
  return parseViewportTransform(computed || element.style.transform);
}

function readStrokeWidth(path: Element): number {
  const view = path.ownerDocument.defaultView;
  const computed = view?.getComputedStyle(path).strokeWidth ?? "";
  const raw = computed || path.getAttribute("stroke-width") || "";
  const value = Number.parseFloat(raw);
  return Number.isFinite(value) && value > 0 ? value : DEFAULT_STROKE_WIDTH;
}

/**
 * 从边 id 反解 source/target。
 *
 * id 约定为 "source->target"；节点 id 本身可能包含 "->"，因此传入节点集合时
 * 要求端点切分唯一。无法反解或存在多种切分时明确报错，不猜测。
 */
export function parseEdgeId(
  edgeId: string,
  nodeIds?: ReadonlySet<string>,
): { source: string; target: string } {
  const positions: number[] = [];
  let position = edgeId.indexOf(EDGE_SEPARATOR);
  while (position !== -1) {
    positions.push(position);
    position = edgeId.indexOf(EDGE_SEPARATOR, position + EDGE_SEPARATOR.length);
  }
  if (positions.length === 0) {
    throw new Error(`边 id "${edgeId}" 不含 "${EDGE_SEPARATOR}"，无法反解端点`);
  }

  const candidates = positions
    .map((index) => ({
      source: edgeId.slice(0, index),
      target: edgeId.slice(index + EDGE_SEPARATOR.length),
    }))
    .filter(({ source, target }) => source.length > 0 && target.length > 0);

  if (!nodeIds || nodeIds.size === 0) {
    if (candidates.length !== 1) {
      throw new Error(`边 id "${edgeId}" 无法唯一切分，请传入节点集合或补充端点属性`);
    }
    return candidates[0];
  }

  const matched = candidates.filter(
    ({ source, target }) => nodeIds.has(source) && nodeIds.has(target),
  );
  if (matched.length === 1) return matched[0];
  if (matched.length > 1) {
    throw new Error(`边 id "${edgeId}" 的端点切分不唯一，多个切分都能匹配已知节点`);
  }
  throw new Error(`无法从边 id "${edgeId}" 反解出已知节点端点`);
}

/**
 * 从最终渲染 DOM/SVG 提取正交几何。
 *
 * - 节点用 getBoundingClientRect 的 border-box，除以 zoom 后反解 viewport；
 * - 边读取 data-edge-id 下第一个 path 的 d 与 computed stroke-width；
 * - Q 圆角按控制点归一化为尖角折线，供 validateOrthogonalLayout 使用；
 *   净空计算请通过 cornerRadius 把圆角半径计入。
 *
 * 已知限制：不支持 path/SVG 自身的 transform 或 viewBox（不做 CTM 映射）。
 */
export function extractCanvasGeometry(
  root: HTMLElement,
  options: CanvasGeometryOptions = {},
): ExtractedCanvasGeometry {
  const measure =
    options.getBoundingClientRect ?? ((element: Element) => element.getBoundingClientRect());
  const viewport =
    options.viewport ?? readViewport(root, options.viewportSelector ?? ".st-dag__viewport");
  assertViewport(viewport);

  const rootRect = measure(root);
  const origin = { x: rootRect.left, y: rootRect.top };
  const zoom = viewport.zoom;

  const nodes: OrthogonalBox[] = Array.from(
    root.querySelectorAll(options.nodeSelector ?? "[data-node-id]"),
  ).map((element) => {
    const id = element.getAttribute("data-node-id") ?? element.getAttribute("data-id");
    if (!id) {
      throw new Error(`节点元素 <${element.tagName.toLowerCase()}> 缺少 data-node-id`);
    }
    const rect = measure(element);
    const point = normalizeViewportPoint({ x: rect.left, y: rect.top }, viewport, origin);
    return {
      id,
      x: point.x,
      y: point.y,
      width: rect.width / zoom,
      height: rect.height / zoom,
    };
  });

  const nodeIds = new Set(nodes.map((node) => node.id));
  const edges: OrthogonalEdge[] = [];
  const routes: OrthogonalRoute[] = [];
  const strokeWidths: Record<string, number> = {};

  for (const element of Array.from(
    root.querySelectorAll(options.edgeSelector ?? "[data-edge-id]"),
  )) {
    const path = element.tagName.toLowerCase() === "path" ? element : element.querySelector("path");
    if (!path) {
      throw new Error(`边元素 <${element.tagName.toLowerCase()}> 内缺少 path`);
    }
    const id =
      element.getAttribute("data-edge-id") ??
      element.closest("[data-edge-id]")?.getAttribute("data-edge-id");
    if (!id) {
      throw new Error(`边 path <${path.tagName.toLowerCase()}> 缺少 data-edge-id`);
    }
    const d = path.getAttribute("d");
    if (!d) {
      throw new Error(`边 "${id}" 的 path 缺少 d 属性`);
    }

    const owner = element.closest("[data-edge-id]") ?? element;
    const attributeSource =
      element.getAttribute("data-edge-source") ?? owner.getAttribute("data-edge-source");
    const attributeTarget =
      element.getAttribute("data-edge-target") ?? owner.getAttribute("data-edge-target");
    const endpoints =
      attributeSource && attributeTarget
        ? { source: attributeSource, target: attributeTarget }
        : parseEdgeId(id, nodeIds);

    edges.push({ id, ...endpoints });
    routes.push({ id, points: parseOrthogonalPath(d, { cornerMode: "sharp" }) });
    strokeWidths[id] = readStrokeWidth(path);
  }

  return { nodes, edges, routes, strokeWidths };
}
