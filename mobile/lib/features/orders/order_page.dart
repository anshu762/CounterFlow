import '../../core/json_read.dart';
import 'order_models.dart';

/// One page of the customer's order history.
class OrderPage {
  const OrderPage({required this.orders, required this.rawCount, required this.hasMore});

  final List<Order> orders;

  /// Rows the server sent, including any this app could not read. Used for the next offset.
  final int rawCount;
  final bool hasMore;

  static OrderPage? tryParse(Object? raw) {
    final map = readMap(raw);
    if (map == null) return null;
    final rows = map['orders'];
    if (rows is! List) return null;
    final orders = <Order>[];
    for (final row in rows) {
      final order = Order.tryParse(row);
      if (order != null) orders.add(order);
    }
    return OrderPage(
      orders: List.unmodifiable(orders),
      rawCount: rows.length,
      hasMore: map['hasMore'] == true,
    );
  }
}