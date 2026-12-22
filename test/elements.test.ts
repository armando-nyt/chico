import { beforeEach, describe, expect, test, vi } from "vitest";

import * as chico from "../src/index.js";
import { html, replace, svg } from "../src/index.js";
import { checkLeaks } from "../src/test/index.js";

let host: HTMLElement;

beforeEach(() => {
  document.body.innerHTML = "<div></div>";
  host = document.body.firstElementChild as HTMLElement;
});

test("the root exports only the five operations", () => {
  expect(Object.keys(chico).sort()).toEqual(["html", "list", "onCleanup", "replace", "svg"]);
});

describe("children", () => {
  test("flattens arrays and skips null, undefined and booleans", () => {
    const view = html.div("A", [null, false, ["B", html.span("C")]], undefined, true, 4);
    expect(view.innerHTML).toBe("AB<span>C</span>4");
  });

  test("rejects a child that has another parent, and moves nothing", () => {
    const child = html.i();
    const parent = html.p(child);
    expect(() => html.div("x", child)).toThrow(/html.div: <i> is already inside <p>/);
    expect(child.parentNode).toBe(parent);
  });

  test("rejects functions, reactive-style objects and cleaned-up nodes", () => {
    const used = html.b();
    replace(host, used);
    replace(host);
    expect(() => html.div(used)).toThrow(/html.div: <b> was already cleaned up/);
    expect(() => html.div((() => "x") as never)).toThrow(/cannot insert function/);
    expect(() => html.div("x", { get: () => 1 } as never)).toThrow(/cannot insert object/);
    expect(() => html.div({ get: () => 1, subscribe: () => {} } as never)).toThrow(/prop "get" is a function/);
  });
});

describe("HTML props", () => {
  test("sets DOM properties", () => {
    const label = html.label({ className: "field", htmlFor: "name", hidden: true });
    expect(label.outerHTML).toBe('<label class="field" for="name" hidden=""></label>');
    expect(html.button({ disabled: false }).disabled).toBe(false);
  });

  test("does not set null or undefined", () => {
    expect(html.div({ title: null, id: undefined, "aria-label": null, onclick: null }).outerHTML).toBe("<div></div>");
  });

  test("writes aria booleans as text, and data attributes", () => {
    expect(html.div({ "aria-hidden": true, "aria-busy": false, "data-id": 7 }).outerHTML).toBe(
      '<div aria-hidden="true" aria-busy="false" data-id="7"></div>'
    );
  });

  test("sets list and form as attributes", () => {
    const input = html.input({ list: "options", form: "main" });
    expect(input.getAttribute("list")).toBe("options");
    expect(input.getAttribute("form")).toBe("main");
  });

  test("sets styles by CSS name, including custom properties", () => {
    const view = html.div({ style: { "background-color": "red", "--brand": "blue", color: null } });
    expect(view.style.backgroundColor).toBe("red");
    expect(view.style.getPropertyValue("--brand")).toBe("blue");
    expect(view.style.color).toBe("");
  });

  test("adds listeners with the element as currentTarget", () => {
    const seen = vi.fn();
    const button = html.button({ onclick: (event) => seen(event.currentTarget) });
    button.click();
    expect(seen).toHaveBeenCalledWith(button);
  });

  test("rejects functions outside events and non-functions as events", () => {
    expect(() => html.div({ title: () => "x" } as never)).toThrow(/html.div: prop "title" is a function/);
    expect(() => html.div({ onclick: "go()" } as never)).toThrow(/prop "onclick" is a string/);
    expect(() => html.div({ "data-x": {} } as never)).toThrow(/prop "data-x" is an object/);
  });

  test("a rejected prop leaves the children where they were", () => {
    const child = html.i();
    expect(() => html.div({ title: () => "x" } as never, child)).toThrow();
    expect(child.parentNode).toBeNull();
  });

  test("a rejected prop leaves no listener behind", () => {
    const leaks = checkLeaks();
    expect(() => html.button({ onclick: () => {}, title: () => "x" } as never)).toThrow();
    leaks.assertClean();
  });

  test("a select starts on the given value", () => {
    expect(html.select({ value: "b" }, html.option({ value: "a" }), html.option({ value: "b" })).value).toBe("b");
  });

  test("creates custom elements by their hyphen", () => {
    expect(html["my-widget"]({ mode: "fast" }, "x").outerHTML).toBe('<my-widget mode="fast">x</my-widget>');
  });
});

test("SVG elements use the SVG namespace and attribute names", () => {
  const icon = svg.svg({ viewBox: "0 0 20 20" }, svg.circle({ class: "dot", r: 4, "stroke-width": 2, "aria-hidden": true }));
  expect(icon.namespaceURI).toBe("http://www.w3.org/2000/svg");
  expect(icon.outerHTML).toBe(
    '<svg viewBox="0 0 20 20"><circle class="dot" r="4" stroke-width="2" aria-hidden="true"></circle></svg>'
  );
});
