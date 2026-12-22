import { onCleanup } from "../dom/cleanup.js";

// HTML attributes whose DOM property is read-only.
const ATTRIBUTE_ONLY = new Set(["form", "list"]);

export function applyProps(operation: string, node: HTMLElement | SVGElement, props: object): void {
  for (const [name, value] of Object.entries(props)) {
    if (value == null) continue;

    if (name === "style" && typeof value === "object") {
      applyStyle(node, value);
    } else if (name.startsWith("on")) {
      listen(operation, node, name, value);
    } else if (typeof value === "function") {
      throw new TypeError(`${operation}: prop "${name}" is a function. Only on* props take functions; pass a plain value.`);
    } else if (usesAttribute(node, name)) {
      if (typeof value === "object") {
        throw new TypeError(`${operation}: prop "${name}" is an object. Pass a string, number or boolean.`);
      }
      node.setAttribute(name, String(value));
    } else {
      (node as unknown as Record<string, unknown>)[name] = value;
    }
  }
}

function usesAttribute(node: Element, name: string): boolean {
  return node instanceof SVGElement || name.includes("-") || ATTRIBUTE_ONLY.has(name) || !(name in node);
}

function applyStyle(node: HTMLElement | SVGElement, styles: object): void {
  for (const [name, value] of Object.entries(styles)) {
    if (value != null) node.style.setProperty(name, String(value));
  }
}

function listen(operation: string, node: Element, name: string, handler: unknown): void {
  if (typeof handler !== "function") {
    throw new TypeError(`${operation}: prop "${name}" is a ${typeof handler}. Event props take a function.`);
  }
  const type = name.slice(2).toLowerCase();
  node.addEventListener(type, handler as EventListener);
  onCleanup(node, () => node.removeEventListener(type, handler as EventListener));
}
