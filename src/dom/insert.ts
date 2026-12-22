import { assertNotCleaned, cleanUpTree } from "./cleanup.js";
import { describe } from "./describe.js";

export type Host = Element | DocumentFragment;
export type NodeChild = Node | string | number | boolean | null | undefined | readonly NodeChild[];

/** Flattens children into nodes, throwing before anything is inserted. */
export function toNodes(operation: string, host: Host, children: readonly NodeChild[]): ChildNode[] {
  const nodes = new Set<ChildNode>();
  for (const child of children) collect(child, null);
  return [...nodes];

  function collect(child: NodeChild, fragment: Node | null): void {
    if (child == null || typeof child === "boolean") return;

    if (typeof child === "string" || typeof child === "number") {
      nodes.add(document.createTextNode(String(child)));
    } else if (Array.isArray(child)) {
      for (const nested of child) collect(nested, null);
    } else if (child instanceof DocumentFragment) {
      for (const nested of child.childNodes) collect(nested, child);
    } else if (child instanceof Node) {
      assertInsertable(operation, host, child, fragment);
      if (nodes.has(child as ChildNode)) {
        throw new Error(`${operation}: ${describe(child)} was passed twice for ${describe(host)}. Create one node per place.`);
      }
      nodes.add(child as ChildNode);
    } else {
      throw new TypeError(
        `${operation}: cannot insert ${typeof child} into ${describe(host)}. Pass nodes, strings, numbers or arrays of them.`
      );
    }
  }
}

export function assertHost(operation: string, host: unknown): asserts host is Host {
  if (host instanceof Element || host instanceof DocumentFragment) return;
  throw new TypeError(`${operation}: the host is ${host === null ? "null" : typeof host}, not an element. Check the selector or variable.`);
}

export function assertInsertable(operation: string, host: Host, node: Node, fragment: Node | null = null): void {
  assertNotCleaned(operation, node);

  const parent = node.parentNode;
  if (parent && parent !== host && parent !== fragment) {
    throw new Error(
      `${operation}: ${describe(node)} is already inside ${describe(parent)}, so it cannot go into ${describe(host)}. Create a new node for each host.`
    );
  }
  if (node.contains(host)) {
    throw new Error(`${operation}: ${describe(node)} contains its host ${describe(host)}. Pass a node from outside that branch.`);
  }
}

/**
 * Orders `nodes` as the children of `host`. Nodes already in place are not
 * touched, and the child containing focus is never detached: others move past it.
 */
export function placeNodes(host: Host, nodes: readonly ChildNode[]): void {
  const active = (host.getRootNode() as Partial<DocumentOrShadowRoot>).activeElement ?? null;
  let cursor = host.firstChild;

  for (const node of nodes) {
    if (node !== cursor && node.parentNode === host && node.contains(active)) {
      while (cursor && cursor !== node) {
        const next: ChildNode | null = cursor.nextSibling;
        host.append(cursor);
        cursor = next;
      }
    }

    if (node === cursor) cursor = cursor.nextSibling;
    else host.insertBefore(node, cursor);
  }
}

const leaving = new WeakSet<Node>();
const latestCall = new WeakMap<Host, object>();

/** The children of `host`, without those an unfinished call is removing. */
export function stayingChildren(host: Host): ChildNode[] {
  return [...host.childNodes].filter((child) => !leaving.has(child));
}

/**
 * Cleans up and removes children. Cleanup callbacks and the browser's `blur`
 * event can call Chico on the same host before this returns. The newer call
 * then wins: the returned function says whether this call is still the latest.
 */
export function removeChildren(host: Host, nodes: readonly ChildNode[], errors: unknown[]): () => boolean {
  const call = {};
  latestCall.set(host, call);

  for (const node of nodes) leaving.add(node);
  for (const node of nodes) cleanUpTree(node, errors);
  for (const node of nodes) {
    if (node.parentNode === host) host.removeChild(node);
    leaving.delete(node);
  }
  return () => latestCall.get(host) === call;
}
