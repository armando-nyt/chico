export type GlobalRecorder = {
  started(id: unknown, label: string): void;
  ended(id: unknown): void;
};

type AnyFunction = (...args: any[]) => any;
type Listener = { type: string; listener: unknown; capture: boolean; stop: AbortController };

const recorders = new Set<GlobalRecorder>();
let restoreAll: (() => void) | null = null;
let insideBrowserCall = false;

/** Wraps timers and window/document listeners until every recorder has stopped. */
export function recordGlobals(recorder: GlobalRecorder): () => void {
  recorders.add(recorder);
  restoreAll ??= install();

  return () => {
    recorders.delete(recorder);
    if (recorders.size > 0) return;
    restoreAll?.();
    restoreAll = null;
  };
}

function started(id: unknown, label: string): void {
  for (const recorder of recorders) recorder.started(id, label);
}

function ended(id: unknown): void {
  for (const recorder of recorders) recorder.ended(id);
}

function install(): () => void {
  const restores = [
    ...wrapTimer("setTimeout", ["clearTimeout", "clearInterval"], true),
    ...wrapTimer("setInterval", [], false),
    ...wrapTimer("requestAnimationFrame", ["cancelAnimationFrame"], true),
    ...wrapListeners(window, "window"),
    ...wrapListeners(document, "document")
  ];
  return () => {
    for (const restore of restores.reverse()) restore();
  };
}

function wrapTimer(name: string, cancelNames: string[], once: boolean): Array<() => void> {
  const family = name === "requestAnimationFrame" ? "frame" : "timer";
  const restores = [
    patch(window, name, (original) => (handler: unknown, ...rest: unknown[]) => {
      const run = (...args: unknown[]) => {
        try {
          return typeof handler === "function" ? handler.apply(window, args) : (0, eval)(String(handler));
        } finally {
          if (once) ended(id);
        }
      };
      // jsdom builds requestAnimationFrame on setInterval; count that once.
      if (insideBrowserCall) return original.call(window, handler, ...rest);
      insideBrowserCall = true;
      let handle: unknown;
      try {
        handle = original.call(window, run, ...rest);
      } finally {
        insideBrowserCall = false;
      }
      const id = timerId(family, handle);
      started(id, `${name}(${nameOf(handler)}) has not finished; cancel it in onCleanup`);
      return handle;
    })
  ];
  for (const cancelName of cancelNames) {
    restores.push(
      patch(window, cancelName, (original) => (handle: unknown) => {
        original.call(window, handle);
        ended(timerId(family, handle));
      })
    );
  }
  return restores;
}

// Node returns timer objects and browsers return numbers; both convert to a number.
function timerId(family: string, handle: unknown): string {
  return `${family}:${Number(handle)}`;
}

function wrapListeners(target: Window | Document, targetName: string): Array<() => void> {
  const listeners: Listener[] = [];
  const find = (type: string, listener: unknown, capture: boolean) =>
    listeners.findIndex((entry) => entry.type === type && entry.listener === listener && entry.capture === capture);

  function forget(entry: Listener): void {
    const index = listeners.indexOf(entry);
    if (index < 0) return;
    listeners.splice(index, 1);
    entry.stop.abort();
    ended(entry);
  }

  return [
    patch(target, "addEventListener", (original) => (type: string, listener: unknown, options?: unknown) => {
      const { capture, once, signal } = readOptions(options);
      if (listener && !signal?.aborted && find(type, listener, capture) < 0) {
        const entry: Listener = { type, listener, capture, stop: new AbortController() };
        listeners.push(entry);
        started(entry, `${targetName} "${type}" listener ${nameOf(listener)} was not removed; remove it in onCleanup`);
        signal?.addEventListener("abort", () => forget(entry), { once: true });
        // Runs just before a `once` listener, at the moment the browser drops it.
        if (once) original.call(target, type, () => forget(entry), { capture, signal: entry.stop.signal });
      }
      original.call(target, type, listener, options);
    }),
    patch(target, "removeEventListener", (original) => (type: string, listener: unknown, options?: unknown) => {
      original.call(target, type, listener, options);
      const entry = listeners[find(type, listener, readOptions(options).capture)];
      if (entry) forget(entry);
    })
  ];
}

function readOptions(options: unknown): { capture: boolean; once: boolean; signal?: AbortSignal } {
  if (typeof options !== "object" || options === null) return { capture: Boolean(options), once: false };
  const { capture, once, signal } = options as AddEventListenerOptions;
  return { capture: Boolean(capture), once: Boolean(once), signal };
}

function nameOf(value: unknown): string {
  return typeof value === "function" && value.name ? value.name : "anonymous";
}

/** Replaces a method and returns a function that puts the original back. */
function patch(target: object, name: string, wrap: (original: AnyFunction) => AnyFunction): () => void {
  const own = Object.getOwnPropertyDescriptor(target, name);
  const methods = target as Record<string, AnyFunction>;
  if (typeof methods[name] !== "function") return () => {};
  const wrapped = wrap(methods[name]);
  Object.defineProperty(target, name, { value: wrapped, configurable: true, writable: true });

  return () => {
    if (methods[name] !== wrapped) return;
    if (own) Object.defineProperty(target, name, own);
    else delete methods[name];
  };
}
