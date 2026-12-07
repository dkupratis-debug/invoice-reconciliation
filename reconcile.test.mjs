import test from "node:test";
import assert from "node:assert/strict";
import { formatAmount, readExport, reconcile } from "./reconcile.mjs";

const exportOf = (...lines) => ["invoice_id,currency,amount", ...lines].join("\n");

test("reports the five differences and keeps a matched control", () => {
  const source = exportOf(
    "INV-1,USD,20.00", "INV-2,USD,1.10", "INV-3,EUR,5", "INV-4,USD,12",
    "INV-5,USD,6", "INV-5,USD,6",
  );
  const ledger = exportOf(
    "INV-1,USD,20", "INV-2,USD,1.01", "INV-3,GBP,5", "INV-5,USD,6", "INV-6,USD,50",
  );
  const report = reconcile(source, ledger);
  assert.equal(report.matched, 1);
  assert.deepEqual(report.differences.map(row => row.finding), [
    "amount", "currency", "source-only", "duplicate", "ledger-only",
  ]);
  assert.equal(report.differences[3].sourceDuplicate, true);
});

test("keeps a one-cent difference near the allowed amount limit", () => {
  const report = reconcile(exportOf("A,USD,9999999999.09"), exportOf("A,USD,9999999999.08"));
  assert.equal(report.differences[0].finding, "amount");
  assert.equal(report.differences[0].sourceInvoice.cents, 999999999909n);
});

test("matches signed amounts at different display precision", () => {
  const row = reconcile(exportOf("A,CAD,-0.10"), exportOf("A,CAD,-0.1")).rows[0];
  assert.equal(row.finding, "matched");
  assert.equal(formatAmount(row.sourceInvoice, false), "CAD -0.10");
});

test("accepts BOM, Windows lines, and quoted simple CSV values", () => {
  const data = '\uFEFF"invoice_id","currency","amount"\r\n"A_01","EUR","10.20"\r\n';
  assert.deepEqual(readExport(data, "Source").invoices.get("A_01"), { currency: "EUR", cents: 1020n });
});

test("treats a header-only ledger as empty without dropping source differences", () => {
  assert.equal(reconcile(exportOf("A,USD,1"), exportOf()).differences[0].finding, "source-only");
  assert.equal(reconcile(exportOf(), exportOf()).rows.length, 0);
});

test("reports duplicate ledger rows without comparing either amount", () => {
  const report = reconcile(exportOf("A,GBP,1"), exportOf("A,GBP,1", "A,GBP,99"));
  const row = report.differences[0];
  assert.equal(row.finding, "duplicate");
  assert.equal(formatAmount(row.ledgerInvoice, row.ledgerDuplicate), "Duplicate rows");
});

test("rejects malformed data without echoing values", () => {
  for (const row of ["DO_NOT_REPEAT,USD,1.001", "A,JPY,1", "A,USD,1,3", "=FORMULA,USD,1", "A,USD,1e3"]) {
    assert.throws(() => readExport(exportOf(row), "Source"), error => {
      return error.message.startsWith("Source export, line 2") && !error.message.includes(row);
    });
  }
  assert.throws(() => readExport("currency,invoice_id,amount\nUSD,A,2", "Ledger"), /columns in order/);
});

test("bounds file size and number of rows", () => {
  assert.throws(() => readExport("x".repeat(64001), "Source"), /64 KB/);
  assert.throws(() => readExport(exportOf(...Array(501).fill("A,USD,1")), "Source"), /500/);
});
