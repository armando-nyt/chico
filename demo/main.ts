import { html, list, replace } from "../src/index.js";

function Counter() {
  let count = 0;
  const label = html.p();
  const change = (next: number) => {
    count = next;
    render();
  };

  function render() {
    label.textContent = `Count: ${count}`;
  }

  render();
  return {
    node: html.div(
      { className: "panel" },
      html.h2("State and render()"),
      label,
      html.div(
        { className: "toolbar" },
        html.button({ type: "button", onclick: () => change(count - 1) }, "-"),
        html.button({ type: "button", onclick: () => change(count + 1) }, "+"),
        html.button({ type: "button", onclick: () => change(0) }, "Reset")
      )
    ),
    render
  };
}

function Rooms() {
  let rooms = ["Kitchen", "Office", "Garden"];
  const rows = html.ul();
  const empty = html.div();
  const input = html.input({ placeholder: "Add a room" });

  function add() {
    const name = input.value.trim();
    if (!name || rooms.includes(name)) return;
    rooms = [...rooms, name];
    input.value = "";
    render();
  }

  function render() {
    list(rows, rooms, {
      key: (room) => room,
      create: (room) => ({
        node: html.li(
          room,
          " ",
          html.button(
            {
              type: "button",
              onclick: () => {
                rooms = rooms.filter((other) => other !== room);
                render();
              }
            },
            "Remove"
          )
        )
      }),
      update: () => {}
    });
    replace(empty, rooms.length === 0 ? html.p("No rooms left.") : null);
  }

  render();
  return {
    node: html.div(
      { className: "panel" },
      html.h2("Lists and conditional content"),
      html.div(
        { className: "toolbar" },
        input,
        html.button({ type: "button", onclick: add }, "Add"),
        html.button(
          {
            type: "button",
            onclick: () => {
              rooms = [...rooms].reverse();
              render();
            }
          },
          "Reverse"
        )
      ),
      rows,
      empty
    ),
    render
  };
}

const root = document.querySelector("#app");
if (!root) throw new Error("Missing #app root");

replace(
  root,
  html.main(
    { className: "shell" },
    html.header(
      { className: "hero" },
      html.div(html.h1("chico"), html.p("A small, typed layer over the DOM. Every node is real and every update is explicit."))
    ),
    html.section({ className: "grid" }, Counter().node, Rooms().node)
  )
);
