// Order amounts from the API are rupees (JSON numbers such as 257.25).
// They are converted to integer paise here, the same unit as formatRupees and the cart.
Map<String, dynamic>? _asMap(Object? v) =>
    v is Map ? Map<String, dynamic>.from(v) : null;

String? _str(Object? v) {
  if (v == null) return null;
  final s = '$v'.trim();
  return s.isEmpty ? null : s;
}

num? _num(Object? v) {
  num? n;
  if (v is num) {
    n = v;
  } else if (v is String) {
    n = num.tryParse(v.trim());
  }
  if (n == null || !n.isFinite) return null;
  return n;
}

/// Whole numbers such as quantity and ETA minutes.
int? _int(Object? v) => _num(v)?.round();

/// Rupee amounts from the API to integer paise.
int? _paise(Object? v) {
  final n = _num(v);
  if (n == null) return null;
  return (n * 100).round();
}

DateTime? _date(Object? v) => v is String ? DateTime.tryParse(v)?.toLocal() : null;

enum OrderStatus { placed, accepted, preparing, ready, completed, cancelled, unknown }

OrderStatus parseOrderStatus(Object? value) {
  if (value is! String) return OrderStatus.unknown;
  for (final s in OrderStatus.values) {
    if (s.name == value) return s;
  }
  return OrderStatus.unknown;
}

extension OrderStatusX on OrderStatus {
  /// No more changes will happen, so polling can stop.
  bool get isFinal => this == OrderStatus.completed || this == OrderStatus.cancelled;

  /// A customer may cancel only while the order is still "placed".
  bool get customerCanCancel => this == OrderStatus.placed;
}

class OrderLine {
  const OrderLine({
    required this.name,
    this.variantLabel,
    required this.quantity,
    required this.unitPrice,
    required this.lineTotal,
    this.note,
    required this.isVeg,
  });

  final String name;
  final String? variantLabel;
  final int quantity;

  /// Paise.
  final int unitPrice;

  /// Paise.
  final int lineTotal;
  final String? note;
  final bool isVeg;

  static OrderLine? tryParse(Object? raw) {
    final map = _asMap(raw);
    if (map == null) return null;
    final name = _str(map['name']);
    final quantity = _int(map['quantity']);
    if (name == null || quantity == null || quantity < 1) return null;
    final unit = _paise(map['unitPrice']) ?? 0;
    return OrderLine(
      name: name,
      variantLabel: _str(map['variantLabel']),
      quantity: quantity,
      unitPrice: unit,
      lineTotal: _paise(map['lineTotal']) ?? unit * quantity,
      note: _str(map['note']),
      isVeg: map['isVeg'] == true,
    );
  }
}

class Order {
  const Order({
    required this.id,
    required this.tokenNo,
    this.billNo,
    required this.status,
    required this.subtotal,
    required this.gstTotal,
    required this.grandTotal,
    required this.pricesIncludeGst,
    this.etaMinutes,
    this.estimatedReadyAt,
    required this.paymentStatus,
    this.cancelReason,
    this.cancelledBy,
    this.placedAt,
    required this.items,
  });

  final String id;
  final String tokenNo;
  final String? billNo;
  final OrderStatus status;

  /// Paise.
  final int subtotal;

  /// Paise.
  final int gstTotal;

  /// Paise.
  final int grandTotal;
  final bool pricesIncludeGst;
  final int? etaMinutes;
  final DateTime? estimatedReadyAt;
  final String paymentStatus;
  final String? cancelReason;
  final String? cancelledBy;
  final DateTime? placedAt;
  final List<OrderLine> items;

  bool get isPaid => paymentStatus == 'paid';

  static Order? tryParse(Object? raw) {
    final map = _asMap(raw);
    if (map == null) return null;
    final id = _str(map['id']);
    if (id == null) return null;

    final lines = <OrderLine>[];
    final rawItems = map['items'];
    if (rawItems is List) {
      for (final e in rawItems) {
        final line = OrderLine.tryParse(e);
        if (line != null) lines.add(line);
      }
    }

    return Order(
      id: id,
      tokenNo: _str(map['tokenNo']) ?? '-',
      billNo: _str(map['billNo']),
      status: parseOrderStatus(map['status']),
      subtotal: _paise(map['subtotal']) ?? 0,
      gstTotal: _paise(map['gstTotal']) ?? 0,
      grandTotal: _paise(map['grandTotal']) ?? 0,
      pricesIncludeGst: map['pricesIncludeGst'] == true,
      etaMinutes: _int(map['etaMinutes']),
      estimatedReadyAt: _date(map['estimatedReadyAt']),
      paymentStatus: _str(map['paymentStatus']) ?? 'unpaid',
      cancelReason: _str(map['cancelReason']),
      cancelledBy: _str(map['cancelledBy']),
      placedAt: _date(map['placedAt']),
      items: List.unmodifiable(lines),
    );
  }
}

class PlacedOrder {
  const PlacedOrder(this.order, {required this.replayed});

  final Order order;

  /// True when the server recognised the idempotency key and returned the earlier order.
  final bool replayed;
}