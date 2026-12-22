import { throwCollected } from "./cleanup.js";
import { assertHost, type Host, type NodeChild, placeNodes, removeChildren, stayingChildren, toNodes } from "./insert.js";
import { endList } from "./list.js";

/** Cleans up and removes what is inside `host`, then inserts `children`. */
export function replace(host: Host, ...children: NodeChild[]): void {
  assertHost("replace", host);
  const nodes = toNodes("replace", host, children);
  const kept = new Set<Node>(nodes);

  const errors: unknown[] = [];
  endList(host);
  const isLatest = removeChildren(host, stayingChildren(host).filter((child) => !kept.has(child)), errors);
  if (isLatest()) placeNodes(host, nodes);
  throwCollected(errors);
}
