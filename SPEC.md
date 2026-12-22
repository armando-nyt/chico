# Chico v0.2 spec

Dec 21, 2026 · @Armando

## Purpose

Chico is a small, typed layer over the DOM for building predictable interfaces in ordinary JavaScript. It aims to make mistakes hard to make and easy to detect, for people and coding agents alike.

Version 0.2 removes the reactive layer (`signal`, `computed`, `effect`, `Text`, `When`) and keeps only what touches the DOM. Every update is synchronous, and every node is a real DOM node.

Four principles decide every design question:

1. **Data is the truth.** It lives in ordinary JavaScript and does not know the UI exists.
2. **Views expose what can change.** Data goes in through setters. User actions come out as events.
3. **Nodes own their cleanup.** When Chico removes a node, its listeners, timers and observers go with it.
4. **There is one way to do each thing.** If two APIs do the same job, one is deleted.

The reason for the change: tracked state makes a dependency graph, rather than the call stack, decide when code runs. Known v0.1 bugs, such as a `computed` that throws once and freezes its bindings, sit in that layer.

## The five operations

The whole public API is `html` / `svg`, `replace`, `list`, `onCleanup` and a test-only `checkLeaks`.

| Operation | API | Import from |
| --- | --- | --- |
| Create | `html.div(props?, ...children)`, `svg.path(...)` | `chico` |
| Replace | `replace(host, ...children)` | `chico` |
| List | `list(host, items, { key, create, update })` | `chico` |
| Clean up | `onCleanup(node, fn)` | `chico` |
| Check for leaks | `checkLeaks()` | `chico/test` |

Changing a property is not on the list, because JavaScript already does it.

### Native DOM or Chico

**Use native DOM to change properties. Use Chico to add, remove or replace nodes.**

- Native is fine for `input.value`, `hidden`, `className`, and `textContent` on an element that holds only text.
- Native `remove()`, `replaceChildren()`, `innerHTML`, or `textContent` on an element with child elements removes nodes without running their cleanup.

### Create

`html.*` and `svg.*` return real DOM nodes.

- Children are nodes, strings, numbers or nested arrays. `null`, `undefined` and booleans are skipped.
- HTML props use DOM property names (`className`, `htmlFor`), plus `aria-*` and `data-*`. SVG props use attribute names.
- HTML attributes with no writable property, such as `list` and `form` on inputs, are set as attributes from a short fixed list.
- `null` and `undefined` props are not set. Booleans on `aria-*` are written as `"true"` or `"false"`.
- `on*` props add listeners and register their removal.

### Replace

`replace` cleans up what is inside `host`, removes it, then inserts the new children. It covers mounting, unmounting and conditional content.

```ts
replace(app, CidrView().node);                       // mount
replace(app);                                        // unmount
replace(errorHost, error ? html.p(error) : null);    // conditional
```

A node that is already in `host` and is passed again is kept, not cleaned up.

### List

`list` makes the children of `host` match `items`, reusing rows by key.

```ts
list(host, claims, {
  key: (claim) => claim.name,
  create: (claim) => ClaimRow(claim),   // returns a view: { node, ...setters }
  update: (row, claim) => { row.value = claim.value; },
});
```

- `update` runs for every row on every call, including rows just created.
- Appending, removing or updating rows never moves the rows that stay.
- A reorder never detaches the row that contains the focused element.
- Removed rows are cleaned up.
- `list` owns every child of its `host`. Duplicate keys and foreign children throw.

### Clean up

`onCleanup(node, fn)` runs `fn` once, when Chico removes `node` or an ancestor of it.

```ts
const timer = setInterval(tick, 1000);
onCleanup(node, () => clearInterval(timer));
```

- If one callback throws, the rest still run and the error is then rethrown.
- A cleaned-up node cannot be inserted by Chico again. Trying to throws.
- Chico does not see nodes removed with native DOM calls, so their cleanup does not run.

### Check for leaks

`checkLeaks()` starts recording. `assertClean()` fails if anything recorded is still alive.

```ts
const leaks = checkLeaks();
replace(app, CidrView().node);
replace(app);
leaks.assertClean();
```

It guarantees to report three things created while it is recording:

- `onCleanup` callbacks that have not run, including the ones Chico registers for `on*` props
- `setTimeout`, `setInterval` and `requestAnimationFrame` calls that have neither finished nor been cancelled
- listeners on `window` or `document` that have not been removed, whether by `removeEventListener`, an abort signal or `once`

A node removed natively is reported only if it, or something inside it, registered a cleanup. Observers and network requests are not reported.

To see timers and global listeners it wraps those browser functions, and `assertClean()` restores them even when it fails. Run it in isolated tests, so other activity on the page is not reported. This code never ships in the main entry point.

### A complete view

A view is a function that returns `node` plus setters. This is a convention; only `list` relies on it.

```ts
function ResultRow(label: string) {
  const code = html.code();

  return {
    node: html.div({ className: "result-row" }, label, code),
    set value(next: string) {
      if (code.textContent !== next) code.textContent = next;
    },
  };
}
```

Setters are the default. Add a getter or a stored value only when a view needs one, and never read application data back out of the DOM.

### Keeping a view up to date

Each view with state has one `render()` function that copies its state to the screen. Every handler changes state, then calls `render()`. This is an application convention, not a Chico API.

```ts
function Inspector() {
  let masked = false;
  const status = html.p();
  const toggle = html.button(
    { type: "button", onclick: () => { masked = !masked; render(); } },
    "Mask values",
  );

  function render() {
    status.textContent = masked ? "Values masked" : "Values visible";
  }

  render();
  return { node: html.section(toggle, status), render };
}
```

This makes a forgotten update testable. After an action, calling `render()` again must change nothing:

```ts
toggle.click();
const before = view.node.outerHTML;
view.render();
expect(view.node.outerHTML).toBe(before);
```

`outerHTML` does not include live properties such as `input.value`, so compare those separately. The test also cannot find a line missing from `render()` itself; ordinary behavior tests must cover that.

## Rules

### Mistakes are caught early

- **At compile time:** misspelled HTML tags, props and event names are type errors. Event handlers get a typed event and `currentTarget`. Custom elements are allowed by their hyphen, as in `html["my-widget"]()`.
- **At run time:** misuse throws in every build. There is no separate development mode.
- **Error text:** each message says what happened, where, and how to fix it. For example: `list: duplicate key "exp" in <tbody>. Keys must be unique; check the key function.`
- **Known limit:** SVG attribute names are not checked for typos in v0.2.

### When something fails

Chico checks its inputs before it changes the page. Anything it rejects leaves the DOM as it was.

| Situation | Result |
| --- | --- |
| `list` gets a duplicate key, or its host has foreign children | Throws; nothing changes |
| `create` throws in `list` | Rows created in that call are cleaned up, the error is rethrown and the page is unchanged |
| `update` throws in `list` | Rows are already added, removed and ordered. Remaining updates are skipped and the error is rethrown. Calling `list` again recovers |
| A cleanup callback throws | All other cleanup and the whole operation finish, then the error is rethrown |
| Several cleanup callbacks throw | Same, with the errors combined in one `AggregateError` |
| A child already has a different parent | Throws; nothing changes. Chico does not move nodes between hosts |
| `replace` is called on a `list` host | Allowed. The rows are cleaned up and the list ends; a later `list` starts fresh |

### Adding a sixth operation

A new operation needs all four:

1. It appears in at least three real places in an application.
2. Doing it by hand goes wrong in a way that is easy to miss.
3. It cannot be a plain function in the application.
4. It solves a UI problem, not a problem Chico created.

Saving lines of code is not a reason.

## What Chico will never do

- Hold, track or derive application state. Chico has no opinion about your state.
- Schedule, batch or delay updates. Every call takes effect before it returns.
- Accept reactive values or functions as children or props, apart from event handlers.
- Add components, lifecycles, hooks or context.
- Use a virtual DOM, templates, JSX or a compile step.
- Provide routing, data fetching, forms or styling.
- Hide the DOM. Every node it returns is a normal node.

## Refactor plan

Port the outils JSON Inspector before deleting anything. Its collapse and mask state touches many nodes, so it is where explicit updates are most likely to hurt.

1. **Add.** On a branch, build `replace`, `list`, public `onCleanup` and `chico/test` beside the v0.1 code. The new `replace` takes over the root export; `dom.*` stays for now.
2. **Try.** On an outils branch, rewrite the JSON Inspector without `signal`, `computed`, `Text` or `When`, using one `render()` per view. Time a single collapse on a document of about 5,000 nodes in both versions, because `render()` may visit every row.
3. **Decide.** Armando compares the two versions. Stop here if the new one is harder to follow, noticeably slower, or needs a hand-made tracking system.
4. **Remove.** Delete the v0.1 layer, apply the strict types, and port the rest of outils.
5. **Release.** Update the docs and tag `v0.2.0`. outils is pinned to `v0.1.0`, so nothing breaks until it upgrades.

**The coding agent does steps 1 and 2, reports the timings, then stops.** Steps 4 and 5 need Armando’s approval.

### What happens to the current code

| Current | In v0.2 |
| --- | --- |
| `src/reactive/`, `src/bindings/text.ts`, `when.ts`, `reactive.ts` | Delete |
| `src/bindings/attr.ts`, `style.ts` | Keep the assignment logic, drop reactive values, move into `elements/` |
| `src/dom/cleanup.ts` | Keep, export `onCleanup`, run all callbacks even if one throws |
| `src/dom/mount.ts` | Delete `dom`, `mount` and `unmount`; rewrite `replace` |
| `createElement`, `createElementNS` | Make internal |
| `ElementProps`, `HtmlFactory` types | Replace with strict per-tag types |
| `chico/reactive`, `/dom`, `/elements`, `/bindings` | Remove these entry points |
| README, `VERSIONING.md` API list, `docs/`, `docs-site/`, `demo/` | Update or delete anything describing v0.1 reactivity |

### Done when

- [ ] The root exports only `html`, `svg`, `replace`, `list`, `onCleanup` and their types
- [ ] Type tests prove that `html.dvi()`, `classname` and `onclik` fail to compile
- [ ] Tests cover every rule under The five operations and When something fails
- [ ] List tests in a real browser confirm that focus survives a reorder
- [ ] `checkLeaks` catches a forgotten timer, a forgotten `window` listener, and a native `remove()` on a node with a registered cleanup
- [ ] Every outils tool passes its existing tests, a leak test and a repeated-`render()` test
- [ ] A one-page usage guide ships inside the package
- [ ] Library source, excluding `chico/test`, targets fewer than 500 lines; going over needs a written reason

## Open questions

1. **Is explicit updating worth it?** The JSON Inspector port decides this. The repeated-`render()` test catches a forgotten call, but not a line missing from `render()`.
2. **Does Chico beat plain DOM code for agents?** This is untested and does not block the release. Have agents build the same outils tool with plain DOM, v0.1 and v0.2, then make ten successive changes to each. Compare correctness after each change, stale UI, leaks and attempts.

Three questions are settled for v0.2. `replace` stays a single operation, setters stay hand-written, and observer tracking waits until an application needs it.
