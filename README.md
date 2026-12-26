# Invoice Reconciliation

[![CI on main](https://github.com/dkupratis-debug/invoice-reconciliation/actions/workflows/ci.yml/badge.svg?branch=main&event=push)](https://github.com/dkupratis-debug/invoice-reconciliation/actions/workflows/ci.yml?query=branch%3Amain+event%3Apush) [![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)

A small browser tool for comparing invoice IDs, currencies, and amounts across two exports. It surfaces duplicates and missing invoices before a support team reconciles the ledger. The bundled example is fictional.

![Animated demo of the fictional example in the browser. Five of seven invoice IDs need review, including a 27-cent difference, a currency mismatch, and a duplicate source invoice. Checking Include matches shows the two matching invoices.](docs/invoice-reconciliation-demo.gif)

## Try it

Open the [live demo](https://dkupratis-debug.github.io/invoice-reconciliation/) to try the fictional example. Paste two CSV exports to run another comparison in your browser.

For a local copy, run `python -m http.server 8768 --bind 127.0.0.1` from this folder and open `http://127.0.0.1:8768/`.

The example compares seven distinct invoice IDs. Two match. Five need review, including a 27-cent ledger discrepancy, a currency mismatch, and one duplicate source invoice. **Include matches** shows the matched controls. **Clear exports** empties the inputs and removes their results from the page.

[Follow Dave on GitHub](https://github.com/dkupratis-debug) for small tools that catch spreadsheet mistakes.

## CSV format

```csv
invoice_id,currency,amount
INV-100,USD,1250.00
INV-101,USD,89.03
```

Use those three headers in that order. Supported currencies are USD, CAD, EUR, and GBP. Amounts take up to ten whole digits and two fractional digits. IDs are case-sensitive, start with an ASCII letter or digit, and contain at most 64 ASCII letters, digits, underscores, or hyphens. Simple quoted fields and Windows line endings are supported. Fields containing commas or embedded newlines are outside the format. A header-only export is valid.

## Download a comparison

**Download all results CSV** saves every compared invoice ID, including matches even when the on-screen filter hides them. It includes the finding and displayed source/ledger amounts, preserving exact cents. Duplicate IDs remain marked **Duplicate rows**; no repeated amount is selected as authoritative. The `data_source` column marks the bundled example as `fictional` and other input as `user-input`.

The file is generated locally. Editing or silently restoring either input invalidates the saved comparison before filtering or downloading. Compare again to generate a current report. CSV has no column types: when opening it in a spreadsheet, import invoice IDs as text to retain leading zeros.

## Design

- Amounts convert to integer cents before comparison. An equal numeric amount with a different currency still needs review.
- Duplicate IDs get their own finding. A repeated amount is never picked as the authoritative value.
- The page processes both exports in memory using local JavaScript. It sends no invoice data anywhere and clears stale results after editing.
- Each file is limited to 500 rows and 64 KB. Validation errors identify the affected export, and errors in a row identify its line.

## Verify

Run `node --test` from this folder with Node.js 22 or newer. The tests cover exact money comparison, reconciliation findings, rejected input, and clearing exports and results.

## License

[MIT](LICENSE)
