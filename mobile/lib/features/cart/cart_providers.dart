import 'dart:async';

import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../auth/auth_controller.dart';
import '../menu/menu_models.dart';
import '../menu/menu_providers.dart';
import 'cart_models.dart';
import 'cart_pricing.dart';
import 'cart_storage.dart';

final cartStorageProvider = Provider<CartStorage>(
  (ref) => SharedPrefsCartStorage(),
);

/// Whose cart this is. Null when nobody is signed in.
final cartOwnerProvider = Provider<String?>(
  (ref) => ref.watch(authProvider.select((s) => s.customer?.id)),
);

final cartProvider = NotifierProvider<CartController, CartState>(
  CartController.new,
);

/// The cart priced against the live menu.
final cartSummaryProvider = Provider.autoDispose<CartSummary>((ref) {
  final cart = ref.watch(cartProvider);
  final MenuData? menu = ref.watch(menuProvider).asData?.value;
  return priceCart(cart.lines, menu);
});

class CartController extends Notifier<CartState> {
  int _generation = 0;
  String? _owner;
  Future<void> _saving = Future<void>.value();

  @override
  CartState build() {
    final owner = ref.watch(cartOwnerProvider);
    _owner = owner;
    final generation = ++_generation;
    if (owner != null) {
      unawaited(_load(owner, generation));
    }
    return const CartState();
  }

  Future<void> _load(String owner, int generation) async {
    List<CartLine> saved;
    try {
      saved = await ref.read(cartStorageProvider).read(owner);
    } catch (_) {
      saved = const <CartLine>[];
    }
    if (!ref.mounted || generation != _generation) return;
    // If the customer already added something while we were loading, keep that.
    if (state.isEmpty && saved.isNotEmpty) {
      state = CartState(List.unmodifiable(saved));
    }
  }

  void _commit(CartState next) {
    state = next;
    final owner = _owner;
    if (owner == null) return;
    final storage = ref.read(cartStorageProvider);
    final lines = next.lines;
    // Writes run one after another so an older save can never overwrite a newer one.
    _saving = _saving.then((_) async {
      try {
        await storage.write(owner, lines);
      } catch (_) {
        // The in-memory cart still works if saving fails.
      }
    });
  }

  CartAddResult add({
    required MenuItem item,
    MenuVariant? variant,
    int quantity = 1,
    String? note,
  }) {
    final change = state.add(
      item: item,
      variant: variant,
      quantity: quantity,
      note: note,
    );
    if (change.result != CartAddResult.cartFull) _commit(change.state);
    return change.result;
  }

  void setQuantity(String key, int quantity) =>
      _commit(state.setQuantity(key, quantity));

  void setNote(String key, String? note) => _commit(state.setNote(key, note));

  void remove(String key) => _commit(state.remove(key));

  void clear() => _commit(const CartState());
}