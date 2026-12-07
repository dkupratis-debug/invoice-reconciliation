const HEADER = "invoice_id,currency,amount";
const CURRENCIES = new Set(["USD", "CAD", "EUR", "GBP"]);
const MAX_BYTES = 64_000;
const MAX_ROWS = 500;
const INRANGE_AMOUNT = /^-?\d{1,10}(?:\.\d{1,2})?$/;
const INVOICE_ID = /^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/;
const WHOLE_UNITS = new Intl.NumberFormat("en-US");

function cleanField(field) {
  const trimmed = field.trim();
  return trimmed.startsWith('"') && trimmed.endsWith('"')
    ? trimmed.slice(1, -1)
    : trimmed;
}

function amountInCents(amount) {
  const negative = amount.startsWith("-");
  const [units, fractional = ""] = (negative ? amount.slice(1) : amount).split(".");
  const cents = BigInt(units) * 100n + BigInt(fractional.padEnd(2, "0"));
  return negative ? -cents : cents;
}

export function readExport(text, label) {
  if (text.length > MAX_BYTES || new TextEncoder().encode(text).length > MAX_BYTES) {
    throw new Error(`${label} export must be 64 KB or smaller.`);
  }
  const lines = text.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n").trimEnd().split("\n");
  if (lines[0].split(",").map(cleanField).join(",") !== HEADER) {
    throw new Error(`${label} export needs these columns in order: ${HEADER}.`);
  }
  const rows = lines.slice(1);
  if (rows.length > MAX_ROWS) {
    throw new Error(`${label} export must have ${MAX_ROWS} invoice rows or fewer.`);
  }

  const invoices = new Map();
  const duplicates = new Set();
  for (const [index, row] of rows.entries()) {
    const fields = row.split(",").map(cleanField);
    const [id, currency, amount] = fields;
    if (
      fields.length !== 3 ||
      !INVOICE_ID.test(id) ||
      !CURRENCIES.has(currency) ||
      !INRANGE_AMOUNT.test(amount)
    ) {
      throw new Error(`${label} export, line ${index + 2}: check the invoice ID, currency, and amount.`);
    }
    if (invoices.has(id)) {
      duplicates.add(id);
    }
    invoices.set(id, { currency, cents: amountInCents(amount) });
  }
  return { invoices, duplicates };
}

function findingFor(source, ledger, sourceDuplicate, ledgerDuplicate) {
  if (sourceDuplicate || ledgerDuplicate) return "duplicate";
  if (!source) return "ledger-only";
  if (!ledger) return "source-only";
  if (source.currency !== ledger.currency) return "currency";
  if (source.cents !== ledger.cents) return "amount";
  return "matched";
}

export function reconcile(sourceText, ledgerText) {
  const source = readExport(sourceText, "Source");
  const ledger = readExport(ledgerText, "Ledger");
  const ids = [...new Set([...source.invoices.keys(), ...ledger.invoices.keys()])].sort();
  const rows = ids.map((id) => {
    const sourceDuplicate = source.duplicates.has(id);
    const ledgerDuplicate = ledger.duplicates.has(id);
    const sourceInvoice = source.invoices.get(id);
    const ledgerInvoice = ledger.invoices.get(id);
    const finding = findingFor(sourceInvoice, ledgerInvoice, sourceDuplicate, ledgerDuplicate);
    return { id, sourceInvoice, ledgerInvoice, sourceDuplicate, ledgerDuplicate, finding };
  });
  const differences = rows.filter(row => row.finding !== "matched");
  return { rows, differences, matched: rows.length - differences.length };
}

export function formatAmount(invoice, duplicate) {
  if (duplicate) return "Duplicate rows";
  if (!invoice) return "—";
  const { currency, cents } = invoice;
  const sign = cents < 0n ? "-" : "";
  const absolute = cents < 0n ? -cents : cents;
  return `${currency} ${sign}${WHOLE_UNITS.format(absolute / 100n)}.${String(absolute % 100n).padStart(2, "0")}`;
}
