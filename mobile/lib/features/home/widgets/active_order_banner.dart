import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../../core/palette.dart';
import '../../orders/order_models.dart';
import '../../orders/order_providers.dart';
import '../../orders/order_text.dart';

/// Takes no space unless the customer has an order they are still following.
class ActiveOrderBanner extends ConsumerWidget {
  const ActiveOrderBanner({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final order = ref.watch(activeOrderProvider).value;
    if (order == null) return const SizedBox.shrink();

    final isFinal = order.status.isFinal;
    final eta = orderEtaText(order, DateTime.now());
    final ready = order.status == OrderStatus.ready;
    final color = ready ? AppColors.success : AppColors.brand;

    return Padding(
      padding: const EdgeInsets.fromLTRB(16, 0, 16, 12),
      child: Material(
        color: ready ? AppColors.successBg : AppColors.gold100,
        borderRadius: BorderRadius.circular(16),
        clipBehavior: Clip.antiAlias,
        child: InkWell(
          onTap: () => context.push('/home/order/${order.id}'),
          child: Padding(
            padding: const EdgeInsets.all(14),
            child: Row(
              children: [
                Icon(
                  ready ? Icons.check_circle_rounded : Icons.receipt_long_rounded,
                  color: color,
                ),
                const SizedBox(width: 12),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        'Order #${order.tokenNo} \u00b7 ${orderHeadline(order.status)}',
                        style: TextStyle(fontWeight: FontWeight.w700, color: color),
                      ),
                      Text(
                        eta ?? 'Tap to view your order',
                        style: const TextStyle(color: AppColors.softText, fontSize: 13),
                      ),
                    ],
                  ),
                ),
                if (isFinal)
                  IconButton(
                    tooltip: 'Dismiss',
                    icon: const Icon(Icons.close_rounded),
                    onPressed: () => ref.read(activeOrderIdProvider.notifier).clear(),
                  )
                else
                  const Icon(Icons.chevron_right_rounded, color: AppColors.muted),
              ],
            ),
          ),
        ),
      ),
    );
  }
}