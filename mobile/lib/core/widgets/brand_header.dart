import 'package:flutter/material.dart';

import '../palette.dart';

/// Warm gradient used behind splash, login and signup (same as the status page).
class BrandBackdrop extends StatelessWidget {
  const BrandBackdrop({super.key, required this.child});

  final Widget child;

  @override
  Widget build(BuildContext context) {
    return Container(
      decoration: const BoxDecoration(
        gradient: LinearGradient(
          begin: Alignment.topLeft,
          end: Alignment.bottomRight,
          colors: [Color(0xFFF7EFE0), AppColors.paper, Color(0xFFF3E8CF)],
        ),
      ),
      child: child,
    );
  }
}

/// Logo tile plus the "CounterFlow" wordmark.
class BrandHeader extends StatelessWidget {
  const BrandHeader({super.key});

  @override
  Widget build(BuildContext context) {
    return Column(
      mainAxisSize: MainAxisSize.min,
      children: [
        Container(
          width: 64,
          height: 64,
          decoration: BoxDecoration(
            color: AppColors.brand,
            borderRadius: BorderRadius.circular(18),
            border: Border.all(color: AppColors.gold200, width: 3),
            boxShadow: const [
              BoxShadow(color: Color(0x4D7F1D2D), blurRadius: 16, offset: Offset(0, 6)),
            ],
          ),
          child: const Icon(Icons.coffee_rounded, color: Colors.white, size: 32),
        ),
        const SizedBox(height: 16),
        const Text.rich(
          TextSpan(
            style: TextStyle(
              fontFamily: displayFont,
              fontSize: 32,
              fontWeight: FontWeight.w700,
              color: AppColors.ink,
            ),
            children: [
              TextSpan(text: 'Counter'),
              TextSpan(text: 'Flow', style: TextStyle(color: AppColors.brand)),
            ],
          ),
          semanticsLabel: 'CounterFlow',
        ),
      ],
    );
  }
}