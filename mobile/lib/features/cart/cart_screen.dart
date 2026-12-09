import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../core/money.dart';
import '../../core/palette.dart';
import '../../core/widgets/quantity_stepper.dart';
import '../../core/widgets/veg_mark.dart';
import 'cart_models.dart';
import 'cart_pricing.dart';
import 'cart_providers.dart';

class CartScreen extends ConsumerWidget {
  const CartScreen({super.key});

  Future<void> _confirmClear(BuildContext context, WidgetRef ref) async {
    final ok = await showDialog<bool>(
      context: context,
      builder: (dialogContext) => AlertDialog(
        title: const Text('Clear the cart?'),
        content: const Text('All items will be removed.'),
        actions: [
          TextButton(
            onPressed: () => Navigator.of(dialogContext).pop(false),
            child: const Text('Cancel'),
          ),
          FilledButton(
            onPressed: () => Navigator.of(dialogContext).pop(true),
            child: const Text('Clear'),
          ),
        ],
      ),
    );
    if (ok == true) {
      ref.read(cartProvider.notifier).clear();
    }
  }

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final summary = ref.watch(cartSummaryProvider);
    return Scaffold(
      appBar: AppBar(
        backgroundColor: AppColors.paper,
        foregroundColor: AppColors.ink,
        surfaceTintColor: Colors.transparent,
        title: const Text('Your cart'),
        actions: [
          if (!summary.isEmpty)
            TextButton(
              onPressed: () => _confirmClear(context, ref),
              child: const Text('Clear'),
            ),
        ],
      ),
      body: summary.isEmpty
          ? const _EmptyCart()
          : ListView.separated(
              padding: const EdgeInsets.all(16),
              itemCount: summary.lines.length,
              separatorBuilder: (context, index) => const SizedBox(height: 12),
              itemBuilder: (context, index) =>
                  _CartLineCard(priced: summary.lines[index]),
            ),
      bottomNavigationBar: summary.isEmpty ? null : _CartFooter(summary: summary),
    );
  }
}

class _EmptyCart extends StatelessWidget {
  const _EmptyCart();

  @override
  Widget build(BuildContext context) {
    return Center(
      child: Padding(
        padding: const EdgeInsets.all(32),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            const Icon(Icons.shopping_bag_outlined, size: 48, color: AppColors.muted),
            const SizedBox(height: 16),
            Text(
              'Your cart is empty',
              style: Theme.of(context)
                  .textTheme
                  .titleMedium
                  ?.copyWith(fontWeight: FontWeight.w700),
            ),
            const SizedBox(height: 8),
            const Text(
              'Add something tasty from the menu.',
              style: TextStyle(color: AppColors.softText),
            ),
            const SizedBox(height: 20),
            FilledButton(
              onPressed: () => context.go('/home'),
              child: const Text('Browse menu'),
            ),
          ],
        ),
      ),
    );
  }
}

class _CartLineCard extends ConsumerWidget {
  const _CartLineCard({required this.priced});

  final PricedLine priced;

  Future<void> _editNote(BuildContext context, WidgetRef ref, CartLine line) async {
    final result = await showDialog<String>(
      context: context,
      builder: (_) => _NoteDialog(initial: line.note ?? ''),
    );
    if (result == null) return;
    ref.read(cartProvider.notifier).setNote(line.key, result);
  }

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final line = priced.line;
    final cart = ref.read(cartProvider.notifier);
    final note = line.note;

    return Container(
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(
        color: AppColors.card,
        borderRadius: BorderRadius.circular(16),
        border: Border.all(
          color: priced.available ? AppColors.line : AppColors.danger,
        ),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Padding(
                padding: const EdgeInsets.only(top: 2),
                child: VegMark(isVeg: line.isVeg),
              ),
              const SizedBox(width: 8),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      priced.name,
                      style: const TextStyle(
                        fontWeight: FontWeight.w700,
                        fontSize: 16,
                        color: AppColors.ink,
                      ),
                    ),
                    if (priced.variantLabel != null)
                      Text(
                        priced.variantLabel!,
                        style: const TextStyle(color: AppColors.muted),
                      ),
                    if (priced.available)
                      Text(
                        '${formatRupees(priced.unitPricePaise)} each',
                        style: const TextStyle(color: AppColors.muted, fontSize: 13),
                      ),
                  ],
                ),
              ),
              if (priced.available) ...[
                const SizedBox(width: 8),
                Text(
                  formatRupees(priced.totalPaise),
                  style: const TextStyle(
                    fontWeight: FontWeight.w700,
                    fontSize: 16,
                    color: AppColors.ink,
                  ),
                ),
              ],
            ],
          ),
          if (!priced.available && priced.issue != null)
            Padding(
              padding: const EdgeInsets.only(top: 8),
              child: Text(priced.issue!, style: const TextStyle(color: AppColors.danger)),
            ),
          if (priced.available && note != null)
            Padding(
              padding: const EdgeInsets.only(top: 8),
              child: Text(
                'Note: $note',
                style: const TextStyle(
                  color: AppColors.softText,
                  fontStyle: FontStyle.italic,
                ),
              ),
            ),
          const SizedBox(height: 8),
          if (priced.available)
            Row(
              children: [
                Expanded(
                  child: Align(
                    alignment: Alignment.centerLeft,
                    child: TextButton.icon(
                      onPressed: () => _editNote(context, ref, line),
                      icon: Icon(
                        note == null ? Icons.edit_note_rounded : Icons.edit_outlined,
                        size: 18,
                      ),
                      label: Text(note == null ? 'Add note' : 'Edit note'),
                    ),
                  ),
                ),
                QuantityStepper(
                  quantity: line.quantity,
                  removeAtOne: true,
                  onDecrement: () => cart.setQuantity(line.key, line.quantity - 1),
                  onIncrement: line.quantity >= kMaxLineQuantity
                      ? null
                      : () => cart.setQuantity(line.key, line.quantity + 1),
                ),
              ],
            )
          else
            Align(
              alignment: Alignment.centerRight,
              child: OutlinedButton.icon(
                onPressed: () => cart.remove(line.key),
                icon: const Icon(Icons.delete_outline_rounded, size: 18),
                label: const Text('Remove'),
              ),
            ),
        ],
      ),
    );
  }
}

class _NoteDialog extends StatefulWidget {
  const _NoteDialog({required this.initial});

  final String initial;

  @override
  State<_NoteDialog> createState() => _NoteDialogState();
}

class _NoteDialogState extends State<_NoteDialog> {
  late final TextEditingController _controller =
      TextEditingController(text: widget.initial);

  @override
  void dispose() {
    _controller.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return AlertDialog(
      title: const Text('Note for the kitchen'),
      content: TextField(
        controller: _controller,
        autofocus: true,
        maxLength: kNoteMax,
        maxLines: 3,
        minLines: 1,
        textCapitalization: TextCapitalization.sentences,
        decoration: const InputDecoration(hintText: 'For example: less sugar'),
      ),
      actions: [
        TextButton(
          onPressed: () => Navigator.of(context).pop(),
          child: const Text('Cancel'),
        ),
        FilledButton(
          onPressed: () => Navigator.of(context).pop(_controller.text),
          child: const Text('Save'),
        ),
      ],
    );
  }
}

class _CartFooter extends StatelessWidget {
  const _CartFooter({required this.summary});

  final CartSummary summary;

  @override
  Widget build(BuildContext context) {
    final blocked = summary.hasUnavailable || summary.subtotalPaise == 0;
    return DecoratedBox(
      decoration: const BoxDecoration(
        color: AppColors.card,
        border: Border(top: BorderSide(color: AppColors.line)),
      ),
      child: SafeArea(
        top: false,
        child: Padding(
          padding: const EdgeInsets.all(16),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Row(
                children: [
                  const Expanded(
                    child: Text(
                      'Subtotal',
                      style: TextStyle(fontWeight: FontWeight.w600, fontSize: 16),
                    ),
                  ),
                  Text(
                    formatRupees(summary.subtotalPaise),
                    style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 18),
                  ),
                ],
              ),
              const SizedBox(height: 4),
              const Text(
                'GST is added to the final bill once you place the order.',
                style: TextStyle(color: AppColors.muted, fontSize: 13),
              ),
              if (summary.hasUnavailable) ...[
                const SizedBox(height: 4),
                const Text(
                  'Remove unavailable items to continue.',
                  style: TextStyle(color: AppColors.danger, fontSize: 13),
                ),
              ],
              const SizedBox(height: 12),
              FilledButton(
                 onPressed: blocked ? null : () => context.push('/checkout'),
                 child: const Text('Checkout'),
              ),
            ],
          ),
        ),
      ),
    );
  }
}