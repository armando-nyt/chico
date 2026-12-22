import { retireTree, throwCollected } from "./cleanup.js";
import { assertHost, detach, type Host, type NodeChild, placeNodes, toNodes } from "./insert.js";
import { endList } from "./list.js";

/** Cleans up and removes what is inside `host`, then inserts `children`. */
export function replace(host: Host, ...children: NodeChild[]): void {
  assertHost("replace", host);
  const nodes = toNodes("replace", host, children);

  const kept = new Set<Node>(nodes);
  const errors: unknown[] = [];
  for (const child of [...host.childNodes]) {
    if (kept.has(child)) continue;
    retireTree(child, errors);
    detach(host, child);
  }

  endList(host);
  placeNodes(host, nodes);
  throwCollected(errors);
}
