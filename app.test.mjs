import test from "node:test";
import assert from "node:assert/strict";

test("edits and clearing remove stale invoice data from the page", async (t) => {
  let focused;
  const createElement = () => Object.assign(new EventTarget(), {
    children: [],
    append(...children) { this.children.push(...children); },
    replaceChildren(...children) { this.children = children; },
    focus() { focused = this; },
  });
  const ids = [
    "exports", "source", "ledger", "show-matches", "clear-exports", "load-example",
    "rows", "report", "checked", "matched", "different", "status", "input-error",
  ];
  const elements = Object.fromEntries(ids.map(id => [id, createElement()]));
  globalThis.document = {
    getElementById: (id) => elements[id],
    createDocumentFragment: createElement,
    createElement,
  };
  t.after(() => { delete globalThis.document; });
  await import("./app.mjs");

  const emit = (id, type) => elements[id].dispatchEvent(new Event(type, { cancelable: true }));
  const assertNoReport = () => {
    assert.equal(elements.report.hidden, true);
    assert.deepEqual(elements.rows.children, []);
    for (const id of ["checked", "matched", "different"]) {
      assert.equal(elements[id].textContent, "");
    }
    emit("show-matches", "change");
    assert.deepEqual(elements.rows.children, []);
  };

  assert.equal(elements.report.hidden, false);
  assert.equal(elements.checked.textContent, 7);
  elements.source.value = "invalid export";
  emit("exports", "input");
  assertNoReport();
  assert.equal(emit("exports", "submit"), false);
  assert.equal(elements["input-error"].hidden, false);
  assert.match(elements["input-error"].textContent, /Source export needs/);
  assertNoReport();
  emit("exports", "input");
  assert.equal(elements["input-error"].textContent, "");

  emit("load-example", "click");
  assert.equal(elements.report.hidden, false);
  elements["show-matches"].checked = true;
  emit("clear-exports", "click");
  assertNoReport();
  assert.equal(elements.source.value, "");
  assert.equal(elements.ledger.value, "");
  assert.equal(elements["show-matches"].checked, false);
  assert.equal(elements["input-error"].hidden, true);
  assert.equal(elements["input-error"].textContent, "");
  assert.match(elements.status.textContent, /^Exports cleared\./);
  assert.equal(focused, elements.source);

  emit("load-example", "click");
  assert.equal(elements.report.hidden, false);
  assert.match(elements.status.textContent, /^Fictional example\./);
});
