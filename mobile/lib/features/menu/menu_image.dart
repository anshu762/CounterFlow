import 'package:flutter/material.dart';

import '../../core/palette.dart';

/// Network photo that fills its parent, with a calm placeholder.
class MenuImage extends StatelessWidget {
  const MenuImage({super.key, required this.url, this.cacheWidth = 400});

  final String? url;
  final int cacheWidth;

  @override
  Widget build(BuildContext context) {
    final u = url;
    if (u == null || u.isEmpty) return const _Placeholder();
    return Image.network(
      u,
      fit: BoxFit.cover,
      cacheWidth: cacheWidth,
      excludeFromSemantics: true,
      loadingBuilder: (context, child, progress) =>
          progress == null ? child : const _Placeholder(),
      errorBuilder: (context, error, stack) => const _Placeholder(),
    );
  }
}

class _Placeholder extends StatelessWidget {
  const _Placeholder();

  @override
  Widget build(BuildContext context) {
    return const ColoredBox(
      color: AppColors.sand,
      child: Center(
        child: Icon(Icons.coffee_outlined, color: AppColors.gold400),
      ),
    );
  }
}
