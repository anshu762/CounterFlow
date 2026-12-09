import 'package:flutter/material.dart';
import 'package:shimmer/shimmer.dart';

import '../../../core/palette.dart';
import '../../menu/menu_models.dart';

/// Two columns on phones. Fixed card height keeps every card the same size.
const SliverGridDelegate menuGridDelegate = SliverGridDelegateWithMaxCrossAxisExtent(
  maxCrossAxisExtent: 220,
  mainAxisExtent: 272,
  mainAxisSpacing: 12,
  crossAxisSpacing: 12,
);

class GroupHeader extends StatelessWidget {
  const GroupHeader({super.key, required this.name});

  final String name;

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.fromLTRB(16, 16, 16, 0),
      child: Text(
        name.toUpperCase(),
        style: const TextStyle(
          fontWeight: FontWeight.w700,
          letterSpacing: 1.2,
          color: AppColors.brand,
        ),
      ),
    );
  }
}

class CategoryHeader extends StatelessWidget {
  const CategoryHeader({super.key, required this.category});

  final MenuCategory category;

  @override
  Widget build(BuildContext context) {
    final description = category.description;
    final count = category.items.length;
    return Padding(
      padding: const EdgeInsets.fromLTRB(16, 16, 16, 8),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Expanded(
                child: Text(
                  category.name,
                  style: Theme.of(context)
                      .textTheme
                      .titleMedium
                      ?.copyWith(fontWeight: FontWeight.w700),
                ),
              ),
              Text(
                '$count ${count == 1 ? 'item' : 'items'}',
                style: const TextStyle(fontSize: 12, color: AppColors.muted),
              ),
            ],
          ),
          if (description != null)
            Padding(
              padding: const EdgeInsets.only(top: 2),
              child: Text(
                description,
                style: const TextStyle(fontSize: 13, color: AppColors.muted),
              ),
            ),
        ],
      ),
    );
  }
}

/// Grey shimmering cards shown while the menu loads. Place it inside a CustomScrollView.
class MenuSkeleton extends StatelessWidget {
  const MenuSkeleton({super.key});

  @override
  Widget build(BuildContext context) {
    return SliverPadding(
      padding: const EdgeInsets.fromLTRB(16, 16, 16, 8),
      sliver: SliverGrid(
        gridDelegate: menuGridDelegate,
        delegate: SliverChildBuilderDelegate(
          (context, index) => Shimmer.fromColors(
            baseColor: AppColors.sand,
            highlightColor: Colors.white,
            child: Container(
              decoration: BoxDecoration(
                color: Colors.white,
                borderRadius: BorderRadius.circular(20),
              ),
            ),
          ),
          childCount: 6,
        ),
      ),
    );
  }
}