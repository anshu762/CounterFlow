import 'package:share_plus/share_plus.dart';

import 'invoice_models.dart';
import 'invoice_pdf.dart';

/// Builds the PDF and opens the system share sheet. Throws if sharing is not possible.
Future<void> shareInvoicePdf(Invoice invoice) async {
  final bytes = await buildInvoicePdf(invoice);
  final fileName = invoicePdfFileName(invoice);
  await SharePlus.instance.share(
    ShareParams(
      files: [XFile.fromData(bytes, mimeType: 'application/pdf', name: fileName)],
      fileNameOverrides: [fileName],
      subject: 'Invoice ${invoice.billNumber} from ${invoice.cafe.name}',
      text: 'Invoice ${invoice.billNumber} from ${invoice.cafe.name}. '
          'Total ${pdfMoney(invoice.grandTotal)}.',
    ),
  );
}