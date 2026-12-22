import {
  html,
  list,
  replace,
} from "../src/index.js";

type BrowserTest = {
  name: string;
  fn: () => void;
};

const results = getElement("#results");
const fixture = getElement("#fixture");
const tests: BrowserTest[] = [];

for (const order of ["cba", "bca", "cab", "acb", "xbya"]) {
  test(`list keeps focus and selection when "abc" becomes "${order}"`, () => {
    fixture.hidden = false;
    const host = html.div();
    replace(fixture, host);
    const draw = (keys: string) =>
      list(host, [...keys], {
        key: (key) => key,
        create: (key) => ({ node: html.div(html.input({ id: key, value: "hello" })) }),
        update: () => {}
      });

    draw("abc");
    const input = host.querySelector<HTMLInputElement>("#b");
    if (!input) throw new Error("Missing input");
    let blurs = 0;
    input.focus();
    input.setSelectionRange(1, 3);
    input.addEventListener("blur", () => (blurs += 1));

    draw(order);

    assertEqual([...host.querySelectorAll("input")].map((node) => node.id).join(""), order);
    assert(document.activeElement === input, "input should keep focus");
    assertEqual(`${input.selectionStart}-${input.selectionEnd}`, "1-3");
    assertEqual(blurs, 0);
    replace(fixture);
    fixture.hidden = true;
  });
}

for (const event of ["blur", "focusout"]) {
  for (const operation of ["list", "replace"]) {
    test(`${operation} survives a ${event} handler that renders while the focused node is removed`, () => {
      fixture.hidden = false;
      const host = html.div();
      replace(fixture, host);
      let keys = "abc";
      const draw = () => {
        if (operation === "replace") replace(host, [...keys].map((id) => html.input({ id })));
        else list(host, [...keys], { key: (id) => id, create: (id) => ({ node: html.input({ id }) }), update: () => {} });
      };
      draw();
      host.addEventListener(event, () => {
        keys = "cxa";
        draw();
      }, true);
      host.querySelector<HTMLInputElement>("#b")?.focus();
      keys = "ac";
      draw();
      draw();
      assertEqual([...host.children].map((node) => node.id).join(""), keys);
      replace(fixture);
      fixture.hidden = true;
    });
  }
}

run();

function test(name: string, fn: () => void) {
  tests.push({ name, fn });
}

function run(): void {
  let failed = 0;

  for (const { name, fn } of tests) {
    fixture.replaceChildren();

    try {
      fn();
      report("pass", `PASS ${name}`);
    } catch (error) {
      failed += 1;
      report("fail", `FAIL ${name}: ${getErrorMessage(error)}`);
    }
  }

  if (failed > 0) {
    throw new Error(`${failed} test(s) failed`);
  }
}

function assert(value: unknown, message: string): asserts value {
  if (!value) throw new Error(message);
}

function assertEqual(actual: unknown, expected: unknown): void {
  if (!Object.is(actual, expected)) {
    throw new Error(`expected ${format(expected)}, got ${format(actual)}`);
  }
}

function format(value: unknown): string {
  return value === null ? "null" : JSON.stringify(value);
}

function report(className: string, message: string): void {
  const row = document.createElement("div");
  row.className = className;
  row.textContent = message;
  results.append(row);
}

function getElement(selector: string): HTMLElement {
  const element = document.querySelector<HTMLElement>(selector);
  if (!element) throw new Error(`Missing element: ${selector}`);
  return element;
}

function getErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
