import 'dart:typed_data';

import 'package:pdf/pdf.dart';
import 'package:pdf/widgets.dart' as pw;

import '../../core/date_text.dart';
import '../../core/money.dart';
import 'invoice_models.dart';

/// The built-in PDF fonts have no rupee sign, so the PDF prints "Rs. ".
String pdfMoney(int paise) => formatRupees(paise).replaceFirst(rupeeSign, 'Rs. ');

/// The built-in fonts only cover Latin-1. Anything else becomes "?" instead of a blank box.
String _latin(String text) {
  final out = StringBuffer();
  for (final rune in text.runes) {
    out.writeCharCode(rune <= 0xFF ? rune : 0x3F);
  }
  return out.toString();
}

String invoicePdfFileName(Invoice invoice) {
  final safe = invoice.billNumber
      .replaceAll(RegExp(r'[^A-Za-z0-9_-]+'), '-')
      .replaceAll(RegExp(r'^-+|-+$'), '');
  return safe.isEmpty ? 'invoice.pdf' : 'invoice-$safe.pdf';
}

Future<Uint8List> buildInvoicePdf(Invoice invoice) {
  final doc = pw.Document(
    title: _latin('Invoice ${invoice.billNumber}'),
    author: _latin(invoice.cafe.name),
  );

  final muted = pw.TextStyle(fontSize: 9, color: PdfColors.grey700);
  final body = pw.TextStyle(fontSize: 10);
  final bold = pw.TextStyle(fontSize: 10, fontWeight: pw.FontWeight.bold);

  pw.Widget text(String value, {pw.TextStyle? style, pw.TextAlign? align}) =>
      pw.Text(_latin(value), style: style ?? body, textAlign: align);

  pw.Widget pair(String label, String value, {pw.TextStyle? style}) => pw.Padding(
        padding: const pw.EdgeInsets.symmetric(vertical: 1.5),
        child: pw.Row(
          mainAxisAlignment: pw.MainAxisAlignment.spaceBetween,
          children: [text(label, style: style), text(value, style: style)],
        ),
      );

  final placed = invoice.placedAt;
  final when = placed != null ? formatDateTimeText(placed) : (invoice.businessDate ?? '-');

  final itemRows = <pw.Widget>[
    for (final l in invoice.lines)
      pw.Padding(
        padding: const pw.EdgeInsets.symmetric(vertical: 3),
        child: pw.Row(
          crossAxisAlignment: pw.CrossAxisAlignment.start,
          children: [
            pw.Expanded(
              child: pw.Column(
                crossAxisAlignment: pw.CrossAxisAlignment.start,
                children: [
                  text(
                    '${l.quantity} x ${l.name}'
                    '${l.variantLabel == null ? '' : ' (${l.variantLabel})'}',
                  ),
                  text(
                    '${pdfMoney(l.unitPrice)} each, GST ${formatPercent(l.gstPercent)}%',
                    style: muted,
                  ),
                  if (l.note != null) text('Note: ${l.note}', style: muted),
                ],
              ),
            ),
            pw.SizedBox(width: 10),
            text(pdfMoney(l.lineTotal)),
          ],
        ),
      ),
  ];

  doc.addPage(
    pw.MultiPage(
      pageFormat: PdfPageFormat.a5,
      margin: const pw.EdgeInsets.all(28),
      build: (context) => [
        pw.Center(
          child: pw.Text(
            _latin(invoice.cafe.name),
            style: pw.TextStyle(fontSize: 16, fontWeight: pw.FontWeight.bold),
          ),
        ),
        if (invoice.cafe.addressLine.isNotEmpty)
          pw.Center(
            child: text(invoice.cafe.addressLine, style: muted, align: pw.TextAlign.center),
          ),
        if (invoice.cafe.phone != null)
          pw.Center(child: text('Phone: ${invoice.cafe.phone}', style: muted)),
        if (invoice.cafe.gstin != null)
          pw.Center(child: text('GSTIN: ${invoice.cafe.gstin}', style: muted)),
        pw.SizedBox(height: 10),
        pw.Center(child: text('TAX INVOICE', style: bold)),
        pw.Divider(thickness: 0.5, color: PdfColors.grey500),
        pair('Bill no.', invoice.billNumber),
        pair('Date', when),
        pair('Token', '#${invoice.tokenNo}'),
        pair('Payment', invoice.isPaid ? 'Paid' : 'Pay at the counter'),
        pw.Divider(thickness: 0.5, color: PdfColors.grey500),
        ...itemRows,
        pw.Divider(thickness: 0.5, color: PdfColors.grey500),
        if (invoice.gstRows.isNotEmpty) ...[
          text('GST summary', style: bold),
          pw.SizedBox(height: 2),
          for (final g in invoice.gstRows) ...[
            pair(
              'Taxable value @ ${formatPercent(g.gstPercent)}%',
              pdfMoney(g.taxable),
              style: muted,
            ),
            pair('CGST ${formatPercent(g.gstPercent / 2)}%', pdfMoney(g.cgst), style: muted),
            pair('SGST ${formatPercent(g.gstPercent / 2)}%', pdfMoney(g.sgst), style: muted),
          ],
          pw.Divider(thickness: 0.5, color: PdfColors.grey500),
        ],
        pair('Subtotal', pdfMoney(invoice.subtotal)),
        pair('GST', pdfMoney(invoice.gstTotal)),
        pw.SizedBox(height: 4),
        pair(
          'Total',
          pdfMoney(invoice.grandTotal),
          style: pw.TextStyle(fontSize: 12, fontWeight: pw.FontWeight.bold),
        ),
        pw.SizedBox(height: 16),
        pw.Center(child: text('Thank you for visiting!', style: muted)),
      ],
    ),
  );

  return doc.save();
}