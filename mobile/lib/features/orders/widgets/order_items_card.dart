import 'package:flutter/material.dart';

import '../../../core/money.dart';
import '../../../core/palette.dart';
import '../../../core/widgets/section_card.dart';
import '../../../core/widgets/veg_mark.dart';
import '../order_models.dart';

class OrderItemsCard extends StatelessWidget {
  const OrderItemsCard({super.key, required this.order});

  final Order order;

  @override
  Widget build(BuildContext context) {
    return SectionCard(
      title: 'Items',
      child: Column(
        children: [
          for (final l in order.items)
            Padding(
              padding: const EdgeInsets.symmetric(vertical: 6),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Row(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Padding(
                        padding: const EdgeInsets.only(top: 2),
                        child: VegMark(isVeg: l.isVeg, size: 14),
                      ),
                      const SizedBox(width: 8),
                      Expanded(
                        child: Text(
                          '${l.quantity} x ${l.name}'
                          '${l.variantLabel == null ? '' : ' (${l.variantLabel})'}',
                          style: const TextStyle(fontWeight: FontWeight.w600),
                        ),
                      ),
                      const SizedBox(width: 8),
                      Text(
                        formatRupees(l.lineTotal),
                        style: const TextStyle(fontWeight: FontWeight.w600),
                      ),
                    ],
                  ),
                  if (l.note != null)
                    Padding(
                      padding: const EdgeInsets.only(left: 22, top: 2),
                      child: Text(
                        'Note: ${l.note}',
                        style: const TextStyle(
                          color: AppColors.muted,
                          fontSize: 13,
                          fontStyle: FontStyle.italic,
                        ),
                      ),
                    ),
                ],
              ),
            ),
        ],
      ),
    );
  }
}
