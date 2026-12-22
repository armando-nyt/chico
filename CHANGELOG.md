# Changelog

All notable changes to Chico are recorded here.

Chico uses git tags as the source of truth for releases. See
[VERSIONING.md](VERSIONING.md) for the release philosophy and process.

## Unreleased (0.2.0)

- Breaking: removed `signal`, `computed`, `effect`, `Text`, `When`, `dom.*`,
  `mount`, `unmount`, `createElement`, `createElementNS` and the
  `chico/reactive`, `/dom`, `/elements` and `/bindings` entry points.
- Breaking: `replace(host, ...children)` replaces everything inside `host`.
- Breaking: `html.*` skips `true` as a child, writes `aria-*` booleans as text,
  applies `false` instead of removing the attribute, and rejects children that
  already have another parent.
- Added `list`, `onCleanup` and `checkLeaks` (in `chico/test`).
- Added strict types for tags, props and events.

## 0.1.0

- Initial stable shape for the DOM-first reactive API.
- Includes element factories, reactive primitives, DOM mounting helpers, and
  focused package entry points.
