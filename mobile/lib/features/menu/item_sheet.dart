import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/money.dart';
import '../../core/palette.dart';
import '../../core/widgets/app_input.dart';
import '../../core/widgets/message_banner.dart';
import '../../core/widgets/quantity_stepper.dart';
import '../../core/widgets/veg_mark.dart';
import '../cart/cart_models.dart';
import '../cart/cart_providers.dart';
import 'menu_image.dart';
import 'menu_models.dart';

Future<void> showItemSheet(BuildContext context, MenuItem item) {
  return showModalBottomSheet<void>(
    context: context,
    isScrollControlled: true,
    useSafeArea: true,
    showDragHandle: true,
    backgroundColor: AppColors.card,
    builder: (_) => ItemSheet(item: item),
  );
}

class ItemSheet extends ConsumerStatefulWidget {
  const ItemSheet({super.key, required this.item});

  final MenuItem item;

  @override
  ConsumerState<ItemSheet> createState() => _ItemSheetState();
}

class _ItemSheetState extends ConsumerState<ItemSheet> {
  final _note = TextEditingController();
  late String? _variantId =
      widget.item.hasVariants ? widget.item.variants.first.id : null;
  int _quantity = 1;
  String? _error;

  @override
  void dispose() {
    _note.dispose();
    super.dispose();
  }

  void _add() {
    final item = widget.item;
    final messenger = ScaffoldMessenger.of(context);
    final navigator = Navigator.of(context);
    final result = ref.read(cartProvider.notifier).add(
          item: item,
          variant: item.variantById(_variantId),
          quantity: _quantity,
          note: _note.text,
        );
    if (result == CartAddResult.cartFull) {
      setState(() => _error = cartResultMessage(result));
      return;
    }
    navigator.pop();
    messenger.hideCurrentSnackBar();
    messenger.showSnackBar(
      SnackBar(
        content: Text(cartResultMessage(result) ?? 'Added to cart'),
        behavior: SnackBarBehavior.floating,
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final item = widget.item;
    final variant = item.variantById(_variantId);
    final unit = variant?.pricePaise ?? item.pricePaise;
    final total = unit * _quantity;
    final description = item.description;
    final credit = item.imageCredit;
    final badge = item.badge;

    return Padding(
      padding: EdgeInsets.only(bottom: MediaQuery.viewInsetsOf(context).bottom),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Flexible(
            child: SingleChildScrollView(
              padding: const EdgeInsets.fromLTRB(20, 0, 20, 12),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  ClipRRect(
                    borderRadius: BorderRadius.circular(16),
                    child: AspectRatio(
                      aspectRatio: 16 / 9,
                      child: MenuImage(url: item.imageUrl, cacheWidth: 900),
                    ),
                  ),
                  if (credit != null)
                    Padding(
                      padding: const EdgeInsets.only(top: 4),
                      child: Text(
                        credit,
                        style: const TextStyle(fontSize: 11, color: AppColors.muted),
                      ),
                    ),
                  const SizedBox(height: 16),
                  Row(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Padding(
                        padding: const EdgeInsets.only(top: 4),
                        child: VegMark(isVeg: item.isVeg, size: 18),
                      ),
                      const SizedBox(width: 10),
                      Expanded(
                        child: Text(
                          item.name,
                          style: Theme.of(context)
                              .textTheme
                              .titleLarge
                              ?.copyWith(fontWeight: FontWeight.w700),
                        ),
                      ),
                    ],
                  ),
                  if (badge != null)
                    Padding(
                      padding: const EdgeInsets.only(top: 6),
                      child: Container(
                        padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 2),
                        decoration: BoxDecoration(
                          color: AppColors.gold100,
                          borderRadius: BorderRadius.circular(999),
                        ),
                        child: Text(
                          badge,
                          style: const TextStyle(
                            fontSize: 12,
                            fontWeight: FontWeight.w600,
                            color: AppColors.softText,
                          ),
                        ),
                      ),
                    ),
                  if (description != null)
                    Padding(
                      padding: const EdgeInsets.only(top: 8),
                      child: Text(
                        description,
                        style: const TextStyle(color: AppColors.softText),
                      ),
                    ),
                  if (item.hasVariants) ...[
                    const SizedBox(height: 16),
                    const Text(
                      'Choose a size',
                      style: TextStyle(fontWeight: FontWeight.w700, fontSize: 16),
                    ),
                    for (final v in item.variants)
                      _SizeOption(
                        variant: v,
                        selected: v.id == _variantId,
                        onTap: () => setState(() => _variantId = v.id),
                      ),
                  ],
                  const SizedBox(height: 16),
                  TextField(
                    controller: _note,
                    maxLength: kNoteMax,
                    maxLines: 2,
                    minLines: 1,
                    textCapitalization: TextCapitalization.sentences,
                    decoration: appInputDecoration(
                      label: 'Note for the kitchen (optional)',
                      icon: Icons.edit_note_rounded,
                    ),
                  ),
                  const SizedBox(height: 8),
                  Row(
                    children: [
                      const Expanded(
                        child: Text(
                          'Quantity',
                          style: TextStyle(fontWeight: FontWeight.w700, fontSize: 16),
                        ),
                      ),
                      QuantityStepper(
                        quantity: _quantity,
                        onDecrement: _quantity > 1
                            ? () => setState(() => _quantity--)
                            : null,
                        onIncrement: _quantity < kMaxLineQuantity
                            ? () => setState(() => _quantity++)
                            : null,
                      ),
                    ],
                  ),
                  if (_error != null) ...[
                    const SizedBox(height: 16),
                    MessageBanner(message: _error!),
                  ],
                ],
              ),
            ),
          ),
          Padding(
            padding: const EdgeInsets.fromLTRB(20, 8, 20, 16),
            child: FilledButton(
              onPressed: _add,
              child: Text('Add to cart \u00b7 ${formatRupees(total)}'),
            ),
          ),
        ],
      ),
    );
  }
}

class _SizeOption extends StatelessWidget {
  const _SizeOption({
    required this.variant,
    required this.selected,
    required this.onTap,
  });

  final MenuVariant variant;
  final bool selected;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final price = formatRupees(variant.pricePaise);
    return Padding(
      padding: const EdgeInsets.only(top: 8),
      child: Semantics(
        button: true,
        selected: selected,
        inMutuallyExclusiveGroup: true,
        label: '${variant.label}, $price',
        onTap: onTap,
        child: ExcludeSemantics(
          child: Material(
            color: selected ? AppColors.brand50 : AppColors.card,
            clipBehavior: Clip.antiAlias,
            shape: RoundedRectangleBorder(
              borderRadius: BorderRadius.circular(12),
              side: BorderSide(
                color: selected ? AppColors.brand : AppColors.line,
                width: selected ? 2 : 1,
              ),
            ),
            child: InkWell(
              onTap: onTap,
              child: Padding(
                padding: const EdgeInsets.all(14),
                child: Row(
                  children: [
                    Icon(
                      selected
                          ? Icons.radio_button_checked
                          : Icons.radio_button_unchecked,
                      color: selected ? AppColors.brand : AppColors.muted,
                    ),
                    const SizedBox(width: 12),
                    Expanded(
                      child: Text(
                        variant.label,
                        style: const TextStyle(fontWeight: FontWeight.w600),
                      ),
                    ),
                    Text(price, style: const TextStyle(fontWeight: FontWeight.w700)),
                  ],
                ),
              ),
            ),
          ),
        ),
      ),
    );
  }
}