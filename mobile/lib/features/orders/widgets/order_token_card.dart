import 'package:flutter/material.dart';

import '../../../core/palette.dart';
import '../order_models.dart';
import '../order_text.dart';

class OrderTokenCard extends StatelessWidget {
  const OrderTokenCard({super.key, required this.order, required this.now});

  final Order order;
  final DateTime now;

  @override
  Widget build(BuildContext context) {
    final eta = orderEtaText(order, now);
    final cancelled = order.status == OrderStatus.cancelled;
    return Semantics(
      container: true,
      label: 'Token ${order.tokenNo}. ${orderHeadline(order.status)}',
      child: ExcludeSemantics(
        child: Container(
          width: double.infinity,
          padding: const EdgeInsets.all(20),
          decoration: BoxDecoration(
            gradient: LinearGradient(
              begin: Alignment.topLeft,
              end: Alignment.bottomRight,
              colors: cancelled
                  ? const [AppColors.muted, AppColors.softText]
                  : const [AppColors.brand, AppColors.brandDark],
            ),
            borderRadius: BorderRadius.circular(24),
            boxShadow: const [
              BoxShadow(color: Color(0x337F1D2D), blurRadius: 18, offset: Offset(0, 8)),
            ],
          ),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              const Text(
                'YOUR TOKEN',
                style: TextStyle(
                  color: AppColors.gold200,
                  fontWeight: FontWeight.w700,
                  letterSpacing: 1.4,
                  fontSize: 12,
                ),
              ),
              const SizedBox(height: 4),
              Text(
                '#${order.tokenNo}',
                style: const TextStyle(
                  color: Colors.white,
                  fontSize: 56,
                  fontWeight: FontWeight.w800,
                  height: 1.1,
                ),
              ),
              const SizedBox(height: 8),
              Text(
                orderHeadline(order.status),
                style: const TextStyle(
                  color: Colors.white,
                  fontSize: 18,
                  fontWeight: FontWeight.w600,
                ),
              ),
              if (eta != null)
                Padding(
                  padding: const EdgeInsets.only(top: 4),
                  child: Text(eta, style: const TextStyle(color: AppColors.gold100)),
                ),
            ],
          ),
        ),
      ),
    );
  }
}