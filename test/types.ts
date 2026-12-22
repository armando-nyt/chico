// Type tests. `npm run typecheck` fails if any line below stops being an error.
import { html, list, replace, svg } from "../src/index.js";

export function mustFail(host: HTMLElement): void {
  // @ts-expect-error misspelled tag
  html.dvi();
  // @ts-expect-error misspelled SVG tag
  svg.pth();
  // @ts-expect-error misspelled prop
  html.div({ classname: "card" });
  // @ts-expect-error misspelled event
  html.button({ onclik: () => {} });
  // @ts-expect-error attribute spelling instead of the property name
  html.label({ for: "name" });
  // @ts-expect-error a prop from another tag
  html.div({ href: "/" });
  // @ts-expect-error wrong value type
  html.button({ disabled: "yes" });
  // @ts-expect-error read-only property
  html.div({ isConnected: true });
  // @ts-expect-error a method is not a prop
  html.div({ remove: "x" });
  // @ts-expect-error event handlers are functions
  html.button({ onclick: "go()" });
  // @ts-expect-error functions are not children
  html.div(() => "late");
  // @ts-expect-error functions are not children of a host either
  replace(host, () => "late");
  // @ts-expect-error CSS spelling, not camelCase
  html.div({ style: { backgroundColor: "red" } });
  // @ts-expect-error a row needs a node
  list(host, [1], { key: (item) => item, create: () => ({}), update: () => {} });
}

export function mustPass(host: HTMLElement): void {
  const input: HTMLInputElement = html.input({
    type: "text",
    list: "options",
    form: "form-id",
    maxLength: 3,
    disabled: undefined,
    title: null,
    "aria-invalid": false,
    "data-index": 1,
    style: { "background-color": "red", "--brand": 2 },
    oninput: (event) => event.currentTarget.value.toUpperCase(),
    onpaste: (event) => event.clipboardData?.getData("text"),
    onclick: (event) => event.metaKey
  });
  html["my-widget"]({ anything: 1, onclick: (event) => event.metaKey }, "child");
  html.label({ htmlFor: "name", className: "field" }, input, ["nested", [1, null, false]]);
  svg.path({ d: "M0 0", "stroke-width": 2, onclick: (event) => event.currentTarget.getTotalLength() });
  list(host, [{ id: 1, text: "a" }], {
    key: (item) => item.id,
    create: (item) => ({ node: html.li(item.text), text: "" }),
    update: (row, item) => {
      row.text = item.text;
    }
  });
}
