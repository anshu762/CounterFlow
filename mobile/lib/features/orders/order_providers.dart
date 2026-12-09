import 'dart:async';

import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/api_exception.dart';
import '../auth/auth_controller.dart';
import '../cart/cart_providers.dart';
import '../menu/menu_models.dart';
import '../menu/menu_providers.dart';
import 'order_models.dart';
import 'order_repository.dart';
import 'order_storage.dart';

final orderApiProvider = Provider<OrderApi>(
  (ref) => OrderRepository(ref.watch(sessionClientProvider)),
);

final orderStorageProvider = Provider<OrderStorage>(
  (ref) => SharedPrefsOrderStorage(),
);

/// Fresh cafe info every time checkout opens, so a closed cafe is caught early.
/// If the check fails we do not block: the server enforces it anyway.
final checkoutCafeProvider = FutureProvider.autoDispose<CafeInfo?>((ref) async {
  final repo = ref.watch(menuRepositoryProvider);
  try {
    return await repo.fetchCafe();
  } on ApiException {
    return null;
  }
});

/// The order the customer most recently placed and has not finished with.
final activeOrderIdProvider = NotifierProvider<ActiveOrderController, String?>(
  ActiveOrderController.new,
);

class ActiveOrderController extends Notifier<String?> {
  int _generation = 0;
  String? _owner;
  Future<void> _saving = Future<void>.value();

  @override
  String? build() {
    final owner = ref.watch(cartOwnerProvider);
    _owner = owner;
    final generation = ++_generation;
    if (owner != null) {
      unawaited(_load(owner, generation));
    }
    return null;
  }

  Future<void> _load(String owner, int generation) async {
    String? saved;
    try {
      saved = await ref.read(orderStorageProvider).readActive(owner);
    } catch (_) {
      return;
    }
    if (!ref.mounted || generation != _generation) return;
    if (state == null && saved != null) state = saved;
  }

  void set(String orderId) {
    state = orderId;
    _save(orderId);
  }

  void clear() {
    state = null;
    _save(null);
  }

  void _save(String? orderId) {
    final owner = _owner;
    if (owner == null) return;
    final storage = ref.read(orderStorageProvider);
    _saving = _saving.then((_) async {
      try {
        await storage.writeActive(owner, orderId);
      } catch (_) {
        // The in-memory value still works.
      }
    });
  }
}

/// Used by the Home banner. Any failure just means "no banner".
final activeOrderProvider = FutureProvider.autoDispose<Order?>((ref) async {
  final id = ref.watch(activeOrderIdProvider);
  final api = ref.watch(orderApiProvider);
  if (id == null) return null;
  try {
    return await api.getOrder(id);
  } on ApiException {
    return null;
  }
});