import 'package:counterflow_app/features/orders/order_page.dart';
import 'package:flutter_test/flutter_test.dart';

Map<String, dynamic> orderJson(String id, {num total = 152.25}) => {
      'id': id,
      'tokenNo': 7,
      'status': 'completed',
      'subtotal': 145,
      'gstTotal': 7.25,
      'grandTotal': total,
      'items': [
        {'name': 'Americano', 'quantity': 1, 'unitPrice': 145, 'lineTotal': 152.25},
      ],
    };

void main() {
  test('parses a page, converts rupees to paise and tracks paging', () {
    final page = OrderPage.tryParse({
      'orders': [orderJson('a'), orderJson('b', total: 300)],
      'limit': 20,
      'offset': 0,
      'hasMore': true,
    })!;
    expect(page.orders.map((o) => o.id), ['a', 'b']);
    expect(page.orders[0].grandTotal, 15225);
    expect(page.orders[1].grandTotal, 30000);
    expect(page.rawCount, 2);
    expect(page.hasMore, isTrue);
  });

  test('rows that cannot be read are skipped but still counted for paging', () {
    final page = OrderPage.tryParse({
      'orders': [
        orderJson('a'),
        'junk',
        {'status': 'placed'},
      ],
      'hasMore': false,
    })!;
    expect(page.orders.length, 1);
    expect(page.rawCount, 3);
    expect(page.hasMore, isFalse);
  });

  test('returns null for a body without an orders list', () {
    expect(OrderPage.tryParse({'nope': 1}), isNull);
    expect(OrderPage.tryParse('x'), isNull);
    expect(OrderPage.tryParse({'orders': 'x'}), isNull);
  });
}