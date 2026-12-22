# chico

A small, typed layer over the DOM for building predictable interfaces in
ordinary JavaScript. Every update is synchronous, and every node is a real DOM
node. There is no JSX, virtual DOM, reactive state or compile step.

This page is the whole usage guide.

```ts
import { html, replace } from "chico";

function Counter() {
  let count = 0;
  const label = html.p();
  const button = html.button({ type: "button", onclick: () => { count += 1; render(); } }, "Increment");

  function render() {
    label.textContent = `Count: ${count}`;
  }

  render();
  return { node: html.div({ className: "card" }, label, button), render };
}

replace(document.querySelector("#app")!, Counter().node);
```

## The five operations

| Operation | API | Import from |
| --- | --- | --- |
| Create | `html.div(props?, ...children)`, `svg.path(...)` | `chico` |
| Replace | `replace(host, ...children)` | `chico` |
| List | `list(host, items, { key, create, update })` | `chico` |
| Clean up | `onCleanup(node, fn)` | `chico` |
| Check for leaks | `checkLeaks()` | `chico/test` |

**Use native DOM to change properties. Use Chico to add, remove or replace
nodes.** Native `remove()`, `innerHTML` and similar calls skip cleanup.

### Create

- Children are nodes, strings, numbers or nested arrays. `null`, `undefined` and booleans are skipped.
- HTML props are DOM property names (`className`, `htmlFor`), plus `aria-*`, `data-*` and `style` with CSS names. SVG props are attribute names.
- `null` and `undefined` props are not set. Booleans on `aria-*` become `"true"` or `"false"`.
- `on*` props add typed listeners and remove them during cleanup.
- Misspelled tags, props and events are type errors. Custom elements work by their hyphen: `html["my-widget"]()`.

### Replace

```ts
replace(app, CidrView().node);                       // mount
replace(app);                                        // unmount
replace(errorHost, error ? html.p(error) : null);    // conditional
```

A node already in `host` and passed again is kept. A removed node is finished
and cannot be inserted again, so make conditional views that hold state or
focus again when they return:

```ts
panel = open ? (panel ?? Panel()) : null;
panel?.render();
replace(host, header, panel?.node);
```

### List

```ts
list(host, claims, {
  key: (claim) => claim.name,
  create: (claim) => ClaimRow(claim),   // returns { node, ...setters }
  update: (row, claim) => { row.value = claim.value; },
});
```

- `update` runs for every row on every call, including new rows.
- Rows that stay are not moved unless the order changes, and the focused row is never detached.
- `list` owns every child of `host`. Duplicate keys and foreign children throw.

### Clean up

```ts
const timer = setInterval(tick, 1000);
onCleanup(node, () => clearInterval(timer));
```

The callback runs once, when Chico removes `node` or an ancestor of it.

### Check for leaks

```ts
import { checkLeaks } from "chico/test";

const leaks = checkLeaks();
replace(app, CidrView().node);
replace(app);
leaks.assertClean();
```

Reports cleanups that have not run, timers and animation frames still pending,
and `window` or `document` listeners not removed. Use it in tests only.

## Keeping a view up to date

A view is a function that returns `node` plus setters or a `render()`. Each view
with state has one `render()` that copies its state to the screen. Every handler
changes state, then calls `render()`. To test for a forgotten call, act, then
check that calling `render()` again changes nothing.

## When something fails

Chico checks its inputs before it changes the page, and misuse throws.

- If `create` throws in `list`, the page is unchanged. If `update` throws, rows are in place and calling `list` again recovers.
- If a cleanup throws, everything else still finishes and the error is rethrown. Several errors arrive in one `AggregateError`.
- If a cleanup, `update` or `blur` handler calls Chico on a host that is still being changed, the newer call wins and the older one stops.

## Install

Releases are git tags:

```json
{ "dependencies": { "chico": "github:armando-nyt/chico#v0.2.0" } }
```

You can also vendor the source and record the version you copied. See
[VERSIONING.md](VERSIONING.md). [SPEC.md](SPEC.md) explains the design.

## Develop

```sh
npm run dev         # demo at http://localhost:5173/demo/
npm test            # also open /test/index.html for the real-browser tests
npm run typecheck   # includes the type tests in test/types.ts
npm run build
```
