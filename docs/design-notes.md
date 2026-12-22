# UI Library Design Notes

## Core Philosophy

The goal of this library is not to replace the DOM or HTML. It exists to make working with the DOM less painful while preserving native browser concepts and APIs.

Principles:

- Prefer honest abstractions.
- Keep the DOM front and center.
- Avoid virtual DOMs.
- Avoid renderers.
- Avoid compile-time magic.
- Avoid creating a new mental model for UI development.
- Make it easy to fall back to native DOM APIs at any time.
- Keep the API surface area small and focused.

A developer should be able to understand the entire library in a short amount of time.

## Element Creation

Instead of exporting individual functions for every HTML element:

```js
Div(...)
Button(...)
Input(...)
Span(...)
```

Use a namespace-based approach:

```js
html.div(...)
html.button(...)
html.input(...)
html.span(...)
```

This groups related functionality under a single concept and avoids polluting the top-level API.

## Dynamic Element Factories

Rather than manually defining every HTML element factory:

```js
const Div = tag("div")
const Button = tag("button")
const Input = tag("input")
```

Generate them dynamically using a `Proxy`:

```js
export const html = new Proxy({}, {
  get(_, tagName) {
    return (...args) => createElement(tagName, ...args);
  },
});
```

Usage:

```js
html.div(
  { className: "card" },
  html.h1("Hello"),
  html.button("Save")
)
```

Benefits:

- No manual registration of elements.
- No large export surface.
- Automatically supports all valid HTML tags.
- Easily extensible to SVG and custom elements.
- Tiny implementation.

With proper TypeScript typing later:

```ts
type HtmlFactory = {
  [K in keyof HTMLElementTagNameMap]: ElementFactory<K>
}
```

Typos become compile-time errors:

```ts
html.div()     // valid
html.button()  // valid
html.dvi()     // error
```

The implementation should stay lazy. The proxy creates a factory only when a property is first accessed, then keeps that function in a small cache:

```ts
const factories = new Map()

const html = new Proxy({}, {
  get(_, tagName) {
    if (!factories.has(tagName)) {
      factories.set(tagName, (...args) => createElement(tagName, ...args))
    }

    return factories.get(tagName)
  }
})
```

That keeps the bundle from carrying hundreds of tag factory definitions. It also means newly standardized tags and custom elements work without a library release:

```ts
html.dialog(...)
html.search(...)
html["my-widget"](...)
```

Known HTML and SVG names can still be strongly typed, while the runtime stays open to every valid tag name the browser accepts.

## Namespaces Over Flat APIs

The library should prefer namespaces rather than exporting dozens of unrelated functions.

## Why `html` Is a Good Namespace

Export:

```js
export { html }
```

Usage:

```js
import { html } from "lib"

html.div(...)
```

Users can still rename it if desired:

```js
import { html as h } from "lib"

h.div(...)
```

or:

```js
import { html as el } from "lib"

el.div(...)
```

The library should provide a clear default without forcing a specific naming convention.

## Mental Model

The intended mental model is:

```js
html.div(...)
```

means:

> Create a div element.

Nothing more.

No hidden renderer.
No component lifecycle.
No virtual DOM.
No reconciliation process.
No illusion that HTML is being written directly in JavaScript.

The API should remain explicit about what is happening.

## Comparison to JSX

JSX often changes the mental model of UI development.

Example:

```jsx
<div />
```

Looks like HTML but is actually creating a description of UI that will later be interpreted by a rendering system.

By contrast:

```js
html.div(...)
```

Makes it clear that an element is being created.

The abstraction remains honest and closely aligned with the browser's native APIs.

## Long-Term Direction

The library is shaping up as a collection of focused modules rather than a framework.

This keeps the conceptual footprint small while still providing meaningful ergonomics over the raw DOM.

The goal is not to compete with large frameworks.

The goal is to provide a tiny, understandable layer that makes native DOM development pleasant while preserving native browser concepts.
