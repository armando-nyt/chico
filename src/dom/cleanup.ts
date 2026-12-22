import type { Cleanup } from "../reactive/types.js";
import { describe } from "./describe.js";

export type CleanupEntry = { node: Node; callback: Cleanup };
export type CleanupRecorder = {
  registered(entry: CleanupEntry): void;
  ran(entry: CleanupEntry): void;
};

const entriesByNode = new WeakMap<Node, CleanupEntry[]>();
const cleanedNodes = new WeakSet<Node>();

/** Used by `chico/test` to see registrations. Empty in an application. */
export const cleanupRecorders = new Set<CleanupRecorder>();

/** Runs `callback` once, when Chico removes `node` or an ancestor of it. */
export function onCleanup(node: Node, callback: Cleanup): void {
  const entry = { node, callback };
  const entries = entriesByNode.get(node);
  if (entries) entries.push(entry);
  else entriesByNode.set(node, [entry]);
  for (const recorder of cleanupRecorders) recorder.registered(entry);
}

/** v0.1 cleanup: the nodes may be mounted again afterwards. */
export function cleanupTree(node: Node): void {
  const errors: unknown[] = [];
  runCleanups(node, errors, false);
  throwCollected(errors);
}

/** v0.2 cleanup: the nodes are finished, and errors are left to the caller. */
export function retireTree(node: Node, errors: unknown[]): void {
  runCleanups(node, errors, true);
}

export function assertNotCleaned(operation: string, node: Node): void {
  if (!cleanedNodes.has(node)) return;
  throw new Error(
    `${operation}: ${describe(node)} was already cleaned up, so its listeners and timers are gone. Create a new node instead.`
  );
}

export function throwCollected(errors: unknown[]): void {
  if (errors.length === 0) return;
  if (errors.length === 1) throw errors[0];
  throw new AggregateError(errors, `${errors.length} callbacks threw. See the errors property for each one.`);
}

function runCleanups(node: Node, errors: unknown[], retire: boolean): void {
  if (retire) cleanedNodes.add(node);

  const entries = entriesByNode.get(node) ?? [];
  entriesByNode.delete(node);
  for (const entry of entries) {
    for (const recorder of cleanupRecorders) recorder.ran(entry);
    try {
      entry.callback();
    } catch (error) {
      errors.push(error);
    }
  }

  for (const child of [...node.childNodes]) runCleanups(child, errors, retire);
}
