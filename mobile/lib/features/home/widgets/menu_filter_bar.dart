import 'package:flutter/material.dart';

import '../../../core/palette.dart';
import '../../../core/widgets/veg_mark.dart';
import '../../menu/menu_models.dart';

class MenuFilterBar extends StatelessWidget {
  const MenuFilterBar({
    super.key,
    required this.categories,
    required this.categoryId,
    required this.vegOnly,
    required this.onVegChanged,
    required this.onCategoryChanged,
  });

  final List<MenuCategory> categories;
  final String? categoryId;
  final bool vegOnly;
  final ValueChanged<bool> onVegChanged;
  final ValueChanged<String?> onCategoryChanged;

  Widget _chip({
    required String label,
    required bool selected,
    required VoidCallback onTap,
  }) {
    return ChoiceChip(
      label: Text(label),
      selected: selected,
      onSelected: (_) => onTap(),
      showCheckmark: false,
      selectedColor: AppColors.brand100,
      backgroundColor: AppColors.card,
      side: BorderSide(color: selected ? AppColors.brand : AppColors.line),
      labelStyle: TextStyle(
        color: selected ? AppColors.brand : AppColors.softText,
        fontWeight: FontWeight.w600,
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    return SizedBox(
      height: 52,
      child: ListView(
        scrollDirection: Axis.horizontal,
        padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 6),
        children: [
          FilterChip(
            label: const Text('Veg only'),
            avatar: const VegMark(isVeg: true, size: 14),
            selected: vegOnly,
            onSelected: onVegChanged,
            showCheckmark: false,
            selectedColor: AppColors.successBg,
            backgroundColor: AppColors.card,
            side: BorderSide(color: vegOnly ? AppColors.success : AppColors.line),
            labelStyle: TextStyle(
              color: vegOnly ? AppColors.success : AppColors.softText,
              fontWeight: FontWeight.w600,
            ),
          ),
          const SizedBox(width: 12),
          _chip(
            label: 'All',
            selected: categoryId == null,
            onTap: () => onCategoryChanged(null),
          ),
          for (final c in categories) ...[
            const SizedBox(width: 8),
            _chip(
              label: c.name,
              selected: categoryId == c.id,
              onTap: () => onCategoryChanged(c.id),
            ),
          ],
        ],
      ),
    );
  }
}