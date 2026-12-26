import { formatAmount } from "./reconcile.mjs";

const descriptions = {
  duplicate: "Duplicate invoice ID",
  "ledger-only": "Ledger only",
  "source-only": "Source only",
  currency: "Currency differs",
  amount: "Amount differs",
  matched: "Match",
};

function field(value) {
  return '"' + String(value).replaceAll('"', '""') + '"';
}

/** Export every validated result, independent of the on-screen matches filter. */
export function reportCsv(report, fictional) {
  const rows = [["data_source", "invoice_id", "finding", "source", "ledger"]];
  for (const row of report.rows) {
    rows.push([
      fictional ? "fictional" : "user-input",
      row.id,
      descriptions[row.finding],
      formatAmount(row.sourceInvoice, row.sourceDuplicate),
      formatAmount(row.ledgerInvoice, row.ledgerDuplicate),
    ]);
  }
  return rows.map(row => row.map(field).join(",")).join("\r\n") + "\r\n";
}
