---
name: pdf-documents
description: Generate quotation and payment receipt PDFs with correct numbering and date format. Use for M4 and M6.
---

# PDF documents

## When to use
Quote PDF (QT- numbers) and payment receipt PDF (RC- numbers).

## Steps (tests first)
1. Keep layout in one template module per document (src/pdf/quotation.template.ts, receipt.template.ts). Data in, PDF buffer out. The library choice is in the spec (PDFKit or a rendered HTML approach); check its current docs first.
2. Numbers (QT-0001, RC-0001) are generated inside the same database transaction that saves the record, from a counter row, so two requests never get the same number.
3. Show dates like May 12th, 2026 in Pakistan time through the one formatDate helper in src/common/format. Money as PKR 12,500.
4. Include the company branding block (name, phone, WhatsApp, address) from config.
5. Endpoint returns application/pdf with a safe file name (QT-0001.pdf). Staff and the owning customer can download; others get 403.
6. Tests: the helper formats the text correctly (unit), the PDF buffer starts with `%PDF`, extracted text contains the number, total and date, role checks pass.

## Do not
- Calculate totals inside the template; use the saved quotation.
- Embed secrets or internal vendor costs in customer documents.

## Checklist before finishing
- Number generation tested under two concurrent requests
- openapi.json exported
