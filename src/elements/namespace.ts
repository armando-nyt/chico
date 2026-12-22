import { cleanUpTree } from "../dom/cleanup.js";
import { type NodeChild, toNodes } from "../dom/insert.js";
import { applyProps } from "./props.js";
import type { HtmlFactory, SvgFactory } from "./types.js";

export const html = createNamespace("html", (tagName) => document.createElement(tagName)) as unknown as HtmlFactory;

export const svg = createNamespace("svg", (tagName) =>
  document.createElementNS("http://www.w3.org/2000/svg", tagName)
) as unknown as SvgFactory;

type Factory = (...args: unknown[]) => Element;

/** Makes each tag's factory the first time it is used. */
function createNamespace(name: string, createNode: (tagName: string) => HTMLElement | SVGElement): Record<string, Factory> {
  const factories = new Map<string, Factory>();

  return new Proxy(Object.create(null) as Record<string, Factory>, {
    get(_, tagName) {
      if (typeof tagName !== "string") return undefined;

      let factory = factories.get(tagName);
      if (!factory) {
        factory = (...args) => createElement(`${name}.${tagName}`, createNode(tagName), args);
        factories.set(tagName, factory);
      }
      return factory;
    }
  });
}

function createElement(operation: string, node: HTMLElement | SVGElement, args: unknown[]): Element {
  const [first, ...rest] = args;
  const hasProps = typeof first === "object" && first !== null && !Array.isArray(first) && !(first instanceof Node);

  const children = toNodes(operation, node, (hasProps ? rest : args) as NodeChild[]);
  node.append(...children);
  if (!hasProps) return node;
  try {
    applyProps(operation, node, first); // After the children, so a select can find its value.
  } catch (error) {
    node.replaceChildren();
    cleanUpTree(node, []);
    throw error;
  }
  return node;
}
