import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_animate/flutter_animate.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../core/api_exception.dart';
import '../../core/date_text.dart';
import '../../core/money.dart';
import '../../core/palette.dart';
import '../../core/widgets/app_bottom_nav.dart';
import '../../core/widgets/snack.dart';
import 'order_extras_repository.dart';
import 'order_models.dart';
import 'order_status_label.dart';

class OrdersScreen extends ConsumerStatefulWidget {
  const OrdersScreen({super.key});

  @override
  ConsumerState<OrdersScreen> createState() => _OrdersScreenState();
}

class _OrdersScreenState extends ConsumerState<OrdersScreen> {
  static const int _pageSize = 20;

  List<Order> _orders = const [];
  bool _loading = true;
  bool _loadingMore = false;
  bool _hasMore = false;
  int _nextOffset = 0;
  String? _error;
  // Bumped on every reload so an old response can never overwrite a newer one.
  int _generation = 0;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    final generation = ++_generation;
    try {
      final page = await ref
          .read(orderExtrasApiProvider)
          .listOrders(limit: _pageSize, offset: 0);
      if (!mounted) return;
      if (generation != _generation) return;
      setState(() {
        _orders = page.orders;
        _hasMore = page.hasMore;
        _nextOffset = page.rawCount;
        _loading = false;
        _loadingMore = false;
        _error = null;
      });
    } on ApiException catch (e) {
      if (!mounted) return;
      if (generation != _generation) return;
      final hadOrders = _orders.isNotEmpty;
      setState(() {
        _loading = false;
        _loadingMore = false;
        _error = hadOrders ? null : e.message;
      });
      if (hadOrders) showAppSnack(context, e.message);
    }
  }

  void _retry() {
    setState(() {
      _loading = true;
      _error = null;
    });
    _load();
  }

  Future<void> _loadMore() async {
    if (_loadingMore || _loading || !_hasMore) return;
    final generation = _generation;
    final offset = _nextOffset;
    setState(() => _loadingMore = true);
    try {
      final page = await ref
          .read(orderExtrasApiProvider)
          .listOrders(limit: _pageSize, offset: offset);
      if (!mounted) return;
      if (generation != _generation) return;
      // A new order placed meanwhile shifts the pages, so skip anything already shown.
      final known = {for (final o in _orders) o.id};
      setState(() {
        _orders = List.unmodifiable([
          ..._orders,
          ...page.orders.where((o) => !known.contains(o.id)),
        ]);
        _hasMore = page.hasMore;
        _nextOffset = offset + page.rawCount;
        _loadingMore = false;
      });
    } on ApiException catch (e) {
      if (!mounted) return;
      if (generation != _generation) return;
      setState(() => _loadingMore = false);
      showAppSnack(context, e.message);
    }
  }

  Future<void> _open(Order order) async {
    await context.push('/home/order/${order.id}');
    if (!mounted) return;
    // The status may have changed while the tracker was open.
    unawaited(_load());
  }

  Widget _body() {
    if (_loading) {
      return ListView(
        physics: const AlwaysScrollableScrollPhysics(),
        children: const [
          SizedBox(height: 160),
          Center(child: CircularProgressIndicator(color: AppColors.brand)),
        ],
      );
    }
    final error = _error;
    if (error != null) {
      return _Message(
        icon: Icons.cloud_off_rounded,
        title: "Can't load your orders",
        body: error,
        actionLabel: 'Try again',
        onAction: _retry,
      );
    }
    if (_orders.isEmpty) {
      return _Message(
        icon: Icons.receipt_long_outlined,
        title: 'No orders yet',
        body: 'Your past orders will show up here.',
        actionLabel: 'Browse the menu',
        onAction: () => context.go('/home'),
      );
    }
    return ListView.builder(
      physics: const AlwaysScrollableScrollPhysics(),
      padding: const EdgeInsets.fromLTRB(16, 8, 16, 24),
      itemCount: _orders.length + (_hasMore ? 1 : 0),
      itemBuilder: (context, index) {
        if (index >= _orders.length) {
          return Padding(
            padding: const EdgeInsets.only(top: 4),
            child: OutlinedButton(
              onPressed: _loadingMore ? null : _loadMore,
              style: OutlinedButton.styleFrom(minimumSize: const Size(44, 48)),
              child: _loadingMore
                  ? const SizedBox(
                      width: 20,
                      height: 20,
                      child: CircularProgressIndicator(strokeWidth: 2, color: AppColors.brand),
                    )
                  : const Text('Load more'),
            ),
          );
        }
        final order = _orders[index];
        final delay = Duration(milliseconds: 40 * (index > 8 ? 8 : index));
        return Padding(
          padding: const EdgeInsets.only(bottom: 12),
          child: _OrderCard(order: order, onTap: () => _open(order))
              .animate(key: ValueKey('card-${order.id}'))
              .fadeIn(duration: const Duration(milliseconds: 250), delay: delay)
              .slideY(
                begin: 0.06,
                end: 0,
                duration: const Duration(milliseconds: 250),
                delay: delay,
              ),
        );
      },
    );
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        automaticallyImplyLeading: false,
        backgroundColor: AppColors.paper,
        foregroundColor: AppColors.ink,
        surfaceTintColor: Colors.transparent,
        title: const Text('Your orders'),
      ),
      body: RefreshIndicator(color: AppColors.brand, onRefresh: _load, child: _body()),
      bottomNavigationBar: const AppBottomNav(currentIndex: 1),
    );
  }
}

(Color, Color) _statusColors(OrderStatus status) => switch (status) {
      OrderStatus.ready || OrderStatus.completed => (AppColors.success, AppColors.successBg),
      OrderStatus.cancelled => (AppColors.danger, AppColors.dangerBg),
      _ => (AppColors.brand, AppColors.gold100),
    };

class _OrderCard extends StatelessWidget {
  const _OrderCard({required this.order, required this.onTap});

  final Order order;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final (foreground, background) = _statusColors(order.status);
    final placed = order.placedAt;
    final summary = order.items.map((l) => '${l.quantity} x ${l.name}').join(', ');
    return Material(
      color: AppColors.card,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(18),
        side: const BorderSide(color: AppColors.line),
      ),
      clipBehavior: Clip.antiAlias,
      child: InkWell(
        onTap: onTap,
        child: Padding(
          padding: const EdgeInsets.all(14),
          child: Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Row(
                      children: [
                        Text(
                          'Order #${order.tokenNo}',
                          style: const TextStyle(
                            fontWeight: FontWeight.w700,
                            fontSize: 16,
                            color: AppColors.ink,
                          ),
                        ),
                        const SizedBox(width: 8),
                        Container(
                          padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 2),
                          decoration: BoxDecoration(
                            color: background,
                            borderRadius: BorderRadius.circular(20),
                          ),
                          child: Text(
                            orderStatusLabel(order.status),
                            style: TextStyle(
                              color: foreground,
                              fontSize: 12,
                              fontWeight: FontWeight.w700,
                            ),
                          ),
                        ),
                      ],
                    ),
                    if (placed != null)
                      Padding(
                        padding: const EdgeInsets.only(top: 2),
                        child: Text(
                          formatDateTimeText(placed),
                          style: const TextStyle(color: AppColors.muted, fontSize: 12),
                        ),
                      ),
                    if (summary.isNotEmpty)
                      Padding(
                        padding: const EdgeInsets.only(top: 6),
                        child: Text(
                          summary,
                          maxLines: 2,
                          overflow: TextOverflow.ellipsis,
                          style: const TextStyle(color: AppColors.softText, fontSize: 13),
                        ),
                      ),
                  ],
                ),
              ),
              const SizedBox(width: 12),
              Text(
                formatRupees(order.grandTotal),
                style: const TextStyle(
                  fontWeight: FontWeight.w700,
                  fontSize: 16,
                  color: AppColors.ink,
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class _Message extends StatelessWidget {
  const _Message({
    required this.icon,
    required this.title,
    required this.body,
    required this.actionLabel,
    required this.onAction,
  });

  final IconData icon;
  final String title;
  final String body;
  final String actionLabel;
  final VoidCallback onAction;

  @override
  Widget build(BuildContext context) {
    return ListView(
      physics: const AlwaysScrollableScrollPhysics(),
      padding: const EdgeInsets.all(32),
      children: [
        const SizedBox(height: 64),
        Icon(icon, size: 48, color: AppColors.muted),
        const SizedBox(height: 16),
        Text(
          title,
          textAlign: TextAlign.center,
          style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 18),
        ),
        const SizedBox(height: 8),
        Text(
          body,
          textAlign: TextAlign.center,
          style: const TextStyle(color: AppColors.softText),
        ),
        const SizedBox(height: 20),
        Center(child: FilledButton(onPressed: onAction, child: Text(actionLabel))),
      ],
    );
  }
}