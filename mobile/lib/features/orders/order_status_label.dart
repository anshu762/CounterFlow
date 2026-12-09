import 'order_models.dart';

/// Short label for chips and lists.
String orderStatusLabel(OrderStatus status) => switch (status) {
      OrderStatus.placed => 'Placed',
      OrderStatus.accepted => 'Accepted',
      OrderStatus.preparing => 'Preparing',
      OrderStatus.ready => 'Ready',
      OrderStatus.completed => 'Completed',
      OrderStatus.cancelled => 'Cancelled',
      OrderStatus.unknown => 'Updating',
    };