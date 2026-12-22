import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

import { html, onCleanup, replace } from "../src/index.js";
import { checkLeaks } from "../src/test/index.js";

let host: HTMLElement;
const originals = { setTimeout: window.setTimeout, clearTimeout: window.clearTimeout, frame: window.requestAnimationFrame };

beforeEach(() => {
  host = document.createElement("div");
});

afterEach(() => {
  expect(window.setTimeout).toBe(originals.setTimeout);
  expect(window.clearTimeout).toBe(originals.clearTimeout);
  expect(window.requestAnimationFrame).toBe(originals.frame);
});

const wait = (ms: number) => new Promise((resolve) => originals.setTimeout(resolve, ms));

describe("checkLeaks", () => {
  test("passes when a view cleans up after itself", () => {
    const leaks = checkLeaks();
    const node = html.div(html.button({ onclick: () => {} }));
    const timer = setInterval(() => {}, 1000);
    const onResize = () => {};
    window.addEventListener("resize", onResize);
    onCleanup(node, () => {
      clearInterval(timer);
      window.removeEventListener("resize", onResize);
    });
    replace(host, node);
    replace(host);
    leaks.assertClean();
  });

  test("reports a view that is still mounted, naming the node", () => {
    const leaks = checkLeaks();
    replace(host, html.button({ onclick: () => {} }));
    expect(() => leaks.assertClean()).toThrow(/1 still alive.\n- cleanup on <button> has not run/);
    replace(host);
  });

  test("reports a natively removed node only if something inside registered a cleanup", () => {
    const leaks = checkLeaks();
    replace(host, html.p("plain"));
    host.firstElementChild!.remove();
    replace(host, html.p(html.button({ onclick: () => {} })));
    host.firstElementChild!.remove();
    expect(() => leaks.assertClean()).toThrow(/checkLeaks: 1 still alive/);
  });

  test("reports each forgotten timer kind", () => {
    const leaks = checkLeaks();
    const handles = [setTimeout(() => {}, 1000), setInterval(() => {}, 1000)];
    const frame = requestAnimationFrame(() => {});
    expect(() => leaks.assertClean()).toThrow(/3 still alive[^]*setTimeout[^]*setInterval[^]*requestAnimationFrame/);
    handles.forEach((handle) => clearTimeout(handle));
    cancelAnimationFrame(frame);
  });

  test("ignores timers that finished or were cancelled", async () => {
    const leaks = checkLeaks();
    const ran = vi.fn();
    setTimeout(ran, 0, "arg");
    requestAnimationFrame(ran);
    clearTimeout(setTimeout(ran, 1000));
    clearInterval(setInterval(ran, 1000));
    cancelAnimationFrame(requestAnimationFrame(ran));
    await wait(60);
    expect(ran).toHaveBeenCalledTimes(2);
    expect(ran).toHaveBeenCalledWith("arg");
    leaks.assertClean();
  });

  test("reports forgotten window and document listeners", () => {
    const leaks = checkLeaks();
    const listener = () => {};
    window.addEventListener("resize", listener);
    document.addEventListener("keydown", listener, true);
    document.removeEventListener("keydown", listener); // wrong phase, so still attached
    expect(() => leaks.assertClean()).toThrow(/2 still alive[^]*window "resize"[^]*document "keydown"/);
    window.removeEventListener("resize", listener);
    document.removeEventListener("keydown", listener, true);
  });

  test("accepts removal by removeEventListener, an abort signal or once", () => {
    const leaks = checkLeaks();
    const listener = vi.fn();
    const abort = new AbortController();
    window.addEventListener("resize", listener);
    window.addEventListener("resize", listener); // the DOM ignores a repeat
    window.removeEventListener("resize", listener);
    document.addEventListener("keydown", listener, { signal: abort.signal });
    abort.abort();
    document.addEventListener("keydown", listener, { signal: abort.signal }); // already aborted
    document.addEventListener("click", listener, { once: true });
    document.dispatchEvent(new Event("click"));
    document.dispatchEvent(new Event("click"));
    expect(listener).toHaveBeenCalledTimes(1);
    leaks.assertClean();
  });

  test("reports a once listener that never fired", () => {
    const leaks = checkLeaks();
    const listener = () => {};
    document.addEventListener("click", listener, { once: true });
    expect(() => leaks.assertClean()).toThrow(/document "click"/);
    document.removeEventListener("click", listener);
  });

  test("ignores what was created before recording", () => {
    const listener = () => {};
    const timer = setTimeout(() => {}, 1000);
    window.addEventListener("resize", listener);
    replace(host, html.button({ onclick: () => {} }));
    checkLeaks().assertClean();
    clearTimeout(timer);
    window.removeEventListener("resize", listener);
  });

  test("restores browser functions even when it fails", () => {
    const leaks = checkLeaks();
    expect(window.setTimeout).not.toBe(originals.setTimeout);
    const timer = setTimeout(() => {}, 1000);
    expect(() => leaks.assertClean()).toThrow();
    expect(window.setTimeout).toBe(originals.setTimeout);
    clearTimeout(timer);
  });

  test("is not exported from the main entry point", async () => {
    expect(await import("../src/index.js")).not.toHaveProperty("checkLeaks");
  });
});
