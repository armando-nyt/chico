import type { NodeChild } from "../dom/insert.js";

type Primitive = string | number | boolean;
type Optional<T> = T | null | undefined;

/** Resolves to `Yes` when the two types match exactly, `readonly` included. */
type IfSame<A, B, Yes> = (<T>() => T extends A ? 1 : 2) extends <T>() => T extends B ? 1 : 2 ? Yes : never;

/** Names of the writable properties of `E` that hold plain values. */
type PropertyName<E> = {
  [K in keyof E]-?: K extends string
    ? NonNullable<E[K]> extends Primitive
      ? IfSame<Pick<E, K>, { -readonly [P in K]: E[P] }, K>
      : never
    : never;
}[keyof E];

type EventProps<E, Events> = {
  [K in keyof Events & string as `on${K}`]?: Optional<(event: Events[K] & { readonly currentTarget: E }) => void>;
};

type SharedProps = {
  [name: `aria-${string}`]: Optional<Primitive>;
  [name: `data-${string}`]: Optional<string | number>;
} & { style?: Optional<StyleProps> };

/** CSS property names in CSS spelling, such as `background-color` or `--brand`. */
export type StyleProps = { [K in Lowercase<string> | `--${string}`]?: Optional<string | number> };

/** Props for one HTML element: its DOM properties, events, `aria-*` and `data-*`. */
export type HtmlProps<E extends HTMLElement = HTMLElement> = {
  [K in PropertyName<E>]?: Optional<E[K]>;
} & {
  [K in "form" | "list" as K extends keyof E ? K : never]?: Optional<string>;
} & EventProps<E, HTMLElementEventMap> &
  SharedProps;

/** Props for one SVG element. Attribute names are not checked for typos. */
export type SvgProps<E extends SVGElement = SVGElement> = Record<string, unknown> &
  EventProps<E, SVGElementEventMap> &
  SharedProps;

export type ElementFactory<E extends Element, Props> = {
  (props: Props, ...children: NodeChild[]): E;
  (...children: NodeChild[]): E;
};

export type HtmlFactory = {
  readonly [K in keyof HTMLElementTagNameMap]: ElementFactory<HTMLElementTagNameMap[K], HtmlProps<HTMLElementTagNameMap[K]>>;
} & {
  readonly [name: `${string}-${string}`]: ElementFactory<HTMLElement, HtmlProps & Record<string, unknown>>;
};

export type SvgFactory = {
  readonly [K in keyof SVGElementTagNameMap]: ElementFactory<SVGElementTagNameMap[K], SvgProps<SVGElementTagNameMap[K]>>;
};
