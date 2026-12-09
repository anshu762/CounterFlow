import 'package:counterflow_app/features/orders/invoice_models.dart';
import 'package:flutter_test/flutter_test.dart';

import 'support/sample_invoice.dart';

void main() {
  test('parses the invoice and converts rupees to paise', () {
    final invoice = Invoice.tryParse(sampleInvoiceJson())!;
    expect(invoice.cafe.name, 'Brick House Kitchen');
    expect(invoice.cafe.addressLine, 'Main Road, Amritsar City, Punjab');
    expect(invoice.billNumber, 'BHK-193');
    expect(invoice.tokenNo, '12');
    expect(invoice.isPaid, isTrue);
    expect(invoice.placedAt, isNotNull);
    expect(invoice.lines.length, 2);
    expect(invoice.lines[0].variantLabel, 'Regular');
    expect(invoice.lines[0].note, 'Less sugar');
    expect(invoice.lines[0].unitPrice, 24500);
    expect(invoice.lines[0].lineTotal, 25725);
    expect(invoice.lines[1].quantity, 2);
    expect(invoice.lines[1].lineTotal, 55650);
    expect(invoice.subtotal, 77500);
    expect(invoice.gstTotal, 3875);
    expect(invoice.grandTotal, 81375);
    expect(invoice.pricesIncludeGst, isFalse);
  });

  test('reads the GST split and formats percentages', () {
    final invoice = Invoice.tryParse(sampleInvoiceJson())!;
    final row = invoice.gstRows.single;
    expect(row.gstPercent, 5);
    expect(row.taxable, 77500);
    expect(row.cgst, 1937);
    expect(row.sgst, 1938);
    expect(row.cgst + row.sgst, row.totalGst);
    expect(formatPercent(5), '5');
    expect(formatPercent(2.5), '2.5');
    expect(formatPercent(12.0), '12');
  });

  test('tolerates missing sections', () {
    final invoice = Invoice.tryParse({
      'invoice': {
        'cafe': {'name': 'X'},
        'items': [],
        'totals': {},
      },
    })!;
    expect(invoice.billNumber, '-');
    expect(invoice.tokenNo, '-');
    expect(invoice.isPaid, isFalse);
    expect(invoice.grandTotal, 0);
    expect(invoice.lines, isEmpty);
    expect(invoice.gstRows, isEmpty);
    expect(invoice.cafe.addressLine, '');
  });

  test('returns null when there is no cafe or the body is not a map', () {
    expect(Invoice.tryParse({}), isNull);
    expect(Invoice.tryParse('nope'), isNull);
    expect(Invoice.tryParse(null), isNull);
    expect(
      Invoice.tryParse({
        'invoice': {'items': []},
      }),
      isNull,
    );
  });
}