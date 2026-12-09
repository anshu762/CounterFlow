import '../../core/json_read.dart';

/// 5 -> "5", 2.5 -> "2.5"
String formatPercent(num value) => value == value.roundToDouble() ? '${value.round()}' : '$value';

class InvoiceCafe {
  const InvoiceCafe({
    required this.name,
    this.phone,
    this.email,
    this.address,
    this.city,
    this.state,
    this.gstin,
  });

  final String name;
  final String? phone;
  final String? email;
  final String? address;
  final String? city;
  final String? state;
  final String? gstin;

  /// "Address, City, State" without the empty parts.
  String get addressLine => [address, city, state].whereType<String>().join(', ');
}

class InvoiceLine {
  const InvoiceLine({
    required this.name,
    this.variantLabel,
    required this.quantity,
    required this.unitPrice,
    required this.gstPercent,
    required this.lineSubtotal,
    required this.lineGst,
    required this.lineTotal,
    this.note,
  });

  final String name;
  final String? variantLabel;
  final int quantity;

  /// Paise.
  final int unitPrice;
  final num gstPercent;

  /// Paise.
  final int lineSubtotal;

  /// Paise.
  final int lineGst;

  /// Paise.
  final int lineTotal;
  final String? note;

  static InvoiceLine? tryParse(Object? raw) {
    final map = readMap(raw);
    if (map == null) return null;
    final name = readString(map['name']);
    final quantity = readInt(map['quantity']);
    if (name == null || quantity == null || quantity < 1) return null;
    final unit = readPaise(map['unitPrice']) ?? 0;
    final subtotal = readPaise(map['lineSubtotal']) ?? unit * quantity;
    final gst = readPaise(map['lineGst']) ?? 0;
    return InvoiceLine(
      name: name,
      variantLabel: readString(map['variantLabel']),
      quantity: quantity,
      unitPrice: unit,
      gstPercent: readNum(map['gstPercent']) ?? 0,
      lineSubtotal: subtotal,
      lineGst: gst,
      lineTotal: readPaise(map['lineTotal']) ?? subtotal + gst,
      note: readString(map['note']),
    );
  }
}

/// GST for one rate, split into CGST and SGST by the server. All amounts are paise.
class InvoiceGstRow {
  const InvoiceGstRow({
    required this.gstPercent,
    required this.taxable,
    required this.cgst,
    required this.sgst,
    required this.totalGst,
  });

  final num gstPercent;
  final int taxable;
  final int cgst;
  final int sgst;
  final int totalGst;

  static InvoiceGstRow? tryParse(Object? raw) {
    final map = readMap(raw);
    if (map == null) return null;
    return InvoiceGstRow(
      gstPercent: readNum(map['gstPercent']) ?? 0,
      taxable: readPaise(map['taxableAmount']) ?? 0,
      cgst: readPaise(map['cgst']) ?? 0,
      sgst: readPaise(map['sgst']) ?? 0,
      totalGst: readPaise(map['totalGst']) ?? 0,
    );
  }
}

class Invoice {
  const Invoice({
    required this.cafe,
    required this.billNumber,
    this.businessDate,
    this.placedAt,
    required this.tokenNo,
    required this.status,
    required this.paymentStatus,
    this.paidAt,
    required this.lines,
    required this.subtotal,
    required this.gstTotal,
    required this.grandTotal,
    required this.pricesIncludeGst,
    required this.gstRows,
  });

  final InvoiceCafe cafe;
  final String billNumber;
  final String? businessDate;
  final DateTime? placedAt;
  final String tokenNo;
  final String status;
  final String paymentStatus;
  final DateTime? paidAt;
  final List<InvoiceLine> lines;

  /// Paise.
  final int subtotal;

  /// Paise.
  final int gstTotal;

  /// Paise.
  final int grandTotal;
  final bool pricesIncludeGst;
  final List<InvoiceGstRow> gstRows;

  bool get isPaid => paymentStatus == 'paid';

  /// Accepts `{invoice: {...}}` or the bare invoice object.
  static Invoice? tryParse(Object? raw) {
    final root = readMap(raw);
    if (root == null) return null;
    final map = readMap(root['invoice']) ?? root;

    final cafeMap = readMap(map['cafe']);
    final cafeName = readString(cafeMap?['name']);
    if (cafeMap == null || cafeName == null) return null;

    final bill = readMap(map['bill']) ?? const <String, dynamic>{};
    final order = readMap(map['order']) ?? const <String, dynamic>{};
    final totals = readMap(map['totals']) ?? const <String, dynamic>{};

    final lines = <InvoiceLine>[];
    final rawLines = map['items'];
    if (rawLines is List) {
      for (final e in rawLines) {
        final line = InvoiceLine.tryParse(e);
        if (line != null) lines.add(line);
      }
    }

    final rows = <InvoiceGstRow>[];
    final rawRows = map['gstSummary'];
    if (rawRows is List) {
      for (final e in rawRows) {
        final row = InvoiceGstRow.tryParse(e);
        if (row != null) rows.add(row);
      }
    }

    return Invoice(
      cafe: InvoiceCafe(
        name: cafeName,
        phone: readString(cafeMap['phone']),
        email: readString(cafeMap['email']),
        address: readString(cafeMap['address']),
        city: readString(cafeMap['city']),
        state: readString(cafeMap['state']),
        gstin: readString(cafeMap['gstin']),
      ),
      billNumber: readString(bill['billNumber']) ?? readString(bill['billNo']) ?? '-',
      businessDate: readString(bill['businessDate']),
      placedAt: readDate(bill['placedAt']),
      tokenNo: readString(order['tokenNo']) ?? '-',
      status: readString(order['status']) ?? 'unknown',
      paymentStatus: readString(order['paymentStatus']) ?? 'unpaid',
      paidAt: readDate(order['paidAt']),
      lines: List.unmodifiable(lines),
      subtotal: readPaise(totals['subtotal']) ?? 0,
      gstTotal: readPaise(totals['gstTotal']) ?? 0,
      grandTotal: readPaise(totals['grandTotal']) ?? 0,
      pricesIncludeGst: totals['pricesIncludeGst'] == true,
      gstRows: List.unmodifiable(rows),
    );
  }
}