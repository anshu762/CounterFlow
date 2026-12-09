import 'package:flutter/material.dart';

import '../../../core/palette.dart';
import '../order_models.dart';

class OrderTimeline extends StatelessWidget {
  const OrderTimeline({super.key, required this.status});

  final OrderStatus status;

  static const List<(OrderStatus, String)> _steps = [
    (OrderStatus.placed, 'Order placed'),
    (OrderStatus.accepted, 'Accepted by the cafe'),
    (OrderStatus.preparing, 'Being prepared'),
    (OrderStatus.ready, 'Ready for pickup'),
    (OrderStatus.completed, 'Picked up'),
  ];

  @override
  Widget build(BuildContext context) {
    var current = _steps.indexWhere((s) => s.$1 == status);
    if (current < 0) current = 0;
    return Column(
      children: [
        for (var i = 0; i < _steps.length; i++)
          _Step(
            label: _steps[i].$2,
            done: i < current || status == OrderStatus.completed,
            active: i == current && status != OrderStatus.completed,
            last: i == _steps.length - 1,
          ),
      ],
    );
  }
}

class _Step extends StatelessWidget {
  const _Step({
    required this.label,
    required this.done,
    required this.active,
    required this.last,
  });

  final String label;
  final bool done;
  final bool active;
  final bool last;

  @override
  Widget build(BuildContext context) {
    return IntrinsicHeight(
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          SizedBox(
            width: 28,
            child: Column(
              children: [
                _Dot(done: done, active: active),
                if (!last)
                  Expanded(
                    child: Container(
                      width: 2,
                      color: done ? AppColors.success : AppColors.line,
                    ),
                  ),
              ],
            ),
          ),
          const SizedBox(width: 12),
          Expanded(
            child: Padding(
              padding: EdgeInsets.only(bottom: last ? 0 : 20),
              child: Text(
                label,
                style: TextStyle(
                  fontWeight: active ? FontWeight.w700 : FontWeight.w500,
                  color: (done || active) ? AppColors.ink : AppColors.muted,
                ),
              ),
            ),
          ),
        ],
      ),
    );
  }
}

class _Dot extends StatelessWidget {
  const _Dot({required this.done, required this.active});

  final bool done;
  final bool active;

  @override
  Widget build(BuildContext context) {
    if (done) {
      return Container(
        width: 24,
        height: 24,
        decoration: const BoxDecoration(color: AppColors.success, shape: BoxShape.circle),
        child: const Icon(Icons.check_rounded, color: Colors.white, size: 16),
      );
    }
    return Container(
      width: 24,
      height: 24,
      alignment: Alignment.center,
      decoration: BoxDecoration(
        shape: BoxShape.circle,
        border: Border.all(color: active ? AppColors.brand : AppColors.line, width: 2),
      ),
      child: active
          ? Container(
              width: 10,
              height: 10,
              decoration: const BoxDecoration(
                color: AppColors.brand,
                shape: BoxShape.circle,
              ),
            )
          : null,
    );
  }
}