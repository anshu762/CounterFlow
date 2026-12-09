import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../core/api_exception.dart';
import '../../core/palette.dart';
import '../../core/widgets/section_card.dart';
import '../../core/widgets/snack.dart';
import 'order_models.dart';
import 'order_providers.dart';
import 'widgets/order_bill_card.dart';
import 'widgets/order_items_card.dart';
import 'widgets/order_post_actions.dart';
import 'widgets/order_timeline.dart';
import 'widgets/order_token_card.dart';

class OrderTrackerScreen extends ConsumerStatefulWidget {
  const OrderTrackerScreen({super.key, required this.orderId});

  final String orderId;

  @override
  ConsumerState<OrderTrackerScreen> createState() => _OrderTrackerScreenState();
}

class _OrderTrackerScreenState extends ConsumerState<OrderTrackerScreen>
    with WidgetsBindingObserver {
  static const Duration _interval = Duration(seconds: 5);

  Timer? _timer;
  Order? _order;
  String? _error;
  bool _loading = true;
  bool _fetching = false;
  bool _cancelling = false;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    _fetch();
    _timer = Timer.periodic(_interval, (_) => _fetch());
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    _timer?.cancel();
    super.dispose();
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state == AppLifecycleState.resumed) _fetch();
  }

  Future<void> _fetch() async {
    if (_fetching || !mounted) return;
    _fetching = true;
    try {
      final order = await ref.read(orderApiProvider).getOrder(widget.orderId);
      if (!mounted) return;
      _apply(order);
    } on ApiException catch (e) {
      if (!mounted) return;
      setState(() {
        _loading = false;
        _error = e.message;
      });
      // The order does not exist for this customer: polling again will not help.
      if (e.status == 404) _timer?.cancel();
    } finally {
      _fetching = false;
    }
  }

  void _apply(Order order) {
    final previous = _order?.status;
    setState(() {
      _order = order;
      _loading = false;
      _error = null;
    });
    if (previous != order.status) ref.invalidate(activeOrderProvider);
    if (order.status.isFinal) {
      _timer?.cancel();
      if (ref.read(activeOrderIdProvider) == order.id) {
        ref.read(activeOrderIdProvider.notifier).clear();
      }
    }
  }

  Future<void> _cancel() async {
    final order = _order;
    if (order == null || _cancelling) return;
    final ok = await showDialog<bool>(
      context: context,
      builder: (dialogContext) => AlertDialog(
        title: const Text('Cancel this order?'),
        content: const Text('You can only cancel before the cafe accepts it.'),
        actions: [
          TextButton(
            onPressed: () => Navigator.of(dialogContext).pop(false),
            child: const Text('Keep order'),
          ),
          FilledButton(
            onPressed: () => Navigator.of(dialogContext).pop(true),
            child: const Text('Cancel order'),
          ),
        ],
      ),
    );
    if (ok != true || !mounted) return;
    setState(() => _cancelling = true);
    try {
      final updated = await ref.read(orderApiProvider).cancelOrder(order.id);
      if (!mounted) return;
      _apply(updated);
    } on ApiException catch (e) {
      if (!mounted) return;
      if (e.code == 'CANCEL_NOT_ALLOWED' || e.code == 'INVALID_TRANSITION') {
        showAppSnack(
          context,
          'The cafe has already started on this order, so it can no longer be cancelled.',
        );
        await _fetch();
      } else {
        showAppSnack(context, e.message);
      }
    } finally {
      if (mounted) setState(() => _cancelling = false);
    }
  }

  Widget _stateView() {
    if (_loading) {
      return ListView(
        physics: const AlwaysScrollableScrollPhysics(),
        children: const [
          SizedBox(height: 160),
          Center(child: CircularProgressIndicator(color: AppColors.brand)),
        ],
      );
    }
    return ListView(
      physics: const AlwaysScrollableScrollPhysics(),
      padding: const EdgeInsets.all(32),
      children: [
        const SizedBox(height: 48),
        const Icon(Icons.cloud_off_rounded, size: 48, color: AppColors.muted),
        const SizedBox(height: 16),
        const Text(
          "Can't load this order",
          textAlign: TextAlign.center,
          style: TextStyle(fontWeight: FontWeight.w700, fontSize: 18),
        ),
        const SizedBox(height: 8),
        Text(
          _error ?? 'Please try again.',
          textAlign: TextAlign.center,
          style: const TextStyle(color: AppColors.softText),
        ),
        const SizedBox(height: 20),
        Center(child: FilledButton(onPressed: _fetch, child: const Text('Try again'))),
      ],
    );
  }

  Widget _details(Order order) {
    final cancelled = order.status == OrderStatus.cancelled;
    return ListView(
      physics: const AlwaysScrollableScrollPhysics(),
      padding: const EdgeInsets.all(16),
      children: [
        OrderTokenCard(order: order, now: DateTime.now()),
        const SizedBox(height: 12),
        if (_error != null) ...[
          const Text(
            "Can't refresh right now. Showing the last update.",
            style: TextStyle(color: AppColors.warning, fontSize: 13),
          ),
          const SizedBox(height: 12),
        ],
        if (order.status == OrderStatus.ready) ...[
          _Notice(
            icon: Icons.check_circle_rounded,
            color: AppColors.success,
            background: AppColors.successBg,
            text: 'Your order is ready. Show token #${order.tokenNo} at the counter to pick it up.',
          ),
          const SizedBox(height: 12),
        ],
        if (cancelled) ...[
          _Notice(
            icon: Icons.cancel_outlined,
            color: AppColors.danger,
            background: AppColors.dangerBg,
            text: [
              order.cancelledBy == 'customer'
                  ? 'You cancelled this order.'
                  : 'The cafe cancelled this order.',
              if (order.cancelReason != null) 'Reason: ${order.cancelReason}',
            ].join(' '),
          ),
          const SizedBox(height: 12),
        ] else ...[
          SectionCard(title: 'Progress', child: OrderTimeline(status: order.status)),
          const SizedBox(height: 12),
        ],
        OrderItemsCard(order: order),
        const SizedBox(height: 12),
        OrderBillCard(order: order),
        const SizedBox(height: 16),
        if (order.status.customerCanCancel)
          OutlinedButton.icon(
            onPressed: _cancelling ? null : _cancel,
            icon: _cancelling
                ? const SizedBox(
                    width: 18,
                    height: 18,
                    child: CircularProgressIndicator(strokeWidth: 2),
                  )
                : const Icon(Icons.close_rounded),
            label: const Text('Cancel order'),
            style: OutlinedButton.styleFrom(
              foregroundColor: AppColors.danger,
              minimumSize: const Size(44, 48),
            ),
          ),
        if (order.status == OrderStatus.completed) ...[
          OrderPostActions(key: ValueKey('post-${order.id}'), orderId: order.id),
          const SizedBox(height: 16),
        ],
        if (order.status.isFinal)
          FilledButton(
            onPressed: () => context.go('/home'),
            child: const Text('Back to menu'),
          )
        else
          const Padding(
            padding: EdgeInsets.only(top: 8),
            child: Text(
              'This page updates by itself.',
              textAlign: TextAlign.center,
              style: TextStyle(color: AppColors.muted, fontSize: 12),
            ),
          ),
      ],
    );
  }

  @override
  Widget build(BuildContext context) {
    final order = _order;
    return Scaffold(
      appBar: AppBar(
        backgroundColor: AppColors.paper,
        foregroundColor: AppColors.ink,
        surfaceTintColor: Colors.transparent,
        title: const Text('Your order'),
      ),
      body: SafeArea(
        child: RefreshIndicator(
          color: AppColors.brand,
          onRefresh: _fetch,
          child: order == null ? _stateView() : _details(order),
        ),
      ),
    );
  }
}

class _Notice extends StatelessWidget {
  const _Notice({
    required this.icon,
    required this.color,
    required this.background,
    required this.text,
  });

  final IconData icon;
  final Color color;
  final Color background;
  final String text;

  @override
  Widget build(BuildContext context) {
    return Container(
      width: double.infinity,
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(
        color: background,
        borderRadius: BorderRadius.circular(16),
        border: Border.all(color: color.withValues(alpha: 0.3)),
      ),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Icon(icon, color: color),
          const SizedBox(width: 12),
          Expanded(
            child: Text(text, style: TextStyle(color: color, fontWeight: FontWeight.w600)),
          ),
        ],
      ),
    );
  }
}