import 'package:counterflow_app/features/cart/cart_models.dart';
import 'package:counterflow_app/features/orders/checkout_controller.dart';
import 'package:counterflow_app/features/orders/order_models.dart';
import 'package:counterflow_app/features/orders/order_text.dart';
import 'package:flutter_test/flutter_test.dart';

// Amounts are rupees, exactly as the real API sends them.
Map<String, dynamic> sampleJson({String status = 'preparing', String? readyAt}) => {
      'id': 'o1',
      'tokenNo': 12,
      'billNo': 'B-0012',
      'status': status,
      'subtotal': 145,
      'gstTotal': 7.25,
      'grandTotal': 152.25,
      'pricesIncludeGst': false,
      'etaMinutes': 8,
      'estimatedReadyAt': readyAt ?? '2025-01-01T10:30:00.000Z',
      'paymentStatus': 'unpaid',
      'cancelReason': null,
      'cancelledBy': null,
      'placedAt': '2025-01-01T10:20:00.000Z',
      'items': [
        {
          'id': 'l1',
          'itemId': 'i1',
          'variantId': null,
          'name': 'Americano',
          'variantLabel': null,
          'unitPrice': 145,
          'quantity': 1,
          'lineTotal': 145,
          'isVeg': true,
          'note': null,
        },
      ],
    };

void main() {
  test('parses a full order from the API', () {
    final order = Order.tryParse(sampleJson())!;
    expect(order.id, 'o1');
    expect(order.tokenNo, '12');
    expect(order.billNo, 'B-0012');
    expect(order.status, OrderStatus.preparing);
    expect(order.subtotal, 14500);
    expect(order.gstTotal, 725);
    expect(order.grandTotal, 15225);
    expect(order.etaMinutes, 8);
    expect(order.estimatedReadyAt, isNotNull);
    expect(order.isPaid, isFalse);
    expect(order.items.single.name, 'Americano');
    expect(order.items.single.quantity, 1);
    expect(order.items.single.unitPrice, 14500);
    expect(order.items.single.lineTotal, 14500);
  });

  test('rupee amounts from the API become paise (the bill that showed 12.81)', () {
    final order = Order.tryParse({
      'id': 'o2',
      'status': 'placed',
      'subtotal': 1220,
      'gstTotal': 61,
      'grandTotal': 1281,
      'items': [
        {'name': 'Cafe Latte', 'quantity': 1, 'unitPrice': 245, 'lineTotal': 257.25},
        {'name': 'French Kiss', 'quantity': 2, 'unitPrice': 265, 'lineTotal': 556.5},
      ],
    })!;
    expect(order.subtotal, 122000);
    expect(order.gstTotal, 6100);
    expect(order.grandTotal, 128100);
    expect(order.items[0].unitPrice, 24500);
    expect(order.items[0].lineTotal, 25725);
    expect(order.items[1].lineTotal, 55650);
  });

  test('string amounts and float drift do not change the paise', () {
    final order = Order.tryParse({
      'id': 'o3',
      'status': 'placed',
      'subtotal': '257.25',
      'gstTotal': 1.15,
      'grandTotal': 0.29,
      'items': [
        {'name': 'A', 'quantity': 3, 'unitPrice': 1.15},
      ],
    })!;
    expect(order.subtotal, 25725);
    expect(order.gstTotal, 115);
    expect(order.grandTotal, 29);
    // No lineTotal sent: falls back to unit price times quantity.
    expect(order.items.single.lineTotal, 345);
  });

  test('tolerates missing optional fields', () {
    final order = Order.tryParse({'id': 'x', 'status': 'placed'})!;
    expect(order.tokenNo, '-');
    expect(order.billNo, isNull);
    expect(order.grandTotal, 0);
    expect(order.paymentStatus, 'unpaid');
    expect(order.items, isEmpty);
  });

  test('returns null when the id is missing or the data is not a map', () {
    expect(Order.tryParse({'status': 'placed'}), isNull);
    expect(Order.tryParse('nope'), isNull);
    expect(Order.tryParse(null), isNull);
  });

  test('an unknown status is never final', () {
    expect(parseOrderStatus('something-new'), OrderStatus.unknown);
    expect(parseOrderStatus(null), OrderStatus.unknown);
    expect(OrderStatus.unknown.isFinal, isFalse);
  });

  test('final statuses stop polling and only placed can be cancelled', () {
    expect(OrderStatus.completed.isFinal, isTrue);
    expect(OrderStatus.cancelled.isFinal, isTrue);
    expect(OrderStatus.preparing.isFinal, isFalse);
    expect(OrderStatus.placed.customerCanCancel, isTrue);
    expect(OrderStatus.accepted.customerCanCancel, isFalse);
    expect(OrderStatus.ready.customerCanCancel, isFalse);
  });

  test('ETA text is shown only while the order is open', () {
    final now = DateTime.now();
    final soon = now.add(const Duration(minutes: 9, seconds: 30)).toUtc().toIso8601String();
    final late = now.subtract(const Duration(minutes: 1)).toUtc().toIso8601String();

    final open = Order.tryParse(sampleJson(readyAt: soon))!;
    expect(orderEtaText(open, now), contains('about 10 min'));

    final overdue = Order.tryParse(sampleJson(readyAt: late))!;
    expect(orderEtaText(overdue, now), 'Almost ready');

    final ready = Order.tryParse(sampleJson(status: 'ready', readyAt: soon))!;
    expect(orderEtaText(ready, now), isNull);
  });

  test('idempotency keys match the backend rule and differ each time', () {
    final rule = RegExp(r'^[\w.:-]{8,100}$');
    final a = newIdempotencyKey();
    final b = newIdempotencyKey();
    expect(rule.hasMatch(a), isTrue);
    expect(rule.hasMatch(b), isTrue);
    expect(a, isNot(b));
  });

  test('the cart fingerprint changes when the cart changes', () {
    const one = CartLine(
      itemId: 'a',
      name: 'A',
      unitPricePaise: 100,
      isVeg: true,
      quantity: 1,
    );
    final same = cartFingerprint([one]);
    expect(cartFingerprint([one]), same);
    expect(cartFingerprint([one.withQuantity(2)]), isNot(same));
    expect(cartFingerprint([one.withNote('less sugar')]), isNot(same));
    expect(cartFingerprint([one, one.withQuantity(3)]), isNot(same));
  });
}