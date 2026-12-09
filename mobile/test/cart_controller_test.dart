import 'package:counterflow_app/features/cart/cart_models.dart';
import 'package:counterflow_app/features/cart/cart_providers.dart';
import 'package:counterflow_app/features/cart/cart_storage.dart';
import 'package:counterflow_app/features/menu/menu_models.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';

class MemoryCartStorage implements CartStorage {
  final Map<String, List<CartLine>> data = {};

  @override
  Future<List<CartLine>> read(String owner) async =>
      List<CartLine>.of(data[owner] ?? const <CartLine>[]);

  @override
  Future<void> write(String owner, List<CartLine> lines) async {
    data[owner] = List<CartLine>.of(lines);
  }
}

MenuItem makeItem({String id = 'i1'}) => MenuItem(
      id: id,
      categoryId: 'c1',
      name: 'Item $id',
      pricePaise: 10000,
      gstPercent: 5,
      prepTimeMinutes: 5,
      isVeg: true,
    );

ProviderContainer makeContainer(MemoryCartStorage storage, String? owner) {
  final container = ProviderContainer(
    overrides: [
      cartStorageProvider.overrideWithValue(storage),
      cartOwnerProvider.overrideWithValue(owner),
    ],
  );
  addTearDown(container.dispose);
  return container;
}

void main() {
  test('restores a saved cart and saves every change', () async {
    const saved = CartLine(
      itemId: 'saved',
      name: 'Saved item',
      unitPricePaise: 5000,
      isVeg: true,
      quantity: 1,
    );
    final storage = MemoryCartStorage()..data['c1'] = [saved];
    final container = makeContainer(storage, 'c1');

    expect(container.read(cartProvider).isEmpty, isTrue);
    await pumpEventQueue();
    expect(container.read(cartProvider).lines.single.itemId, 'saved');

    final result = container.read(cartProvider.notifier).add(item: makeItem(id: 'i2'));
    expect(result, CartAddResult.added);
    await pumpEventQueue();
    expect(storage.data['c1']!.map((l) => l.itemId), ['saved', 'i2']);

    container.read(cartProvider.notifier).clear();
    await pumpEventQueue();
    expect(storage.data['c1'], isEmpty);
  });

  test('each customer has their own saved cart', () async {
    final storage = MemoryCartStorage();

    final first = makeContainer(storage, 'c1');
    first.read(cartProvider);
    await pumpEventQueue();
    first.read(cartProvider.notifier).add(item: makeItem());
    await pumpEventQueue();

    final other = makeContainer(storage, 'c2');
    other.read(cartProvider);
    await pumpEventQueue();
    expect(other.read(cartProvider).isEmpty, isTrue);

    final reopened = makeContainer(storage, 'c1');
    reopened.read(cartProvider);
    await pumpEventQueue();
    expect(reopened.read(cartProvider).itemCount, 1);
  });

  test('nothing is saved when nobody is signed in', () async {
    final storage = MemoryCartStorage();
    final container = makeContainer(storage, null);

    container.read(cartProvider);
    await pumpEventQueue();
    container.read(cartProvider.notifier).add(item: makeItem());
    await pumpEventQueue();

    expect(storage.data, isEmpty);
  });
}