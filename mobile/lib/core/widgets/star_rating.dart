import 'package:flutter/material.dart';

const Color starColor = Color(0xFFF59E0B);

/// Five stars. Pass [onChanged] to make it tappable, leave it null for read-only.
class StarRating extends StatelessWidget {
  const StarRating({super.key, required this.rating, this.onChanged, this.size = 28});

  final int rating;
  final ValueChanged<int>? onChanged;
  final double size;

  @override
  Widget build(BuildContext context) {
    final callback = onChanged;
    return Row(
      mainAxisSize: MainAxisSize.min,
      children: [
        for (var i = 1; i <= 5; i++)
          if (callback == null)
            Icon(
              i <= rating ? Icons.star_rounded : Icons.star_outline_rounded,
              size: size,
              color: starColor,
            )
          else
            IconButton(
              tooltip: i == 1 ? '1 star' : '$i stars',
              onPressed: () => callback(i),
              iconSize: size,
              padding: const EdgeInsets.all(4),
              constraints: const BoxConstraints(minWidth: 44, minHeight: 44),
              icon: Icon(
                i <= rating ? Icons.star_rounded : Icons.star_outline_rounded,
                color: starColor,
              ),
            ),
      ],
    );
  }
}