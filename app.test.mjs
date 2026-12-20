import test from "node:test";
import assert from "node:assert/strict";

let fixture = 0;
async function mount(t) {
  let focused;
  const downloads = [];
  const createElement = tag => Object.assign(new EventTarget(), {
    children: [],
    append(...children) { this.children.push(...children); },
    replaceChildren(...children) { this.children = children; },
    focus() { focused = this; },
    click() { if (tag === "a") downloads.push(this); },
    remove() { this.removed = true; },
  });
  const ids = [
    "exports", "source", "ledger", "show-matches", "clear-exports", "load-example",
    "rows", "report", "checked", "matched", "different", "status", "input-error", "download-report",
  ];
  const elements = Object.fromEntries(ids.map(id => [id, createElement()]));
  elements.report.contains = node => node === elements.report || node === elements["download-report"];
  globalThis.document = {
    body: createElement("body"),
    get activeElement() { return focused; },
    getElementById: (id) => elements[id],
    createDocumentFragment: createElement,
    createElement,
  };
  t.after(() => { delete globalThis.document; });
  await import("./app.mjs?fixture=" + fixture++);

  const emit = (id, type) => elements[id].dispatchEvent(new Event(type, { cancelable: true }));
  return { elements, emit, downloads, focused: () => focused };
}

test("edits and clearing remove stale invoice data from the page", async (t) => {
  const { elements, emit, focused } = await mount(t);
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
  assert.equal(focused(), elements.source);

  emit("load-example", "click");
  assert.equal(elements.report.hidden, false);
  assert.match(elements.status.textContent, /^Fictional example\./);
});


for (const field of ["source", "ledger"]) {
  test(`silently restored ${field} input invalidates a filtered report without moving focus`, async t => {
    const { elements, emit, focused } = await mount(t);
    elements[field].value = "invoice_id,currency,amount\nRESTORED-1,USD,12.34\n";
    elements["show-matches"].checked = true;
    elements["show-matches"].focus();
    emit("show-matches", "change");
    assert.equal(elements.report.hidden, true);
    assert.deepEqual(elements.rows.children, []);
    assert.equal(elements.checked.textContent, "");
    assert.equal(elements.matched.textContent, "");
    assert.equal(elements.different.textContent, "");
    assert.match(elements.status.textContent, /Compare again/);
    assert.equal(focused(), elements["show-matches"]);
    emit("exports", "submit");
    assert.equal(elements.report.hidden, false);
    assert.doesNotMatch(elements.status.textContent, /Fictional example/);
    assert.ok(elements.rows.children[0].children.some(row => row.children[0].textContent === "RESTORED-1"));
  });
}

test("a direct comparison after silent input restoration does not label it fictional", async t => {
  const { elements, emit } = await mount(t);
  elements.source.value = "invoice_id,currency,amount\nRESTORED-2,USD,1.00\n";
  elements.ledger.value = elements.source.value;
  emit("exports", "submit");
  assert.equal(elements.report.hidden, false);
  assert.equal(elements.checked.textContent, 1);
  assert.equal(elements.matched.textContent, 1);
  assert.doesNotMatch(elements.status.textContent, /Fictional example/);
  emit("load-example", "click");
  assert.match(elements.status.textContent, /^Fictional example/);
});


function captureDownloads(t) {
  const blobs = [], revoked = [], cleanup = [];
  t.mock.method(URL, "createObjectURL", blob => {
    blobs.push(blob);
    return "blob:synthetic/" + blobs.length;
  });
  t.mock.method(URL, "revokeObjectURL", url => revoked.push(url));
  t.mock.method(globalThis, "setTimeout", callback => { cleanup.push(callback); return 0; });
  return { blobs, revoked, finish: () => { while (cleanup.length) cleanup.shift()(); } };
}

test("CSV download contains every fictional result independent of the visible matches filter", async t => {
  const files = captureDownloads(t);
  const { elements, emit, downloads } = await mount(t);
  assert.equal(elements["show-matches"].checked, false);
  emit("download-report", "click");
  assert.equal(downloads[0].download, "fictional-invoice-comparison.csv");
  assert.equal(downloads[0].removed, true);
  assert.equal(files.blobs[0].type, "text/csv;charset=utf-8");
  const csv = await files.blobs[0].text();
  assert.equal(csv.trimEnd().split("\r\n").length, 8);
  assert.match(csv, /"fictional","INV-100","Match"/);
  assert.match(csv, /"fictional","INV-105","Duplicate invoice ID"/);
  elements["show-matches"].checked = true;
  emit("show-matches", "change");
  emit("download-report", "click");
  assert.equal(await files.blobs[1].text(), csv);
  assert.equal(downloads[1].removed, true);
  assert.deepEqual(files.revoked, [], "keep URLs alive until download initiation completes");
  files.finish();
  assert.deepEqual(files.revoked, ["blob:synthetic/1", "blob:synthetic/2"]);
});

test("CSV download labels a newly compared restored input as user input", async t => {
  const files = captureDownloads(t);
  const { elements, emit, downloads } = await mount(t);
  elements.source.value = "invoice_id,currency,amount\nRESTORED-3,USD,2.00\n";
  elements.ledger.value = elements.source.value;
  emit("exports", "submit");
  emit("download-report", "click");
  assert.equal(downloads[0].download, "invoice-comparison.csv");
  assert.match(await files.blobs[0].text(), /"user-input","RESTORED-3","Match"/);
  files.finish();
});

test("download rejects a stale snapshot and moves focus out of the report being hidden", async t => {
  const files = captureDownloads(t);
  const { elements, emit, focused, downloads } = await mount(t);
  elements.source.value += "RESTORED-4,USD,1.00\n";
  elements["download-report"].focus();
  const focusSource = elements.source.focus;
  elements.source.focus = () => {
    assert.equal(elements.report.hidden, false, "move focus before hiding its current control");
    focusSource.call(elements.source);
  };
  emit("download-report", "click");
  assert.deepEqual(files.blobs, []);
  assert.deepEqual(downloads, []);
  assert.equal(elements.report.hidden, true);
  assert.equal(focused(), elements.source);
  assert.match(elements.status.textContent, /Compare again/);
});

test("failure to create a CSV download leaves the validated on-screen report available", async t => {
  t.mock.method(URL, "createObjectURL", () => { throw new Error("Unavailable"); });
  const { elements, emit, downloads } = await mount(t);
  emit("download-report", "click");
  assert.equal(elements.report.hidden, false);
  assert.equal(elements.checked.textContent, 7);
  assert.deepEqual(downloads, []);
  assert.match(elements.status.textContent, /download could not start/i);
});

test("repeated edits do not rewrite the same live status announcement", async t => {
  const { elements, emit } = await mount(t);
  const announcements = [];
  let status = elements.status.textContent;
  Object.defineProperty(elements.status, "textContent", {
    get: () => status,
    set: value => { status = value; announcements.push(value); },
  });
  for (let count = 0; count < 3; count++) {
    elements.source.value += "x";
    emit("exports", "input");
  }
  assert.deepEqual(announcements, ["Exports edited. Compare again to refresh the results."]);
});


test("failed download activation still removes the temporary link and revokes its URL", async t => {
  const files = captureDownloads(t);
  const { elements, emit } = await mount(t);
  const create = document.createElement;
  let link;
  t.mock.method(document, "createElement", tag => {
    const node = create(tag);
    if (tag === "a") {
      link = node;
      node.click = () => { throw new Error("Download activation failed"); };
    }
    return node;
  });
  emit("download-report", "click");
  assert.equal(link.removed, true);
  assert.equal(elements.report.hidden, false);
  assert.match(elements.status.textContent, /download could not start/i);
  files.finish();
  assert.deepEqual(files.revoked, ["blob:synthetic/1"]);
});
