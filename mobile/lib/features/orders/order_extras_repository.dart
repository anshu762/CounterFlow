import 'package:dio/dio.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/api_exception.dart';
import '../../core/session_client.dart';
import '../auth/auth_controller.dart';
import 'feedback_models.dart';
import 'invoice_models.dart';
import 'order_page.dart';

/// History, invoice and feedback. Kept apart from OrderApi so that interface stays as it was.
abstract class OrderExtrasApi {
  Future<OrderPage> listOrders({required int limit, required int offset});

  Future<Invoice> getInvoice(String orderId);

  Future<OrderFeedback?> getFeedback(String orderId);

  Future<OrderFeedback> submitFeedback(
    String orderId, {
    required int rating,
    required String category,
    String? comment,
  });
}

class OrderExtrasRepository implements OrderExtrasApi {
  OrderExtrasRepository(this._client);

  final SessionClient _client;

  static String _path(String orderId, [String suffix = '']) =>
      '/orders/${Uri.encodeComponent(orderId)}$suffix';

  @override
  Future<OrderPage> listOrders({required int limit, required int offset}) => _guard(() async {
        final res = await _client.dio.get<Map<String, dynamic>>(
          '/orders',
          queryParameters: {'limit': limit, 'offset': offset},
        );
        final page = OrderPage.tryParse(res.data);
        if (page == null) throw const FormatException('Malformed order list');
        return page;
      });

  @override
  Future<Invoice> getInvoice(String orderId) => _guard(() async {
        final res = await _client.dio.get<Map<String, dynamic>>(_path(orderId, '/invoice'));
        final invoice = Invoice.tryParse(res.data);
        if (invoice == null) throw const FormatException('Malformed invoice');
        return invoice;
      });

  @override
  Future<OrderFeedback?> getFeedback(String orderId) => _guard(() async {
        final res = await _client.dio.get<Map<String, dynamic>>(_path(orderId, '/feedback'));
        final data = res.data;
        if (data == null) throw const FormatException('Empty feedback response');
        final raw = data['feedback'];
        if (raw == null) return null;
        final feedback = OrderFeedback.tryParse(raw);
        if (feedback == null) throw const FormatException('Malformed feedback');
        return feedback;
      });

  @override
  Future<OrderFeedback> submitFeedback(
    String orderId, {
    required int rating,
    required String category,
    String? comment,
  }) =>
      _guard(() async {
        final text = comment?.trim() ?? '';
        final res = await _client.dio.post<Map<String, dynamic>>(
          _path(orderId, '/feedback'),
          data: {
            'rating': rating,
            'category': category,
            if (text.isNotEmpty) 'comment': text,
          },
        );
        final data = res.data;
        final feedback = data == null ? null : OrderFeedback.tryParse(data['feedback']);
        if (feedback == null) throw const FormatException('Malformed feedback');
        return feedback;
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

final orderExtrasApiProvider = Provider<OrderExtrasApi>(
  (ref) => OrderExtrasRepository(ref.watch(sessionClientProvider)),
);
