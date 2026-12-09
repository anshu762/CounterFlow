import 'package:flutter/material.dart';

import '../../../core/palette.dart';

/// A fixed-height strip that stays at the top while the menu scrolls under it.
class PinnedHeader extends SliverPersistentHeaderDelegate {
  const PinnedHeader({required this.height, required this.child});

  final double height;
  final Widget child;

  @override
  double get minExtent => height;

  @override
  double get maxExtent => height;

  @override
  Widget build(BuildContext context, double shrinkOffset, bool overlapsContent) {
    return Material(
      color: AppColors.paper,
      surfaceTintColor: Colors.transparent,
      shadowColor: const Color(0x33000000),
      elevation: overlapsContent ? 2 : 0,
      child: child,
    );
  }

  @override
  bool shouldRebuild(covariant PinnedHeader oldDelegate) => true;
}