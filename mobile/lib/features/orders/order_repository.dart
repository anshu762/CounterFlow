import 'package:dio/dio.dart';

import '../../core/api_exception.dart';
import '../../core/session_client.dart';
import '../cart/cart_models.dart';
import 'order_models.dart';

abstract class OrderApi {
  Future<PlacedOrder> placeOrder({
    required String idempotencyKey,
    required List<CartLine> lines,
  });

  Future<Order> getOrder(String id);

  Future<Order> cancelOrder(String id);
}

class OrderRepository implements OrderApi {
  OrderRepository(this._client);

  final SessionClient _client;

  static Order? _parse(Object? data) {
    if (data is! Map) return null;
    return Order.tryParse(data['order'] ?? data);
  }

  @override
  Future<PlacedOrder> placeOrder({
    required String idempotencyKey,
    required List<CartLine> lines,
  }) =>
      _guard(() async {
        // No prices are sent: the server always prices from its own menu.
        final res = await _client.dio.post<Map<String, dynamic>>(
          '/orders',
          data: {
            'idempotencyKey': idempotencyKey,
            'items': [
              for (final l in lines)
                {
                  'itemId': l.itemId,
                  if (l.variantId != null) 'variantId': l.variantId,
                  'quantity': l.quantity,
                  if (l.note != null) 'note': l.note,
                },
            ],
          },
        );
        final data = res.data;
        final order = _parse(data);
        if (data == null || order == null) {
          throw const FormatException('Malformed order response');
        }
        return PlacedOrder(order, replayed: data['replayed'] == true);
      });

  @override
  Future<Order> getOrder(String id) => _guard(() async {
        final res = await _client.dio
            .get<Map<String, dynamic>>('/orders/${Uri.encodeComponent(id)}');
        final order = _parse(res.data);
        if (order == null) throw const FormatException('Malformed order response');
        return order;
      });

  @override
  Future<Order> cancelOrder(String id) => _guard(() async {
        final path = '/orders/${Uri.encodeComponent(id)}';
        final res = await _client.dio
            .post<Map<String, dynamic>>('$path/cancel', data: <String, dynamic>{});
        final parsed = _parse(res.data);
        if (parsed != null) return parsed;
        // The cancel worked but the reply had another shape: read the order again.
        final fresh = await _client.dio.get<Map<String, dynamic>>(path);
        final order = _parse(fresh.data);
        if (order == null) throw const FormatException('Malformed order response');
        return order;
      });

  Future<T> _guard<T>(Future<T> Function() run) async {
    try {
      return await run();
    } on DioException catch (e) {
      throw ApiException.fromDio(e);
    } on FormatException {
      throw const ApiException(
        message: 'The server sent an unexpected response. Please try again.',
      );
    } on TypeError {
      throw const ApiException(
        message: 'The server sent an unexpected response. Please try again.',
      );
    }
  }
}