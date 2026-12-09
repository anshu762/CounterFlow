import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../core/money.dart';
import '../../core/palette.dart';
import '../../core/widgets/message_banner.dart';
import '../../core/widgets/section_card.dart';
import '../../core/widgets/veg_mark.dart';
import '../cart/cart_pricing.dart';
import '../cart/cart_providers.dart';
import '../home/widgets/home_message.dart';
import 'checkout_controller.dart';
import 'order_providers.dart';

class CheckoutScreen extends ConsumerStatefulWidget {
  const CheckoutScreen({super.key});

  @override
  ConsumerState<CheckoutScreen> createState() => _CheckoutScreenState();
}

class _CheckoutScreenState extends ConsumerState<CheckoutScreen> {
  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (!mounted) return;
      ref.read(checkoutProvider.notifier).clearError();
    });
  }

  Future<void> _place() async {
    final router = GoRouter.of(context);
    final order = await ref.read(checkoutProvider.notifier).submit();
    if (order == null || !mounted) return;
    // Opens Home with the tracker on top, so Back returns to the menu.
    router.go('/home/order/${order.id}');
  }

  @override
  Widget build(BuildContext context) {
    final summary = ref.watch(cartSummaryProvider);
    final checkout = ref.watch(checkoutProvider);
    final cafeAsync = ref.watch(checkoutCafeProvider);
    final cafe = cafeAsync.asData?.value;
    final closed = cafe != null && !cafe.acceptingOrders;
    final checking = cafeAsync.isLoading;
    final blocked = summary.isEmpty ||
        summary.hasUnavailable ||
        closed ||
        checking ||
        checkout.busy;

    return Scaffold(
      appBar: AppBar(
        backgroundColor: AppColors.paper,
        foregroundColor: AppColors.ink,
        surfaceTintColor: Colors.transparent,
        title: const Text('Checkout'),
      ),
      body: summary.isEmpty && !checkout.busy
          ? HomeMessage(
              icon: Icons.shopping_bag_outlined,
              title: 'Your cart is empty',
              body: 'Add something from the menu first.',
              actionLabel: 'Browse menu',
              onAction: () => context.go('/home'),
            )
          : ListView(
              padding: const EdgeInsets.all(16),
              children: [
                if (closed) ...[
                  ClosedBanner(name: cafe.name),
                  const SizedBox(height: 12),
                ],
                SectionCard(
                  title: 'Pickup',
                  child: Row(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      const Icon(Icons.storefront_outlined, color: AppColors.brand),
                      const SizedBox(width: 12),
                      Expanded(
                        child: Text(
                          'Collect your order at ${cafe?.name ?? 'the cafe'} when it is ready. '
                          'You pay at the counter.',
                          style: const TextStyle(color: AppColors.softText),
                        ),
                      ),
                    ],
                  ),
                ),
                const SizedBox(height: 12),
                SectionCard(
                  title: 'Your items',
                  child: Column(
                    children: [for (final line in summary.lines) _CheckoutLine(priced: line)],
                  ),
                ),
                const SizedBox(height: 12),
                const Text(
                  'GST, if any, is added to the final bill. You will see the exact '
                  'total as soon as the order is placed.',
                  style: TextStyle(color: AppColors.muted, fontSize: 13),
                ),
              ],
            ),
      bottomNavigationBar: summary.isEmpty && !checkout.busy
          ? null
          : DecoratedBox(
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
                      if (checkout.error != null) ...[
                        MessageBanner(message: checkout.error!),
                        const SizedBox(height: 12),
                      ],
                      if (summary.hasUnavailable) ...[
                        const Text(
                          'Some items are unavailable. Go back to your cart and remove them.',
                          style: TextStyle(color: AppColors.danger, fontSize: 13),
                        ),
                        const SizedBox(height: 8),
                      ],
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
                      const SizedBox(height: 12),
                      FilledButton(
                        onPressed: blocked ? null : _place,
                        child: checkout.busy
                            ? const SizedBox(
                                width: 20,
                                height: 20,
                                child: CircularProgressIndicator(
                                  strokeWidth: 2,
                                  color: Colors.white,
                                ),
                              )
                            : const Text('Place order'),
                      ),
                    ],
                  ),
                ),
              ),
            ),
    );
  }
}

class _CheckoutLine extends StatelessWidget {
  const _CheckoutLine({required this.priced});

  final PricedLine priced;

  @override
  Widget build(BuildContext context) {
    final line = priced.line;
    final label = priced.variantLabel == null
        ? priced.name
        : '${priced.name} (${priced.variantLabel})';
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 6),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Padding(
                padding: const EdgeInsets.only(top: 2),
                child: VegMark(isVeg: line.isVeg, size: 14),
              ),
              const SizedBox(width: 8),
              Expanded(
                child: Text(
                  '${line.quantity} x $label',
                  style: const TextStyle(fontWeight: FontWeight.w600),
                ),
              ),
              const SizedBox(width: 8),
              if (priced.available)
                Text(
                  formatRupees(priced.totalPaise),
                  style: const TextStyle(fontWeight: FontWeight.w600),
                ),
            ],
          ),
          if (!priced.available && priced.issue != null)
            Padding(
              padding: const EdgeInsets.only(left: 22, top: 2),
              child: Text(
                priced.issue!,
                style: const TextStyle(color: AppColors.danger, fontSize: 13),
              ),
            ),
          if (priced.available && line.note != null)
            Padding(
              padding: const EdgeInsets.only(left: 22, top: 2),
              child: Text(
                'Note: ${line.note}',
                style: const TextStyle(
                  color: AppColors.muted,
                  fontSize: 13,
                  fontStyle: FontStyle.italic,
                ),
              ),
            ),
        ],
      ),
    );
  }
}