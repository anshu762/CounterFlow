import 'package:counterflow_app/core/api_exception.dart';
import 'package:counterflow_app/features/cart/cart_models.dart';
import 'package:counterflow_app/features/cart/cart_providers.dart';
import 'package:counterflow_app/features/cart/cart_storage.dart';
import 'package:counterflow_app/features/menu/menu_models.dart';
import 'package:counterflow_app/features/orders/checkout_controller.dart';
import 'package:counterflow_app/features/orders/order_models.dart';
import 'package:counterflow_app/features/orders/order_providers.dart';
import 'package:counterflow_app/features/orders/order_repository.dart';
import 'package:counterflow_app/features/orders/order_storage.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';

const americano = MenuItem(
  id: 'i1',
  categoryId: 'c1',
  name: 'Americano',
  pricePaise: 14500,
  gstPercent: 5,
  prepTimeMinutes: 6,
  isVeg: true,
);

const muffin = MenuItem(
  id: 'i2',
  categoryId: 'c1',
  name: 'Muffin',
  pricePaise: 9000,
  gstPercent: 5,
  prepTimeMinutes: 3,
  isVeg: true,
);

class MemoryOrderStorage implements OrderStorage {
  PendingOrder? pending;
  String? active;

  @override
  Future<PendingOrder?> readPending(String owner) async => pending;

  @override
  Future<void> writePending(String owner, PendingOrder? value) async => pending = value;

  @override
  Future<String?> readActive(String owner) async => active;

  @override
  Future<void> writeActive(String owner, String? orderId) async => active = orderId;
}

class MemoryCartStorage implements CartStorage {
  @override
  Future<List<CartLine>> read(String owner) async => const <CartLine>[];

  @override
  Future<void> write(String owner, List<CartLine> lines) async {}
}

class FakeOrderApi implements OrderApi {
  final List<String> keys = [];
  ApiException? failOnce;

  @override
  Future<PlacedOrder> placeOrder({
    required String idempotencyKey,
    required List<CartLine> lines,
  }) async {
    keys.add(idempotencyKey);
    final error = failOnce;
    if (error != null) {
      failOnce = null;
      throw error;
    }
    final order = Order.tryParse({'id': 'o1', 'tokenNo': 7, 'status': 'placed'})!;
    return PlacedOrder(order, replayed: false);
  }

  @override
  Future<Order> getOrder(String id) => throw UnimplementedError();

  @override
  Future<Order> cancelOrder(String id) => throw UnimplementedError();
}

ProviderContainer makeContainer(FakeOrderApi api) {
  final container = ProviderContainer(
    overrides: [
      orderApiProvider.overrideWithValue(api),
      orderStorageProvider.overrideWithValue(MemoryOrderStorage()),
      cartStorageProvider.overrideWithValue(MemoryCartStorage()),
      cartOwnerProvider.overrideWithValue('cust-1'),
    ],
  );
  addTearDown(container.dispose);
  return container;
}

void main() {
  test('a successful order clears the cart and remembers the order', () async {
    final api = FakeOrderApi();
    final container = makeContainer(api);
    container.read(cartProvider.notifier).add(item: americano);

    final order = await container.read(checkoutProvider.notifier).submit();

    expect(order?.id, 'o1');
    expect(api.keys, hasLength(1));
    expect(container.read(cartProvider).isEmpty, isTrue);
    expect(container.read(activeOrderIdProvider), 'o1');
    expect(container.read(checkoutProvider).error, isNull);
    expect(container.read(checkoutProvider).busy, isFalse);
  });

  test('an empty cart never reaches the server', () async {
    final api = FakeOrderApi();
    final container = makeContainer(api);

    final order = await container.read(checkoutProvider.notifier).submit();

    expect(order, isNull);
    expect(api.keys, isEmpty);
    expect(container.read(checkoutProvider).error, 'Your cart is empty.');
  });

  test('retrying the same cart after a network error reuses the key', () async {
    final api = FakeOrderApi()
      ..failOnce = const ApiException(message: 'Offline.', isNetwork: true);
    final container = makeContainer(api);
    container.read(cartProvider.notifier).add(item: americano);
    final checkout = container.read(checkoutProvider.notifier);

    expect(await checkout.submit(), isNull);
    expect(container.read(checkoutProvider).error, contains('tap Place order again'));
    expect(container.read(cartProvider).isEmpty, isFalse);

    expect(await checkout.submit(), isNotNull);
    expect(api.keys, hasLength(2));
    expect(api.keys[0], api.keys[1]);
    expect(container.read(cartProvider).isEmpty, isTrue);
  });

  test('a changed cart gets a new key', () async {
    final api = FakeOrderApi()
      ..failOnce = const ApiException(
        message: 'Closed',
        status: 409,
        code: 'CAFE_CLOSED',
      );
    final container = makeContainer(api);
    final cart = container.read(cartProvider.notifier);
    cart.add(item: americano);
    final checkout = container.read(checkoutProvider.notifier);

    expect(await checkout.submit(), isNull);
    cart.add(item: muffin);
    expect(await checkout.submit(), isNotNull);

    expect(api.keys, hasLength(2));
    expect(api.keys[0], isNot(api.keys[1]));
  });

  test('a closed cafe gives a clear message and keeps the cart', () async {
    final api = FakeOrderApi()
      ..failOnce = const ApiException(
        message: 'Closed',
        status: 409,
        code: 'CAFE_CLOSED',
      );
    final container = makeContainer(api);
    container.read(cartProvider.notifier).add(item: americano);

    final order = await container.read(checkoutProvider.notifier).submit();

    expect(order, isNull);
    expect(container.read(checkoutProvider).error, contains("isn't taking orders"));
    expect(container.read(cartProvider).isEmpty, isFalse);
  });
}