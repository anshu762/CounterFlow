import 'package:counterflow_app/features/orders/invoice_models.dart';
import 'package:counterflow_app/features/orders/invoice_pdf.dart';
import 'package:flutter_test/flutter_test.dart';

import 'support/sample_invoice.dart';

void main() {
  test('the PDF prints Rs. instead of the rupee sign', () {
    expect(pdfMoney(131250), 'Rs. 1,312.50');
    expect(pdfMoney(14500), 'Rs. 145');
    expect(pdfMoney(0), 'Rs. 0');
  });

  test('the file name is safe and keeps the bill number', () {
    final invoice = Invoice.tryParse(sampleInvoiceJson())!;
    expect(invoicePdfFileName(invoice), 'invoice-BHK-193.pdf');
    final odd = Invoice.tryParse({
      'invoice': {
        'cafe': {'name': 'X'},
        'bill': {'billNumber': 'A/B 1'},
      },
    })!;
    expect(invoicePdfFileName(odd), 'invoice-A-B-1.pdf');
    final none = Invoice.tryParse({
      'invoice': {
        'cafe': {'name': 'X'},
      },
    })!;
    expect(invoicePdfFileName(none), 'invoice.pdf');
  });

  test('builds a real PDF document', () async {
    final invoice = Invoice.tryParse(sampleInvoiceJson())!;
    final bytes = await buildInvoicePdf(invoice);
    expect(bytes.length, greaterThan(500));
    expect(String.fromCharCodes(bytes.take(5)), '%PDF-');
  });

  test('text outside Latin-1 does not break the PDF', () async {
    final invoice = Invoice.tryParse(
      sampleInvoiceJson(firstItemName: 'Caf\u00e9 \u0915\u0949\u092b\u0940'),
    )!;
    final bytes = await buildInvoicePdf(invoice);
    expect(String.fromCharCodes(bytes.take(5)), '%PDF-');
  });
}