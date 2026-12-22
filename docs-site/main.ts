import { html, list, replace, svg } from "../src/index.js";

type Note = { title: string; body: string; code: string };

const OPERATIONS: readonly Note[] = [
  {
    title: "html.* and svg.*",
    body: "Create real DOM nodes. Misspelled tags, props and events are type errors.",
    code: `html.button(
  { type: "button", onclick: save },
  "Save"
);`
  },
  {
    title: "replace(host, ...children)",
    body: "Clean up what is inside host, remove it, then insert the children. It mounts, unmounts and swaps conditional content.",
    code: `replace(app, View().node);
replace(app);
replace(errorHost, error ? html.p(error) : null);`
  },
  {
    title: "list(host, items, options)",
    body: "Make the children of host match items, reusing rows by key. The focused row is never detached.",
    code: `list(host, claims, {
  key: (claim) => claim.name,
  create: (claim) => ClaimRow(claim),
  update: (row, claim) => { row.value = claim.value; }
});`
  },
  {
    title: "onCleanup(node, fn)",
    body: "Run fn once, when Chico removes node or an ancestor of it.",
    code: `const timer = setInterval(tick, 1000);
onCleanup(node, () => clearInterval(timer));`
  },
  {
    title: "checkLeaks()",
    body: "In tests, report cleanups, timers and global listeners that are still alive.",
    code: `import { checkLeaks } from "chico/test";

const leaks = checkLeaks();
replace(app, View().node);
replace(app);
leaks.assertClean();`
  }
];

const RULES: readonly Note[] = [
  {
    title: "Data is the truth",
    body: "State lives in ordinary variables and does not know the UI exists.",
    code: "let masked = false;"
  },
  {
    title: "One render() per view",
    body: "Every handler changes state, then calls render(), which copies the state to the screen.",
    code: `function render() {
  status.textContent = masked ? "Masked" : "Visible";
}`
  },
  {
    title: "Native DOM for properties, Chico for nodes",
    body: "Set value, hidden or className directly. Add and remove nodes with Chico so their cleanup runs.",
    code: `input.hidden = true;   // native
replace(host, input);  // Chico`
  }
];

const root = document.querySelector("#app");
if (!root) throw new Error("Missing #app root");

replace(
  root,
  html.div(
    { className: "site-shell" },
    html.header(
      { className: "topbar" },
      html.a({ className: "brand", href: "#top", "aria-label": "chico home" }, Mark(), html.span("chico")),
      html.nav(
        { className: "nav", "aria-label": "Documentation" },
        html.a({ href: "#example" }, "Example"),
        html.a({ href: "#operations" }, "Operations"),
        html.a({ href: "#lists" }, "Lists"),
        html.a({ href: "#rules" }, "Rules")
      )
    ),
    html.main(
      html.section(
        { id: "top", className: "hero" },
        html.div(
          { className: "hero-copy" },
          html.p({ className: "eyebrow" }, "A small, typed layer over the DOM"),
          html.h1("chico"),
          html.p(
            { className: "lede" },
            "Build predictable interfaces in ordinary JavaScript. Every update is synchronous, and every node is a real DOM node."
          ),
          html.div(
            { className: "principles", "aria-label": "Design principles" },
            ["no JSX", "no virtual DOM", "no reactive state", "real nodes"].map((text) => html.span({ className: "pill" }, text))
          )
        ),
        CodeBlock(counterCode())
      ),
      Section(
        "example",
        "State, Then render()",
        "A version of the counter above, running on the page. Its buttons change a variable and call render().",
        CounterExample()
      ),
      Section(
        "operations",
        "Five Operations",
        "This is the whole public API.",
        html.div({ className: "api-grid" }, OPERATIONS.map((note) => NoteItem("api-item", note)))
      ),
      Section(
        "lists",
        "Lists Keep Their Rows",
        "Type in a field, then shuffle. The rows move around the focused one, and nothing you typed is lost.",
        ListExample()
      ),
      Section(
        "rules",
        "Working With Chico",
        "Three conventions keep a view easy to follow.",
        html.div({ className: "pattern-list" }, RULES.map((note) => NoteItem("pattern-item", note)))
      )
    ),
    html.footer(
      { className: "footer" },
      html.p("Built with chico, for chico."),
      html.a({ href: "https://github.com/armando-nyt/chico" }, "GitHub")
    )
  )
);

function Section(id: string, title: string, body: string, content: HTMLElement): HTMLElement {
  return html.section(
    { id, className: "section" },
    html.div({ className: "section-intro" }, html.h2(title), html.p(body)),
    content
  );
}

function CounterExample(): HTMLElement {
  let count = 0;
  const value = html.span({ className: "counter-value" });
  const change = (next: number) => {
    count = next;
    render();
  };

  function render(): void {
    value.textContent = String(count);
  }

  render();
  return html.div(
    { className: "live-example" },
    html.div({ className: "counter-display" }, value),
    html.div(
      { className: "button-row" },
      html.button({ type: "button", onclick: () => change(count - 1) }, "-"),
      html.button({ type: "button", onclick: () => change(count + 1) }, "+"),
      html.button({ type: "button", onclick: () => change(0) }, "Reset")
    )
  );
}

function ListExample(): HTMLElement {
  let rooms = ["Kitchen", "Office", "Garden"];
  const rows = html.div({ className: "value-list" });

  function shuffle(): void {
    rooms = [...rooms.slice(1), rooms[0]];
    render();
  }

  function render(): void {
    list(rows, rooms, {
      key: (room) => room,
      create: (room) => ({
        node: html.label(
          { className: "field" },
          html.span(room),
          // Enter shuffles without taking focus from the field.
          html.input({ placeholder: "Type, then press Enter", onkeydown: (event) => event.key === "Enter" && shuffle() })
        )
      }),
      update: () => {}
    });
  }

  render();
  return html.div({ className: "interactive-pattern" }, rows, html.button({ type: "button", onclick: shuffle }, "Shuffle"));
}

function NoteItem(className: string, note: Note): HTMLElement {
  return html.article({ className }, html.h3(note.title), html.p(note.body), CodeBlock(note.code));
}

function CodeBlock(source: string): HTMLElement {
  return html.pre(html.code(source));
}

function counterCode(): string {
  return `import { html, replace } from "chico";

function Counter() {
  let count = 0;
  const label = html.p();
  const button = html.button(
    { onclick: () => { count += 1; render(); } },
    "Increment"
  );

  function render() {
    label.textContent = \`Count: \${count}\`;
  }

  render();
  return { node: html.div(label, button), render };
}

replace(document.body, Counter().node);`;
}

function Mark(): SVGSVGElement {
  return svg.svg(
    { class: "mark", viewBox: "0 0 32 32", role: "img", "aria-label": "chico mark" },
    svg.rect({ x: 5, y: 5, width: 22, height: 22, rx: 4 }),
    svg.path({ d: "M11 16h10M16 11v10" })
  );
}
