import { cleanUpTree, throwCollected } from "./cleanup.js";
import { describe } from "./describe.js";
import { assertHost, assertInsertable, type Host, placeNodes, removeChildren, stayingChildren } from "./insert.js";

export type ListView = { readonly node: ChildNode };
export type ListOptions<TItem, TView extends ListView> = {
  key(item: TItem): unknown;
  create(item: TItem): TView;
  update(view: TView, item: TItem): void;
};

const rowsByHost = new WeakMap<Host, Map<unknown, ListView>>();

/** Makes the children of `host` match `items`, reusing rows by key. */
export function list<TItem, TView extends ListView>(
  host: Host,
  items: readonly TItem[],
  { key, create, update }: ListOptions<TItem, TView>
): void {
  assertHost("list", host);
  const current = (rowsByHost.get(host) ?? new Map()) as Map<unknown, TView>;
  assertNoForeignChildren(host, current);
  const itemsByKey = indexByKey(host, items, key);

  const next = new Map<unknown, TView>();
  const created: TView[] = [];
  try {
    const nodes = new Set<Node>();
    for (const [rowKey, item] of itemsByKey) {
      const existing = current.get(rowKey);
      const view = existing ?? create(item);
      assertRowNode(host, view, rowKey);
      if (nodes.has(view.node) || (!existing && view.node.parentNode === host)) {
        throw new Error(`list: two rows in ${describe(host)} share ${describe(view.node)}. Make create return a new node each time.`);
      }
      if (!existing) created.push(view);
      nodes.add(view.node);
      next.set(rowKey, view);
    }
  } catch (error) {
    const errors = [error];
    for (const view of created) cleanUpTree(view.node, errors);
    throwCollected(errors);
  }

  const errors: unknown[] = [];
  const removed = [...current].filter(([rowKey]) => !next.has(rowKey)).map(([, view]) => view.node);
  rowsByHost.set(host, next);
  const isLatest = removeChildren(host, removed, errors);
  if (isLatest()) placeNodes(host, [...next.values()].map((view) => view.node));

  try {
    for (const [rowKey, view] of next) {
      if (!isLatest()) break;
      update(view, itemsByKey.get(rowKey) as TItem);
    }
  } catch (error) {
    errors.push(error);
  }
  throwCollected(errors);
}

export function endList(host: Host): void {
  rowsByHost.delete(host);
}

function indexByKey<TItem>(host: Host, items: readonly TItem[], key: (item: TItem) => unknown): Map<unknown, TItem> {
  const itemsByKey = new Map<unknown, TItem>();
  for (const item of items) {
    const rowKey = key(item);
    if (itemsByKey.has(rowKey)) {
      throw new Error(`list: duplicate key ${formatKey(rowKey)} in ${describe(host)}. Keys must be unique; check the key function.`);
    }
    itemsByKey.set(rowKey, item);
  }
  return itemsByKey;
}

function assertNoForeignChildren(host: Host, rows: Map<unknown, ListView>): void {
  const known = new Set<Node>([...rows.values()].map((view) => view.node));
  for (const child of stayingChildren(host)) {
    if (known.has(child)) continue;
    throw new Error(
      `list: ${describe(host)} contains ${describe(child)}, which this list did not create. Give the list a host of its own.`
    );
  }
}

function assertRowNode(host: Host, view: ListView, rowKey: unknown): void {
  const node: unknown = view?.node;
  if (!(node instanceof Node) || node instanceof DocumentFragment) {
    throw new TypeError(`list: create returned no node for key ${formatKey(rowKey)} in ${describe(host)}. Return { node } holding one element.`);
  }
  if (node.parentNode !== host) assertInsertable("list", host, node);
}

function formatKey(key: unknown): string {
  return typeof key === "string" ? JSON.stringify(key) : String(key);
}
