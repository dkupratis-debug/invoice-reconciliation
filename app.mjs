import { formatAmount, reconcile } from "./reconcile.mjs";

const $ = id => document.getElementById(id);
const descriptions = {
  duplicate: "Duplicate invoice ID",
  "ledger-only": "Ledger only",
  "source-only": "Source only",
  currency: "Currency differs",
  amount: "Amount differs",
  matched: "Match",
};
const sourceExample = `invoice_id,currency,amount
INV-100,USD,1250.00
INV-101,USD,89.03
INV-102,EUR,410.00
INV-103,USD,240.00
INV-104,GBP,105.24
INV-105,USD,450.00
INV-105,USD,450.00
`;
const ledgerExample = `invoice_id,currency,amount
INV-100,USD,1250.00
INV-101,USD,89.30
INV-102,USD,410.00
INV-104,GBP,105.24
INV-105,USD,450.00
INV-106,USD,70.00
`;
let report;
let fictionalExample = false;

function render() {
  const rows = $("show-matches").checked ? report.rows : report.differences;
  $("checked").textContent = report.rows.length;
  $("matched").textContent = report.matched;
  $("different").textContent = report.differences.length;
  const fragment = document.createDocumentFragment();
  for (const row of rows) {
    const tr = document.createElement("tr");
    tr.className = row.finding;
    const id = document.createElement("th");
    id.scope = "row";
    id.textContent = row.id;
    tr.append(id);
    const cells = [
      descriptions[row.finding],
      formatAmount(row.sourceInvoice, row.sourceDuplicate),
      formatAmount(row.ledgerInvoice, row.ledgerDuplicate),
    ];
    for (const value of cells) {
      const td = document.createElement("td");
      td.textContent = value;
      tr.append(td);
    }
    fragment.append(tr);
  }
  $("rows").replaceChildren(fragment);
  $("report").hidden = false;
  const context = fictionalExample ? "Fictional example. " : "";
  if (report.rows.length === 0) {
    $("status").textContent = `${context}Neither export contains invoice rows.`;
  } else if (report.differences.length === 0) {
    $("status").textContent = `${context}The exports agree on every invoice.`;
  } else {
    $("status").textContent = `${context}Showing ${rows.length} of ${report.rows.length} invoice IDs.`;
  }
}

function clearReport() {
  report = undefined;
  $("report").hidden = true;
  $("rows").replaceChildren();
  $("checked").textContent = "";
  $("matched").textContent = "";
  $("different").textContent = "";
}

function clearError() {
  $("input-error").hidden = true;
  $("input-error").textContent = "";
}

function compare() {
  clearError();
  try {
    report = reconcile($("source").value, $("ledger").value);
    render();
  } catch (error) {
    clearReport();
    $("status").textContent = "Resolve the export error to see a comparison.";
    $("input-error").textContent = error.message;
    $("input-error").hidden = false;
  }
}

$("exports").addEventListener("submit", event => {
  event.preventDefault();
  compare();
});
$("exports").addEventListener("input", () => {
  fictionalExample = false;
  clearReport();
  clearError();
  $("status").textContent = "Exports edited. Compare again to refresh the results.";
});
$("show-matches").addEventListener("change", () => {
  if (report) render();
});

$("clear-exports").addEventListener("click", () => {
  $("source").value = "";
  $("ledger").value = "";
  $("show-matches").checked = false;
  fictionalExample = false;
  clearReport();
  clearError();
  $("status").textContent = "Exports cleared. Add two exports to begin.";
  $("source").focus();
});

function loadExample() {
  $("source").value = sourceExample;
  $("ledger").value = ledgerExample;
  $("show-matches").checked = false;
  fictionalExample = true;
  compare();
}

$("load-example").addEventListener("click", loadExample);
loadExample();
