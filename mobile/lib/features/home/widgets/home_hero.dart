import 'package:flutter/material.dart';

import '../../../core/palette.dart';
import '../../../core/time_format.dart';
import '../../menu/menu_models.dart';

class HomeHero extends StatelessWidget {
  const HomeHero({super.key, required this.name, required this.cafe});

  final String name;
  final CafeInfo? cafe;

  @override
  Widget build(BuildContext context) {
    final trimmed = name.trim();
    final first = trimmed.isEmpty ? '' : trimmed.split(RegExp(r'\s+')).first;
    final greeting = greetingFor(DateTime.now());
    final c = cafe;
    return Container(
      width: double.infinity,
      margin: const EdgeInsets.fromLTRB(16, 4, 16, 12),
      padding: const EdgeInsets.all(20),
      decoration: BoxDecoration(
        gradient: const LinearGradient(
          begin: Alignment.topLeft,
          end: Alignment.bottomRight,
          colors: [AppColors.brand, AppColors.brandDark],
        ),
        borderRadius: BorderRadius.circular(24),
        boxShadow: const [
          BoxShadow(color: Color(0x267F1D2D), blurRadius: 16, offset: Offset(0, 6)),
        ],
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            first.isEmpty ? greeting : '$greeting, $first',
            style: const TextStyle(
              color: Colors.white,
              fontSize: 22,
              fontWeight: FontWeight.w700,
            ),
          ),
          const SizedBox(height: 4),
          const Text(
            'What are you craving today?',
            style: TextStyle(color: AppColors.gold100),
          ),
          if (c != null) ...[
            const SizedBox(height: 14),
            _CafePill(cafe: c),
          ],
        ],
      ),
    );
  }
}

class _CafePill extends StatelessWidget {
  const _CafePill({required this.cafe});

  final CafeInfo cafe;

  @override
  Widget build(BuildContext context) {
    final open = cafe.acceptingOrders;
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 6),
      decoration: BoxDecoration(
        color: Colors.white.withValues(alpha: 0.14),
        borderRadius: BorderRadius.circular(999),
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          Container(
            width: 8,
            height: 8,
            decoration: BoxDecoration(
              color: open ? const Color(0xFF34D399) : AppColors.gold400,
              shape: BoxShape.circle,
            ),
          ),
          const SizedBox(width: 8),
          Flexible(
            child: Text(
              '${cafe.name} \u00b7 ${open ? 'Open for orders' : 'Not taking orders'}',
              maxLines: 1,
              overflow: TextOverflow.ellipsis,
              style: const TextStyle(
                color: Colors.white,
                fontSize: 13,
                fontWeight: FontWeight.w600,
              ),
            ),
          ),
        ],
      ),
    );
  }
}