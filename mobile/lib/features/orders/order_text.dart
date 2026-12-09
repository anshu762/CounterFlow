import '../../core/time_format.dart';
import 'order_models.dart';

String orderHeadline(OrderStatus status) => switch (status) {
      OrderStatus.placed => 'Waiting for the cafe to accept',
      OrderStatus.accepted => 'Order accepted',
      OrderStatus.preparing => 'Being prepared',
      OrderStatus.ready => 'Ready for pickup!',
      OrderStatus.completed => 'Picked up. Enjoy!',
      OrderStatus.cancelled => 'Order cancelled',
      OrderStatus.unknown => 'Updating...',
    };

/// Only shown while the order is still being made.
String? orderEtaText(Order order, DateTime now) {
  final open = order.status == OrderStatus.placed ||
      order.status == OrderStatus.accepted ||
      order.status == OrderStatus.preparing;
  if (!open) return null;
  final at = order.estimatedReadyAt;
  if (at != null) {
    final minutes = (at.difference(now).inSeconds / 60).ceil();
    if (minutes <= 0) return 'Almost ready';
    return 'Ready in about $minutes min (around ${formatClock(at)})';
  }
  final eta = order.etaMinutes;
  if (eta != null && eta > 0) return 'Ready in about $eta min';
  return null;
}