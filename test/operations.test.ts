import { beforeEach, describe, expect, test, vi } from "vitest";

import { html, list, onCleanup, replace } from "../src/index.js";

let host: HTMLElement;

beforeEach(() => {
  document.body.innerHTML = '<div id="host"></div>';
  host = document.querySelector<HTMLElement>("#host")!;
});

function fail(message: string): () => never {
  return () => {
    throw new Error(message);
  };
}

function caught(fn: () => void): unknown {
  try {
    fn();
  } catch (error) {
    return error;
  }
  throw new Error("Expected a throw");
}

describe("replace", () => {
  test("mounts, unmounts and handles conditional content", () => {
    replace(host, html.p("one"), "two", 3);
    expect(host.innerHTML).toBe("<p>one</p>two3");
    replace(host, null);
    expect(host.childNodes).toHaveLength(0);
    replace(host, "back");
    replace(host);
    expect(host.childNodes).toHaveLength(0);
  });

  test("accepts nested arrays and skips null, undefined and booleans", () => {
    replace(host, [html.b("a"), ["b", [4]]], null, undefined, true, false);
    expect(host.innerHTML).toBe("<b>a</b>b4");
  });

  test("cleans up what it removes, including descendants", () => {
    const cleaned = vi.fn();
    const inner = html.span();
    onCleanup(inner, cleaned);
    replace(host, html.div(inner));
    expect(cleaned).not.toHaveBeenCalled();
    replace(host, "next");
    expect(cleaned).toHaveBeenCalledTimes(1);
  });

  test("keeps a node that is passed again, without detaching it", () => {
    const cleaned = vi.fn();
    const input = html.input();
    onCleanup(input, cleaned);
    replace(host, "before", input);
    input.focus();
    replace(host, html.p("new"), html.p("two"), input);
    expect(host.lastChild).toBe(input);
    expect(document.activeElement).toBe(input);
    expect(cleaned).not.toHaveBeenCalled();
  });

  test("rejects a child from another parent and changes nothing", () => {
    const other = html.div(html.i("mine"));
    replace(host, html.p("old"));
    expect(() => replace(host, "new", other.firstChild)).toThrow(/replace: <i> is already inside <div>.*<div id="host">/);
    expect(host.innerHTML).toBe("<p>old</p>");
    expect(other.innerHTML).toBe("<i>mine</i>");
  });

  test("rejects a deeper descendant of the host, because its parent is not the host", () => {
    const inner = html.i();
    replace(host, html.p(inner));
    expect(() => replace(host, inner)).toThrow(/already inside <p>/);
    expect(host.innerHTML).toBe("<p><i></i></p>");
  });

  test("rejects reactive values, functions, repeated nodes, ancestors and missing hosts", () => {
    const twice = html.p();
    const root = html.div();
    const child = html.div();
    root.append(child);
    replace(host, "old");
    expect(() => replace(host, { get: () => 1 } as never)).toThrow(/cannot insert object/);
    expect(() => replace(host, (() => "x") as never)).toThrow(/cannot insert function/);
    expect(() => replace(host, twice, twice)).toThrow(/passed twice/);
    expect(() => replace(child, root)).toThrow(/contains its host/);
    expect(() => replace(null as never, "x")).toThrow(/host is null/);
    expect(host.textContent).toBe("old");
  });

  test("ends a list; a later list starts fresh", () => {
    const cleaned = vi.fn();
    const draw = () =>
      list(host, ["a"], {
        key: (key) => key,
        create: (key) => {
          const node = html.p(key);
          onCleanup(node, cleaned);
          return { node };
        },
        update: () => {}
      });
    draw();
    const first = host.firstChild;
    replace(host);
    expect(cleaned).toHaveBeenCalledTimes(1);
    draw();
    expect(host.firstChild).not.toBe(first);
    expect(host.textContent).toBe("a");
  });
});

type Item = { id: string; text: string };

function Row(item: Item) {
  const node = html.li({ id: item.id });
  return {
    node,
    set text(next: string) {
      node.textContent = next;
    }
  };
}

const items = (keys: string, text = ""): Item[] => [...keys].map((id) => ({ id, text: text || id }));
const drawRows = (next: Item[]) =>
  list(host, next, {
    key: (item) => item.id,
    create: Row,
    update: (row, item) => {
      row.text = item.text;
    }
  });
const order = () => [...host.children].map((node) => node.id).join("");

/** Runs `fn` and returns the ids of host children that were taken out or put in. */
async function touched(fn: () => void): Promise<string> {
  const observer = new MutationObserver(() => {});
  observer.observe(host, { childList: true });
  fn();
  const ids = observer
    .takeRecords()
    .flatMap((record) => [...record.addedNodes, ...record.removedNodes])
    .map((node) => (node as Element).id);
  observer.disconnect();
  return [...new Set(ids)].sort().join("");
}

describe("list", () => {
  test("matches items and reuses rows by key", () => {
    drawRows(items("abc"));
    const rows = [...host.children];
    drawRows(items("cadb"));
    expect(order()).toBe("cadb");
    expect(host.children[0]).toBe(rows[2]);
    expect(host.children[1]).toBe(rows[0]);
    expect(host.children[3]).toBe(rows[1]);
    drawRows([]);
    expect(host.childNodes).toHaveLength(0);
  });

  test("calls update for every row on every call, including new rows", () => {
    const update = vi.fn();
    const draw = (keys: string) => list(host, [...keys], { key: (key) => key, create: () => ({ node: html.li() }), update });
    draw("ab");
    expect(update.mock.calls.map((call) => call[1])).toEqual(["a", "b"]);
    draw("abc");
    expect(update.mock.calls.map((call) => call[1])).toEqual(["a", "b", "a", "b", "c"]);
  });

  test("appending, removing, inserting and updating never move the rows that stay", async () => {
    drawRows(items("abcd"));
    expect(await touched(() => drawRows(items("abcde")))).toBe("e");
    expect(await touched(() => drawRows(items("bde")))).toBe("ac");
    expect(await touched(() => drawRows(items("xbyde")))).toBe("xy");
    expect(await touched(() => drawRows(items("xbyde", "changed")))).toBe("");
    expect(host.children[0].textContent).toBe("changed");
  });

  test("never detaches the focused row, for every order of four rows", async () => {
    const permute = (keys: string): string[] =>
      keys.length < 2 ? [keys] : [...keys].flatMap((key, i) => permute(keys.slice(0, i) + keys.slice(i + 1)).map((rest) => key + rest));
    for (const next of permute("abcd")) {
      for (const focused of "abcd") {
        replace(host);
        drawRows(items("abcd"));
        const row = host.querySelector<HTMLElement>(`#${focused}`)!;
        row.tabIndex = 0;
        row.focus();
        const moved = await touched(() => drawRows(items(next)));
        expect(order()).toBe(next);
        expect(moved).not.toContain(focused);
        expect(document.activeElement).toBe(row);
      }
    }
  });

  test("cleans up removed rows only", () => {
    const log: string[] = [];
    const draw = (keys: string) =>
      list(host, [...keys], {
        key: (key) => key,
        create: (key) => {
          const node = html.li();
          onCleanup(node, () => log.push(key));
          return { node };
        },
        update: () => {}
      });
    draw("abc");
    draw("b");
    expect(log).toEqual(["a", "c"]);
  });

  test("duplicate keys throw before create runs and change nothing", () => {
    drawRows(items("ab"));
    const before = host.innerHTML;
    const create = vi.fn(Row);
    expect(() => list(host, items("cc"), { key: (item) => item.id, create, update: () => {} })).toThrow(
      'list: duplicate key "c" in <div id="host">. Keys must be unique; check the key function.'
    );
    expect(create).not.toHaveBeenCalled();
    expect(host.innerHTML).toBe(before);
  });

  test("foreign children throw and change nothing", () => {
    host.append(html.p("theirs"));
    expect(() => drawRows(items("a"))).toThrow(/contains <p>, which this list did not create/);
    expect(host.innerHTML).toBe("<p>theirs</p>");

    replace(host);
    drawRows(items("ab"));
    host.append("stray");
    expect(() => drawRows(items("b"))).toThrow(/contains text "stray"/);
    expect(order()).toBe("ab");
  });

  test("a create that throws cleans up new rows and leaves the page unchanged", () => {
    drawRows(items("ab"));
    const before = host.innerHTML;
    const cleaned = vi.fn();
    const create = (item: Item) => {
      if (item.id === "d") throw new Error("no d");
      const row = Row(item);
      onCleanup(row.node, cleaned);
      return row;
    };
    expect(() => list(host, items("bcd"), { key: (item) => item.id, create, update: () => {} })).toThrow("no d");
    expect(cleaned).toHaveBeenCalledTimes(1);
    expect(host.innerHTML).toBe(before);
    drawRows(items("ba"));
    expect(order()).toBe("ba");
  });

  test("an update that throws leaves rows in place, skips the rest, and recovers", () => {
    drawRows(items("ab"));
    const seen: string[] = [];
    const draw = (bad: string) =>
      list(host, items("cb", "new"), {
        key: (item) => item.id,
        create: Row,
        update: (row, item) => {
          if (item.id === bad) throw new Error("bad update");
          seen.push(item.id);
          row.text = item.text;
        }
      });
    expect(() => draw("c")).toThrow("bad update");
    expect(order()).toBe("cb");
    expect(seen).toEqual([]);
    draw("");
    expect(seen).toEqual(["c", "b"]);
  });

  test("rejects rows with no node, a shared node, or a node from elsewhere", () => {
    const rows = (create: (key: string) => { node: ChildNode }) => list(host, ["a", "b"], { key: (key) => key, create, update: () => {} });
    const shared = html.li();
    const inside = html.li();
    html.ul(inside);
    expect(() => rows(() => ({}) as never)).toThrow(/create returned no node for key "a"/);
    expect(() => rows(() => ({ node: shared }))).toThrow(/share <li>/);
    expect(() => rows(() => ({ node: inside }))).toThrow(/already inside <ul>/);
    expect(host.childNodes).toHaveLength(0);
  });

  test("a create that returns a live row does not clean that row up", () => {
    const cleaned = vi.fn();
    drawRows(items("a"));
    const live = host.firstChild!;
    onCleanup(live, cleaned);
    expect(() =>
      list(host, items("ab"), { key: (item) => item.id, create: () => ({ node: live }), update: () => {} })
    ).toThrow(/share <li id="a">/);
    expect(cleaned).not.toHaveBeenCalled();
    expect(host.firstChild).toBe(live);
  });
});

describe("onCleanup", () => {
  test("runs once, whether the node or an ancestor is removed", () => {
    const cleaned = vi.fn();
    const node = html.p();
    onCleanup(node, cleaned);
    replace(host, node);
    replace(host);
    replace(host);
    expect(cleaned).toHaveBeenCalledTimes(1);
  });

  test("one failing callback: the rest run, the operation finishes, the error is rethrown", () => {
    const cleaned = vi.fn();
    const bad = html.p();
    const good = html.p();
    onCleanup(bad, fail("boom"));
    onCleanup(bad, cleaned);
    onCleanup(good, cleaned);
    replace(host, bad, good);
    expect(() => replace(host, "next")).toThrow("boom");
    expect(cleaned).toHaveBeenCalledTimes(2);
    expect(host.textContent).toBe("next");
  });

  test("several failing callbacks are combined in one AggregateError", () => {
    const row = html.p(html.b());
    onCleanup(row, fail("one"));
    onCleanup(row.firstChild!, fail("two"));
    replace(host, row);
    const error = caught(() => replace(host)) as AggregateError;
    expect(error).toBeInstanceOf(AggregateError);
    expect(error.errors.map((inner) => inner.message)).toEqual(["one", "two"]);
    expect(host.childNodes).toHaveLength(0);
  });

  test("a failing cleanup in list still finishes the list", () => {
    drawRows(items("ab"));
    onCleanup(host.firstChild!, fail("boom"));
    expect(() => drawRows(items("bc", "new"))).toThrow("boom");
    expect(order()).toBe("bc");
    expect(host.textContent).toBe("newnew");
  });

  test("a cleaned-up node, or one from inside it, cannot be inserted again", () => {
    const inner = html.i();
    const node = html.p(inner);
    replace(host, node);
    replace(host);
    inner.remove();
    expect(() => replace(host, node)).toThrow(/replace: <p> was already cleaned up/);
    expect(() => html.div(inner)).toThrow(/html.div: <i> was already cleaned up/);
    expect(() => list(host, [1], { key: (key) => key, create: () => ({ node }), update: () => {} })).toThrow(/list: <p> was already cleaned up/);
    expect(host.childNodes).toHaveLength(0);
  });

  test("on* listeners are removed when Chico removes the node", () => {
    const clicked = vi.fn();
    const button = html.button({ onclick: clicked });
    replace(host, button);
    replace(host);
    button.click();
    expect(clicked).not.toHaveBeenCalled();
  });

  test("native removal does not run cleanup", () => {
    const cleaned = vi.fn();
    const node = html.p();
    onCleanup(node, cleaned);
    replace(host, node);
    node.remove();
    replace(host);
    expect(cleaned).not.toHaveBeenCalled();
  });
});

describe("calls on a host that is already being changed", () => {
  test("a list call from update wins, and the older call stops", () => {
    let nested = false;
    const seen: string[] = [];
    const draw = (next: Item[]) =>
      list(host, next, {
        key: (item) => item.id,
        create: Row,
        update: (row, item) => {
          row.text = item.text;
          seen.push(item.id + item.text);
          if (nested) return;
          nested = true;
          draw(items("cb", "new"));
        }
      });
    draw(items("abc", "old"));
    expect(order()).toBe("cb");
    expect(host.textContent).toBe("newnew");
    expect(seen).toEqual(["aold", "cnew", "bnew"]);
    drawRows(items("ab"));
    expect(order()).toBe("ab");
  });

  test("a call from a cleanup callback wins, and every removed node is still cleaned up", () => {
    const log: string[] = [];
    drawRows(items("abc"));
    onCleanup(host.children[0], () => {
      log.push("a");
      drawRows(items("cx"));
    });
    onCleanup(host.children[1], () => log.push("b"));
    drawRows(items("c"));
    expect(order()).toBe("cx");
    expect(log).toEqual(["a", "b"]);

    onCleanup(host.children[0], () => replace(host, "newer"));
    replace(host, "older");
    expect(host.textContent).toBe("newer");
  });
});

test("onCleanup rejects a missing node or callback", () => {
  expect(() => onCleanup(null as never, () => {})).toThrow(/onCleanup: the node is null/);
  expect(() => onCleanup(html.p(), undefined as never)).toThrow(/the callback for <p> is undefined/);
});
