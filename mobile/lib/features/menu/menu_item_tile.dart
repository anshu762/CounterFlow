import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/money.dart';
import '../../core/palette.dart';
import '../../core/widgets/quantity_stepper.dart';
import '../../core/widgets/snack.dart';
import '../../core/widgets/veg_mark.dart';
import '../cart/cart_models.dart';
import '../cart/cart_providers.dart';
import 'item_sheet.dart';
import 'menu_image.dart';
import 'menu_models.dart';

final ButtonStyle _addStyle = OutlinedButton.styleFrom(
  minimumSize: const Size(72, 44),
  foregroundColor: AppColors.brand,
  side: const BorderSide(color: AppColors.brand),
  shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
);

/// A photo card: image on top with veg mark and price on it, name and the add control below.
class MenuItemTile extends ConsumerWidget {
  const MenuItemTile({super.key, required this.item});

  final MenuItem item;

  void _quickAdd(BuildContext context, WidgetRef ref) {
    final result = ref.read(cartProvider.notifier).add(item: item);
    final message = cartResultMessage(result);
    if (message != null) showAppSnack(context, message);
  }

  Widget _action(BuildContext context, WidgetRef ref, int inCart) {
    if (item.hasVariants || inCart == 0) {
      return SizedBox(
        width: double.infinity,
        child: OutlinedButton(
          style: _addStyle,
          onPressed: item.hasVariants
              ? () => showItemSheet(context, item)
              : () => _quickAdd(context, ref),
          child: const Text('Add'),
        ),
      );
    }
    final key = CartLine.keyOf(item.id, null);
    return Center(
      child: QuantityStepper(
        quantity: inCart,
        removeAtOne: true,
        onDecrement: () => ref.read(cartProvider.notifier).setQuantity(key, inCart - 1),
        onIncrement: inCart >= kMaxLineQuantity ? null : () => _quickAdd(context, ref),
      ),
    );
  }

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final inCart = ref.watch(cartProvider.select((c) => c.quantityOfItem(item.id)));
    final description = item.description;
    final badge = item.badge;
    final subtitle = (item.hasVariants && inCart > 0) ? '$inCart in cart' : description;
    final price = item.hasVariants
        ? 'From ${formatRupees(item.fromPricePaise)}'
        : formatRupees(item.pricePaise);

    return Material(
      color: AppColors.card,
      clipBehavior: Clip.antiAlias,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(20),
        side: const BorderSide(color: AppColors.line),
      ),
      child: InkWell(
        onTap: () => showItemSheet(context, item),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            AspectRatio(
              aspectRatio: 4 / 3,
              child: Stack(
                fit: StackFit.expand,
                children: [
                  MenuImage(url: item.imageUrl, cacheWidth: 400),
                  Positioned(
                    top: 8,
                    left: 8,
                    child: Container(
                      padding: const EdgeInsets.all(4),
                      decoration: BoxDecoration(
                        color: Colors.white.withValues(alpha: 0.92),
                        borderRadius: BorderRadius.circular(6),
                      ),
                      child: VegMark(isVeg: item.isVeg, size: 14),
                    ),
                  ),
                  if (badge != null)
                    Positioned(
                      top: 8,
                      right: 8,
                      child: Container(
                        padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
                        decoration: BoxDecoration(
                          color: AppColors.gold100,
                          borderRadius: BorderRadius.circular(999),
                        ),
                        child: Text(
                          badge,
                          style: const TextStyle(
                            fontSize: 11,
                            fontWeight: FontWeight.w700,
                            color: AppColors.softText,
                          ),
                        ),
                      ),
                    ),
                  Positioned(
                    left: 8,
                    bottom: 8,
                    child: Container(
                      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
                      decoration: BoxDecoration(
                        color: AppColors.card.withValues(alpha: 0.96),
                        borderRadius: BorderRadius.circular(999),
                        boxShadow: const [
                          BoxShadow(color: Color(0x26000000), blurRadius: 6),
                        ],
                      ),
                      child: Text(
                        price,
                        style: const TextStyle(
                          fontWeight: FontWeight.w700,
                          fontSize: 13,
                          color: AppColors.ink,
                        ),
                      ),
                    ),
                  ),
                ],
              ),
            ),
            Expanded(
              child: Padding(
                padding: const EdgeInsets.all(10),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      item.name,
                      maxLines: 2,
                      overflow: TextOverflow.ellipsis,
                      style: const TextStyle(
                        fontWeight: FontWeight.w700,
                        fontSize: 15,
                        color: AppColors.ink,
                      ),
                    ),
                    if (subtitle != null)
                      Padding(
                        padding: const EdgeInsets.only(top: 2),
                        child: Text(
                          subtitle,
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                          style: TextStyle(
                            fontSize: 12,
                            color: (item.hasVariants && inCart > 0)
                                ? AppColors.brand
                                : AppColors.muted,
                          ),
                        ),
                      ),
                    const Spacer(),
                    _action(context, ref, inCart),
                  ],
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }
}