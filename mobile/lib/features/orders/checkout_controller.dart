import 'dart:math';

import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/api_exception.dart';
import '../cart/cart_models.dart';
import '../cart/cart_providers.dart';
import '../menu/menu_providers.dart';
import 'order_models.dart';
import 'order_providers.dart';
import 'order_storage.dart';

/// 8-100 characters from [A-Za-z0-9._:-], as the backend requires.
String newIdempotencyKey([Random? random]) {
  final r = random ?? Random.secure();
  final hex = List<int>.generate(12, (_) => r.nextInt(256))
      .map((b) => b.toRadixString(16).padLeft(2, '0'))
      .join();
  return 'cf-${DateTime.now().millisecondsSinceEpoch.toRadixString(36)}-$hex';
}

/// Same cart contents give the same text. Prices are not part of it.
String cartFingerprint(List<CartLine> lines) =>
    lines.map((l) => '${l.key}x${l.quantity}n${l.note ?? ''}').join(';');

class CheckoutState {
  const CheckoutState({this.busy = false, this.error});

  final bool busy;
  final String? error;
}

final checkoutProvider = NotifierProvider<CheckoutController, CheckoutState>(
  CheckoutController.new,
);

class CheckoutController extends Notifier<CheckoutState> {
  static const Duration keyLifetime = Duration(minutes: 30);

  PendingOrder? _pending;
  String? _pendingOwner;

  @override
  CheckoutState build() => const CheckoutState();

  void clearError() {
    if (state.error != null) state = const CheckoutState();
  }

  /// Returns the placed order, or null with [CheckoutState.error] set.
  Future<Order?> submit() async {
    if (state.busy) return null;
    final owner = ref.read(cartOwnerProvider);
    final lines = ref.read(cartProvider).lines;
    if (owner == null || lines.isEmpty) {
      state = const CheckoutState(error: 'Your cart is empty.');
      return null;
    }
    state = const CheckoutState(busy: true);
    final storage = ref.read(orderStorageProvider);
    try {
      final key = await _keyFor(owner, lines, storage);
      final placed = await ref
          .read(orderApiProvider)
          .placeOrder(idempotencyKey: key, lines: lines);
      await _forget(owner, storage);
      ref.read(cartProvider.notifier).clear();
      ref.read(activeOrderIdProvider.notifier).set(placed.order.id);
      state = const CheckoutState();
      return placed.order;
    } on ApiException catch (e) {
      if (_cartChanged(e)) ref.invalidate(menuProvider);
      state = CheckoutState(error: _messageFor(e));
      return null;
    } catch (_) {
      state = const CheckoutState(
        error: 'Something went wrong. Please try again.',
      );
      return null;
    }
  }

  /// A retry of the same cart reuses the same key, so the server can never
  /// create two orders. A different cart gets a new key.
  Future<String> _keyFor(
    String owner,
    List<CartLine> lines,
    OrderStorage storage,
  ) async {
    final fingerprint = cartFingerprint(lines);
    final now = DateTime.now().millisecondsSinceEpoch;

    bool usable(PendingOrder? p) =>
        p != null &&
        p.fingerprint == fingerprint &&
        now >= p.createdAtMs &&
        now - p.createdAtMs < keyLifetime.inMilliseconds;

    if (_pendingOwner == owner && usable(_pending)) return _pending!.key;

    PendingOrder? saved;
    try {
      saved = await storage.readPending(owner);
    } catch (_) {
      saved = null;
    }
    if (usable(saved)) {
      _pending = saved;
      _pendingOwner = owner;
      return saved!.key;
    }

    final fresh = PendingOrder(
      key: newIdempotencyKey(),
      fingerprint: fingerprint,
      createdAtMs: now,
    );
    _pending = fresh;
    _pendingOwner = owner;
    try {
      await storage.writePending(owner, fresh);
    } catch (_) {
      // The in-memory copy still protects this session.
    }
    return fresh.key;
  }

  Future<void> _forget(String owner, OrderStorage storage) async {
    _pending = null;
    _pendingOwner = null;
    try {
      await storage.writePending(owner, null);
    } catch (_) {
      // Harmless: an old key for a changed cart is ignored.
    }
  }

  static bool _cartChanged(ApiException e) => const {
        'ITEM_UNAVAILABLE',
        'ITEM_NOT_FOUND',
        'INVALID_VARIANT',
        'VARIANT_REQUIRED',
      }.contains(e.code);

  static String _messageFor(ApiException e) {
    switch (e.code) {
      case 'CAFE_CLOSED':
        return "The cafe isn't taking orders right now. Please try again later.";
      case 'ITEM_UNAVAILABLE':
      case 'ITEM_NOT_FOUND':
      case 'INVALID_VARIANT':
      case 'VARIANT_REQUIRED':
        return 'Some items in your cart are no longer available. Please review your cart.';
      case 'ACCOUNT_INACTIVE':
        return "This account can't place orders. Please speak to the cafe.";
    }
    final status = e.status;
    if (e.isNetwork || (status != null && status >= 500)) {
      return "${e.message} If your order didn't go through, tap Place order again. It won't be placed twice.";
    }
    return e.message;
  }
}