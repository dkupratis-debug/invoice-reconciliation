import test from "node:test";
import assert from "node:assert/strict";
import { reconcile } from "./reconcile.mjs";
import { reportCsv } from "./report.mjs";

const csv = (...rows) => ["invoice_id,currency,amount", ...rows].join("\n");

test("CSV includes matches, exact cents, missing rows and a fictional-data label", () => {
  const report = reconcile(csv("A,USD,1250.00", "B,EUR,-0.10"), csv("A,USD,1250", "C,CAD,0"));
  const exported = reportCsv(report, true);
  assert.equal(exported.split("\r\n").length, 5);
  assert.ok(exported.includes('"fictional","A","Match","USD 1,250.00","USD 1,250.00"\r\n'));
  assert.ok(exported.includes('"fictional","B","Source only","EUR -0.10","—"'));
  assert.ok(exported.includes('"fictional","C","Ledger only","—","CAD 0.00"'));
});

test("duplicate amounts are not exported as authoritative values", () => {
  const report = reconcile(csv("A,USD,1", "A,USD,9999.99"), csv("A,USD,1"));
  const exported = reportCsv(report, false);
  assert.ok(exported.includes('"user-input","A","Duplicate invoice ID","Duplicate rows","USD 1.00"'));
  assert.ok(!exported.includes("9,999.99"));
});

test("an empty comparison has a complete CSV header and no invented invoice rows", () => {
  assert.equal(reportCsv(reconcile(csv(), csv()), false),
    '"data_source","invoice_id","finding","source","ledger"\r\n');
});

test("validated inputs cannot introduce formula-leading CSV fields", () => {
  for (const id of ["=1+1", "+SUM(A1)", "-1+1", "@SUM(A1)"]) {
    assert.throws(() => reconcile(csv(id + ",USD,1"), csv()));
  }
  const report = reconcile(csv("A,USD,-9999999999.99"), csv());
  assert.ok(reportCsv(report, false).includes('"USD -9,999,999,999.99"'));
});
