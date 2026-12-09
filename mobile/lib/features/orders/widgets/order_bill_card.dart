import 'package:flutter/material.dart';

import '../../../core/money.dart';
import '../../../core/palette.dart';
import '../../../core/widgets/section_card.dart';
import '../order_models.dart';

class OrderBillCard extends StatelessWidget {
  const OrderBillCard({super.key, required this.order});

  final Order order;

  @override
  Widget build(BuildContext context) {
    final bill = order.billNo;
    return SectionCard(
      title: 'Bill',
      child: Column(
        children: [
          _Row('Subtotal', formatRupees(order.subtotal)),
          _Row(
            order.pricesIncludeGst ? 'GST (included)' : 'GST',
            formatRupees(order.gstTotal),
          ),
          const Padding(
            padding: EdgeInsets.symmetric(vertical: 8),
            child: Divider(height: 1, color: AppColors.line),
          ),
          _Row('Total', formatRupees(order.grandTotal), bold: true),
          const SizedBox(height: 12),
          Row(
            children: [
              if (bill != null)
                Expanded(
                  child: Text(
                    'Bill no. $bill',
                    style: const TextStyle(color: AppColors.muted, fontSize: 13),
                  ),
                )
              else
                const Spacer(),
              _PaymentChip(paid: order.isPaid),
            ],
          ),
        ],
      ),
    );
  }
}

class _Row extends StatelessWidget {
  const _Row(this.label, this.value, {this.bold = false});

  final String label;
  final String value;
  final bool bold;

  @override
  Widget build(BuildContext context) {
    final style = TextStyle(
      fontWeight: bold ? FontWeight.w700 : FontWeight.w500,
      fontSize: bold ? 18 : 15,
      color: AppColors.ink,
    );
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 3),
      child: Row(
        children: [
          Expanded(child: Text(label, style: style)),
          Text(value, style: style),
        ],
      ),
    );
  }
}

class _PaymentChip extends StatelessWidget {
  const _PaymentChip({required this.paid});

  final bool paid;

  @override
  Widget build(BuildContext context) {
    final color = paid ? AppColors.success : AppColors.warning;
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
      decoration: BoxDecoration(
        color: paid ? AppColors.successBg : AppColors.warningBg,
        borderRadius: BorderRadius.circular(999),
      ),
      child: Text(
        paid ? 'Paid' : 'Pay at the counter',
        style: TextStyle(color: color, fontWeight: FontWeight.w600, fontSize: 13),
      ),
    );
  }
}